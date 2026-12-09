#![cfg(debug_assertions)]

use std::path::Path;

use gpui::{AppContext as _, Modifiers, TestAppContext, VisualTestContext, px, size};
use gpui_component::Root;
use gpui_todo::{view::TodoView, viewmodel::TodoViewModel};

#[gpui::test]
fn 画面で追加編集したタスクを完了にすると再起動後も完了一覧に表示される(
    cx: &mut TestAppContext,
) {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("todos.sqlite3");
    cx.update(|app| {
        gpui_component::init(app);
        gpui_todo_fluent_ui::apply_light_theme(app);
    });

    let mut window = open_todo_window(cx, &path);
    click(&mut window, "task-input");
    window.simulate_input("見積もり");
    window.simulate_keystrokes("enter");
    click(&mut window, "edit:見積もり");
    window.simulate_keystrokes("end");
    window.simulate_input("を確認する");
    window.simulate_keystrokes("enter");
    click(&mut window, "complete:見積もりを確認する");
    click(&mut window, "filter:未完了");
    draw(&mut window);
    assert!(window.debug_bounds("edit:見積もりを確認する").is_none());

    window.update(|window, _| window.remove_window());
    window.run_until_parked();
    let mut window = open_todo_window(cx, &path);
    click(&mut window, "filter:完了");
    click(&mut window, "remove:見積もりを確認する");
    draw(&mut window);
    assert!(window.debug_bounds("edit:見積もりを確認する").is_none());
}

fn open_todo_window(cx: &mut TestAppContext, path: &Path) -> VisualTestContext {
    let model = TodoViewModel::open(path).unwrap();
    let handle = cx.open_window(size(px(900.), px(640.)), |window, cx| {
        let view = cx.new(|cx| TodoView::new(model, window, cx));
        Root::new(view, window, cx)
    });
    VisualTestContext::from_window(handle.into(), cx)
}

fn draw(window: &mut VisualTestContext) {
    window.update(|window, app| window.draw(app).clear(app));
}

fn click(window: &mut VisualTestContext, selector: &'static str) {
    draw(window);
    let bounds = window
        .debug_bounds(selector)
        .unwrap_or_else(|| panic!("画面に {selector} がありません"));
    window.simulate_click(bounds.center(), Modifiers::default());
}
