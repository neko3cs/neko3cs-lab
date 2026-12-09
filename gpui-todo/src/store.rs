use std::{fs, path::Path, time::Duration};

use anyhow::{Context, Result};
use directories::ProjectDirs;
use rusqlite::{Connection, params};

pub struct Todo {
    pub id: i64,
    pub title: String,
    pub done: bool,
}

pub struct Store(Connection);

impl Store {
    pub fn open_default() -> Result<Self> {
        let dir = if let Some(path) = std::env::var_os("GPUI_TODO_DATA_DIR") {
            path.into()
        } else {
            let dirs = ProjectDirs::from("com", "neko3cs", "GPUI Todo")
                .context("ユーザーデータの保存先が見つかりません")?;
            dirs.data_local_dir().to_owned()
        };
        fs::create_dir_all(&dir).with_context(|| dir.display().to_string())?;
        Self::open(&dir.join("todos.sqlite3"))
    }

    fn open(path: &Path) -> Result<Self> {
        let db = Connection::open(path).with_context(|| path.display().to_string())?;
        db.busy_timeout(Duration::from_millis(250))?;
        db.execute_batch(
            "CREATE TABLE IF NOT EXISTS todos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
            );",
        )?;
        Ok(Self(db))
    }

    pub fn list(&self) -> Result<Vec<Todo>> {
        read_todos(&self.0)
    }

    pub fn change(&mut self, change: Change) -> Result<Vec<Todo>> {
        let tx = self.0.transaction()?;
        let affected = match change {
            Change::Add(title) => tx.execute("INSERT INTO todos (title) VALUES (?1)", [title])?,
            Change::Rename(id, title) => tx.execute(
                "UPDATE todos SET title = ?1 WHERE id = ?2",
                params![title, id],
            )?,
            Change::Toggle(id) => {
                tx.execute("UPDATE todos SET done = 1 - done WHERE id = ?1", [id])?
            }
            Change::Remove(id) => tx.execute("DELETE FROM todos WHERE id = ?1", [id])?,
        };
        anyhow::ensure!(affected == 1, "対象のタスクが見つかりません");
        let rows = read_todos(&tx)?;
        tx.commit()?;
        Ok(rows)
    }
}

fn read_todos(db: &Connection) -> Result<Vec<Todo>> {
    let mut query = db.prepare("SELECT id, title, done FROM todos ORDER BY id DESC")?;
    let rows = query.query_map([], |row| {
        Ok(Todo {
            id: row.get(0)?,
            title: row.get(1)?,
            done: row.get(2)?,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub enum Change {
    Add(String),
    Rename(i64, String),
    Toggle(i64),
    Remove(i64),
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn changes_survive_reopening_the_database() -> Result<()> {
        let temp = tempfile::tempdir()?;
        let path = temp.path().join("todos.sqlite3");
        let mut db = Store::open(&path)?;
        let rows = db.change(Change::Add("見積もり".into()))?;
        let id = rows[0].id;
        db.change(Change::Rename(id, "見積もりを確認する".into()))?;
        db.change(Change::Toggle(id))?;
        drop(db);

        let mut db = Store::open(&path)?;
        let rows = db.list()?;
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].title, "見積もりを確認する");
        assert!(rows[0].done);
        assert!(db.change(Change::Remove(id))?.is_empty());
        assert!(Store::open(&path)?.list()?.is_empty());
        Ok(())
    }
}
