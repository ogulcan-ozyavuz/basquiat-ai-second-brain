//! One-time move from the app's pre-release name (Notetaker, `com.ogulcan.notetaker`) to Basquiat, so an
//! existing install keeps its notes, backups and window layout. Runs before the database is opened.
use std::{fs, io, path::Path};

pub const DATA_DIR: &str = "com.ogulcan.notetaker";
const DB_FILE: &str = "notetaker.db";
const BACKUP_PREFIX: &str = "notetaker-";

/// `dir` is the new app data directory. Never overwrites anything that already exists under the new name.
pub fn migrate_data_dir(dir: &Path, db_file: &str) -> io::Result<()> {
    let legacy = dir.with_file_name(DATA_DIR);
    if !dir.exists() && legacy.is_dir() {
        fs::rename(&legacy, dir)?;
    }
    if !dir.is_dir() { return Ok(()); }
    // SQLite's WAL and shared-memory files are named after the database and must move with it.
    if !dir.join(db_file).exists() {
        for suffix in ["", "-wal", "-shm"] {
            let old = dir.join(format!("{DB_FILE}{suffix}"));
            if old.exists() { fs::rename(old, dir.join(format!("{db_file}{suffix}")))?; }
        }
    }
    let backups = dir.join("backups");
    if backups.is_dir() {
        for entry in fs::read_dir(&backups)? {
            let entry = entry?;
            let name = entry.file_name().to_string_lossy().into_owned();
            if let Some(rest) = name.strip_prefix(BACKUP_PREFIX) {
                let target = backups.join(format!("{}{rest}", crate::backup::PREFIX));
                if !target.exists() { fs::rename(entry.path(), target)?; }
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn moves_a_legacy_install_with_its_database_wal_and_backups() {
        let root = tempfile::tempdir().unwrap();
        let legacy = root.path().join(DATA_DIR);
        fs::create_dir_all(legacy.join("backups")).unwrap();
        fs::write(legacy.join("notetaker.db"), "db").unwrap();
        fs::write(legacy.join("notetaker.db-wal"), "wal").unwrap();
        fs::write(legacy.join(".window-state.json"), "{}").unwrap();
        fs::write(legacy.join("backups/notetaker-20261224-0942.db"), "snap").unwrap();
        let dir = root.path().join("com.ogulcan.basquiat");
        migrate_data_dir(&dir, "basquiat.db").unwrap();
        assert!(!legacy.exists());
        assert_eq!(fs::read_to_string(dir.join("basquiat.db")).unwrap(), "db");
        assert_eq!(fs::read_to_string(dir.join("basquiat.db-wal")).unwrap(), "wal");
        assert!(dir.join(".window-state.json").exists());
        assert_eq!(fs::read_to_string(dir.join("backups/basquiat-20261224-0942.db")).unwrap(), "snap");
    }

    #[test]
    fn leaves_an_existing_install_alone() {
        let root = tempfile::tempdir().unwrap();
        let legacy = root.path().join(DATA_DIR);
        fs::create_dir_all(&legacy).unwrap();
        fs::write(legacy.join("notetaker.db"), "old").unwrap();
        let dir = root.path().join("com.ogulcan.basquiat");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("basquiat.db"), "current").unwrap();
        migrate_data_dir(&dir, "basquiat.db").unwrap();
        assert_eq!(fs::read_to_string(dir.join("basquiat.db")).unwrap(), "current");
        assert!(legacy.join("notetaker.db").exists());
    }
}
