use anyhow::Result;
use gpui_todo::viewmodel::{Filter, TodoViewModel};

#[test]
fn タスクの編集と完了は再読込で復元され削除も保存される() -> Result<()> {
    let temp = tempfile::tempdir()?;
    let path = temp.path().join("todos.sqlite3");
    let id = {
        let mut model = TodoViewModel::open(&path)?;
        assert!(!model.submit("  "));
        assert!(model.submit(" 見積もり "));
        let todo = model.visible_todos().next().unwrap();
        let id = todo.id;
        assert_eq!(todo.title, "見積もり");
        assert_eq!(
            model.begin_editing(id, "下書き".into()).as_deref(),
            Some("見積もり")
        );
        assert!(model.submit("見積もりを確認する"));
        assert_eq!(model.finish_editing(), "下書き");
        assert!(model.toggle(id));
        id
    };

    {
        let mut model = TodoViewModel::open(&path)?;
        assert_eq!(model.count(Filter::All), 1);
        model.set_filter(Filter::Done);
        let todo = model.visible_todos().next().unwrap();
        assert_eq!(todo.id, id);
        assert_eq!(todo.title, "見積もりを確認する");
        assert!(todo.done);
        assert!(model.remove(id));
    }

    assert_eq!(TodoViewModel::open(&path)?.count(Filter::All), 0);
    Ok(())
}
