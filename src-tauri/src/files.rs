use serde::Deserialize;
use std::{fs, path::{Component, Path}};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportFile { rel_path: String, content: String }

fn write(dir: &Path, files: &[ExportFile]) -> Result<(), String> {
    for file in files {
        let path = Path::new(&file.rel_path);
        if path.as_os_str().is_empty() || path.components().any(|c| !matches!(c, Component::Normal(_))) {
            return Err("Export paths must be relative and cannot contain ..".into());
        }
    }
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let root = fs::canonicalize(dir).map_err(|e| e.to_string())?;
    for file in files {
        let destination = root.join(&file.rel_path);
        let mut current = root.clone();
        for component in Path::new(&file.rel_path).components() {
            current.push(component);
            if let Ok(metadata) = fs::symlink_metadata(&current) {
                if metadata.file_type().is_symlink() { return Err("Export paths cannot traverse symbolic links".into()); }
            }
        }
        fs::create_dir_all(destination.parent().ok_or("Invalid export path")?).map_err(|e| e.to_string())?;
        fs::write(destination, &file.content).map_err(|e| e.to_string())?;
    }
    Ok(())
}
#[tauri::command]
pub fn write_files(dir: String, files: Vec<ExportFile>) -> Result<(), String> { write(Path::new(&dir), &files) }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_traversal_and_absolute_paths_before_writing() {
        let dir = tempfile::tempdir().unwrap();
        for path in ["../escape", "/absolute", "folder/../escape"] {
            assert!(write(dir.path(), &[ExportFile { rel_path: path.into(), content: "bad".into() }]).is_err());
        }
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
    }
    #[test]
    fn creates_nested_utf8_files() {
        let dir = tempfile::tempdir().unwrap();
        write(dir.path(), &[ExportFile { rel_path: "Notes/İstanbul.md".into(), content: "şğ".into() }]).unwrap();
        assert_eq!(std::fs::read_to_string(dir.path().join("Notes/İstanbul.md")).unwrap(), "şğ");
    }
    #[cfg(unix)]
    #[test]
    fn rejects_symlink_escape() {
        let dir = tempfile::tempdir().unwrap(); let outside = tempfile::tempdir().unwrap();
        std::os::unix::fs::symlink(outside.path(), dir.path().join("link")).unwrap();
        assert!(write(dir.path(), &[ExportFile { rel_path: "link/escape".into(), content: "bad".into() }]).is_err());
        assert!(!outside.path().join("escape").exists());
    }
}
