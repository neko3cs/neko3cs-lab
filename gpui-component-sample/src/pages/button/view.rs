//! Button ページの見た目（Angular の component.html に相当）
//!
//! ここでは要素の組み立てだけを行い、状態の変更は `mod.rs` のメソッドに任せる。

use gpui::{Context, IntoElement, ParentElement as _, Render, Styled as _, Window, div};
use gpui_component::{
    Disableable as _, IconName, Sizable as _,
    button::{Button, ButtonVariant, ButtonVariants as _},
    h_flex, v_flex,
};

use super::{ButtonPage, notify_clicked};
use crate::{components::Section, styles::AppStyles as _};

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

impl Render for ButtonPage {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        v_flex()
            .gap_6()
            .child(Section::new("バリアント（クリックで通知）").child(self.variants()))
            .child(Section::new("アウトライン").child(self.outlines()))
            .child(Section::new("サイズ").child(self.sizes()))
            .child(Section::new("アイコン・状態").child(self.states(cx)))
            .child(Section::new("カウンター").child(self.counter(cx)))
    }
}

impl ButtonPage {
    fn variants(&self) -> impl IntoElement {
        h_flex()
            .button_row()
            .flex_wrap()
            .children(VARIANTS.map(|(label, variant)| {
                Button::new(label)
                    .label(label)
                    .with_variant(variant)
                    .on_click(move |_, window, cx| notify_clicked(label, window, cx))
            }))
    }

    fn outlines(&self) -> impl IntoElement {
        h_flex()
            .button_row()
            .child(
                Button::new("o-primary")
                    .primary()
                    .outline()
                    .label("Primary"),
            )
            .child(Button::new("o-danger").danger().outline().label("Danger"))
            .child(Button::new("o-default").outline().label("Default"))
    }

    fn sizes(&self) -> impl IntoElement {
        h_flex()
            .button_row()
            .child(Button::new("xs").primary().xsmall().label("XSmall"))
            .child(Button::new("sm").primary().small().label("Small"))
            .child(Button::new("md").primary().label("Medium"))
            .child(Button::new("lg").primary().large().label("Large"))
    }

    fn states(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let loading_label = if self.loading {
            "Loading..."
        } else {
            "Loading を切替"
        };

        h_flex()
            .button_row()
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
                    .label(loading_label)
                    .loading(self.loading)
                    .on_click(cx.listener(Self::toggle_loading)),
            )
            .child(
                Button::new("stop-loading")
                    .ghost()
                    .label("停止")
                    .disabled(!self.loading)
                    .on_click(cx.listener(Self::stop_loading)),
            )
    }

    fn counter(&self, cx: &mut Context<Self>) -> impl IntoElement {
        h_flex()
            .button_row()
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
            )
    }
}
