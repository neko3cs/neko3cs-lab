use gpui::{
    AppContext as _, ClickEvent, Context, Entity, InteractiveElement as _, ParentElement as _,
    Render, StatefulInteractiveElement as _, Styled as _, Subscription, Window, div,
    prelude::FluentBuilder as _, px, rgb,
};
use gpui_component::{
    Disableable as _, Icon, IconName, StyledExt as _, TitleBar,
    button::{Button, ButtonVariants as _},
    checkbox::Checkbox,
    h_flex,
    input::{Input, InputEvent, InputState},
    v_flex,
};

use crate::{
    store::{Change, Store, Todo},
    updates::{self, Update},
};

const BLUE: u32 = 0x0f6cbd;
const INK: u32 = 0x242424;
const MUTED: u32 = 0x616161;
const BORDER: u32 = 0xe2e2e2;
const WHITE: u32 = 0xffffff;

#[derive(Clone, Copy, PartialEq)]
enum Filter {
    All,
    Open,
    Done,
}

impl Filter {
    fn title(self) -> &'static str {
        match self {
            Self::All => "すべてのタスク",
            Self::Open => "未完了のタスク",
            Self::Done => "完了したタスク",
        }
    }

    fn includes(self, todo: &Todo) -> bool {
        match self {
            Self::All => true,
            Self::Open => !todo.done,
            Self::Done => todo.done,
        }
    }
}

pub struct TodoView {
    db: Option<Store>,
    todos: Vec<Todo>,
    filter: Filter,
    input: Entity<InputState>,
    editing: Option<(i64, String)>,
    storage_error: Option<String>,
    update: Option<Update>,
    update_status: String,
    updating: bool,
    _input_events: Subscription,
}

impl TodoView {
    pub fn new(window: &mut Window, cx: &mut Context<Self>) -> Self {
        let input = cx.new(|cx| InputState::new(window, cx).placeholder("タスク名を入力"));
        let input_events =
            cx.subscribe_in(&input, window, |this, _, event, window, cx| match event {
                InputEvent::PressEnter { .. } => this.submit(window, cx),
                InputEvent::Change => cx.notify(),
                _ => {}
            });
        let (db, todos, storage_error) = match Store::open_default().and_then(|db| {
            let todos = db.list()?;
            Ok((db, todos))
        }) {
            Ok((db, todos)) => (Some(db), todos, None),
            Err(error) => (
                None,
                Vec::new(),
                Some(format!("保存先を開けませんでした。{error:#}")),
            ),
        };
        Self {
            db,
            todos,
            filter: Filter::All,
            input,
            editing: None,
            storage_error,
            update: None,
            update_status: String::new(),
            updating: false,
            _input_events: input_events,
        }
    }

    fn change(&mut self, change: Change, cx: &mut Context<Self>) -> bool {
        let Some(db) = self.db.as_mut() else {
            return false;
        };
        let saved = match db.change(change) {
            Ok(rows) => {
                self.todos = rows;
                self.storage_error = None;
                true
            }
            Err(error) => {
                self.storage_error = Some(format!("保存できませんでした。{error:#}"));
                if let Ok(rows) = db.list() {
                    self.todos = rows;
                }
                false
            }
        };
        cx.notify();
        saved
    }

    fn submit(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let input = self.input.read(cx);
        let value = input.value();
        let title = value.trim();
        if input.is_composing() || title.is_empty() {
            return;
        }
        let change = match self.editing {
            Some((id, _)) => Change::Rename(id, title.to_owned()),
            None => Change::Add(title.to_owned()),
        };
        if self.change(change, cx) {
            if self.editing.is_none() && self.filter == Filter::Done {
                self.filter = Filter::Open;
            }
            self.finish_editing(window, cx);
        }
    }

    fn begin_editing(&mut self, id: i64, window: &mut Window, cx: &mut Context<Self>) {
        if let Some(todo) = self.todos.iter().find(|todo| todo.id == id) {
            self.editing = Some((id, self.input.read(cx).value().to_string()));
            let title = todo.title.clone();
            self.set_input(title, window, cx);
        }
    }

    fn finish_editing(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let draft = self
            .editing
            .take()
            .map(|(_, draft)| draft)
            .unwrap_or_default();
        self.set_input(draft, window, cx);
    }

    fn set_input(&self, value: String, window: &mut Window, cx: &mut Context<Self>) {
        self.input.update(cx, |input, cx| {
            input.set_value(value, window, cx);
            input.focus(window, cx);
        });
        cx.notify();
    }

    fn run_update(
        &mut self,
        status: &str,
        work: impl FnOnce() -> anyhow::Result<Update> + Send + 'static,
        cx: &mut Context<Self>,
    ) {
        self.updating = true;
        self.update_status = status.to_owned();
        let task = cx.background_spawn(async move { work() });
        cx.spawn(async move |view, cx| {
            let result = task.await;
            let _ = view.update(cx, |this, cx| {
                this.updating = false;
                match result {
                    Ok(update) => {
                        this.update_status = match &update {
                            Update::Current => "最新版です。".into(),
                            #[cfg(windows)]
                            Update::Available(download) => {
                                format!("v{} を利用できます。", download.version())
                            }
                            #[cfg(windows)]
                            Update::Ready(pending) => {
                                format!("v{} の適用準備ができました。", pending.version())
                            }
                            #[cfg(target_os = "macos")]
                            Update::Available { version, .. } => {
                                format!("v{version} を利用できます。")
                            }
                        };
                        this.update = Some(update);
                    }
                    Err(error) => {
                        this.update_status = format!("更新を続けられませんでした。{error:#}")
                    }
                }
                cx.notify();
            });
        })
        .detach();
        cx.notify();
    }

    fn update_clicked(&mut self, _: &ClickEvent, _: &mut Window, cx: &mut Context<Self>) {
        if self.updating {
            return;
        }
        match self.update.take() {
            #[cfg(windows)]
            Some(Update::Available(download)) => {
                self.run_update("ダウンロード中…", move || download.download(), cx);
            }
            #[cfg(windows)]
            Some(Update::Ready(pending)) => {
                if self.editing.is_some() || !self.input.read(cx).value().trim().is_empty() {
                    self.update_status =
                        "入力を保存するか、入力欄を空にしてから再起動してください。".into();
                } else if let Err(error) = pending.restart() {
                    self.update_status = format!("再起動できませんでした。{error:#}");
                }
                self.update = Some(Update::Ready(pending));
                cx.notify();
            }
            #[cfg(target_os = "macos")]
            Some(Update::Available { version, url }) => {
                cx.open_url(&url);
                self.update = Some(Update::Available { version, url });
            }
            _ => self.run_update("更新を確認中…", updates::check, cx),
        }
    }

    fn render_task(&self, todo: &Todo, cx: &Context<Self>) -> impl gpui::IntoElement {
        let id = todo.id;
        let key = id as usize;
        h_flex()
            .gap_2()
            .items_center()
            .p_3()
            .rounded_lg()
            .bg(rgb(WHITE))
            .border_1()
            .border_color(rgb(BORDER))
            .child(
                Checkbox::new(("complete", key))
                    .checked(todo.done)
                    .accessibility_label(todo.title.clone())
                    .on_click(cx.listener(move |this, _, window, cx| {
                        if this.change(Change::Toggle(id), cx) && this.filter != Filter::All {
                            this.input.update(cx, |input, cx| input.focus(window, cx));
                        }
                    })),
            )
            .child(
                div()
                    .flex_1()
                    .min_w_0()
                    .text_ellipsis()
                    .overflow_hidden()
                    .whitespace_nowrap()
                    .when(todo.done, |text| text.text_color(rgb(MUTED)).line_through())
                    .child(todo.title.clone()),
            )
            .child(
                Button::new(("edit", key))
                    .ghost()
                    .label("編集")
                    .accessibility_label(format!("{} を編集", todo.title))
                    .disabled(self.editing.is_some())
                    .on_click(cx.listener(move |this, _, window, cx| {
                        this.begin_editing(id, window, cx);
                    })),
            )
            .child(
                Button::new(("remove", key))
                    .ghost()
                    .label("削除")
                    .accessibility_label(format!("{} を削除", todo.title))
                    .disabled(
                        self.editing
                            .as_ref()
                            .is_some_and(|(editing_id, _)| *editing_id == id),
                    )
                    .on_click(cx.listener(move |this, _, window, cx| {
                        if this.change(Change::Remove(id), cx) {
                            this.input.update(cx, |input, cx| input.focus(window, cx));
                        }
                    })),
            )
    }

    fn update_button_label(&self) -> &'static str {
        match &self.update {
            #[cfg(windows)]
            Some(Update::Available(_)) => "ダウンロード",
            #[cfg(windows)]
            Some(Update::Ready(_)) => "再起動して適用",
            #[cfg(target_os = "macos")]
            Some(Update::Available { .. }) => "DMG をダウンロード",
            _ => "更新を確認",
        }
    }
}

impl Render for TodoView {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl gpui::IntoElement {
        let complete = self.todos.iter().filter(|todo| todo.done).count();
        let open = self.todos.len() - complete;
        let counts = [
            (Filter::All, "すべて", self.todos.len()),
            (Filter::Open, "未完了", open),
            (Filter::Done, "完了", complete),
        ];
        let editing = self.editing.is_some();
        let can_submit = self.db.is_some() && !self.input.read(cx).value().trim().is_empty();
        let shown = self.todos.iter().filter(|todo| self.filter.includes(todo));
        let has_rows = shown.clone().next().is_some();

        v_flex()
            .size_full()
            .bg(rgb(0xf6f6f6))
            .text_color(rgb(INK))
            .child(TitleBar::new().child(
                h_flex().gap_2().text_sm().font_semibold()
                    .child(Icon::new(gpui_kit_assets::IconName::ListTodo).text_color(rgb(BLUE)))
                    .child("GPUI ToDo"),
            ))
            .child(
                h_flex().flex_1().min_h_0()
                    .child(
                        v_flex().w(px(185.)).h_full().flex_shrink_0().px_3().py_5().gap_2()
                            .bg(rgb(0xf0f0f0)).border_r_1().border_color(rgb(BORDER))
                            .child(div().px_2().pb_2().text_sm().font_semibold().child("タスクリスト"))
                            .children(counts.map(|(filter, label, count)| {
                                let active = filter == self.filter;
                                h_flex().gap_1().items_center()
                                    .child(div().w(px(3.)).h(px(17.)).rounded_full()
                                        .when(active, |element| element.bg(rgb(BLUE))))
                                    .child(
                                        Button::new(label).ghost().flex_1().accessibility_label(format!("{label} {count} 件"))
                                            .when(active, |button| button.bg(rgb(0xe2edf8)))
                                            .child(h_flex().w_full().justify_between().gap_2()
                                                .child(label)
                                                .child(div().text_color(rgb(MUTED)).child(count.to_string())))
                                            .on_click(cx.listener(move |this, _, _, cx| {
                                                this.filter = filter;
                                                cx.notify();
                                            })),
                                    )
                            }))
                            .child(div().flex_1())
                            .child(div().px_2().text_xs().text_color(rgb(MUTED))
                                .child(concat!("バージョン ", env!("CARGO_PKG_VERSION")))),
                    )
                    .child(
                        v_flex().flex_1().min_w_0().min_h_0().h_full().px_6().pt_6().gap_4()
                            .child(v_flex().gap_1()
                                .child(div().text_size(px(29.)).font_semibold().child(self.filter.title()))
                                .child(div().text_sm().text_color(rgb(MUTED))
                                    .child(format!("未完了 {open} 件 ・ 完了 {complete} 件"))))
                            .child(
                                h_flex().gap_2().p_3().items_center().rounded_lg().bg(rgb(WHITE))
                                    .border_1().border_color(rgb(BORDER))
                                    .child(div().flex_1().min_w_0().child(Input::new(&self.input).aria_label("タスク名").disabled(self.db.is_none())))
                                    .child(Button::new("submit").primary().disabled(!can_submit)
                                        .when(!editing, |button| button.icon(IconName::Plus))
                                        .label(if editing { "保存" } else { "追加" })
                                        .on_click(cx.listener(|this, _, window, cx| this.submit(window, cx))))
                                    .when(editing, |row| row.child(
                                        Button::new("cancel").ghost().label("キャンセル")
                                            .on_click(cx.listener(|this, _, window, cx| this.finish_editing(window, cx))),
                                    )),
                            )
                            .when_some(self.storage_error.clone(), |panel, error| {
                                panel.child(div().text_sm().text_color(rgb(0xa4262c)).child(error))
                            })
                            .child(
                                v_flex().id(("tasks", self.filter as usize)).flex_1().min_h_0()
                                    .overflow_y_scroll().gap_2()
                                    .children(shown.map(|todo| self.render_task(todo, cx)))
                                    .when(!has_rows && self.db.is_some(), |list| list.child(
                                        v_flex().items_center().justify_center().gap_3().min_h(px(160.))
                                            .rounded_lg().border_1().border_color(rgb(BORDER)).bg(rgb(WHITE))
                                            .child(Icon::new(gpui_kit_assets::IconName::ListTodo).size(px(24.)).text_color(rgb(BLUE)))
                                            .child(div().text_sm().text_color(rgb(MUTED)).child(
                                                match self.filter {
                                                    Filter::All => "タスクを追加すると、ここに表示されます。",
                                                    Filter::Open => "未完了のタスクはありません。",
                                                    Filter::Done => "完了したタスクはありません。",
                                                },
                                            )),
                                    )),
                            )
                            .child(
                                h_flex().gap_3().items_center().justify_between().py_3()
                                    .border_t_1().border_color(rgb(BORDER))
                                    .child(div().flex_1().min_w_0().text_sm().text_color(rgb(MUTED))
                                        .child(self.update_status.clone()))
                                    .child(Button::new("update").outline().flex_shrink_0()
                                        .icon(IconName::RefreshCw).label(self.update_button_label())
                                        .disabled(self.updating)
                                        .on_click(cx.listener(Self::update_clicked))),
                            ),
                    ),
            )
    }
}
