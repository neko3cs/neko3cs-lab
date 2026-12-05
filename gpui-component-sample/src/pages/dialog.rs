use crate::pages::close_button;
use gpui::{
    AppContext as _, Context, Entity, IntoElement, ParentElement as _, Render, Styled as _, Window,
    div, px,
};
use gpui_component::{
    ActiveTheme as _, IconName, WindowExt as _,
    button::{Button, ButtonVariants as _},
    dialog::DialogFooter,
    h_flex,
    input::{Input, InputState},
    notification::Notification,
    v_flex,
};

pub struct DialogPage {
    name_input: Entity<InputState>,
    last_result: String,
}

impl DialogPage {
    pub fn new(window: &mut Window, cx: &mut Context<Self>) -> Self {
        Self {
            name_input: cx.new(|cx| InputState::new(window, cx).placeholder("あなたの名前")),
            last_result: "まだ何も操作していません".to_string(),
        }
    }

    /// 閉じるボタンだけのシンプルなダイアログ
    fn open_info(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        window.open_dialog(cx, |dialog, _, _| {
            dialog
                .title("お知らせ")
                .child("これは gpui-component の Dialog です。右上の × や Esc キー、背景クリックでも閉じられます。")
                .footer(
                    DialogFooter::new()
                        .child(close_button("close", "閉じる", true)),
                )
        });
    }

    /// OK / キャンセルを持つ確認ダイアログ
    fn open_confirm(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let page = cx.entity();
        window.open_alert_dialog(cx, move |alert, _, _| {
            let ok_page = page.clone();
            let cancel_page = page.clone();
            alert
                .confirm()
                .title("ファイルを削除しますか？")
                .description(
                    "この操作は取り消せません（サンプルなので実際には何も削除されません）。",
                )
                .ok_text("削除")
                .cancel_text("キャンセル")
                .on_ok(move |_, window, cx| {
                    ok_page.update(cx, |this, cx| {
                        this.last_result = "確認ダイアログ: 削除が選ばれました".into();
                        cx.notify();
                    });
                    window.push_notification(Notification::success("削除しました"), cx);
                    true
                })
                .on_cancel(move |_, _, cx| {
                    cancel_page.update(cx, |this, cx| {
                        this.last_result = "確認ダイアログ: キャンセルされました".into();
                        cx.notify();
                    });
                    true
                })
        });
    }

    /// 入力欄を持つフォームダイアログ
    fn open_form(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.name_input
            .update(cx, |state, cx| state.set_value("", window, cx));

        let page = cx.entity();
        let input = self.name_input.clone();
        window.open_dialog(cx, move |dialog, _, _| {
            let page = page.clone();
            let value_input = input.clone();
            dialog
                .title("名前を入力")
                .w(px(400.))
                .child(
                    v_flex()
                        .gap_2()
                        .child("お名前を教えてください")
                        .child(Input::new(&input)),
                )
                .footer(
                    DialogFooter::new()
                        .child(close_button("cancel", "キャンセル", false))
                        .child(Button::new("submit").primary().label("送信").on_click(
                            move |_, window, cx| {
                                let name = value_input.read(cx).value().trim().to_string();
                                let name = if name.is_empty() {
                                    "名無し".to_string()
                                } else {
                                    name
                                };
                                page.update(cx, |this, cx| {
                                    this.last_result = format!("フォーム: こんにちは、{name} さん");
                                    cx.notify();
                                });
                                window.close_dialog(cx);
                                window.push_notification(
                                    Notification::success(format!("こんにちは、{name} さん！")),
                                    cx,
                                );
                            },
                        )),
                )
        });
    }

    /// 画面端から出てくるシート
    fn open_sheet(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        window.open_sheet(cx, |sheet, _, _| {
            sheet.title("シート").size(px(360.)).child(
                v_flex()
                    .gap_2()
                    .child("Sheet は画面の端からスライドして表示されるパネルです。")
                    .child("設定画面や詳細表示などに使えます。"),
            )
        });
    }
}

impl Render for DialogPage {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        v_flex()
            .gap_4()
            .child(
                h_flex()
                    .gap_2()
                    .flex_wrap()
                    .child(
                        Button::new("info-dialog")
                            .outline()
                            .icon(IconName::Info)
                            .label("シンプルなダイアログ")
                            .on_click(
                                cx.listener(|this, _, window, cx| this.open_info(window, cx)),
                            ),
                    )
                    .child(
                        Button::new("confirm-dialog")
                            .danger()
                            .icon(IconName::TriangleAlert)
                            .label("確認ダイアログ")
                            .on_click(
                                cx.listener(|this, _, window, cx| this.open_confirm(window, cx)),
                            ),
                    )
                    .child(
                        Button::new("form-dialog")
                            .primary()
                            .icon(IconName::User)
                            .label("フォームダイアログ")
                            .on_click(
                                cx.listener(|this, _, window, cx| this.open_form(window, cx)),
                            ),
                    )
                    .child(
                        Button::new("sheet")
                            .outline()
                            .icon(IconName::PanelRight)
                            .label("シートを開く")
                            .on_click(
                                cx.listener(|this, _, window, cx| this.open_sheet(window, cx)),
                            ),
                    ),
            )
            .child(
                div()
                    .text_sm()
                    .text_color(cx.theme().muted_foreground)
                    .child(format!("結果: {}", self.last_result)),
            )
    }
}
