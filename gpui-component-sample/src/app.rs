//! アプリ全体のビュー。左にサイドメニュー、右に選択中のページを表示する。

use gpui::{
    AnyElement, AppContext as _, ClickEvent, Context, Entity, IntoElement, ParentElement as _,
    Render, Styled as _, Window, div, prelude::FluentBuilder as _,
};
use gpui_component::{
    ActiveTheme as _, IconName, StyledExt as _, Theme, ThemeMode, TitleBar,
    button::{Button, ButtonVariants as _},
    h_flex,
    sidebar::{
        Sidebar, SidebarFooter, SidebarGroup, SidebarHeader, SidebarMenu, SidebarMenuItem,
        SidebarToggleButton,
    },
    v_flex,
};

use crate::pages::{AccordionPage, ButtonPage, DialogPage, TablePage};

impl Render for Gallery {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let is_dark = cx.theme().mode.is_dark();

        v_flex()
            .size_full()
            .bg(cx.theme().background)
            .text_color(cx.theme().foreground)
            // OS 標準のタイトルバーは透明にして、テーマに追従する TitleBar を自前で描画する
            .child(
                TitleBar::new().child(
                    div()
                        .text_sm()
                        .text_color(cx.theme().muted_foreground)
                        .child("GPUI Component Sample"),
                ),
            )
            .child(
                h_flex()
                    .flex_1()
                    .min_h_0()
                    .w_full()
                    // サイドメニュー
                    .child(
                        Sidebar::new("sidebar")
                            .collapsed(self.collapsed)
                            .header(SidebarHeader::new().child(
                                h_flex().gap_2().child(IconName::Frame).when(
                                    !self.collapsed,
                                    |this| {
                                        this.child(div().font_semibold().child("GPUI Component"))
                                    },
                                ),
                            ))
                            .child(SidebarGroup::new("Controls").child(
                                SidebarMenu::new().children(Page::ALL.map(|page| {
                                    SidebarMenuItem::new(page.label())
                                        .icon(page.icon())
                                        .active(self.active == page)
                                        .on_click(cx.listener(move |this, _, _, cx| {
                                            this.select_page(page, cx)
                                        }))
                                })),
                            ))
                            .footer(
                                SidebarFooter::new().child(
                                    Button::new("theme-toggle")
                                        .ghost()
                                        .icon(if is_dark {
                                            IconName::Sun
                                        } else {
                                            IconName::Moon
                                        })
                                        .when(!self.collapsed, |this| {
                                            this.label(if is_dark {
                                                "Light モード"
                                            } else {
                                                "Dark モード"
                                            })
                                        })
                                        .on_click(cx.listener(Self::toggle_theme)),
                                ),
                            ),
                    )
                    // ページ
                    .child(
                        v_flex()
                            .flex_1()
                            .h_full()
                            .overflow_hidden()
                            .child(
                                h_flex()
                                    .gap_3()
                                    .px_4()
                                    .py_3()
                                    .border_b_1()
                                    .border_color(cx.theme().border)
                                    .child(
                                        SidebarToggleButton::new()
                                            .collapsed(self.collapsed)
                                            .on_click(cx.listener(Self::toggle_sidebar)),
                                    )
                                    .child(
                                        v_flex()
                                            .child(
                                                div()
                                                    .text_lg()
                                                    .font_semibold()
                                                    .child(self.active.label()),
                                            )
                                            .child(
                                                div()
                                                    .text_sm()
                                                    .text_color(cx.theme().muted_foreground)
                                                    .child(self.active.description()),
                                            ),
                                    ),
                            )
                            .child(
                                div()
                                    .flex_1()
                                    .overflow_hidden()
                                    .p_4()
                                    .child(self.active_page()),
                            ),
                    ),
            )
    }
}

pub struct Gallery {
    active: Page,
    collapsed: bool,
    table: Entity<TablePage>,
    accordion: Entity<AccordionPage>,
    button: Entity<ButtonPage>,
    dialog: Entity<DialogPage>,
}

impl Gallery {
    pub fn new(window: &mut Window, cx: &mut Context<Self>) -> Self {
        Self {
            active: Page::Table,
            collapsed: false,
            table: cx.new(|cx| TablePage::new(window, cx)),
            accordion: cx.new(|_| AccordionPage::new()),
            button: cx.new(|_| ButtonPage::new()),
            dialog: cx.new(|cx| DialogPage::new(window, cx)),
        }
    }

    fn active_page(&self) -> AnyElement {
        match self.active {
            Page::Table => self.table.clone().into_any_element(),
            Page::Accordion => self.accordion.clone().into_any_element(),
            Page::Button => self.button.clone().into_any_element(),
            Page::Dialog => self.dialog.clone().into_any_element(),
        }
    }

    fn select_page(&mut self, page: Page, cx: &mut Context<Self>) {
        self.active = page;
        cx.notify();
    }

    fn toggle_sidebar(&mut self, _: &ClickEvent, _: &mut Window, cx: &mut Context<Self>) {
        self.collapsed = !self.collapsed;
        cx.notify();
    }

    fn toggle_theme(&mut self, _: &ClickEvent, window: &mut Window, cx: &mut Context<Self>) {
        let mode = if cx.theme().mode.is_dark() {
            ThemeMode::Light
        } else {
            ThemeMode::Dark
        };
        Theme::change(mode, Some(window), cx);
        window.refresh();
    }
}

/// サイドメニューで切り替えるページ
#[derive(Clone, Copy, PartialEq, Eq)]
enum Page {
    Table,
    Accordion,
    Button,
    Dialog,
}

impl Page {
    const ALL: [Page; 4] = [Page::Table, Page::Accordion, Page::Button, Page::Dialog];

    fn label(self) -> &'static str {
        match self {
            Page::Table => "Table",
            Page::Accordion => "Accordion",
            Page::Button => "Button",
            Page::Dialog => "Dialog",
        }
    }

    fn description(self) -> &'static str {
        match self {
            Page::Table => "ソート・行選択ができるデータテーブル。ダイアログから行を追加できます。",
            Page::Accordion => {
                "折りたたみ可能なコンテンツ。単一展開 / 複数展開を切り替えられます。"
            }
            Page::Button => "バリアント・サイズ・状態ごとのボタン。クリックで通知を表示します。",
            Page::Dialog => "ダイアログ / 確認ダイアログ / 入力フォーム / シートを開きます。",
        }
    }

    fn icon(self) -> IconName {
        match self {
            Page::Table => IconName::LayoutDashboard,
            Page::Accordion => IconName::ChevronsUpDown,
            Page::Button => IconName::SquareTerminal,
            Page::Dialog => IconName::GalleryVerticalEnd,
        }
    }
}
