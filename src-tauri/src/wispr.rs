// Wispr Flow history reader (PRODUCT F16). Wispr has no dictation API; its desktop app keeps every dictation
// in a local SQLite file. We open it read-only, never select the audio/screenshot BLOBs, and leave every
// import decision (which rows count as finished, excluded apps, dedupe) to TypeScript.
use chrono::{DateTime, NaiveDateTime, TimeZone, Utc};
use rusqlite::{Connection, OpenFlags};
use serde::Serialize;
use std::{collections::HashMap, path::{Path, PathBuf}, process::Command, sync::Mutex, time::Duration};

/// Columns the import depends on. Anything else in the table (it has ~40) may come and go between releases.
const REQUIRED: [&str; 8] = ["transcriptEntityId", "asrText", "formattedText", "timestamp", "status", "app", "numWords", "isArchived"];
/// Timestamps are text; the SQL bound is widened by a day so a row written with another UTC offset or format
/// is still fetched, then filtered exactly after parsing.
const BOUND_SLACK_MS: i64 = 86_400_000;

#[derive(Default)]
pub struct AppNames(Mutex<HashMap<String, Option<String>>>);

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct WisprStatus {
    state: &'static str,
    path: String,
    error: Option<String>,
    app_version: Option<String>,
    last_dictation_at: Option<i64>,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WisprEntry {
    id: String,
    status: String,
    formatted_text: Option<String>,
    asr_text: Option<String>,
    app: Option<String>,
    app_name: Option<String>,
    dictated_at: i64,
    num_words: Option<i64>,
    is_archived: bool,
}

pub fn history_path() -> Option<PathBuf> {
    std::env::var_os("HOME").map(|home| PathBuf::from(home).join("Library/Application Support/Wispr Flow/flow.sqlite"))
}

fn open(path: &Path) -> Result<Connection, String> {
    let connection = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX)
        .map_err(|e| e.to_string())?;
    connection.busy_timeout(Duration::from_millis(1500)).map_err(|e| e.to_string())?;
    connection.pragma_update(None, "query_only", true).map_err(|e| e.to_string())?;
    let mut statement = connection.prepare("PRAGMA table_info(History)").map_err(|e| e.to_string())?;
    let columns = statement
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| e.to_string())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|e| e.to_string())?;
    let missing: Vec<&str> = REQUIRED.iter().copied().filter(|name| !columns.iter().any(|c| c == name)).collect();
    if !missing.is_empty() {
        return Err(format!("schema: History is missing {}", missing.join(", ")));
    }
    drop(statement);
    Ok(connection)
}

pub fn parse_timestamp(text: &str) -> Option<i64> {
    let text = text.trim();
    for format in ["%Y-%m-%d %H:%M:%S%.f %:z", "%Y-%m-%d %H:%M:%S%.f %z"] {
        if let Ok(value) = DateTime::parse_from_str(text, format) { return Some(value.timestamp_millis()); }
    }
    if let Ok(value) = DateTime::parse_from_rfc3339(text) { return Some(value.timestamp_millis()); }
    NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M:%S%.f").ok().map(|value| Utc.from_utc_datetime(&value).timestamp_millis())
}

fn sql_bound(ms: i64) -> String {
    Utc.timestamp_millis_opt(ms.max(0)).single().unwrap_or_default().format("%Y-%m-%d %H:%M:%S%.3f +00:00").to_string()
}

/// Finished and unfinished rows since `since_ms`, oldest first. `app_name` is filled by the caller.
pub fn read(path: &Path, since_ms: i64) -> Result<Vec<WisprEntry>, String> {
    let connection = open(path)?;
    let mut statement = connection
        .prepare(
            "SELECT transcriptEntityId, coalesce(status, ''), formattedText, asrText, app, timestamp, numWords, coalesce(isArchived, 0)
             FROM History WHERE timestamp >= ?1 ORDER BY timestamp",
        )
        .map_err(|e| e.to_string())?;
    let rows = statement
        .query_map([sql_bound(since_ms - BOUND_SLACK_MS)], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, Option<String>>(2)?,
                row.get::<_, Option<String>>(3)?,
                row.get::<_, Option<String>>(4)?,
                row.get::<_, Option<String>>(5)?,
                row.get::<_, Option<i64>>(6)?,
                row.get::<_, i64>(7)?,
            ))
        })
        .map_err(|e| e.to_string())?;
    let mut entries = Vec::new();
    for row in rows {
        let (id, status, formatted_text, asr_text, app, timestamp, num_words, archived) = row.map_err(|e| e.to_string())?;
        let Some(dictated_at) = timestamp.as_deref().and_then(parse_timestamp) else { continue };
        if dictated_at < since_ms { continue; }
        let app = app.filter(|value| !value.trim().is_empty());
        entries.push(WisprEntry { id, status, formatted_text, asr_text, app, app_name: None, dictated_at, num_words, is_archived: archived != 0 });
    }
    entries.sort_by_key(|entry| entry.dictated_at);
    Ok(entries)
}

pub fn status(path: &Path) -> WisprStatus {
    let path_text = path.to_string_lossy().into_owned();
    if !path.exists() {
        return WisprStatus { state: "not_found", path: path_text, error: None, app_version: None, last_dictation_at: None };
    }
    let observed = open(path).and_then(|connection| {
        let mut statement = connection
            .prepare("SELECT max(timestamp) FROM History")
            .map_err(|e| e.to_string())?;
        let last: Option<String> = statement.query_row([], |row| row.get(0)).map_err(|e| e.to_string())?;
        // appVersion is informative only; it is not in REQUIRED, so its absence never fails the status.
        let version: Option<String> = connection
            .query_row("SELECT appVersion FROM History ORDER BY timestamp DESC LIMIT 1", [], |row| row.get(0))
            .ok()
            .flatten();
        Ok((last.as_deref().and_then(parse_timestamp), version))
    });
    match observed {
        Ok((last_dictation_at, app_version)) => WisprStatus { state: "ok", path: path_text, error: None, app_version, last_dictation_at },
        Err(error) => WisprStatus { state: "error", path: path_text, error: Some(error), app_version: None, last_dictation_at: None },
    }
}

/// Bundle ids come from another app's database: only plain reverse-DNS ids reach the Spotlight query.
fn valid_bundle_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 255 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-')
}

fn spotlight_name(id: &str) -> Option<String> {
    if !valid_bundle_id(id) { return None; }
    let found = Command::new("/usr/bin/mdfind").arg(format!("kMDItemCFBundleIdentifier == '{id}'")).output().ok()?;
    let found = String::from_utf8_lossy(&found.stdout);
    let app = found.lines().find(|line| line.ends_with(".app"))?;
    let name = Command::new("/usr/bin/mdls").args(["-raw", "-name", "kMDItemDisplayName", app]).output().ok()?;
    let name = String::from_utf8_lossy(&name.stdout);
    let name = name.trim().trim_end_matches(".app").trim();
    (!name.is_empty() && name != "(null)").then(|| name.to_owned())
}

/// `net.whatsapp.WhatsApp` → "WhatsApp", `dev.serafim.fast` → "Fast" when Spotlight doesn't know the app.
pub fn fallback_name(id: &str) -> String {
    let last = id.rsplit('.').next().unwrap_or(id).replace(['-', '_'], " ");
    let mut chars = last.trim().chars();
    match chars.next() {
        Some(first) => first.to_uppercase().chain(chars).collect(),
        None => id.to_owned(),
    }
}

fn app_name(names: &AppNames, id: &str) -> String {
    if let Some(cached) = names.0.lock().ok().and_then(|cache| cache.get(id).cloned()) {
        return cached.unwrap_or_else(|| fallback_name(id));
    }
    let resolved = spotlight_name(id);
    if let Ok(mut cache) = names.0.lock() { cache.insert(id.to_owned(), resolved.clone()); }
    resolved.unwrap_or_else(|| fallback_name(id))
}

#[tauri::command]
pub async fn wispr_status() -> Result<WisprStatus, String> {
    let path = history_path().ok_or("HOME is not set")?;
    Ok(status(&path))
}

#[tauri::command]
pub async fn wispr_read(names: tauri::State<'_, AppNames>, since_ms: i64) -> Result<Vec<WisprEntry>, String> {
    let path = history_path().ok_or("HOME is not set")?;
    if !path.exists() { return Ok(Vec::new()); }
    let mut entries = read(&path, since_ms)?;
    for entry in &mut entries {
        entry.app_name = entry.app.as_deref().map(|id| app_name(&names, id));
    }
    Ok(entries)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture(dir: &Path, with_status: bool) -> PathBuf {
        let path = dir.join("flow.sqlite");
        let connection = Connection::open(&path).unwrap();
        let status = if with_status { "status VARCHAR(255)," } else { "" };
        connection
            .execute_batch(&format!(
                "PRAGMA journal_mode = WAL;
                 CREATE TABLE History (transcriptEntityId VARCHAR(36) PRIMARY KEY, asrText TEXT, formattedText TEXT,
                   timestamp DATETIME, audio BLOB, {status} app VARCHAR(255), numWords INTEGER, isArchived TINYINT(1),
                   appVersion VARCHAR(255));"
            ))
            .unwrap();
        if with_status {
            for (id, status, text, timestamp, app) in [
                ("a", "formatted", "First thought.", "2026-12-20 09:00:00.000 +00:00", Some("net.whatsapp.WhatsApp")),
                ("b", "raw_transcript", "", "2026-12-21 09:00:00.500 +00:00", None),
                ("c", "formatted", "Third.", "2026-12-22 10:15:30.250 +00:00", Some("")),
            ] {
                connection
                    .execute(
                        "INSERT INTO History VALUES (?1, ?3, ?3, ?4, zeroblob(1024), ?2, ?5, 2, 0, '1.6.1959')",
                        rusqlite::params![id, status, text, timestamp, app],
                    )
                    .unwrap();
            }
        }
        path
    }

    #[test]
    fn parses_wispr_timestamps() {
        assert_eq!(parse_timestamp("2026-12-24 15:30:08.404 +00:00"), Some(1_798_126_208_404));
        assert_eq!(parse_timestamp("2026-12-24 18:30:08.404 +03:00"), Some(1_798_126_208_404));
        assert_eq!(parse_timestamp("2026-12-24T15:30:08.404Z"), Some(1_798_126_208_404));
        assert_eq!(parse_timestamp("2026-12-24 15:30:08"), Some(1_798_126_208_000));
        assert_eq!(parse_timestamp("yesterday"), None);
    }

    #[test]
    fn reads_rows_since_the_bound_oldest_first() {
        let dir = tempfile::tempdir().unwrap();
        let path = fixture(dir.path(), true);
        let all = read(&path, 0).unwrap();
        assert_eq!(all.iter().map(|e| e.id.as_str()).collect::<Vec<_>>(), ["a", "b", "c"]);
        assert_eq!(all[0].formatted_text.as_deref(), Some("First thought."));
        assert_eq!(all[0].app.as_deref(), Some("net.whatsapp.WhatsApp"));
        assert_eq!(all[2].app, None, "a blank bundle id is an unknown app");
        let since = parse_timestamp("2026-12-21 09:00:00.500 +00:00").unwrap();
        let recent = read(&path, since).unwrap();
        assert_eq!(recent.iter().map(|e| e.id.as_str()).collect::<Vec<_>>(), ["b", "c"]);
        assert_eq!(recent[0].dictated_at, since);
    }

    #[test]
    fn missing_columns_are_a_schema_error_and_a_missing_file_is_not_found() {
        let dir = tempfile::tempdir().unwrap();
        let path = fixture(dir.path(), false);
        let error = read(&path, 0).unwrap_err();
        assert!(error.starts_with("schema:") && error.contains("status"), "{error}");
        assert_eq!(status(&path).state, "error");
        assert_eq!(status(&dir.path().join("absent.sqlite")).state, "not_found");
    }

    #[test]
    fn status_reports_the_latest_dictation_and_version() {
        let dir = tempfile::tempdir().unwrap();
        let observed = status(&fixture(dir.path(), true));
        assert_eq!(observed.state, "ok");
        assert_eq!(observed.last_dictation_at, parse_timestamp("2026-12-22 10:15:30.250 +00:00"));
        assert_eq!(observed.app_version.as_deref(), Some("1.6.1959"));
    }

    #[test]
    fn bundle_ids_are_validated_before_spotlight_and_have_readable_fallbacks() {
        assert!(valid_bundle_id("net.whatsapp.WhatsApp"));
        assert!(!valid_bundle_id("x' || kMDItemFSName == '*"));
        assert!(!valid_bundle_id(""));
        assert_eq!(spotlight_name("x' || true || '"), None);
        assert_eq!(fallback_name("dev.serafim.fast"), "Fast");
        assert_eq!(fallback_name("com.example.my-app"), "My app");
    }
}
