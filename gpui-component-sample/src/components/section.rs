use gpui::{
    AnyElement, App, IntoElement, ParentElement, RenderOnce, SharedString, Styled as _, Window, div,
};
use gpui_component::v_flex;

use crate::styles::AppStyles as _;

/// 見出し付きのセクション（Angular の子コンポーネントに相当）
///
/// `Section::new("見出し").child(...)` のように、通常の要素と同じ感覚で子を追加できる。
#[derive(IntoElement)]
pub struct Section {
    title: SharedString,
    children: Vec<AnyElement>,
}

impl Section {
    pub fn new(title: impl Into<SharedString>) -> Self {
        Self {
            title: title.into(),
            children: Vec::new(),
        }
    }
}

impl ParentElement for Section {
    fn extend(&mut self, elements: impl IntoIterator<Item = AnyElement>) {
        self.children.extend(elements);
    }
}

impl RenderOnce for Section {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        v_flex()
            .gap_2()
            .child(div().section_title(cx).child(self.title))
            .children(self.children)
    }
}
