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

use gpui_todo_fluent_ui::{
    ACCENT, CANVAS, MUTED_TEXT, OUTLINE, SIDEBAR, TEXT, card, navigation_item,
};

use crate::{
    utils::updates::{self, Update},
    viewmodel::{Filter, Todo, TodoViewModel},
};

impl Filter {
    fn title(self) -> &'static str {
        match self {
            Self::All => "すべてのタスク",
            Self::Open => "未完了のタスク",
            Self::Done => "完了したタスク",
        }
    }
}

pub struct TodoView {
    model: TodoViewModel,
    input: Entity<InputState>,
    update: Option<Update>,
    update_status: String,
    updating: bool,
    _input_events: Subscription,
}

impl TodoView {
    pub fn new(model: TodoViewModel, window: &mut Window, cx: &mut Context<Self>) -> Self {
        let input = cx.new(|cx| InputState::new(window, cx).placeholder("タスク名を入力"));
        let input_events = cx.subscribe_in(&input, window, Self::on_input_event);
        Self {
            model,
            input,
            update: None,
            update_status: String::new(),
            updating: false,
            _input_events: input_events,
        }
    }

    fn on_input_event(
        &mut self,
        _: &Entity<InputState>,
        event: &InputEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        match event {
            InputEvent::PressEnter { .. } => self.submit(window, cx),
            InputEvent::Change => cx.notify(),
            _ => {}
        }
    }

    fn submit(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let input = self.input.read(cx);
        if input.is_composing() {
            return;
        }
        if self.model.submit(&input.value()) {
            self.finish_editing(window, cx);
        }
        cx.notify();
    }

    fn begin_editing(&mut self, id: i64, window: &mut Window, cx: &mut Context<Self>) {
        let draft = self.input.read(cx).value().to_string();
        if let Some(title) = self.model.begin_editing(id, draft) {
            self.set_input(title, window, cx);
        }
    }

    fn finish_editing(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let draft = self.model.finish_editing();
        self.set_input(draft, window, cx);
    }

    fn select_filter(&mut self, filter: Filter, cx: &mut Context<Self>) {
        self.model.set_filter(filter);
        cx.notify();
    }

    fn toggle_task(&mut self, id: i64, window: &mut Window, cx: &mut Context<Self>) {
        if self.model.toggle(id) && self.model.filter() != Filter::All {
            self.input.update(cx, |input, cx| input.focus(window, cx));
        }
        cx.notify();
    }

    fn remove_task(&mut self, id: i64, window: &mut Window, cx: &mut Context<Self>) {
        if self.model.remove(id) {
            self.input.update(cx, |input, cx| input.focus(window, cx));
        }
        cx.notify();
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
                if self.model.editing_id().is_some()
                    || !self.input.read(cx).value().trim().is_empty()
                {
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
        card(h_flex().gap_2().items_center().p_3())
            .child(
                Checkbox::new(("complete", key))
                    .checked(todo.done)
                    .debug_selector(|| format!("complete:{}", todo.title))
                    .accessibility_label(todo.title.clone())
                    .on_click(
                        cx.listener(move |this, _, window, cx| this.toggle_task(id, window, cx)),
                    ),
            )
            .child(
                div()
                    .flex_1()
                    .min_w_0()
                    .text_ellipsis()
                    .overflow_hidden()
                    .whitespace_nowrap()
                    .when(todo.done, |text| {
                        text.text_color(rgb(MUTED_TEXT)).line_through()
                    })
                    .child(todo.title.clone()),
            )
            .child(
                Button::new(("edit", key))
                    .ghost()
                    .label("編集")
                    .debug_selector(|| format!("edit:{}", todo.title))
                    .accessibility_label(format!("{} を編集", todo.title))
                    .disabled(self.model.editing_id().is_some())
                    .on_click(
                        cx.listener(move |this, _, window, cx| this.begin_editing(id, window, cx)),
                    ),
            )
            .child(
                Button::new(("remove", key))
                    .ghost()
                    .label("削除")
                    .debug_selector(|| format!("remove:{}", todo.title))
                    .accessibility_label(format!("{} を削除", todo.title))
                    .disabled(self.model.editing_id() == Some(id))
                    .on_click(
                        cx.listener(move |this, _, window, cx| this.remove_task(id, window, cx)),
                    ),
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
        let complete = self.model.count(Filter::Done);
        let open = self.model.count(Filter::Open);
        let counts = [
            (Filter::All, "すべて", open + complete),
            (Filter::Open, "未完了", open),
            (Filter::Done, "完了", complete),
        ];
        let editing = self.model.editing_id().is_some();
        let can_submit = self.model.can_write() && !self.input.read(cx).value().trim().is_empty();
        let filter = self.model.filter();
        let shown = self.model.visible_todos();
        let has_rows = shown.clone().next().is_some();

        v_flex()
            .size_full()
            .bg(rgb(CANVAS))
            .text_color(rgb(TEXT))
            .child(TitleBar::new().child(
                h_flex().gap_2().text_sm().font_semibold()
                    .child(Icon::new(gpui_kit_assets::IconName::ListTodo).text_color(rgb(ACCENT)))
                    .child("GPUI ToDo"),
            ))
            .child(
                h_flex().flex_1().min_h_0()
                    .child(
                        v_flex().w(px(185.)).h_full().flex_shrink_0().px_3().py_5().gap_2()
                            .bg(rgb(SIDEBAR)).border_r_1().border_color(rgb(OUTLINE))
                            .child(div().px_2().pb_2().text_sm().font_semibold().child("タスクリスト"))
                            .children(counts.map(|(target, label, count)| {
                                navigation_item(label, label, count.to_string(), format!("{label} {count} 件"), target == filter,
                                    cx.listener(move |this, _, _, cx| this.select_filter(target, cx)))
                                    .debug_selector(|| format!("filter:{label}"))
                            }))
                            .child(div().flex_1())
                            .child(div().px_2().text_xs().text_color(rgb(MUTED_TEXT))
                                .child(concat!("バージョン ", env!("CARGO_PKG_VERSION")))),
                    )
                    .child(
                        v_flex().flex_1().min_w_0().min_h_0().h_full().px_6().pt_6().gap_4()
                            .child(v_flex().gap_1()
                                .child(div().text_size(px(29.)).font_semibold().child(filter.title()))
                                .child(div().text_sm().text_color(rgb(MUTED_TEXT))
                                    .child(format!("未完了 {open} 件 ・ 完了 {complete} 件"))))
                            .child(
                                card(h_flex().gap_2().p_3().items_center())
                                    .child(div().flex_1().min_w_0().debug_selector(|| "task-input".into()).child(Input::new(&self.input).aria_label("タスク名").disabled(!self.model.can_write())))
                                    .child(Button::new("submit").primary().disabled(!can_submit)
                                        .when(!editing, |button| button.icon(IconName::Plus))
                                        .label(if editing { "保存" } else { "追加" })
                                        .on_click(cx.listener(|this, _, window, cx| this.submit(window, cx))))
                                    .when(editing, |row| row.child(
                                        Button::new("cancel").ghost().label("キャンセル")
                                            .on_click(cx.listener(|this, _, window, cx| this.finish_editing(window, cx))),
                                    )),
                            )
                            .when_some(self.model.storage_error().map(str::to_owned), |panel, error| {
                                panel.child(div().text_sm().text_color(rgb(0xa4262c)).child(error))
                            })
                            .child(
                                v_flex().id(("tasks", filter as usize)).flex_1().min_h_0()
                                    .overflow_y_scroll().gap_2()
                                    .children(shown.map(|todo| self.render_task(todo, cx)))
                                    .when(!has_rows && self.model.can_write(), |list| list.child(
                                        card(v_flex().items_center().justify_center().gap_3().min_h(px(160.)))
                                            .child(Icon::new(gpui_kit_assets::IconName::ListTodo).size(px(24.)).text_color(rgb(ACCENT)))
                                            .child(div().text_sm().text_color(rgb(MUTED_TEXT)).child(
                                                match filter {
                                                    Filter::All => "タスクを追加すると、ここに表示されます。",
                                                    Filter::Open => "未完了のタスクはありません。",
                                                    Filter::Done => "完了したタスクはありません。",
                                                },
                                            )),
                                    )),
                            )
                            .child(
                                h_flex().gap_3().items_center().justify_between().py_3()
                                    .border_t_1().border_color(rgb(OUTLINE))
                                    .child(div().flex_1().min_w_0().text_sm().text_color(rgb(MUTED_TEXT))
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
