use laravel::model::{create, model, update};
use laravel::str as lstr;
use laravel::time::Timestamp;

use crate::actions::documents;

pub const OTP_PURPOSE_WA_LOGIN: &str = "wa_login";
pub const OTP_PURPOSE_ADMIN_WA_LOGIN: &str = "admin_wa_login";
pub const OTP_PURPOSE_PASSWORD_RESET: &str = "password_reset";
pub const OTP_PURPOSE_ADMIN_PASSWORD_RESET: &str = "admin_password_reset";
pub const OTP_TTL_MINUTES: i64 = 5;
pub const OTP_COOLDOWN_SECONDS: i64 = 60;
pub const OTP_MAX_ATTEMPTS: i16 = 5;

#[model(table = "auth_otps")]
pub struct AuthOtp {
    pub id: u64,
    pub user_id: u64,
    pub purpose: String,
    pub phone: String,
    #[serde(skip)]
    pub code_hash: String,
    #[default]
    pub attempts: i16,
    pub expires_at: Timestamp,
    pub consumed_at: Option<Timestamp>,
    pub ip_address: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl AuthOtp {
    pub fn hash_code(user_id: u64, purpose: &str, code: &str) -> String {
        let secret = std::env::var("APP_KEY").unwrap_or_else(|_| "spmb-offline-secret".to_owned());
        let msg = format!("otp:{user_id}:{purpose}:{}", code.trim());
        documents::hmac_sha256_hex(secret.as_bytes(), msg.as_bytes())
    }

    pub fn verify_code_hash(&self, code: &str) -> bool {
        let expected = Self::hash_code(self.user_id, &self.purpose, code);
        if expected.len() != self.code_hash.len() {
            return false;
        }
        expected
            .bytes()
            .zip(self.code_hash.bytes())
            .fold(0u8, |acc, (a, b)| acc | (a ^ b))
            == 0
    }

    /// Generates a cryptographically unpredictable 6-digit numeric OTP derived from random UUID bytes.
    pub fn generate_six_digit_code() -> String {
        let raw = format!("{}{}", lstr::uuid(), lstr::ulid());
        let digest = documents::hmac_sha256_hex(b"spmb-otp-entropy", raw.as_bytes());
        let prefix = &digest[..8];
        let num = u32::from_str_radix(prefix, 16).unwrap_or(123_456) % 1_000_000;
        format!("{num:06}")
    }

    pub async fn cooldown_remaining_secs(phone: &str, purpose: &str) -> laravel::Result<i64> {
        let Some(latest) = Self::query()
            .filter(Self::phone.eq(phone) & Self::purpose.eq(purpose))
            .order_by(Self::id.desc())
            .first()
            .await?
        else {
            return Ok(0);
        };

        let elapsed = laravel::now()
            .timestamp()
            .as_second()
            .saturating_sub(latest.created_at.as_second());
        if elapsed < OTP_COOLDOWN_SECONDS {
            Ok(OTP_COOLDOWN_SECONDS - elapsed)
        } else {
            Ok(0)
        }
    }

    pub async fn issue(
        user_id: u64,
        purpose: &str,
        phone: &str,
        ip_address: Option<String>,
    ) -> laravel::Result<(Self, String)> {
        let now = laravel::now().timestamp();
        // Invalidate any previously unconsumed OTPs for the same user & purpose
        let previous = Self::query()
            .filter(Self::user_id.eq(user_id) & Self::purpose.eq(purpose) & Self::consumed_at.is_null())
            .get()
            .await?;
        for mut old in previous {
            let _ = update!(old { consumed_at: Some(now) }).await;
        }

        let plain_code = Self::generate_six_digit_code();
        let code_hash = Self::hash_code(user_id, purpose, &plain_code);
        let expires_at = Timestamp::from_second(now.as_second().saturating_add(OTP_TTL_MINUTES * 60))?;

        let record = create!(AuthOtp {
            user_id,
            purpose: purpose.to_owned(),
            phone: phone.to_owned(),
            code_hash,
            attempts: 0,
            expires_at,
            ip_address,
        })
        .await?;

        Ok((record, plain_code))
    }

    pub async fn verify_and_consume(
        user_id: u64,
        purpose: &str,
        submitted_code: &str,
    ) -> laravel::Result<Result<(), &'static str>> {
        let Some(mut latest) = Self::query()
            .filter(Self::user_id.eq(user_id) & Self::purpose.eq(purpose) & Self::consumed_at.is_null())
            .order_by(Self::id.desc())
            .first()
            .await?
        else {
            return Ok(Err(
                "Kode OTP belum diminta atau sudah terpakai. Silakan minta kode baru.",
            ));
        };

        Self::check_and_consume_record(&mut latest, submitted_code).await
    }

    pub async fn verify_and_consume_for_phone(
        phone: &str,
        purpose: &str,
        submitted_code: &str,
    ) -> laravel::Result<Result<(), &'static str>> {
        let Some(mut latest) = Self::query()
            .filter(Self::phone.eq(phone) & Self::purpose.eq(purpose) & Self::consumed_at.is_null())
            .order_by(Self::id.desc())
            .first()
            .await?
        else {
            return Ok(Err(
                "Kode OTP belum diminta atau sudah terpakai. Silakan minta kode baru.",
            ));
        };

        Self::check_and_consume_record(&mut latest, submitted_code).await
    }

    async fn check_and_consume_record(
        latest: &mut Self,
        submitted_code: &str,
    ) -> laravel::Result<Result<(), &'static str>> {
        let now = laravel::now().timestamp();
        if latest.expires_at.as_second() <= now.as_second() {
            let _ = update!(*latest { consumed_at: Some(now) }).await;
            return Ok(Err("Kode OTP sudah kedaluwarsa. Silakan minta kode baru."));
        }

        if latest.attempts >= OTP_MAX_ATTEMPTS {
            let _ = update!(*latest { consumed_at: Some(now) }).await;
            return Ok(Err(
                "Batas percobaan kode OTP telah habis. Silakan minta kode OTP baru.",
            ));
        }

        if !latest.verify_code_hash(submitted_code) {
            let next_attempts = latest.attempts.saturating_add(1);
            let consumed = if next_attempts >= OTP_MAX_ATTEMPTS {
                Some(now)
            } else {
                None
            };
            let _ = update!(*latest {
                attempts: next_attempts,
                consumed_at: consumed,
            })
            .await;
            return Ok(Err("Kode OTP tidak sesuai. Periksa kembali pesan WhatsApp Anda."));
        }

        update!(*latest { consumed_at: Some(now) }).await?;

        Ok(Ok(()))
    }

    /// Invalidates all unconsumed OTPs sent to a phone for a given purpose (used when resetting via shared phone).
    pub async fn invalidate_for_phone(phone: &str, purpose: &str) -> laravel::Result<()> {
        let now = laravel::now().timestamp();
        let previous = Self::query()
            .filter(Self::phone.eq(phone) & Self::purpose.eq(purpose) & Self::consumed_at.is_null())
            .get()
            .await?;
        for mut old in previous {
            let _ = update!(old { consumed_at: Some(now) }).await;
        }
        Ok(())
    }
}
