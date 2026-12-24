// The Anthropic key lives in the macOS login keychain (PRODUCT §11.3), never in the database.
const SERVICE: &str = "com.ogulcan.basquiat";
/// Where pre-release builds (named Notetaker) kept the key; moved on first read.
const LEGACY_SERVICE: &str = crate::legacy::DATA_DIR;
const ACCOUNT: &str = "anthropic";

fn entry(service: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(service, ACCOUNT).map_err(|e| e.to_string())
}

/// Removes any stored key by its name only. keyring's own set/delete first *read* the item, which needs
/// decrypt rights; an item made by an earlier build of this ad-hoc-signed app (new code hash every build)
/// or by another tool can't be read, so keyring took it for missing and its add then failed with
/// "The specified item already exists in the keychain". Finding a reference reads no secret, and the
/// legacy item delete needs no rights over it (modern SecItemDelete refuses: errSecInvalidOwnerEdit).
#[cfg(target_os = "macos")]
fn remove(service: &str) -> Result<(), String> {
    use security_framework::item::{ItemClass, ItemSearchOptions, Limit, Reference, SearchResult};
    const NOT_FOUND: i32 = -25300; // errSecItemNotFound
    let find = || {
        ItemSearchOptions::new()
            .class(ItemClass::generic_password())
            .service(service)
            .account(ACCOUNT)
            .load_refs(true)
            .limit(Limit::All)
            .search()
    };
    let items = match find() {
        Err(error) if error.code() == NOT_FOUND => return Ok(()),
        found => found.map_err(|e| e.to_string())?,
    };
    for item in items {
        if let SearchResult::Ref(Reference::KeychainItem(item)) = item { item.delete(); }
    }
    // The crate drops SecKeychainItemDelete's status, so confirm the item is gone.
    match find() {
        Err(error) if error.code() == NOT_FOUND => Ok(()),
        Err(error) => Err(error.to_string()),
        Ok(_) => Err("Could not remove the old API key from the macOS keychain".into()),
    }
}
#[cfg(not(target_os = "macos"))]
fn remove(service: &str) -> Result<(), String> {
    match entry(service)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

/// Replaces the stored key; the new item belongs to the running build, so it reads it back without prompts.
fn store(service: &str, key: &str) -> Result<(), String> {
    remove(service)?;
    entry(service)?.set_password(key).map_err(|e| e.to_string())
}

fn load(service: &str) -> Result<Option<String>, String> {
    match entry(service)?.get_password() {
        Ok(key) => Ok(Some(key)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(error) => Err(format!(
            "macOS didn't let Basquiat read the saved API key ({error}). This happens after the app is rebuilt \
             or when access is denied. Paste your key again and save it."
        )),
    }
}

#[tauri::command]
pub fn get_api_key() -> Result<Option<String>, String> {
    if let Some(key) = load(SERVICE)? { return Ok(Some(key)); }
    let Some(key) = load(LEGACY_SERVICE)? else { return Ok(None) };
    store(SERVICE, &key)?;
    remove(LEGACY_SERVICE)?;
    Ok(Some(key))
}
#[tauri::command]
pub fn set_api_key(key: String) -> Result<(), String> {
    store(SERVICE, &key)?;
    remove(LEGACY_SERVICE) // a stale old-name key must not come back after a later delete
}
#[tauri::command]
pub fn delete_api_key() -> Result<(), String> {
    remove(SERVICE)?;
    remove(LEGACY_SERVICE)
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;

    /// Real login keychain; run with `cargo test -- --ignored`. The first item is created by
    /// `/usr/bin/security`, so this test binary has no rights to read it — exactly the state an item from an
    /// earlier build leaves behind. Saving must still replace it, with no prompt and no duplicate error.
    #[test]
    #[ignore]
    fn saving_over_an_item_this_build_cannot_read_replaces_it() {
        let service = "com.ogulcan.basquiat.test";
        let created = std::process::Command::new("security")
            .args(["add-generic-password", "-U", "-a", ACCOUNT, "-s", service, "-w", "old-key-from-another-build"])
            .status()
            .expect("security tool");
        assert!(created.success());
        store(service, "sk-ant-new").expect("save over a foreign item");
        assert_eq!(load(service).expect("read back").as_deref(), Some("sk-ant-new"));
        store(service, "sk-ant-newer").expect("save again over our own item");
        assert_eq!(load(service).expect("read back").as_deref(), Some("sk-ant-newer"));
        remove(service).expect("delete");
        assert_eq!(load(service).expect("read after delete"), None);
    }
}
