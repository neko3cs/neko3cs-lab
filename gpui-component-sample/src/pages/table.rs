use gpui::{
    AppContext as _, ClickEvent, Context, Entity, IntoElement, ParentElement as _, Render,
    SharedString, Styled as _, Subscription, Window, div, px,
};
use gpui_component::{
    ActiveTheme as _, IconName, WindowExt as _,
    button::{Button, ButtonVariants as _},
    dialog::DialogFooter,
    h_flex,
    input::{Input, InputState},
    notification::Notification,
    table::{Column, ColumnSort, DataTable, TableDelegate, TableEvent, TableState},
    v_flex,
};

use crate::pages::close_button;

impl Render for TablePage {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        v_flex()
            .size_full()
            .gap_3()
            .child(
                h_flex()
                    .justify_between()
                    .child(
                        div()
                            .text_sm()
                            .text_color(cx.theme().muted_foreground)
                            .child(self.status_text(cx)),
                    )
                    .child(
                        Button::new("open-add-dialog")
                            .primary()
                            .icon(IconName::Plus)
                            .label("行を追加")
                            .on_click(cx.listener(Self::open_add_dialog)),
                    ),
            )
            .child(
                div().flex_1().child(
                    DataTable::new(&self.table)
                        .stripe(true)
                        .bordered(true)
                        .accessibility_label("Members"),
                ),
            )
    }
}

pub struct TablePage {
    table: Entity<TableState<MemberTableDelegate>>,
    name_input: Entity<InputState>,
    role_input: Entity<InputState>,
    _subscriptions: Vec<Subscription>,
}

impl TablePage {
    pub fn new(window: &mut Window, cx: &mut Context<Self>) -> Self {
        let table = cx.new(|cx| TableState::new(MemberTableDelegate::new(), window, cx));
        let name_input = cx.new(|cx| InputState::new(window, cx).placeholder("例: Taro Yamada"));
        let role_input = cx.new(|cx| InputState::new(window, cx).placeholder("例: Engineer"));
        let subscription = cx.subscribe_in(&table, window, Self::on_table_event);

        Self {
            table,
            name_input,
            role_input,
            _subscriptions: vec![subscription],
        }
    }

    /// 件数と選択中の行を表す文字列
    fn status_text(&self, cx: &Context<Self>) -> String {
        let delegate = self.table.read(cx).delegate();
        let selected = delegate
            .selected()
            .map(|m| format!("選択中: #{} {} ({})", m.id, m.name, m.role))
            .unwrap_or_else(|| "行をクリックすると選択できます".to_string());
        format!("{} 件 / {selected}", delegate.rows.len())
    }

    fn on_table_event(
        &mut self,
        table: &Entity<TableState<MemberTableDelegate>>,
        event: &TableEvent,
        _: &mut Window,
        cx: &mut Context<Self>,
    ) {
        match event {
            TableEvent::SelectRow(row_ix) => {
                table.update(cx, |state, _| state.delegate_mut().select_row(*row_ix));
            }
            // Esc での解除や、列・セルの選択に切り替わったときは行の選択がなくなる
            TableEvent::ClearSelection
            | TableEvent::SelectColumn(_)
            | TableEvent::SelectCell(_, _) => {
                table.update(cx, |state, _| state.delegate_mut().deselect());
            }
            _ => return,
        }
        cx.notify();
    }

    /// 行追加用のダイアログを開く
    fn open_add_dialog(&mut self, _: &ClickEvent, window: &mut Window, cx: &mut Context<Self>) {
        self.name_input
            .update(cx, |state, cx| state.set_value("", window, cx));
        self.role_input
            .update(cx, |state, cx| state.set_value("", window, cx));

        let page = cx.entity();
        let name_input = self.name_input.clone();
        let role_input = self.role_input.clone();
        window.open_dialog(cx, move |dialog, _, _| {
            let page = page.clone();
            dialog
                .title("メンバーを追加")
                .w(px(420.))
                .child(
                    v_flex()
                        .gap_3()
                        .child(
                            v_flex()
                                .gap_1()
                                .child("名前")
                                .child(Input::new(&name_input)),
                        )
                        .child(
                            v_flex()
                                .gap_1()
                                .child("役割")
                                .child(Input::new(&role_input)),
                        ),
                )
                .footer(
                    DialogFooter::new()
                        .child(close_button("cancel", "キャンセル", false))
                        .child(Button::new("add-member").primary().label("追加").on_click(
                            move |_, window, cx| {
                                page.update(cx, |this, cx| this.add_member(window, cx));
                            },
                        )),
                )
        });
    }

    /// 行追加ダイアログの「追加」
    fn add_member(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let name = self.name_input.read(cx).value().trim().to_string();
        let role = self.role_input.read(cx).value().trim().to_string();
        if name.is_empty() {
            window.push_notification(Notification::warning("名前を入力してください"), cx);
            return;
        }
        let role = if role.is_empty() {
            "Member".to_string()
        } else {
            role
        };

        self.table.update(cx, |state, cx| {
            state.delegate_mut().add(&name, &role);
            state.refresh(cx);
            let last = state.delegate().rows.len() - 1;
            state.scroll_to_row(last, cx);
        });
        window.close_dialog(cx);
        window.push_notification(Notification::success(format!("{name} を追加しました")), cx);
    }
}

struct Member {
    id: usize,
    name: SharedString,
    role: SharedString,
    email: SharedString,
    age: u32,
}

impl Member {
    fn new(id: usize, name: &str, role: &str, age: u32) -> Self {
        Self {
            id,
            name: name.to_string().into(),
            role: role.to_string().into(),
            email: format!("{}@example.com", name.to_lowercase().replace(' ', ".")).into(),
            age,
        }
    }
}

pub struct MemberTableDelegate {
    rows: Vec<Member>,
    columns: Vec<Column>,
    /// 選択中のメンバーの ID。ソートで行の位置が変わっても同じメンバーを指すよう、行番号ではなく ID で持つ。
    selected_id: Option<usize>,
}

impl MemberTableDelegate {
    fn new() -> Self {
        let names = [
            ("Alice Smith", "Engineer", 28),
            ("Bob Johnson", "Designer", 35),
            ("Carol Williams", "Manager", 42),
            ("Dave Brown", "Engineer", 24),
            ("Eve Davis", "QA", 31),
            ("Frank Miller", "Engineer", 39),
            ("Grace Wilson", "Designer", 27),
            ("Heidi Moore", "PM", 45),
            ("Ivan Taylor", "Engineer", 33),
            ("Judy Anderson", "QA", 29),
            ("Mallory Thomas", "Support", 38),
            ("Niaj Jackson", "Engineer", 26),
        ];

        Self {
            rows: names
                .iter()
                .enumerate()
                .map(|(i, (name, role, age))| Member::new(i + 1, name, role, *age))
                .collect(),
            columns: vec![
                Column::new("id", "ID")
                    .width(px(60.))
                    .sortable()
                    .text_right(),
                Column::new("name", "Name").width(px(180.)).sortable(),
                Column::new("role", "Role").width(px(120.)).sortable(),
                Column::new("email", "Email").width(px(260.)),
                Column::new("age", "Age")
                    .width(px(80.))
                    .sortable()
                    .text_right(),
            ],
            selected_id: None,
        }
    }

    fn select_row(&mut self, row_ix: usize) {
        self.selected_id = self.rows.get(row_ix).map(|m| m.id);
    }

    fn deselect(&mut self) {
        self.selected_id = None;
    }

    fn selected(&self) -> Option<&Member> {
        let id = self.selected_id?;
        self.rows.iter().find(|m| m.id == id)
    }

    fn add(&mut self, name: &str, role: &str) {
        let id = self.rows.iter().map(|m| m.id).max().unwrap_or(0) + 1;
        self.rows.push(Member::new(id, name, role, 20));
    }

    fn cell(&self, row_ix: usize, col_ix: usize) -> String {
        let Some(row) = self.rows.get(row_ix) else {
            return String::new();
        };
        match col_ix {
            0 => row.id.to_string(),
            1 => row.name.to_string(),
            2 => row.role.to_string(),
            3 => row.email.to_string(),
            4 => row.age.to_string(),
            _ => String::new(),
        }
    }
}

impl TableDelegate for MemberTableDelegate {
    fn columns_count(&self, _: &gpui::App) -> usize {
        self.columns.len()
    }

    fn rows_count(&self, _: &gpui::App) -> usize {
        self.rows.len()
    }

    fn column(&self, col_ix: usize, _: &gpui::App) -> Column {
        self.columns[col_ix].clone()
    }

    fn perform_sort(
        &mut self,
        col_ix: usize,
        sort: ColumnSort,
        window: &mut Window,
        cx: &mut Context<TableState<Self>>,
    ) {
        match col_ix {
            0 => self.rows.sort_by_key(|m| m.id),
            1 => self.rows.sort_by(|a, b| a.name.cmp(&b.name)),
            2 => self.rows.sort_by(|a, b| a.role.cmp(&b.role)),
            4 => self.rows.sort_by_key(|m| m.age),
            _ => return,
        }
        // Default（ソート解除）は ID 順に戻す
        match sort {
            ColumnSort::Descending => self.rows.reverse(),
            ColumnSort::Default => self.rows.sort_by_key(|m| m.id),
            ColumnSort::Ascending => {}
        }

        // テーブルの選択行も、並び替え後の同じメンバーの位置へ移す。
        // perform_sort は TableState の更新中に呼ばれるので、選択の変更は defer_in で後回しにする。
        let selected_id = self.selected_id;
        if let Some(row_ix) = selected_id.and_then(|id| self.rows.iter().position(|m| m.id == id)) {
            cx.defer_in(window, move |state, _, cx| {
                state.set_selected_row(row_ix, cx)
            });
        }
    }

    fn render_td(
        &mut self,
        row_ix: usize,
        col_ix: usize,
        _: &mut Window,
        _: &mut Context<TableState<Self>>,
    ) -> impl IntoElement {
        self.cell(row_ix, col_ix)
    }

    fn cell_label(&self, row_ix: usize, col_ix: usize, _: &gpui::App) -> Option<SharedString> {
        Some(self.cell(row_ix, col_ix).into())
    }
}
