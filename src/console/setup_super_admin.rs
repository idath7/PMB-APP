use laravel::console::{Console, command};

use crate::actions::initial_setup::{self, InitialSetupError, InitialSetupPayload};

/// Buat akun Super Admin pertama kali pada instalasi bersih (tanpa data dummy).
#[command("admin:setup")]
pub async fn setup_super_admin(
    /// Nama sekolah / lembaga.
    #[arg(long)]
    school_name: Option<String>,
    /// Nama aplikasi (default: Portal SPMB).
    #[arg(long)]
    app_name: Option<String>,
    /// Jenjang (SD, MI, SMP, MTs, SMA, MA, SMK, Pesantren, PKBM, Umum).
    #[arg(long)]
    school_level: Option<String>,
    /// Nama lengkap Super Admin.
    #[arg(long)]
    name: Option<String>,
    /// Email login Super Admin.
    #[arg(long)]
    email: Option<String>,
    /// Nomor WhatsApp Super Admin (opsional, format 08...).
    #[arg(long)]
    phone: Option<String>,
    /// Kata sandi Super Admin (minimal 8 karakter, bukan sandi umum).
    #[arg(long)]
    password: Option<String>,
    console: &mut Console,
) -> laravel::Result<u8> {
    if initial_setup::has_super_admin().await? {
        console.warn("Akun Super Admin sudah tersedia. Pengaturan awal hanya dijalankan satu kali.");
        return Ok(1);
    }

    let school_name = match school_name {
        Some(v) if !v.trim().is_empty() => v,
        _ => console.ask("Nama Sekolah / Lembaga").required(true).await?,
    };

    let school_level = match school_level {
        Some(v) if !v.trim().is_empty() => v,
        _ => {
            console
                .ask("Jenjang (Umum/SD/MI/SMP/MTs/SMA/MA/SMK/Pesantren/PKBM)")
                .default("Umum")
                .await?
        }
    };

    let name = match name {
        Some(v) if !v.trim().is_empty() => v,
        _ => {
            console
                .ask("Nama Lengkap Super Admin")
                .default("Super Admin")
                .required(true)
                .await?
        }
    };

    let email = match email {
        Some(v) if !v.trim().is_empty() => v,
        _ => {
            console
                .ask("Email Login Super Admin")
                .required(true)
                .validate(|v: &String| {
                    if v.trim().contains('@') && v.trim().contains('.') {
                        Ok(())
                    } else {
                        Err("Masukkan alamat email yang valid.")
                    }
                })
                .await?
        }
    };

    let phone = match phone {
        Some(v) => Some(v),
        None => {
            let input = console
                .ask("Nomor WhatsApp Super Admin (opsional, tekan Enter untuk lewati)")
                .default("")
                .await?;
            let trimmed = input.trim().to_owned();
            if trimmed.is_empty() { None } else { Some(trimmed) }
        }
    };

    let password = match password {
        Some(v) if !v.is_empty() => v,
        _ => {
            let first = console
                .password("Kata Sandi Super Admin (minimal 8 karakter)")
                .required(true)
                .validate(|v: &String| {
                    if initial_setup::is_weak_initial_password(v) {
                        Err("Gunakan kata sandi minimal 8 karakter dan bukan kata sandi umum.")
                    } else {
                        Ok(())
                    }
                })
                .await?;
            let confirm = console.password("Ulangi Kata Sandi Super Admin").required(true).await?;
            if first != confirm {
                console.error("Konfirmasi kata sandi tidak cocok.");
                return Ok(1);
            }
            first
        }
    };

    match initial_setup::complete_initial_setup(InitialSetupPayload {
        school_name,
        app_name,
        school_level,
        name,
        email,
        phone,
        password,
        ip_address: None,
    })
    .await
    {
        Ok(user) => {
            console.success(format!(
                "Akun Super Admin '{}' ({}) berhasil dibuat pada database bersih.",
                user.name, user.email
            ));
            console.info("Silakan masuk melalui /panitia/auth.");
            Ok(0)
        }
        Err(InitialSetupError::AlreadyCompleted) => {
            console.warn("Pengaturan awal sudah diselesaikan sebelumnya.");
            Ok(1)
        }
        Err(InitialSetupError::Validation { field, message }) => {
            console.error(format!("Validasi gagal ({field}): {message}"));
            Ok(1)
        }
        Err(InitialSetupError::Internal(err)) => Err(err),
    }
}
