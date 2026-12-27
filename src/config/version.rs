use serde::Serialize;

pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

const RAW_CHANGELOG: &str = include_str!("../../CHANGELOG.md");

#[derive(Clone, Debug, Serialize)]
pub struct ChangelogSection {
    pub title: String,
    pub items: Vec<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct ChangelogRelease {
    pub version: String,
    pub date: String,
    pub sections: Vec<ChangelogSection>,
}

pub fn changelog_releases() -> Vec<ChangelogRelease> {
    let mut releases: Vec<ChangelogRelease> = Vec::new();

    for raw_line in RAW_CHANGELOG.lines() {
        let line = raw_line.trim();
        if let Some(rest) = line.strip_prefix("## [") {
            if let Some((ver, after)) = rest.split_once(']') {
                let date = after.trim().trim_start_matches('-').trim().to_owned();
                releases.push(ChangelogRelease {
                    version: ver.trim().to_owned(),
                    date,
                    sections: Vec::new(),
                });
            }
        } else if let Some(sec_title) = line.strip_prefix("### ") {
            if let Some(current) = releases.last_mut() {
                current.sections.push(ChangelogSection {
                    title: sec_title.trim().to_owned(),
                    items: Vec::new(),
                });
            }
        } else if let Some(item_text) = line.strip_prefix("- ") {
            if let Some(current) = releases.last_mut() {
                if let Some(sec) = current.sections.last_mut() {
                    let clean = item_text.replace("**", "").replace('`', "");
                    sec.items.push(clean);
                }
            }
        }
    }

    releases
}
