use laravel::time::civil::{Date, Weekday};
use laravel::time::{Timestamp, ZonedDateTime};

use crate::models::SchoolSetting;

pub const ALLOWED_LOCALES: &[&str] = &["id-ID", "en-GB", "en-US"];
pub const ALLOWED_TIMEZONES: &[&str] = &["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "UTC"];
pub const ALLOWED_DATE_FORMATS: &[&str] = &["dd/MM/yyyy", "dd-MM-yyyy", "yyyy-MM-dd", "MM/dd/yyyy"];

const MONTHS_ID: [&str; 12] = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
];

const MONTHS_EN: [&str; 12] = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

#[derive(Clone, Debug)]
pub struct RegionalDateTimeConfig {
    pub locale: String,
    pub timezone: String,
    pub date_format: String,
    pub use_24_hour_clock: bool,
}

impl Default for RegionalDateTimeConfig {
    fn default() -> Self {
        Self {
            locale: "id-ID".to_owned(),
            timezone: "Asia/Jakarta".to_owned(),
            date_format: "dd/MM/yyyy".to_owned(),
            use_24_hour_clock: true,
        }
    }
}

impl RegionalDateTimeConfig {
    pub fn from_school(school: &SchoolSetting) -> Self {
        Self {
            locale: normalize_locale(&school.regional_locale),
            timezone: normalize_timezone(&school.timezone),
            date_format: normalize_date_format(&school.date_format, &school.regional_locale),
            use_24_hour_clock: school.use_24_hour_clock,
        }
    }

    pub fn is_indonesian(&self) -> bool {
        self.locale.to_lowercase().starts_with("id")
    }

    pub fn timezone_abbr(&self) -> &'static str {
        match self.timezone.as_str() {
            "Asia/Jakarta" => "WIB",
            "Asia/Makassar" => "WITA",
            "Asia/Jayapura" => "WIT",
            _ => "UTC",
        }
    }
}

pub fn normalize_locale(raw: &str) -> String {
    match raw.trim() {
        "en-GB" => "en-GB".to_owned(),
        "en-US" => "en-US".to_owned(),
        _ => "id-ID".to_owned(),
    }
}

pub fn normalize_timezone(raw: &str) -> String {
    match raw.trim() {
        "Asia/Makassar" => "Asia/Makassar".to_owned(),
        "Asia/Jayapura" => "Asia/Jayapura".to_owned(),
        "UTC" => "UTC".to_owned(),
        _ => "Asia/Jakarta".to_owned(),
    }
}

pub fn normalize_date_format(raw: &str, locale: &str) -> String {
    match raw.trim() {
        "dd/MM/yyyy" | "dd-MM-yyyy" | "yyyy-MM-dd" | "MM/dd/yyyy" => raw.trim().to_owned(),
        _ if locale.trim() == "en-US" => "MM/dd/yyyy".to_owned(),
        _ => "dd/MM/yyyy".to_owned(),
    }
}

fn month_name(month: i8, indonesian: bool) -> &'static str {
    let idx = month.clamp(1, 12) as usize - 1;
    if indonesian { MONTHS_ID[idx] } else { MONTHS_EN[idx] }
}

fn weekday_name(weekday: Weekday, indonesian: bool) -> &'static str {
    match (weekday, indonesian) {
        (Weekday::Monday, true) => "Senin",
        (Weekday::Tuesday, true) => "Selasa",
        (Weekday::Wednesday, true) => "Rabu",
        (Weekday::Thursday, true) => "Kamis",
        (Weekday::Friday, true) => "Jumat",
        (Weekday::Saturday, true) => "Sabtu",
        (Weekday::Sunday, true) => "Minggu",
        (Weekday::Monday, false) => "Monday",
        (Weekday::Tuesday, false) => "Tuesday",
        (Weekday::Wednesday, false) => "Wednesday",
        (Weekday::Thursday, false) => "Thursday",
        (Weekday::Friday, false) => "Friday",
        (Weekday::Saturday, false) => "Saturday",
        (Weekday::Sunday, false) => "Sunday",
    }
}

pub fn format_date(date: Date, cfg: &RegionalDateTimeConfig) -> String {
    let d = date.day();
    let m = date.month();
    let y = date.year();
    match cfg.date_format.as_str() {
        "dd-MM-yyyy" => format!("{d:02}-{m:02}-{y:04}"),
        "yyyy-MM-dd" => format!("{y:04}-{m:02}-{d:02}"),
        "MM/dd/yyyy" => format!("{m:02}/{d:02}/{y:04}"),
        _ => format!("{d:02}/{m:02}/{y:04}"),
    }
}

pub fn format_date_long(date: Date, cfg: &RegionalDateTimeConfig) -> String {
    let indonesian = cfg.is_indonesian();
    let month = month_name(date.month(), indonesian);
    if cfg.locale == "en-US" {
        format!("{month} {}, {:04}", date.day(), date.year())
    } else {
        format!("{} {month} {:04}", date.day(), date.year())
    }
}

pub fn format_date_full(date: Date, cfg: &RegionalDateTimeConfig) -> String {
    let day_name = weekday_name(date.weekday(), cfg.is_indonesian());
    format!("{day_name}, {}", format_date_long(date, cfg))
}

fn to_zoned(ts: Timestamp, timezone: &str) -> ZonedDateTime {
    ts.in_tz(timezone)
        .or_else(|_| ts.in_tz("Asia/Jakarta"))
        .unwrap_or_else(|_| ts.in_tz("UTC").expect("UTC timezone always available"))
}

fn format_clock(hour: i8, minute: i8, use_24_hour: bool) -> String {
    if use_24_hour {
        format!("{hour:02}:{minute:02}")
    } else {
        let suffix = if hour >= 12 { "PM" } else { "AM" };
        let h12 = match hour % 12 {
            0 => 12,
            h => h,
        };
        format!("{h12:02}:{minute:02} {suffix}")
    }
}

pub fn format_datetime(ts: Timestamp, cfg: &RegionalDateTimeConfig) -> String {
    let zdt = to_zoned(ts, &cfg.timezone);
    let date_part = format_date(zdt.date(), cfg);
    let time_part = format_clock(zdt.hour(), zdt.minute(), cfg.use_24_hour_clock);
    format!("{date_part} {time_part} {}", cfg.timezone_abbr())
}

pub fn format_datetime_long(ts: Timestamp, cfg: &RegionalDateTimeConfig) -> String {
    let zdt = to_zoned(ts, &cfg.timezone);
    let date_part = format_date_long(zdt.date(), cfg);
    let time_part = format_clock(zdt.hour(), zdt.minute(), cfg.use_24_hour_clock);
    format!("{date_part}, {time_part} {}", cfg.timezone_abbr())
}

pub fn format_now(cfg: &RegionalDateTimeConfig) -> String {
    format_datetime(laravel::now().timestamp(), cfg)
}

pub fn format_now_long(cfg: &RegionalDateTimeConfig) -> String {
    format_datetime_long(laravel::now().timestamp(), cfg)
}
