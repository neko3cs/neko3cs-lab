//! Button ページの状態とイベント処理（Angular の component.ts に相当）
//!
//! 見た目は `view.rs`、共通スタイルは `crate::styles` に分けている。

mod view;

use gpui::{App, ClickEvent, Context, Window};
use gpui_component::{WindowExt as _, notification::Notification};

pub struct ButtonPage {
    count: usize,
    loading: bool,
}

impl ButtonPage {
    pub fn new() -> Self {
        Self {
            count: 0,
            loading: false,
        }
    }

    fn increment(&mut self, _: &ClickEvent, _: &mut Window, cx: &mut Context<Self>) {
        self.count += 1;
        cx.notify();
    }

    fn decrement(&mut self, _: &ClickEvent, _: &mut Window, cx: &mut Context<Self>) {
        self.count = self.count.saturating_sub(1);
        cx.notify();
    }

    fn toggle_loading(&mut self, _: &ClickEvent, _: &mut Window, cx: &mut Context<Self>) {
        self.loading = !self.loading;
        cx.notify();
    }

    fn stop_loading(&mut self, _: &ClickEvent, _: &mut Window, cx: &mut Context<Self>) {
        self.loading = false;
        cx.notify();
    }
}

/// バリアントのボタンがクリックされたことを通知する。ページの状態は変えない。
fn notify_clicked(label: &str, window: &mut Window, cx: &mut App) {
    window.push_notification(
        Notification::info(format!("{label} ボタンがクリックされました")),
        cx,
    );
}
