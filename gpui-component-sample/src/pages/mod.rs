mod accordion;
mod button;
mod dialog;
mod table;

pub use accordion::AccordionPage;
pub use button::ButtonPage;
pub use dialog::DialogPage;
pub use table::TablePage;

use gpui::ElementId;
use gpui_component::{
    WindowExt as _,
    button::{Button, ButtonVariants as _},
};

/// ダイアログを閉じるだけのボタン
pub(crate) fn close_button(id: impl Into<ElementId>, label: &'static str, primary: bool) -> Button {
    let button = Button::new(id)
        .label(label)
        .on_click(|_, window, cx| window.close_dialog(cx));
    if primary {
        button.primary()
    } else {
        button.outline()
    }
}
