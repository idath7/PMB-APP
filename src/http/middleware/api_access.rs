use std::net::IpAddr;

use laravel::http::{Json, Next, Request, Response, StatusCode, middleware};
use serde_json::json;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CidrRule {
    V4 { network: u32, mask: u32 },
    V6 { network: u128, mask: u128 },
}

fn normalize_ip(ip: IpAddr) -> IpAddr {
    match ip {
        IpAddr::V6(v6) => v6.to_ipv4_mapped().map_or(IpAddr::V6(v6), IpAddr::V4),
        v4 => v4,
    }
}

pub fn parse_cidr(raw: &str) -> Option<CidrRule> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }

    let (ip_str, prefix_opt) = match trimmed.split_once('/') {
        Some((ip, p)) => (ip.trim(), Some(p.trim())),
        None => (trimmed, None),
    };
    let ip = normalize_ip(ip_str.parse::<IpAddr>().ok()?);

    match ip {
        IpAddr::V4(v4) => {
            let prefix = match prefix_opt {
                Some(p) => p.parse::<u8>().ok()?,
                None => 32,
            };
            if prefix > 32 {
                return None;
            }
            let mask = if prefix == 0 { 0 } else { !0u32 << (32 - prefix) };
            Some(CidrRule::V4 {
                network: u32::from(v4) & mask,
                mask,
            })
        }
        IpAddr::V6(v6) => {
            let prefix = match prefix_opt {
                Some(p) => p.parse::<u8>().ok()?,
                None => 128,
            };
            if prefix > 128 {
                return None;
            }
            let mask = if prefix == 0 { 0 } else { !0u128 << (128 - prefix) };
            Some(CidrRule::V6 {
                network: u128::from(v6) & mask,
                mask,
            })
        }
    }
}

impl CidrRule {
    pub fn matches(self, ip: IpAddr) -> bool {
        match (self, normalize_ip(ip)) {
            (CidrRule::V4 { network, mask }, IpAddr::V4(v4)) => (u32::from(v4) & mask) == network,
            (CidrRule::V6 { network, mask }, IpAddr::V6(v6)) => (u128::from(v6) & mask) == network,
            _ => false,
        }
    }
}

/// Evaluates whether a client IP satisfies `API_ALLOWED_CIDRS`.
/// Blank config leaves IP filtering off; any non-blank config fails closed on malformed rules.
pub fn is_ip_allowed(ip: IpAddr, raw_cidrs: &str) -> bool {
    let trimmed = raw_cidrs.trim();
    if trimmed.is_empty() {
        return true;
    }

    trimmed.split(',').filter_map(parse_cidr).any(|rule| rule.matches(ip))
}

/// Validates a single CORS origin strictly (`http(s)://host[:port]` only; no wildcard, path, or query).
pub fn sanitize_allowed_origin(raw: &str) -> Option<String> {
    let trimmed = raw.trim().trim_end_matches('/');
    if trimmed.is_empty() || trimmed == "*" || trimmed.len() > 200 || trimmed.chars().any(char::is_control) {
        return None;
    }

    let (scheme, rest) = if let Some(r) = trimmed.strip_prefix("https://") {
        ("https://", r)
    } else if let Some(r) = trimmed.strip_prefix("http://") {
        ("http://", r)
    } else {
        return None;
    };

    if rest.is_empty()
        || rest.contains(['/', '?', '#', '@', '\\', ' ', '*'])
        || !rest
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | ':' | '[' | ']'))
    {
        return None;
    }

    Some(format!("{scheme}{}", rest.to_ascii_lowercase()))
}

pub fn parse_allowed_origins(raw: &str) -> Vec<String> {
    let mut out = Vec::new();
    for entry in raw.split(',') {
        if let Some(clean) = sanitize_allowed_origin(entry)
            && !out.contains(&clean)
        {
            out.push(clean);
        }
    }
    out
}

pub fn is_origin_allowed(origin_header: &str, request_origin: Option<&str>, raw_allowed: &str) -> bool {
    let Some(clean_origin) = sanitize_allowed_origin(origin_header) else {
        return false;
    };
    if let Some(same_origin) = request_origin.and_then(sanitize_allowed_origin)
        && clean_origin == same_origin
    {
        return true;
    }
    parse_allowed_origins(raw_allowed)
        .iter()
        .any(|allowed| allowed == &clean_origin)
}

fn current_request_origin(request: &Request) -> Option<String> {
    let host = request.header("host")?.trim();
    if host.is_empty() {
        return None;
    }
    let scheme = if request.full_url().starts_with("https://") {
        "https://"
    } else {
        "http://"
    };
    sanitize_allowed_origin(&format!("{scheme}{host}"))
}

fn forbidden_json(message: &'static str) -> Response {
    Response::new(Json(json!({ "message": message }))).with_status(StatusCode::FORBIDDEN)
}

/// Enforces hybrid API access control (network IP/CIDR allowlist + strict CORS origin allowlist).
#[middleware]
pub async fn restrict_api_access(request: Request, next: Next) -> Response {
    let raw_cidrs = std::env::var("API_ALLOWED_CIDRS").unwrap_or_default();
    if !is_ip_allowed(request.ip(), &raw_cidrs) {
        return forbidden_json("Akses API ditolak dari jaringan atau alamat IP ini.");
    }

    if let Some(origin) = request.header("origin") {
        let raw_origins = std::env::var("API_CORS_ALLOWED_ORIGINS").unwrap_or_default();
        let same_origin = current_request_origin(&request);
        if !is_origin_allowed(origin, same_origin.as_deref(), &raw_origins) {
            return forbidden_json("Akses API lintas domain tidak diizinkan.");
        }
    }

    next.run(request).await
}
