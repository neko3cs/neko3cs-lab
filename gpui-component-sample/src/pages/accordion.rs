use gpui::{Context, IntoElement, ParentElement as _, Render, Styled as _, Window, div, px};
use gpui_component::{
    ActiveTheme as _, IconName, StyledExt as _,
    accordion::Accordion,
    button::{Button, ButtonVariants as _},
    h_flex, v_flex,
};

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
}

impl Render for AccordionPage {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let mut accordion = Accordion::new("faq")
            .multiple(self.multiple)
            .on_toggle_click(cx.listener(|this, open: &[usize], _, cx| {
                this.open_items = open.to_vec();
                this.open_items.sort_unstable();
                cx.notify();
            }));

        for (ix, (title, body)) in FAQ.iter().enumerate() {
            let open = self.open_items.contains(&ix);
            accordion = accordion.item(|item| {
                item.icon(IconName::Info)
                    .title(*title)
                    .open(open)
                    .child(*body)
            });
        }

        let open_text = if self.open_items.is_empty() {
            "なし".to_string()
        } else {
            self.open_items
                .iter()
                .map(|ix| FAQ[*ix].0)
                .collect::<Vec<_>>()
                .join(", ")
        };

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
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.multiple = false;
                                this.open_items.truncate(1);
                                cx.notify();
                            })),
                    )
                    .child(
                        Button::new("multiple")
                            .label("複数展開")
                            .when_selected(self.multiple)
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.multiple = true;
                                cx.notify();
                            })),
                    ),
            )
            .child(accordion)
            .child(
                div()
                    .text_sm()
                    .text_color(cx.theme().muted_foreground)
                    .child(format!("開いている項目: {open_text}")),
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
