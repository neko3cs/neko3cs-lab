pub(crate) mod store;

pub struct Todo {
    pub id: i64,
    pub title: String,
    pub done: bool,
}
