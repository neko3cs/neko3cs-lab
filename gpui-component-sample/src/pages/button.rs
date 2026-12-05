//! Button ページ
//!
//! Angular のインライン記法（`@Component({ template })` + `class`）にならい、
//! 1 ファイルを「template → class」の 2 ブロックに分けている。
//! スタイルは切り出さず、template の中で要素に直接書く。

use gpui::{
    App, ClickEvent, Context, IntoElement, ParentElement as _, Render, Styled as _, Window, div,
};
use gpui_component::{
    Disableable as _, IconName, Sizable as _, WindowExt as _,
    button::{Button, ButtonVariant, ButtonVariants as _},
    h_flex,
    notification::Notification,
    v_flex,
};

use crate::components::Section;

// ============================================================
// template
// ============================================================

impl Render for ButtonPage {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        v_flex()
            .gap_6()
            .child(
                Section::new("バリアント（クリックで通知）").child(
                    h_flex()
                        .gap_2()
                        .items_center()
                        .flex_wrap()
                        .children(VARIANTS.map(|(label, variant)| {
                            Button::new(label)
                                .label(label)
                                .with_variant(variant)
                                .on_click(move |_, window, cx| notify_clicked(label, window, cx))
                        })),
                ),
            )
            .child(
                Section::new("アウトライン").child(
                    h_flex()
                        .gap_2()
                        .items_center()
                        .child(
                            Button::new("o-primary")
                                .primary()
                                .outline()
                                .label("Primary"),
                        )
                        .child(Button::new("o-danger").danger().outline().label("Danger"))
                        .child(Button::new("o-default").outline().label("Default")),
                ),
            )
            .child(
                Section::new("サイズ").child(
                    h_flex()
                        .gap_2()
                        .items_center()
                        .child(Button::new("xs").primary().xsmall().label("XSmall"))
                        .child(Button::new("sm").primary().small().label("Small"))
                        .child(Button::new("md").primary().label("Medium"))
                        .child(Button::new("lg").primary().large().label("Large")),
                ),
            )
            .child(
                Section::new("アイコン・状態").child(
                    h_flex()
                        .gap_2()
                        .items_center()
                        .child(
                            Button::new("icon-only")
                                .icon(IconName::Heart)
                                .tooltip("アイコンのみ"),
                        )
                        .child(Button::new("icon-label").icon(IconName::Star).label("Star"))
                        .child(Button::new("disabled").label("Disabled").disabled(true))
                        .child(
                            Button::new("loading")
                                .primary()
                                .label(self.loading_label())
                                .loading(self.loading)
                                .on_click(cx.listener(Self::toggle_loading)),
                        )
                        .child(
                            Button::new("stop-loading")
                                .ghost()
                                .label("停止")
                                .disabled(!self.loading)
                                .on_click(cx.listener(Self::stop_loading)),
                        ),
                ),
            )
            .child(
                Section::new("カウンター").child(
                    h_flex()
                        .gap_2()
                        .items_center()
                        .child(
                            Button::new("decrement")
                                .outline()
                                .icon(IconName::Minus)
                                .disabled(self.count == 0)
                                .on_click(cx.listener(Self::decrement)),
                        )
                        .child(
                            div()
                                .w_12()
                                .text_center()
                                .text_lg()
                                .child(self.count.to_string()),
                        )
                        .child(
                            Button::new("increment")
                                .outline()
                                .icon(IconName::Plus)
                                .on_click(cx.listener(Self::increment)),
                        ),
                ),
            )
    }
}

// ============================================================
// class（状態とイベントハンドラ）
// ============================================================

const VARIANTS: [(&str, ButtonVariant); 8] = [
    ("Primary", ButtonVariant::Primary),
    ("Secondary", ButtonVariant::Secondary),
    ("Danger", ButtonVariant::Danger),
    ("Warning", ButtonVariant::Warning),
    ("Success", ButtonVariant::Success),
    ("Info", ButtonVariant::Info),
    ("Ghost", ButtonVariant::Ghost),
    ("Link", ButtonVariant::Link),
];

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

    fn loading_label(&self) -> &'static str {
        if self.loading {
            "Loading..."
        } else {
            "Loading を切替"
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
