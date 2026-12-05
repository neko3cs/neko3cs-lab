use gpui::{
    Context, IntoElement, ParentElement as _, Render, SharedString, Styled as _, Window, div,
};
use gpui_component::{
    ActiveTheme as _, Disableable as _, IconName, Sizable as _, StyledExt as _, WindowExt as _,
    button::{Button, ButtonVariant, ButtonVariants as _},
    h_flex,
    notification::Notification,
    v_flex,
};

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
}

fn section(title: &str, cx: &Context<ButtonPage>) -> gpui::Div {
    v_flex().gap_2().child(
        div()
            .text_sm()
            .font_semibold()
            .text_color(cx.theme().muted_foreground)
            .child(SharedString::from(title.to_string())),
    )
}

impl Render for ButtonPage {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let variants = [
            ("Primary", ButtonVariant::Primary),
            ("Secondary", ButtonVariant::Secondary),
            ("Danger", ButtonVariant::Danger),
            ("Warning", ButtonVariant::Warning),
            ("Success", ButtonVariant::Success),
            ("Info", ButtonVariant::Info),
            ("Ghost", ButtonVariant::Ghost),
            ("Link", ButtonVariant::Link),
        ];

        v_flex()
            .gap_6()
            .child(
                section("バリアント（クリックで通知）", cx).child(
                    h_flex()
                        .gap_2()
                        .flex_wrap()
                        .children(variants.map(|(label, variant)| {
                            Button::new(label)
                                .label(label)
                                .with_variant(variant)
                                .on_click(move |_, window, cx| {
                                    window.push_notification(
                                        Notification::info(format!(
                                            "{label} ボタンがクリックされました"
                                        )),
                                        cx,
                                    );
                                })
                        })),
                ),
            )
            .child(
                section("アウトライン", cx).child(
                    h_flex()
                        .gap_2()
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
                section("サイズ", cx).child(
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
                section("アイコン・状態", cx).child(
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
                                .label(if self.loading {
                                    "Loading..."
                                } else {
                                    "Loading を切替"
                                })
                                .loading(self.loading)
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.loading = !this.loading;
                                    cx.notify();
                                })),
                        )
                        .child(
                            Button::new("stop-loading")
                                .ghost()
                                .label("停止")
                                .disabled(!self.loading)
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.loading = false;
                                    cx.notify();
                                })),
                        ),
                ),
            )
            .child(
                section("カウンター", cx).child(
                    h_flex()
                        .gap_2()
                        .items_center()
                        .child(
                            Button::new("decrement")
                                .outline()
                                .icon(IconName::Minus)
                                .disabled(self.count == 0)
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.count = this.count.saturating_sub(1);
                                    cx.notify();
                                })),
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
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.count += 1;
                                    cx.notify();
                                })),
                        ),
                ),
            )
    }
}
