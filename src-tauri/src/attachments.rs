// Images in notes (PRODUCT F4 §9). Stored flat in `<app data>/attachments/<id>.<ext>`; the extension comes from
// the file's bytes, never from its name. Files are only ever created, listed, copied out for export, or deleted
// by the startup cleanup — never overwritten.
use serde::Serialize;
use std::{fs, io::Write, path::{Path, PathBuf}, time::UNIX_EPOCH};
use tauri::Manager;

pub const MAX_BYTES: u64 = 25 * 1024 * 1024;
const EXTENSIONS: [&str; 4] = ["png", "jpg", "gif", "webp"];

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Stored { name: String, modified_at: i64 }

/// The image type the first bytes prove.
pub fn sniff(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) { return Some("png"); }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) { return Some("jpg"); }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") { return Some("gif"); }
    if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" { return Some("webp"); }
    None
}

fn valid_id(id: &str) -> bool { (10..=40).contains(&id.len()) && id.chars().all(|c| c.is_ascii_alphanumeric()) }

/// A bare `<id>.<ext>`: no separators, no dots elsewhere, a known extension.
pub fn valid_name(name: &str) -> bool {
    name.split_once('.').is_some_and(|(id, ext)| valid_id(id) && EXTENSIONS.contains(&ext))
}

pub fn store(dir: &Path, id: &str, bytes: &[u8]) -> Result<String, String> {
    if !valid_id(id) { return Err("Invalid attachment id".into()); }
    if bytes.len() as u64 > MAX_BYTES { return Err("Images over 25 MB can't be added".into()); }
    let ext = sniff(bytes).ok_or("Only PNG, JPEG, GIF and WebP images can be added")?;
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let name = format!("{id}.{ext}");
    let mut file = fs::OpenOptions::new().write(true).create_new(true).open(dir.join(&name)).map_err(|e| e.to_string())?;
    file.write_all(bytes).map_err(|e| e.to_string())?;
    Ok(name)
}

pub fn import(dir: &Path, id: &str, source: &Path) -> Result<String, String> {
    let metadata = fs::metadata(source).map_err(|e| e.to_string())?;
    if !metadata.is_file() { return Err("Only files can be added".into()); }
    if metadata.len() > MAX_BYTES { return Err("Images over 25 MB can't be added".into()); }
    store(dir, id, &fs::read(source).map_err(|e| e.to_string())?)
}

pub fn list(dir: &Path) -> Result<Vec<Stored>, String> {
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error.to_string()),
    };
    let mut stored = Vec::new();
    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().into_owned();
        let Ok(metadata) = entry.metadata() else { continue };
        if !valid_name(&name) || !metadata.file_type().is_file() { continue; }
        let modified_at = metadata.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as i64);
        stored.push(Stored { name, modified_at });
    }
    stored.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(stored)
}

pub fn remove(dir: &Path, names: &[String]) -> Result<(), String> {
    if let Some(bad) = names.iter().find(|name| !valid_name(name)) { return Err(format!("Invalid attachment name: {bad}")); }
    for name in names {
        let path = dir.join(name);
        match fs::symlink_metadata(&path) {
            Ok(metadata) if metadata.file_type().is_file() => fs::remove_file(&path).map_err(|e| e.to_string())?,
            _ => {}
        }
    }
    Ok(())
}

/// Copies stored files into `<root>/attachments/`; missing files are skipped. Returns the names copied.
pub fn copy_into(dir: &Path, root: &Path, names: &[String]) -> Result<Vec<String>, String> {
    if let Some(bad) = names.iter().find(|name| !valid_name(name)) { return Err(format!("Invalid attachment name: {bad}")); }
    fs::create_dir_all(root).map_err(|e| e.to_string())?;
    let target = fs::canonicalize(root).map_err(|e| e.to_string())?.join("attachments");
    if fs::symlink_metadata(&target).is_ok_and(|m| m.file_type().is_symlink()) {
        return Err("Export paths cannot traverse symbolic links".into());
    }
    fs::create_dir_all(&target).map_err(|e| e.to_string())?;
    let mut copied = Vec::new();
    for name in names {
        let source = dir.join(name);
        if !fs::symlink_metadata(&source).is_ok_and(|m| m.file_type().is_file()) { continue; }
        let destination = target.join(name);
        if fs::symlink_metadata(&destination).is_ok_and(|m| m.file_type().is_symlink()) {
            return Err("Export paths cannot traverse symbolic links".into());
        }
        fs::copy(&source, &destination).map_err(|e| e.to_string())?;
        copied.push(name.clone());
    }
    Ok(copied)
}

fn attachments_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("attachments"))
}

#[tauri::command]
pub fn attachments_dir(app: tauri::AppHandle) -> Result<String, String> {
    Ok(attachments_path(&app)?.to_string_lossy().into_owned())
}

/// Raw IPC body (no JSON/base64 copy of the image); the id travels in the `x-attachment-id` header.
#[tauri::command]
pub async fn attachment_write(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("Expected image bytes".into()) };
    let id = request.headers().get("x-attachment-id").and_then(|value| value.to_str().ok()).ok_or("Missing attachment id")?;
    store(&attachments_path(&app)?, id, bytes)
}

#[tauri::command]
pub async fn attachment_import(app: tauri::AppHandle, id: String, path: String) -> Result<String, String> {
    import(&attachments_path(&app)?, &id, Path::new(&path))
}

#[tauri::command]
pub async fn attachments_list(app: tauri::AppHandle) -> Result<Vec<Stored>, String> { list(&attachments_path(&app)?) }

#[tauri::command]
pub async fn attachments_remove(app: tauri::AppHandle, names: Vec<String>) -> Result<(), String> {
    remove(&attachments_path(&app)?, &names)
}

#[tauri::command]
pub async fn attachments_copy(app: tauri::AppHandle, dir: String, names: Vec<String>) -> Result<Vec<String>, String> {
    copy_into(&attachments_path(&app)?, Path::new(&dir), &names)
}

#[cfg(test)]
mod tests {
    use super::*;
    const PNG: &[u8] = &[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13];
    const ID: &str = "01JFZ8K3M4N5P6Q7R8S9T0V1W2";

    #[test]
    fn sniffs_types_from_bytes() {
        assert_eq!(sniff(PNG), Some("png"));
        assert_eq!(sniff(&[0xFF, 0xD8, 0xFF, 0xE0]), Some("jpg"));
        assert_eq!(sniff(b"GIF89a...."), Some("gif"));
        assert_eq!(sniff(b"RIFF\0\0\0\0WEBPVP8 "), Some("webp"));
        assert_eq!(sniff(b"<svg xmlns='http://www.w3.org/2000/svg'/>"), None);
        assert_eq!(sniff(b"RIFF\0\0\0\0WAVE"), None);
    }

    #[test]
    fn names_are_bare_ids_with_known_extensions() {
        assert!(valid_name(&format!("{ID}.png")));
        for bad in ["../x.png", "a/b.png", &format!("{ID}.svg"), &format!("{ID}.png.exe"), ".png", "short.png", &format!("{ID}")] {
            assert!(!valid_name(bad), "{bad}");
        }
    }

    #[test]
    fn stores_by_content_type_and_never_overwrites() {
        let dir = tempfile::tempdir().unwrap();
        let name = store(dir.path(), ID, PNG).unwrap();
        assert_eq!(name, format!("{ID}.png"));
        assert_eq!(fs::read(dir.path().join(&name)).unwrap(), PNG);
        assert!(store(dir.path(), ID, PNG).is_err(), "same id twice");
        assert!(store(dir.path(), "01JFZ8K3M4N5P6Q7R8S9T0V1W3", b"%PDF-1.7").unwrap_err().contains("PNG, JPEG"));
        assert!(store(dir.path(), "../../etc", PNG).is_err());
        let large = vec![0u8; MAX_BYTES as usize + 1];
        assert!(store(dir.path(), "01JFZ8K3M4N5P6Q7R8S9T0V1W4", &large).unwrap_err().contains("25 MB"));
    }

    #[test]
    fn lists_removes_and_copies_only_stored_images() {
        let dir = tempfile::tempdir().unwrap();
        let name = store(dir.path(), ID, PNG).unwrap();
        fs::write(dir.path().join("notes.txt"), "x").unwrap();
        let listed = list(dir.path()).unwrap();
        assert_eq!(listed.iter().map(|s| s.name.as_str()).collect::<Vec<_>>(), [name.as_str()]);
        assert!(listed[0].modified_at > 0);
        assert!(list(&dir.path().join("absent")).unwrap().is_empty());

        let export = tempfile::tempdir().unwrap();
        let missing = "01JFZ8K3M4N5P6Q7R8S9T0V1W9.jpg".to_string();
        let copied = copy_into(dir.path(), export.path(), &[name.clone(), missing]).unwrap();
        assert_eq!(copied, [name.clone()]);
        assert_eq!(fs::read(export.path().join("attachments").join(&name)).unwrap(), PNG);
        assert!(copy_into(dir.path(), export.path(), &["../notes.txt".into()]).is_err());

        assert!(remove(dir.path(), &["notes.txt".into()]).is_err());
        remove(dir.path(), &[name.clone()]).unwrap();
        assert!(list(dir.path()).unwrap().is_empty());
    }

    #[cfg(unix)]
    #[test]
    fn export_refuses_a_symlinked_attachments_folder() {
        let dir = tempfile::tempdir().unwrap();
        let name = store(dir.path(), ID, PNG).unwrap();
        let export = tempfile::tempdir().unwrap();
        let outside = tempfile::tempdir().unwrap();
        std::os::unix::fs::symlink(outside.path(), export.path().join("attachments")).unwrap();
        assert!(copy_into(dir.path(), export.path(), &[name]).is_err());
        assert_eq!(fs::read_dir(outside.path()).unwrap().count(), 0);
    }
}
