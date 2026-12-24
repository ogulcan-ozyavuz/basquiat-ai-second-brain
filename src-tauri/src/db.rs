use rusqlite::{params_from_iter, types::{Value as SqlValue, ValueRef}, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::{path::{Path, PathBuf}, sync::Mutex};

pub struct Database { pub connection: Mutex<Connection>, pub path: PathBuf }
#[derive(Deserialize)]
pub struct Statement { pub sql: String, #[serde(default)] pub params: Vec<Value> }
#[derive(Serialize)]
pub struct ExecResult { pub changes: u64, pub last_insert_rowid: i64 }

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let connection = Connection::open(path)?;
    connection.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")?;
    Ok(connection)
}

fn parameters(params: &[Value]) -> Result<Vec<SqlValue>, String> {
    params.iter().map(|value| match value {
        Value::Null => Ok(SqlValue::Null),
        Value::Bool(v) => Ok(SqlValue::Integer(i64::from(*v))),
        Value::String(v) => Ok(SqlValue::Text(v.clone())),
        Value::Number(v) => v.as_i64().map(SqlValue::Integer)
            .or_else(|| v.as_f64().map(SqlValue::Real)).ok_or_else(|| "Invalid number".into()),
        _ => Err("SQL parameters must be string, number, boolean or null".into()),
    }).collect()
}

pub fn select(connection: &Connection, sql: &str, params: &[Value]) -> Result<Vec<Value>, String> {
    let params = parameters(params)?;
    let mut statement = connection.prepare(sql).map_err(|e| e.to_string())?;
    let names: Vec<String> = statement.column_names().iter().map(|s| (*s).to_owned()).collect();
    let rows = statement.query_map(params_from_iter(params.iter()), |row| {
        let mut object = Map::new();
        for (index, name) in names.iter().enumerate() {
            let value = match row.get_ref(index)? {
                ValueRef::Null => Value::Null,
                ValueRef::Integer(n) => Value::from(n),
                ValueRef::Real(n) => Value::from(n),
                ValueRef::Text(s) => Value::String(String::from_utf8_lossy(s).into_owned()),
                ValueRef::Blob(_) => return Err(rusqlite::Error::InvalidColumnType(index, name.clone(), rusqlite::types::Type::Blob)),
            };
            object.insert(name.clone(), value);
        }
        Ok(Value::Object(object))
    }).map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<Vec<_>>>().map_err(|e| e.to_string())
}

pub fn execute(connection: &Connection, sql: &str, params: &[Value]) -> Result<ExecResult, String> {
    let params = parameters(params)?;
    let before = connection.total_changes();
    if params.is_empty() {
        connection.execute_batch(sql).map_err(|e| e.to_string())?;
    } else {
        connection.execute(sql, params_from_iter(params.iter())).map_err(|e| e.to_string())?;
    }
    Ok(ExecResult { changes: connection.total_changes() - before, last_insert_rowid: connection.last_insert_rowid() })
}

pub fn batch(connection: &mut Connection, statements: &[Statement]) -> Result<(), String> {
    let transaction = connection.transaction().map_err(|e| e.to_string())?;
    for statement in statements { execute(&transaction, &statement.sql, &statement.params)?; }
    transaction.commit().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn db_select(db: tauri::State<'_, Database>, sql: String, params: Vec<Value>) -> Result<Vec<Value>, String> {
    select(&*db.connection.lock().map_err(|e| e.to_string())?, &sql, &params)
}
#[tauri::command]
pub fn db_execute(db: tauri::State<'_, Database>, sql: String, params: Vec<Value>) -> Result<ExecResult, String> {
    execute(&*db.connection.lock().map_err(|e| e.to_string())?, &sql, &params)
}
#[tauri::command]
pub fn db_batch(db: tauri::State<'_, Database>, statements: Vec<Statement>) -> Result<(), String> {
    batch(&mut *db.connection.lock().map_err(|e| e.to_string())?, &statements)
}
#[tauri::command]
pub fn db_path(db: tauri::State<'_, Database>) -> String { db.path.to_string_lossy().into_owned() }

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn memory() -> Connection { open(std::path::Path::new(":memory:")).unwrap() }
    #[test]
    fn select_maps_rows_to_json_objects() {
        assert_eq!(select(&memory(), "SELECT 42 AS n, NULL AS empty, 'hi' AS text", &[]).unwrap(), vec![json!({"n":42,"empty":null,"text":"hi"})]);
    }
    #[test]
    fn execute_returns_changes_and_rowid() {
        let c = memory();
        execute(&c, "CREATE TABLE t(id INTEGER PRIMARY KEY, name TEXT)", &[]).unwrap();
        let r = execute(&c, "INSERT INTO t(name) VALUES (?)", &[json!("hello")]).unwrap();
        assert_eq!(r.changes, 1); assert_eq!(r.last_insert_rowid, 1);
    }
    #[test]
    fn batch_rolls_back_on_error() {
        let mut c = memory(); c.execute_batch("CREATE TABLE t(n INTEGER)").unwrap();
        assert!(batch(&mut c, &[Statement { sql: "INSERT INTO t VALUES (1)".into(), params: vec![] }, Statement { sql: "INSERT INTO missing VALUES (2)".into(), params: vec![] }]).is_err());
        assert_eq!(select(&c, "SELECT count(*) AS n FROM t", &[]).unwrap(), vec![json!({"n":0})]);
    }
    #[test]
    fn param_less_multi_statement_runs_as_script() {
        let c = memory(); execute(&c, "CREATE TABLE t(n); INSERT INTO t VALUES (3);", &[]).unwrap();
        assert_eq!(select(&c, "SELECT n FROM t", &[]).unwrap(), vec![json!({"n":3})]);
    }
    #[test]
    fn bool_params_store_as_integers() {
        assert_eq!(select(&memory(), "SELECT ? AS yes, ? AS no", &[json!(true), json!(false)]).unwrap(), vec![json!({"yes":1,"no":0})]);
    }
    #[test]
    fn foreign_keys_and_wal_enabled() {
        let dir = tempfile::tempdir().unwrap(); let c = open(&dir.path().join("test.db")).unwrap();
        assert_eq!(select(&c, "PRAGMA journal_mode", &[]).unwrap(), vec![json!({"journal_mode":"wal"})]);
        assert_eq!(select(&c, "PRAGMA foreign_keys", &[]).unwrap(), vec![json!({"foreign_keys":1})]);
    }
}
