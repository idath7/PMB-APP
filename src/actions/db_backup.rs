use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::fs::{self, File};
use std::io::{BufReader, BufWriter, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{SystemTime, UNIX_EPOCH};

use flate2::Compression;
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use laravel::db::{self, AssertSqlSafe};
use laravel::model::update;
use serde::Serialize;

use crate::config::version;
use crate::models::{DatabaseBackupConfig, SchoolSetting};

pub const NATIVE_FORMAT_HEADER: &str = "-- SPMB-BACKUP-FORMAT: native-sql-v1";
pub const MAX_UPLOAD_COMPRESSED_BYTES: usize = 50 * 1024 * 1024;
const MAX_WEB_RESTORE_DECOMPRESSED_BYTES: usize = 100 * 1024 * 1024;
const EXCLUDED_NATIVE_TABLES: &[&str] = &["migrations", "sessions", "cache", "cache_locks", "jobs", "failed_jobs"];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BackupSource {
    Manual,
    Auto,
    PreRestore,
    Cli,
    Upload,
}

impl BackupSource {
    pub fn prefix(self) -> &'static str {
        match self {
            Self::Manual => "spmb-manual",
            Self::Auto => "spmb-auto",
            Self::PreRestore => "spmb-prerestore",
            Self::Cli => "spmb-cli",
            Self::Upload => "spmb-upload",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Manual => "manual",
            Self::Auto => "auto",
            Self::PreRestore => "prerestore",
            Self::Cli => "cli",
            Self::Upload => "upload",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BackupEngine {
    Native,
    PgDump,
}

impl BackupEngine {
    pub fn from_str_or_native(raw: Option<&str>) -> Self {
        match raw.map(str::trim) {
            Some("pg_dump") => Self::PgDump,
            _ => Self::Native,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Native => "native",
            Self::PgDump => "pg_dump",
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct PgToolStatus {
    pub server_version: String,
    pub server_major: Option<u32>,
    pub pg_dump_available: bool,
    pub pg_dump_version: Option<String>,
    pub psql_available: bool,
    pub psql_version: Option<String>,
    pub backups_dir_label: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct BackupFileEntry {
    pub filename: String,
    pub size_bytes: u64,
    pub modified_epoch: i64,
    pub source: String,
    pub format: String,
    pub app_version: Option<String>,
    pub tables_count: Option<usize>,
    pub rows_count: Option<u64>,
    pub note: Option<String>,
    pub can_web_restore: bool,
    pub terminal_restore_cmd: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct RestoreOutcome {
    pub restored_file: String,
    pub pre_restore_backup_file: String,
    pub engine_used: String,
    pub tables_restored: usize,
}

#[derive(Clone, Debug)]
struct PgConnParams {
    host: String,
    port: u16,
    user: String,
    password: Option<String>,
    database: String,
    ssl_mode: Option<String>,
}

pub fn backups_dir() -> PathBuf {
    if let Ok(explicit) = std::env::var("SPMB_BACKUPS_PATH") {
        let trimmed = explicit.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    PathBuf::from("storage").join("app").join("private").join("backups")
}

pub fn ensure_backups_dir() -> laravel::Result<PathBuf> {
    let dir = backups_dir();
    fs::create_dir_all(&dir)?;
    Ok(dir)
}

pub fn validate_backup_filename(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.len() < 6 || trimmed.len() > 120 {
        return None;
    }
    if trimmed.starts_with('.')
        || trimmed.contains("..")
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.chars().any(char::is_control)
    {
        return None;
    }
    let valid_ext = trimmed.ends_with(".sql.gz") || trimmed.ends_with(".sql");
    if !valid_ext {
        return None;
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
    {
        return None;
    }
    Some(trimmed.to_owned())
}

pub fn resolve_existing_backup_path(raw_filename: &str) -> laravel::Result<Option<(String, PathBuf)>> {
    let Some(filename) = validate_backup_filename(raw_filename) else {
        return Ok(None);
    };
    let dir = ensure_backups_dir()?;
    let candidate = dir.join(&filename);
    if !candidate.is_file() {
        return Ok(None);
    }
    let canon_dir = fs::canonicalize(&dir)?;
    let canon_file = fs::canonicalize(&candidate)?;
    if !canon_file.starts_with(&canon_dir) {
        return Ok(None);
    }
    Ok(Some((filename, canon_file)))
}

fn quote_ident(ident: &str) -> String {
    format!("\"{}\"", ident.replace('"', "\"\""))
}

fn parse_major_version_from_output(output: &str) -> Option<u32> {
    for token in output.split_whitespace() {
        let cleaned = token.trim_matches(|c: char| !c.is_ascii_digit() && c != '.');
        if let Some(first) = cleaned.split('.').next()
            && !first.is_empty()
            && first.len() <= 2
            && let Ok(num) = first.parse::<u32>()
            && (12..=40).contains(&num)
        {
            return Some(num);
        }
    }
    None
}

fn probe_pg_binary(bin_name: &str, env_override: &str, server_major: Option<u32>) -> Option<(PathBuf, String)> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(explicit) = std::env::var(env_override) {
        let trimmed = explicit.trim();
        if !trimmed.is_empty() {
            candidates.push(PathBuf::from(trimmed));
        }
    }

    let exe_name = if cfg!(windows) {
        format!("{bin_name}.exe")
    } else {
        bin_name.to_owned()
    };

    if let Ok(fly_pg) = std::env::var("FLYENV_PG_DIR") {
        let trimmed = fly_pg.trim();
        if !trimmed.is_empty() {
            candidates.push(PathBuf::from(trimmed).join("bin").join(&exe_name));
            candidates.push(PathBuf::from(trimmed).join(&exe_name));
        }
    }

    if cfg!(windows)
        && let Ok(local_app_data) = std::env::var("LOCALAPPDATA")
    {
        let apps_dir = PathBuf::from(local_app_data)
            .join("Programs")
            .join("FlyEnv-Data")
            .join("app");
        if let Ok(entries) = std::fs::read_dir(apps_dir) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
                if name.starts_with("postgresql") {
                    candidates.push(entry.path().join("pgsql").join("bin").join(&exe_name));
                }
            }
        }
    }

    candidates.push(PathBuf::from(&exe_name));

    for path in candidates {
        let Ok(out) = Command::new(&path).arg("--version").output() else {
            continue;
        };
        if !out.status.success() {
            continue;
        }
        let ver_str = String::from_utf8_lossy(&out.stdout).trim().to_owned();
        if ver_str.is_empty() {
            continue;
        }
        if let (Some(srv), Some(cli)) = (server_major, parse_major_version_from_output(&ver_str))
            && cli < srv
        {
            continue;
        }
        return Some((path, ver_str));
    }

    None
}

pub async fn query_server_version() -> (String, Option<u32>) {
    let version_str = db::query!("SELECT current_setting('server_version')")
        .scalar::<String>()
        .await
        .ok()
        .flatten()
        .unwrap_or_else(|| "PostgreSQL".to_owned());
    let version_num = db::query!("SELECT current_setting('server_version_num')")
        .scalar::<String>()
        .await
        .ok()
        .flatten()
        .and_then(|s| s.parse::<u32>().ok())
        .map(|n| n / 10000);
    (version_str, version_num)
}

pub async fn detect_pg_tools() -> PgToolStatus {
    let (server_version, server_major) = query_server_version().await;
    let pg_dump = probe_pg_binary("pg_dump", "PG_DUMP_BIN", server_major);
    let psql = probe_pg_binary("psql", "PSQL_BIN", server_major);
    let dir_label = if std::env::var("SPMB_BACKUPS_PATH")
        .ok()
        .is_some_and(|v| !v.trim().is_empty())
    {
        "SPMB_BACKUPS_PATH (kustom)".to_owned()
    } else {
        "storage/app/private/backups (sinkron dengan SPMB_BACKUPS_DIR di Docker)".to_owned()
    };

    PgToolStatus {
        server_version,
        server_major,
        pg_dump_available: pg_dump.is_some(),
        pg_dump_version: pg_dump.map(|(_, v)| v),
        psql_available: psql.is_some(),
        psql_version: psql.map(|(_, v)| v),
        backups_dir_label: dir_label,
    }
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3])
            && let Ok(val) = u8::from_str_radix(hex, 16)
        {
            out.push(val);
            i += 3;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn parse_database_url() -> Option<PgConnParams> {
    let raw = std::env::var("DATABASE_URL")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "postgres://postgres@127.0.0.1/spmb".to_owned());

    let rest = raw
        .strip_prefix("postgres://")
        .or_else(|| raw.strip_prefix("postgresql://"))?;
    let (authority_and_path, query) = rest.split_once('?').unwrap_or((rest, ""));
    let (authority, path) = authority_and_path.split_once('/')?;
    let database = percent_decode(path.trim_start_matches('/'));
    if database.is_empty() {
        return None;
    }

    let (userinfo, hostport) = match authority.rsplit_once('@') {
        Some((u, h)) => (Some(u), h),
        None => (None, authority),
    };
    let (user, password) = match userinfo {
        Some(u) => match u.split_once(':') {
            Some((usr, pwd)) => (percent_decode(usr), Some(percent_decode(pwd))),
            None => (percent_decode(u), None),
        },
        None => ("postgres".to_owned(), None),
    };

    let (host, port) = if let Some(stripped) = hostport.strip_prefix('[') {
        let (h, after) = stripped.split_once(']')?;
        let p = after
            .strip_prefix(':')
            .and_then(|s| s.parse::<u16>().ok())
            .unwrap_or(5432);
        (h.to_owned(), p)
    } else if let Some((h, p_str)) = hostport.rsplit_once(':') {
        (h.to_owned(), p_str.parse::<u16>().ok().unwrap_or(5432))
    } else {
        (hostport.to_owned(), 5432)
    };

    let ssl_mode = query.split('&').find_map(|pair| {
        let (k, v) = pair.split_once('=')?;
        if k.eq_ignore_ascii_case("sslmode") && !v.is_empty() {
            Some(percent_decode(v))
        } else {
            None
        }
    });

    Some(PgConnParams {
        host,
        port,
        user,
        password,
        database,
        ssl_mode,
    })
}

fn format_timestamp_slug() -> String {
    let ts = laravel::now().timestamp();
    let zdt = ts.in_tz("UTC").expect("UTC timezone always available");
    format!(
        "{:04}{:02}{:02}-{:02}{:02}{:02}",
        zdt.year(),
        zdt.month(),
        zdt.day(),
        zdt.hour(),
        zdt.minute(),
        zdt.second()
    )
}

fn unique_backup_filename(source: BackupSource) -> String {
    let dir = backups_dir();
    let slug = format_timestamp_slug();
    let base = format!("{}-{slug}.sql.gz", source.prefix());
    if !dir.join(&base).exists() {
        return base;
    }
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.subsec_millis())
        .unwrap_or(0);
    format!("{}-{slug}-{nanos:03}.sql.gz", source.prefix())
}

fn topo_sort_tables(tables: &[String], fk_edges: &[(String, String)]) -> Vec<String> {
    // Edge (child, parent) => parent must come BEFORE child.
    let table_set: BTreeSet<&str> = tables.iter().map(String::as_str).collect();
    let mut in_degree: BTreeMap<String, usize> = tables.iter().map(|t| (t.clone(), 0)).collect();
    let mut children_of: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let mut seen_edges: BTreeSet<(&str, &str)> = BTreeSet::new();

    for (child, parent) in fk_edges {
        if child == parent {
            continue;
        }
        if !table_set.contains(child.as_str()) || !table_set.contains(parent.as_str()) {
            continue;
        }
        if seen_edges.insert((child.as_str(), parent.as_str())) {
            children_of.entry(parent.clone()).or_default().push(child.clone());
            if let Some(deg) = in_degree.get_mut(child) {
                *deg += 1;
            }
        }
    }

    let mut ready: BTreeSet<String> = in_degree
        .iter()
        .filter(|(_, deg)| **deg == 0)
        .map(|(t, _)| t.clone())
        .collect();
    let mut ordered = Vec::with_capacity(tables.len());

    while let Some(next) = ready.pop_first() {
        ordered.push(next.clone());
        if let Some(children) = children_of.get(&next) {
            for child in children {
                if let Some(deg) = in_degree.get_mut(child) {
                    *deg = deg.saturating_sub(1);
                    if *deg == 0 {
                        ready.insert(child.clone());
                    }
                }
            }
        }
    }

    // Append any tables involved in circular references deterministically.
    if ordered.len() < tables.len() {
        let mut remaining: VecDeque<String> = tables.iter().filter(|t| !ordered.contains(t)).cloned().collect();
        while let Some(t) = remaining.pop_front() {
            ordered.push(t);
        }
    }

    ordered
}

fn sanitize_note(note: Option<&str>) -> Option<String> {
    let cleaned = note?
        .replace(['\r', '\n'], " ")
        .trim()
        .chars()
        .take(160)
        .collect::<String>();
    if cleaned.is_empty() { None } else { Some(cleaned) }
}

async fn create_native_backup(source: BackupSource, note: Option<&str>) -> laravel::Result<BackupFileEntry> {
    let dir = ensure_backups_dir()?;
    let filename = unique_backup_filename(source);
    let final_path = dir.join(&filename);
    let tmp_path = dir.join(format!(".{filename}.tmp"));
    let clean_note = sanitize_note(note);

    let is_testing = laravel::config().app.env.as_str() == "testing";
    let result: laravel::Result<(usize, u64)> = db::transaction(async |tx| {
        if tx.level() == 1 && !is_testing {
            tx.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
                .statement()
                .await?;
        }

        let raw_tables: Vec<String> = tx
            .query(
                "SELECT tablename FROM pg_catalog.pg_tables \
                 WHERE schemaname = 'public' ORDER BY tablename ASC",
            )
            .select_as::<String>()
            .await?;

        let tables: Vec<String> = raw_tables
            .into_iter()
            .filter(|t| !EXCLUDED_NATIVE_TABLES.contains(&t.as_str()))
            .collect();

        let fk_rows = tx
            .query(
                "SELECT c_child.relname AS child_table, c_parent.relname AS parent_table \
                 FROM pg_catalog.pg_constraint con \
                 JOIN pg_catalog.pg_class c_child ON c_child.oid = con.conrelid \
                 JOIN pg_catalog.pg_namespace n_child ON n_child.oid = c_child.relnamespace \
                 JOIN pg_catalog.pg_class c_parent ON c_parent.oid = con.confrelid \
                 JOIN pg_catalog.pg_namespace n_parent ON n_parent.oid = c_parent.relnamespace \
                 WHERE con.contype = 'f' AND n_child.nspname = 'public' AND n_parent.nspname = 'public'",
            )
            .select()
            .await?;

        let mut fk_edges: Vec<(String, String)> = Vec::with_capacity(fk_rows.len());
        for row in fk_rows {
            let child: String = row.try_get("child_table")?;
            let parent: String = row.try_get("parent_table")?;
            fk_edges.push((child, parent));
        }

        let ordered_tables = topo_sort_tables(&tables, &fk_edges);

        let mut body = String::with_capacity(64 * 1024);
        body.push_str("BEGIN;\n");
        body.push_str("SET CONSTRAINTS ALL DEFERRED;\n");
        body.push_str("SET standard_conforming_strings = on;\n");

        if !ordered_tables.is_empty() {
            let truncate_list: Vec<String> = ordered_tables
                .iter()
                .map(|t| format!("\"public\".{}", quote_ident(t)))
                .collect();
            body.push_str("TRUNCATE TABLE ");
            body.push_str(&truncate_list.join(", "));
            body.push_str(" RESTART IDENTITY CASCADE;\n\n");
        }

        let mut total_rows: u64 = 0;

        for table in &ordered_tables {
            let col_rows = db::query!(
                tx,
                "SELECT a.attname AS col_name, \
                        pg_catalog.format_type(a.atttypid, a.atttypmod) AS col_type, \
                        a.attidentity::text AS col_identity \
                 FROM pg_catalog.pg_attribute a \
                 JOIN pg_catalog.pg_class c ON c.oid = a.attrelid \
                 JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace \
                 WHERE n.nspname = 'public' \
                   AND c.relname = {table} \
                   AND a.attnum > 0 \
                   AND NOT a.attisdropped \
                   AND a.attgenerated = '' \
                 ORDER BY a.attnum ASC"
            )
            .select()
            .await?;

            if col_rows.is_empty() {
                continue;
            }

            let mut col_names: Vec<String> = Vec::with_capacity(col_rows.len());
            let mut col_exprs: Vec<String> = Vec::with_capacity(col_rows.len());
            let mut has_always_identity = false;
            let mut order_col: Option<String> = None;

            for row in col_rows {
                let col_name: String = row.try_get("col_name")?;
                let col_type: String = row.try_get("col_type")?;
                let col_identity: String = row.try_get("col_identity")?;
                if col_identity == "a" {
                    has_always_identity = true;
                }
                if order_col.is_none() && col_name == "id" {
                    order_col = Some(col_name.clone());
                }
                let q_col = quote_ident(&col_name);
                // Safe server-side PostgreSQL literal escaping + exact type cast
                let safe_type = col_type.replace('\'', "''");
                col_exprs.push(format!(
                    "CASE WHEN {q_col} IS NULL THEN 'NULL' ELSE pg_catalog.quote_literal({q_col}::text) || '::{safe_type}' END"
                ));
                col_names.push(q_col);
            }

            let q_table = quote_ident(table);
            let order_clause = match order_col {
                Some(ref col) => format!(" ORDER BY {} ASC", quote_ident(col)),
                None => String::new(),
            };
            let select_sql = format!(
                "SELECT pg_catalog.concat_ws(', ', {}) AS row_vals FROM \"public\".{q_table}{order_clause}",
                col_exprs.join(", ")
            );

            let data_rows = tx.query(AssertSqlSafe(select_sql)).select().await?;
            let row_count = data_rows.len() as u64;
            total_rows += row_count;

            if row_count > 0 {
                let overriding = if has_always_identity {
                    " OVERRIDING SYSTEM VALUE"
                } else {
                    ""
                };
                let cols_joined = col_names.join(", ");
                body.push_str(&format!("-- Table: public.{table} ({row_count} rows)\n"));
                for row in data_rows {
                    let vals: String = row.try_get("row_vals")?;
                    body.push_str(&format!(
                        "INSERT INTO \"public\".{q_table} ({cols_joined}){overriding} VALUES ({vals});\n"
                    ));
                }
                body.push('\n');
            }

            // Reset sequences for identity/serial columns cleanly
            let seq_rows = db::query!(
                tx,
                "SELECT a.attname AS col_name, \
                        pg_catalog.pg_get_serial_sequence('public.' || pg_catalog.quote_ident(c.relname), a.attname) AS seq_name \
                 FROM pg_catalog.pg_attribute a \
                 JOIN pg_catalog.pg_class c ON c.oid = a.attrelid \
                 JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace \
                 WHERE n.nspname = 'public' \
                   AND c.relname = {table} \
                   AND a.attnum > 0 \
                   AND NOT a.attisdropped"
            )
            .select()
            .await?;

            for row in seq_rows {
                let col_name: String = row.try_get("col_name")?;
                let seq_name: Option<String> = row.try_get("seq_name")?;
                if let Some(seq) = seq_name {
                    let q_col = quote_ident(&col_name);
                    let escaped_seq = seq.replace('\'', "''");
                    body.push_str(&format!(
                        "SELECT pg_catalog.setval('{escaped_seq}', COALESCE((SELECT MAX({q_col}) FROM \"public\".{q_table}), 1), (SELECT COUNT(*) > 0 FROM \"public\".{q_table}));\n"
                    ));
                }
            }
        }

        body.push_str("COMMIT;\n");

        let created_iso = laravel::now().timestamp().to_string();
        let file = File::create(&tmp_path)?;
        let mut gz = GzEncoder::new(BufWriter::new(file), Compression::default());
        writeln!(gz, "{NATIVE_FORMAT_HEADER}")?;
        writeln!(gz, "-- SPMB-APP-VERSION: {}", version::APP_VERSION)?;
        writeln!(gz, "-- SPMB-CREATED-AT: {created_iso}")?;
        writeln!(gz, "-- SPMB-SOURCE: {}", source.label())?;
        writeln!(gz, "-- SPMB-TABLES: {}", ordered_tables.len())?;
        writeln!(gz, "-- SPMB-ROWS: {total_rows}")?;
        if let Some(ref note_text) = clean_note {
            writeln!(gz, "-- SPMB-NOTE: {note_text}")?;
        }
        writeln!(gz)?;
        gz.write_all(body.as_bytes())?;
        let mut buf_writer = gz.finish()?;
        buf_writer.flush()?;

        Ok((ordered_tables.len(), total_rows))
    })
    .await;

    match result {
        Ok(_) => {
            fs::rename(&tmp_path, &final_path)?;
        }
        Err(err) => {
            let _ = fs::remove_file(&tmp_path);
            return Err(err);
        }
    }

    let tools = detect_pg_tools().await;
    inspect_backup_file(&final_path, &filename, tools.psql_available)
}

async fn create_pg_dump_backup(source: BackupSource, note: Option<&str>) -> laravel::Result<BackupFileEntry> {
    let (_, server_major) = query_server_version().await;
    let Some((pg_dump_path, _)) = probe_pg_binary("pg_dump", "PG_DUMP_BIN", server_major) else {
        return create_native_backup(source, note).await;
    };
    let Some(params) = parse_database_url() else {
        return create_native_backup(source, note).await;
    };

    let dir = ensure_backups_dir()?;
    let filename = unique_backup_filename(source);
    let final_path = dir.join(&filename);
    let final_path_task = final_path.clone();
    let tmp_path = dir.join(format!(".{filename}.tmp"));
    let clean_note = sanitize_note(note);

    let dump_result = tokio::task::spawn_blocking(move || -> Result<(), String> {
        let mut cmd = Command::new(&pg_dump_path);
        cmd.args([
            "--no-owner",
            "--no-acl",
            "--clean",
            "--if-exists",
            "--format=plain",
            "-h",
            &params.host,
            "-p",
            &params.port.to_string(),
            "-U",
            &params.user,
            &params.database,
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

        if let Some(ref pwd) = params.password {
            cmd.env("PGPASSWORD", pwd);
        }
        if let Some(ref ssl) = params.ssl_mode {
            cmd.env("PGSSLMODE", ssl);
        }

        let mut child = cmd.spawn().map_err(|e| format!("Gagal menjalankan pg_dump: {e}"))?;
        let mut stdout = child
            .stdout
            .take()
            .ok_or_else(|| "Gagal membuka stdout pg_dump.".to_owned())?;

        let file = File::create(&tmp_path).map_err(|e| format!("Gagal membuat berkas backup sementara: {e}"))?;
        let mut gz = GzEncoder::new(BufWriter::new(file), Compression::default());
        let _ = writeln!(gz, "-- SPMB-BACKUP-FORMAT: pg_dump-plain");
        let _ = writeln!(gz, "-- SPMB-APP-VERSION: {}", version::APP_VERSION);
        let _ = writeln!(gz, "-- SPMB-SOURCE: {}", source.label());
        if let Some(ref note_text) = clean_note {
            let _ = writeln!(gz, "-- SPMB-NOTE: {note_text}");
        }

        std::io::copy(&mut stdout, &mut gz).map_err(|e| format!("Gagal menulis aliran gzip pg_dump: {e}"))?;
        let mut writer = gz
            .finish()
            .map_err(|e| format!("Gagal menyelesaikan kompresi gzip: {e}"))?;
        writer.flush().map_err(|e| format!("Gagal flush berkas backup: {e}"))?;

        let output = child
            .wait_with_output()
            .map_err(|e| format!("Gagal menunggu pg_dump: {e}"))?;
        if !output.status.success() {
            let _ = fs::remove_file(&tmp_path);
            let err_msg = String::from_utf8_lossy(&output.stderr).trim().to_owned();
            return Err(format!("pg_dump gagal: {err_msg}"));
        }

        fs::rename(&tmp_path, &final_path_task).map_err(|e| format!("Gagal menyimpan berkas backup final: {e}"))?;
        Ok(())
    })
    .await
    .map_err(|e| laravel::Error::msg(format!("Worker pg_dump terhenti: {e}")))?;

    if let Err(msg) = dump_result {
        return Err(laravel::Error::msg(msg));
    }

    let tools = detect_pg_tools().await;
    inspect_backup_file(&final_path, &filename, tools.psql_available)
}

pub async fn create_backup(
    source: BackupSource,
    engine: BackupEngine,
    note: Option<&str>,
) -> laravel::Result<BackupFileEntry> {
    match engine {
        BackupEngine::Native => create_native_backup(source, note).await,
        BackupEngine::PgDump => create_pg_dump_backup(source, note).await,
    }
}

fn read_header_lines(path: &Path) -> Vec<String> {
    let Ok(file) = File::open(path) else {
        return Vec::new();
    };
    let mut buf = vec![0u8; 2048];
    let n = if path.extension().and_then(|e| e.to_str()) == Some("gz") {
        let mut dec = GzDecoder::new(BufReader::new(file));
        dec.read(&mut buf).unwrap_or(0)
    } else {
        let mut reader = BufReader::new(file);
        reader.read(&mut buf).unwrap_or(0)
    };
    buf.truncate(n);
    String::from_utf8_lossy(&buf)
        .lines()
        .take(15)
        .map(ToOwned::to_owned)
        .collect()
}

fn infer_source_from_filename(filename: &str) -> &'static str {
    let lower = filename.to_ascii_lowercase();
    if lower.starts_with("spmb-auto-") {
        "auto"
    } else if lower.starts_with("spmb-preupdate-") {
        "preupdate"
    } else if lower.starts_with("spmb-prerestore-") {
        "prerestore"
    } else if lower.starts_with("spmb-manual-") {
        "manual"
    } else if lower.starts_with("spmb-cli-") {
        "cli"
    } else if lower.starts_with("spmb-upload-") {
        "upload"
    } else {
        "external"
    }
}

fn inspect_backup_file(path: &Path, filename: &str, psql_available: bool) -> laravel::Result<BackupFileEntry> {
    let meta = fs::metadata(path)?;
    let size_bytes = meta.len();
    let modified_epoch = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);

    let headers = read_header_lines(path);
    let mut format = "pg_dump".to_owned();
    let mut source = infer_source_from_filename(filename).to_owned();
    let mut app_version = None;
    let mut tables_count = None;
    let mut rows_count = None;
    let mut note = None;

    let is_uploaded_archive = source == "upload";

    for line in &headers {
        if let Some(v) = line.strip_prefix("-- SPMB-BACKUP-FORMAT:") {
            let trimmed = v.trim();
            if trimmed == "native-sql-v1" {
                format = "native-sql-v1".to_owned();
            }
        } else if let Some(v) = line.strip_prefix("-- SPMB-APP-VERSION:") {
            app_version = Some(v.trim().to_owned());
        } else if let Some(v) = line.strip_prefix("-- SPMB-SOURCE:") {
            let trimmed = v.trim();
            if !trimmed.is_empty() && !is_uploaded_archive {
                source = trimmed.to_owned();
            }
        } else if let Some(v) = line.strip_prefix("-- SPMB-TABLES:") {
            tables_count = v.trim().parse::<usize>().ok();
        } else if let Some(v) = line.strip_prefix("-- SPMB-ROWS:") {
            rows_count = v.trim().parse::<u64>().ok();
        } else if let Some(v) = line.strip_prefix("-- SPMB-NOTE:") {
            let trimmed = v.trim();
            if !trimmed.is_empty() {
                note = Some(trimmed.to_owned());
            }
        }
    }

    let can_web_restore = format == "native-sql-v1" || psql_available;
    let terminal_restore_cmd = if filename.ends_with(".sql.gz") {
        format!(
            "gunzip -c \"$SPMB_BACKUPS_DIR/{filename}\" | docker compose exec -T postgres sh -c 'psql -U \"$POSTGRES_USER\" -d \"$POSTGRES_DB\" -v ON_ERROR_STOP=1'"
        )
    } else {
        format!(
            "cat \"$SPMB_BACKUPS_DIR/{filename}\" | docker compose exec -T postgres sh -c 'psql -U \"$POSTGRES_USER\" -d \"$POSTGRES_DB\" -v ON_ERROR_STOP=1'"
        )
    };

    Ok(BackupFileEntry {
        filename: filename.to_owned(),
        size_bytes,
        modified_epoch,
        source,
        format,
        app_version,
        tables_count,
        rows_count,
        note,
        can_web_restore,
        terminal_restore_cmd,
    })
}

pub async fn list_backups() -> laravel::Result<Vec<BackupFileEntry>> {
    let dir = ensure_backups_dir()?;
    let tools = detect_pg_tools().await;
    let mut entries = Vec::new();

    for entry in fs::read_dir(&dir)? {
        let Ok(entry) = entry else { continue };
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if validate_backup_filename(name).is_none() {
            continue;
        }
        if let Ok(item) = inspect_backup_file(&path, name, tools.psql_available) {
            entries.push(item);
        }
    }

    entries.sort_by(|a, b| {
        b.modified_epoch
            .cmp(&a.modified_epoch)
            .then_with(|| b.filename.cmp(&a.filename))
    });
    Ok(entries)
}

fn read_backup_sql_capped(path: &Path) -> laravel::Result<String> {
    let file = File::open(path)?;
    let mut out = Vec::new();
    let max_plus_one = (MAX_WEB_RESTORE_DECOMPRESSED_BYTES + 1) as u64;

    if path.extension().and_then(|e| e.to_str()) == Some("gz") {
        let dec = GzDecoder::new(BufReader::new(file));
        dec.take(max_plus_one).read_to_end(&mut out)?;
    } else {
        BufReader::new(file).take(max_plus_one).read_to_end(&mut out)?;
    }

    if out.len() > MAX_WEB_RESTORE_DECOMPRESSED_BYTES {
        return Err(laravel::Error::msg(
            "Ukuran berkas SQL melebihi batas restore web (100 MB). Gunakan perintah restore melalui terminal server.",
        ));
    }
    String::from_utf8(out).map_err(|_| laravel::Error::msg("Berkas backup bukan teks SQL UTF-8 yang valid."))
}

fn extract_native_restore_body(sql: &str) -> Result<(String, usize), &'static str> {
    let mut has_native_header = false;
    let mut tables_count = 0usize;
    let mut seen_begin = false;
    let mut seen_commit = false;
    let mut lines = Vec::new();

    for line in sql.lines() {
        let trimmed = line.trim();
        if trimmed == NATIVE_FORMAT_HEADER {
            has_native_header = true;
            continue;
        }
        if let Some(v) = trimmed.strip_prefix("-- SPMB-TABLES:") {
            tables_count = v.trim().parse::<usize>().unwrap_or(0);
            continue;
        }
        if trimmed.starts_with("-- SPMB-") {
            continue;
        }
        if !seen_begin && trimmed.eq_ignore_ascii_case("BEGIN;") {
            seen_begin = true;
            continue;
        }
        if trimmed.eq_ignore_ascii_case("COMMIT;") {
            seen_commit = true;
            continue;
        }
        lines.push(line);
    }

    if !has_native_header || !seen_begin || !seen_commit {
        return Err("Struktur berkas backup tidak lengkap atau rusak.");
    }

    let body = lines.join("\n");
    if !body.contains("TRUNCATE TABLE ") {
        return Err("Berkas backup tidak memuat perintah pemulihan tabel yang valid.");
    }
    Ok((body, tables_count))
}

fn looks_like_pg_sql_dump(sql: &str) -> bool {
    let trimmed_start = sql.trim_start();
    if trimmed_start.is_empty() {
        return false;
    }
    let head_lower = trimmed_start.chars().take(512).collect::<String>().to_ascii_lowercase();
    if head_lower.starts_with("<!doctype")
        || head_lower.starts_with("<html")
        || head_lower.starts_with("<script")
        || head_lower.starts_with("<?php")
        || head_lower.starts_with("<?xml")
    {
        return false;
    }
    sql.contains("PostgreSQL database dump")
        || sql.contains("SET statement_timeout")
        || sql.contains("CREATE TABLE")
        || sql.contains("INSERT INTO ")
        || sql.contains("TRUNCATE TABLE ")
        || sql.contains("COPY ")
}

fn rewrite_native_header_note(sql: &str, note: &str) -> String {
    let mut out = String::with_capacity(sql.len() + note.len() + 32);
    let mut replaced = false;
    let mut inserted_after_header = false;

    for line in sql.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("-- SPMB-NOTE:") {
            if !replaced {
                out.push_str("-- SPMB-NOTE: ");
                out.push_str(note);
                out.push('\n');
                replaced = true;
            }
            continue;
        }
        if !replaced && !inserted_after_header && !trimmed.starts_with("-- SPMB-") {
            out.push_str("-- SPMB-NOTE: ");
            out.push_str(note);
            out.push('\n');
            inserted_after_header = true;
        }
        out.push_str(line);
        out.push('\n');
    }

    out
}

pub async fn import_uploaded_backup(
    temp_path: &Path,
    client_filename: Option<&str>,
    note: Option<&str>,
) -> laravel::Result<BackupFileEntry> {
    let client_lower = client_filename.unwrap_or_default().trim().to_ascii_lowercase();
    if !client_lower.is_empty() && !(client_lower.ends_with(".sql.gz") || client_lower.ends_with(".sql")) {
        return Err(laravel::Error::msg(
            "Format berkas tidak didukung. Unggah berkas backup berekstensi .sql.gz atau .sql.",
        ));
    }

    let dir = ensure_backups_dir()?;
    let filename = unique_backup_filename(BackupSource::Upload);
    let final_path = dir.join(&filename);
    let tmp_path = dir.join(format!(".{filename}.tmp"));
    let src_path = temp_path.to_path_buf();
    let expect_gzip_ext = client_lower.ends_with(".sql.gz");
    let clean_note = sanitize_note(note);

    let import_res = tokio::task::spawn_blocking(move || -> Result<(), String> {
        let file = File::open(&src_path).map_err(|e| format!("Gagal membaca berkas unggahan: {e}"))?;
        let mut raw_bytes = Vec::new();
        let max_upload_plus_one = (MAX_UPLOAD_COMPRESSED_BYTES + 1) as u64;
        BufReader::new(file)
            .take(max_upload_plus_one)
            .read_to_end(&mut raw_bytes)
            .map_err(|e| format!("Gagal membaca isi berkas unggahan: {e}"))?;

        if raw_bytes.is_empty() {
            return Err("Berkas backup kosong.".to_owned());
        }
        if raw_bytes.len() > MAX_UPLOAD_COMPRESSED_BYTES {
            return Err("Ukuran berkas unggahan melebihi batas maksimal 50 MB.".to_owned());
        }

        let is_gzip = raw_bytes.len() >= 2 && raw_bytes[0] == 0x1F && raw_bytes[1] == 0x8B;
        if expect_gzip_ext && !is_gzip {
            return Err("Berkas berekstensi .sql.gz tidak memiliki format kompresi gzip yang valid.".to_owned());
        }

        let sql_bytes = if is_gzip {
            let mut decoded = Vec::new();
            let max_sql_plus_one = (MAX_WEB_RESTORE_DECOMPRESSED_BYTES + 1) as u64;
            let mut dec = GzDecoder::new(&raw_bytes[..]).take(max_sql_plus_one);
            dec.read_to_end(&mut decoded)
                .map_err(|_| "Berkas .sql.gz rusak atau bukan arsip gzip yang valid.".to_owned())?;
            if decoded.len() > MAX_WEB_RESTORE_DECOMPRESSED_BYTES {
                return Err("Ukuran isi SQL setelah dekompresi melebihi batas 100 MB.".to_owned());
            }
            decoded
        } else {
            if raw_bytes.contains(&0u8) {
                return Err("Berkas bukan teks SQL yang valid (terdeteksi data biner).".to_owned());
            }
            raw_bytes.clone()
        };

        let sql =
            String::from_utf8(sql_bytes).map_err(|_| "Berkas backup bukan teks SQL UTF-8 yang valid.".to_owned())?;

        let is_native = sql.lines().take(10).any(|l| l.trim() == NATIVE_FORMAT_HEADER);
        if is_native {
            extract_native_restore_body(&sql)
                .map_err(|msg| format!("Berkas backup standar aplikasi tidak valid: {msg}"))?;
        } else if !looks_like_pg_sql_dump(&sql) {
            return Err("Isi berkas bukan salinan SQL database PostgreSQL yang valid.".to_owned());
        }

        let out_file = File::create(&tmp_path).map_err(|e| format!("Gagal menyiapkan arsip tujuan: {e}"))?;
        if is_gzip && !(is_native && clean_note.is_some()) {
            let mut writer = BufWriter::new(out_file);
            writer
                .write_all(&raw_bytes)
                .map_err(|e| format!("Gagal menulis arsip unggahan: {e}"))?;
            writer
                .flush()
                .map_err(|e| format!("Gagal menyelesaikan penulisan arsip: {e}"))?;
        } else {
            let final_sql = if is_native {
                if let Some(ref note_text) = clean_note {
                    rewrite_native_header_note(&sql, note_text)
                } else {
                    sql
                }
            } else {
                sql
            };
            let mut gz = GzEncoder::new(BufWriter::new(out_file), Compression::default());
            gz.write_all(final_sql.as_bytes())
                .map_err(|e| format!("Gagal mengompresi arsip SQL: {e}"))?;
            let mut writer = gz
                .finish()
                .map_err(|e| format!("Gagal menyelesaikan kompresi arsip: {e}"))?;
            writer
                .flush()
                .map_err(|e| format!("Gagal menyelesaikan penulisan arsip: {e}"))?;
        }

        fs::rename(&tmp_path, &final_path).map_err(|e| format!("Gagal menyimpan berkas arsip: {e}"))?;
        Ok(())
    })
    .await
    .map_err(|e| laravel::Error::msg(format!("Worker impor backup terhenti: {e}")))?;

    if let Err(msg) = import_res {
        let _ = fs::remove_file(dir.join(format!(".{filename}.tmp")));
        return Err(laravel::Error::msg(msg));
    }

    let tools = detect_pg_tools().await;
    inspect_backup_file(&dir.join(&filename), &filename, tools.psql_available)
}

pub async fn restore_backup(raw_filename: &str) -> laravel::Result<RestoreOutcome> {
    let Some((filename, path)) = resolve_existing_backup_path(raw_filename)? else {
        return Err(laravel::Error::msg("Berkas backup tidak ditemukan atau tidak valid."));
    };

    let sql = read_backup_sql_capped(&path)?;
    let is_native = sql.lines().take(10).any(|l| l.trim() == NATIVE_FORMAT_HEADER);

    if is_native {
        let (inner_sql, tables_count) = extract_native_restore_body(&sql).map_err(|msg| laravel::Error::msg(msg))?;

        // Always create an automatic emergency safety backup before modifying live data
        let pre_backup = create_native_backup(
            BackupSource::PreRestore,
            Some(&format!("Backup darurat otomatis sebelum restore {filename}")),
        )
        .await?;

        db::transaction(async |tx| {
            tx.query(AssertSqlSafe(inner_sql.clone())).unprepared().await?;
            Ok(())
        })
        .await?;

        return Ok(RestoreOutcome {
            restored_file: filename,
            pre_restore_backup_file: pre_backup.filename,
            engine_used: "native".to_owned(),
            tables_restored: tables_count,
        });
    }

    // pg_dump plain SQL restore requires matching `psql` binary
    let (_, server_major) = query_server_version().await;
    let Some((psql_path, _)) = probe_pg_binary("psql", "PSQL_BIN", server_major) else {
        return Err(laravel::Error::msg(
            "Berkas ini dibuat dengan pg_dump penuh dan biner psql tidak terpasang di container aplikasi. Gunakan perintah restore melalui terminal host yang ditampilkan pada detail berkas.",
        ));
    };
    let Some(params) = parse_database_url() else {
        return Err(laravel::Error::msg("Konfigurasi DATABASE_URL tidak valid untuk psql."));
    };

    let pre_backup = create_native_backup(
        BackupSource::PreRestore,
        Some(&format!("Backup darurat otomatis sebelum restore {filename}")),
    )
    .await?;

    let psql_result = tokio::task::spawn_blocking(move || -> Result<(), String> {
        let mut cmd = Command::new(&psql_path);
        cmd.args([
            "-v",
            "ON_ERROR_STOP=1",
            "--single-transaction",
            "-h",
            &params.host,
            "-p",
            &params.port.to_string(),
            "-U",
            &params.user,
            "-d",
            &params.database,
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

        if let Some(ref pwd) = params.password {
            cmd.env("PGPASSWORD", pwd);
        }
        if let Some(ref ssl) = params.ssl_mode {
            cmd.env("PGSSLMODE", ssl);
        }

        let mut child = cmd.spawn().map_err(|e| format!("Gagal menjalankan psql: {e}"))?;
        if let Some(mut stdin) = child.stdin.take() {
            stdin
                .write_all(sql.as_bytes())
                .map_err(|e| format!("Gagal mengirim SQL ke psql: {e}"))?;
        }
        let output = child
            .wait_with_output()
            .map_err(|e| format!("Gagal menunggu proses psql: {e}"))?;
        if !output.status.success() {
            let err_msg = String::from_utf8_lossy(&output.stderr).trim().to_owned();
            return Err(format!("Restore via psql gagal (otomatis rollback): {err_msg}"));
        }
        Ok(())
    })
    .await
    .map_err(|e| laravel::Error::msg(format!("Worker psql terhenti: {e}")))?;

    if let Err(msg) = psql_result {
        return Err(laravel::Error::msg(msg));
    }

    Ok(RestoreOutcome {
        restored_file: filename,
        pre_restore_backup_file: pre_backup.filename,
        engine_used: "psql".to_owned(),
        tables_restored: 0,
    })
}

pub fn delete_backup(raw_filename: &str) -> laravel::Result<Option<String>> {
    let Some((filename, path)) = resolve_existing_backup_path(raw_filename)? else {
        return Ok(None);
    };
    fs::remove_file(path)?;
    Ok(Some(filename))
}

pub fn prune_backups_by_prefix(prefix: &str, keep: usize) -> laravel::Result<usize> {
    let dir = ensure_backups_dir()?;
    let mut matches: Vec<(i64, String, PathBuf)> = Vec::new();
    for entry in fs::read_dir(&dir)? {
        let Ok(entry) = entry else { continue };
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !name.starts_with(prefix) || validate_backup_filename(name).is_none() {
            continue;
        }
        let mtime = fs::metadata(&path)
            .ok()
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);
        matches.push((mtime, name.to_owned(), path));
    }

    matches.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| b.1.cmp(&a.1)));
    let mut removed = 0usize;
    for (_, _, path) in matches.into_iter().skip(keep) {
        if fs::remove_file(path).is_ok() {
            removed += 1;
        }
    }
    Ok(removed)
}

pub async fn run_scheduled_auto_backup_if_due(force: bool) -> laravel::Result<Option<BackupFileEntry>> {
    let mut school = SchoolSetting::current().await?;
    let mut cfg: DatabaseBackupConfig = school.effective_backup_config();
    if !force && !cfg.auto_backup_enabled {
        return Ok(None);
    }

    let ts = laravel::now().timestamp();
    let now_zdt = ts
        .in_tz(&school.timezone)
        .or_else(|_| ts.in_tz("Asia/Jakarta"))
        .unwrap_or_else(|_| ts.in_tz("UTC").expect("UTC timezone always available"));
    let today_prefix = format!("{:04}-{:02}-{:02}", now_zdt.year(), now_zdt.month(), now_zdt.day());

    if !force {
        if (now_zdt.hour() as u8) < cfg.schedule_hour {
            return Ok(None);
        }
        if cfg
            .last_auto_backup_at
            .as_deref()
            .is_some_and(|prev| prev.starts_with(&today_prefix))
        {
            return Ok(None);
        }
    }

    let engine = BackupEngine::from_str_or_native(Some(&cfg.preferred_engine));
    let created = create_backup(BackupSource::Auto, engine, Some("Backup terjadwal otomatis")).await?;
    let _ = prune_backups_by_prefix("spmb-auto-", cfg.retention_count as usize);

    cfg.last_auto_backup_at = Some(format!(
        "{today_prefix}T{:02}:{:02}:{:02}",
        now_zdt.hour(),
        now_zdt.minute(),
        now_zdt.second()
    ));
    cfg.last_auto_backup_file = Some(created.filename.clone());

    update!(school {
        backup_config_json: Some(cfg),
    })
    .await?;

    Ok(Some(created))
}
