use gpui::{
    ClickEvent, Context, IntoElement, ParentElement as _, Render, Styled as _, Window, div, px,
};
use gpui_component::{
    ActiveTheme as _, IconName, StyledExt as _,
    accordion::Accordion,
    button::{Button, ButtonVariants as _},
    h_flex, v_flex,
};

impl Render for AccordionPage {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let mut faq = Accordion::new("faq")
            .multiple(self.multiple)
            .on_toggle_click(cx.listener(Self::on_toggle));
        for (ix, (title, body)) in FAQ.iter().enumerate() {
            let open = self.open_items.contains(&ix);
            faq = faq.item(|item| {
                item.icon(IconName::Info)
                    .title(*title)
                    .open(open)
                    .child(*body)
            });
        }

        v_flex()
            .gap_4()
            .max_w(px(640.))
            .child(
                h_flex()
                    .gap_2()
                    .child(
                        Button::new("single")
                            .label("単一展開")
                            .when_selected(!self.multiple)
                            .on_click(cx.listener(Self::select_single)),
                    )
                    .child(
                        Button::new("multiple")
                            .label("複数展開")
                            .when_selected(self.multiple)
                            .on_click(cx.listener(Self::select_multiple)),
                    ),
            )
            .child(faq)
            .child(
                div()
                    .text_sm()
                    .text_color(cx.theme().muted_foreground)
                    .child(format!("開いている項目: {}", self.open_text())),
            )
            .child(
                v_flex()
                    .gap_2()
                    .child(div().font_semibold().child("枠線なし・無効化された項目"))
                    .child(
                        Accordion::new("plain")
                            .bordered(false)
                            .item(|item| {
                                item.title("通常の項目").child(
                                    "bordered(false) を指定すると枠線のないスタイルになります。",
                                )
                            })
                            .item(|item| {
                                item.title("無効化された項目（開けません）")
                                    .disabled(true)
                                    .child("表示されません")
                            }),
                    ),
            )
    }
}

const FAQ: [(&str, &str); 4] = [
    (
        "GPUI とは？",
        "Zed エディタのために開発された、GPU で描画する Rust 製の UI フレームワークです。",
    ),
    (
        "gpui-component とは？",
        "GPUI の上に作られた UI コンポーネント集です。ボタン・テーブル・ダイアログなどが揃っています。",
    ),
    (
        "対応プラットフォームは？",
        "macOS / Windows / Linux に対応しています。WebAssembly でも動作します。",
    ),
    (
        "ライセンスは？",
        "gpui-component は Apache-2.0 ライセンスで公開されています。",
    ),
];

pub struct AccordionPage {
    multiple: bool,
    open_items: Vec<usize>,
}

impl AccordionPage {
    pub fn new() -> Self {
        Self {
            multiple: false,
            open_items: vec![0],
        }
    }

    /// 開いている項目のタイトルを「, 」区切りで返す
    fn open_text(&self) -> String {
        if self.open_items.is_empty() {
            return "なし".to_string();
        }
        self.open_items
            .iter()
            .map(|ix| FAQ[*ix].0)
            .collect::<Vec<_>>()
            .join(", ")
    }

    fn on_toggle(&mut self, open: &[usize], _: &mut Window, cx: &mut Context<Self>) {
        self.open_items = open.to_vec();
        self.open_items.sort_unstable();
        cx.notify();
    }

    fn select_single(&mut self, _: &ClickEvent, _: &mut Window, cx: &mut Context<Self>) {
        self.multiple = false;
        self.open_items.truncate(1);
        cx.notify();
    }

    fn select_multiple(&mut self, _: &ClickEvent, _: &mut Window, cx: &mut Context<Self>) {
        self.multiple = true;
        cx.notify();
    }
}

/// 選択状態に応じてボタンのバリアントを切り替える小さなヘルパー
trait WhenSelected {
    fn when_selected(self, selected: bool) -> Self;
}

impl WhenSelected for Button {
    fn when_selected(self, selected: bool) -> Self {
        if selected {
            self.primary()
        } else {
            self.outline()
        }
    }
}
