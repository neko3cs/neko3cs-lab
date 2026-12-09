use std::path::Path;

use anyhow::Result;

use crate::model::{
    Todo,
    store::{Change, Store},
};

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub enum Filter {
    #[default]
    All,
    Open,
    Done,
}

impl Filter {
    fn includes(self, todo: &Todo) -> bool {
        match self {
            Self::All => true,
            Self::Open => !todo.done,
            Self::Done => todo.done,
        }
    }
}

/// Holds the task list, selected filter, and current editing session.
pub struct TodoViewModel {
    store: Option<Store>,
    todos: Vec<Todo>,
    filter: Filter,
    editing: Option<(i64, String)>,
    storage_error: Option<String>,
}

impl TodoViewModel {
    /// Opens the application database and exposes startup failures to the view.
    pub fn open_default() -> Self {
        match Store::open_default().and_then(Self::from_store) {
            Ok(model) => model,
            Err(error) => Self {
                store: None,
                todos: Vec::new(),
                filter: Filter::All,
                editing: None,
                storage_error: Some(format!("保存先を開けませんでした。{error:#}")),
            },
        }
    }

    /// Opens the specified database, allowing independent app sessions to use different files.
    pub fn open(path: &Path) -> Result<Self> {
        Self::from_store(Store::open(path)?)
    }

    fn from_store(store: Store) -> Result<Self> {
        let todos = store.list()?;
        Ok(Self {
            store: Some(store),
            todos,
            filter: Filter::All,
            editing: None,
            storage_error: None,
        })
    }

    pub fn can_write(&self) -> bool {
        self.store.is_some()
    }

    pub fn storage_error(&self) -> Option<&str> {
        self.storage_error.as_deref()
    }

    pub fn filter(&self) -> Filter {
        self.filter
    }

    pub fn set_filter(&mut self, filter: Filter) {
        self.filter = filter;
    }

    pub fn visible_todos(&self) -> impl Iterator<Item = &Todo> + Clone {
        self.todos.iter().filter(|todo| self.filter.includes(todo))
    }

    pub fn count(&self, filter: Filter) -> usize {
        self.todos
            .iter()
            .filter(|todo| filter.includes(todo))
            .count()
    }

    pub fn editing_id(&self) -> Option<i64> {
        self.editing.as_ref().map(|(id, _)| *id)
    }

    /// Starts editing the task and keeps the add field's draft for restoration.
    pub fn begin_editing(&mut self, id: i64, draft: String) -> Option<String> {
        let todo = self.todos.iter().find(|todo| todo.id == id)?;
        self.editing = Some((id, draft));
        Some(todo.title.clone())
    }

    /// Ends the editing session and restores the draft that was in the add field.
    pub fn finish_editing(&mut self) -> String {
        self.editing
            .take()
            .map(|(_, draft)| draft)
            .unwrap_or_default()
    }

    /// Persists the editor text as a new task or as a rename.
    pub fn submit(&mut self, text: &str) -> bool {
        let title = text.trim();
        if title.is_empty() {
            return false;
        }
        let change = match self.editing_id() {
            Some(id) => Change::Rename(id, title.to_owned()),
            None => Change::Add(title.to_owned()),
        };
        if !self.change(change) {
            return false;
        }
        if self.editing.is_none() && self.filter == Filter::Done {
            self.filter = Filter::Open;
        }
        true
    }

    pub fn toggle(&mut self, id: i64) -> bool {
        self.change(Change::Toggle(id))
    }

    pub fn remove(&mut self, id: i64) -> bool {
        self.change(Change::Remove(id))
    }

    fn change(&mut self, change: Change) -> bool {
        let Some(store) = self.store.as_mut() else {
            return false;
        };
        match store.change(change) {
            Ok(rows) => {
                self.todos = rows;
                self.storage_error = None;
                true
            }
            Err(error) => {
                self.storage_error = Some(format!("保存できませんでした。{error:#}"));
                if let Ok(rows) = store.list() {
                    self.todos = rows;
                }
                false
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn 完了状態に対応する絞り込みにタスクが含まれる() {
        for (done, expected) in [(false, Filter::Open), (true, Filter::Done)] {
            let todo = Todo {
                id: 1,
                title: "見積もり".into(),
                done,
            };
            assert!(Filter::All.includes(&todo));
            for filter in [Filter::Open, Filter::Done] {
                assert_eq!(filter.includes(&todo), filter == expected);
            }
        }
    }
}
