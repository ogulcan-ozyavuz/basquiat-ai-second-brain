use crate::db::Database;
use chrono::{Local, NaiveDateTime};
use serde::Serialize;
use std::{fs, path::{Path, PathBuf}, time::{Duration, SystemTime, UNIX_EPOCH}};
use tauri::Manager;

pub const PREFIX: &str = "basquiat-";
pub fn file_name(time: NaiveDateTime) -> String { format!("{PREFIX}{}.db", time.format("%Y%m%d-%H%M")) }

fn snapshots(dir: &Path) -> Result<Vec<PathBuf>, String> {
    if !dir.exists() { return Ok(Vec::new()); }
    let mut paths = Vec::new();
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if entry.file_type().map_err(|e| e.to_string())?.is_file()
            && name.strip_prefix(PREFIX).and_then(|s| s.strip_suffix(".db"))
                .is_some_and(|s| NaiveDateTime::parse_from_str(s, "%Y%m%d-%H%M").is_ok()) {
            paths.push(entry.path());
        }
    }
    paths.sort();
    Ok(paths)
}
pub fn prune(dir: &Path) -> Result<(), String> {
    let paths = snapshots(dir)?;
    for path in paths.iter().take(paths.len().saturating_sub(7)) { fs::remove_file(path).map_err(|e| e.to_string())?; }
    Ok(())
}
fn directory(db: &Database) -> Result<PathBuf, String> {
    Ok(db.path.parent().ok_or("Database has no parent directory")?.join("backups"))
}
#[derive(Serialize)]
pub struct BackupInfo { path: String, at: u64 }
fn last(db: &Database) -> Result<Option<BackupInfo>, String> {
    snapshots(&directory(db)?)?.last().map(|path| {
        let at = fs::metadata(path).and_then(|m| m.modified()).map_err(|e| e.to_string())?
            .duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis() as u64;
        Ok(BackupInfo { path: path.to_string_lossy().into_owned(), at })
    }).transpose()
}
fn backup(db: &Database) -> Result<String, String> {
    let connection = db.connection.lock().map_err(|e| e.to_string())?;
    let dir = directory(db)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let destination = dir.join(file_name(Local::now().naive_local()));
    // Repeated manual requests in one minute replace only after a complete snapshot exists.
    let temporary = destination.with_extension("db.pending");
    if temporary.exists() { fs::remove_file(&temporary).map_err(|e| e.to_string())?; }
    connection.execute("VACUUM INTO ?", [temporary.to_string_lossy().as_ref()]).map_err(|e| e.to_string())?;
    fs::rename(&temporary, &destination).map_err(|e| e.to_string())?;
    prune(&dir)?;
    Ok(destination.to_string_lossy().into_owned())
}
#[tauri::command]
pub fn backup_now(db: tauri::State<'_, Database>) -> Result<String, String> { backup(&db) }
#[tauri::command]
pub fn backup_last(db: tauri::State<'_, Database>) -> Result<Option<BackupInfo>, String> { last(&db) }

pub fn schedule(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(10));
        loop {
            let db = app.state::<Database>();
            let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64;
            match last(&db) {
                Ok(info) if info.as_ref().is_none_or(|info| now.saturating_sub(info.at) >= 86_400_000) => {
                    if let Err(error) = backup(&db) { eprintln!("Backup failed: {error}"); }
                }
                Err(error) => eprintln!("Backup inspection failed: {error}"),
                _ => {}
            }
            // Re-check hourly against wall-clock age: sleeping a full day after a skipped check (or across
            // system sleep, which this timer doesn't count) stretched "daily" to two days or more.
            std::thread::sleep(Duration::from_secs(3_600));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn backup_file_name_format() {
        let time = chrono::NaiveDate::from_ymd_opt(2026,12,24).unwrap().and_hms_opt(9,42,0).unwrap();
        assert_eq!(file_name(time), "basquiat-20261224-0942.db");
    }
    #[test]
    fn prune_keeps_latest_seven() {
        let dir = tempfile::tempdir().unwrap();
        for day in 1..=9 { std::fs::write(dir.path().join(format!("basquiat-202612{day:02}-0942.db")), "").unwrap(); }
        std::fs::write(dir.path().join("unrelated.db"), "").unwrap();
        prune(dir.path()).unwrap();
        assert!(!dir.path().join("basquiat-20261202-0942.db").exists());
        assert!(dir.path().join("basquiat-20261203-0942.db").exists());
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 8);
    }
}
