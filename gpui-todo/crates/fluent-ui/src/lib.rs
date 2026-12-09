//! Reusable Fluent-inspired styling and controls for GPUI applications.

use gpui::{
    App, ClickEvent, Div, ElementId, ParentElement as _, SharedString, Styled as _, Window, div,
    prelude::FluentBuilder as _, px, rgb,
};
use gpui_component::{
    Theme, ThemeMode,
    button::{Button, ButtonVariants as _},
    h_flex,
};

pub const ACCENT: u32 = 0x0f6cbd;
pub const TEXT: u32 = 0x242424;
pub const MUTED_TEXT: u32 = 0x616161;
pub const OUTLINE: u32 = 0xe2e2e2;
pub const CANVAS: u32 = 0xf6f6f6;
pub const SIDEBAR: u32 = 0xf0f0f0;

/// Applies the light palette after the application has initialized GPUI Component.
pub fn apply_light_theme(cx: &mut App) {
    Theme::change(ThemeMode::Light, None, cx);
    Theme::update(cx, |theme| {
        theme.colors.primary = rgb(ACCENT).into();
        theme.colors.ring = rgb(ACCENT).into();
        theme.colors.button_primary = rgb(ACCENT).into();
        theme.colors.button_primary_hover = rgb(0x115ea3).into();
        theme.colors.button_primary_active = rgb(0x0c3b5e).into();
    });
}

/// Applies the card surface to any div while leaving layout and content to the caller.
pub fn card(content: Div) -> Div {
    content
        .rounded_lg()
        .bg(rgb(0xffffff))
        .border_1()
        .border_color(rgb(OUTLINE))
}

/// Renders a navigation button with a selection indicator and secondary text.
pub fn navigation_item(
    id: impl Into<ElementId>,
    title: impl Into<SharedString>,
    secondary: impl Into<SharedString>,
    accessibility_label: impl Into<SharedString>,
    selected: bool,
    on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> Div {
    h_flex()
        .gap_1()
        .items_center()
        .child(
            div()
                .w(px(3.))
                .h(px(17.))
                .rounded_full()
                .when(selected, |indicator| indicator.bg(rgb(ACCENT))),
        )
        .child(
            Button::new(id)
                .ghost()
                .flex_1()
                .accessibility_label(accessibility_label)
                .when(selected, |button| button.bg(rgb(0xe2edf8)))
                .child(
                    h_flex()
                        .w_full()
                        .justify_between()
                        .gap_2()
                        .child(title.into())
                        .child(div().text_color(rgb(MUTED_TEXT)).child(secondary.into())),
                )
                .on_click(on_click),
        )
}
