# GPUI Fluent UI

GPUI と GPUI Component 向けの Fluent UI 調のテーマと共通部品です。依存先は GPUI と GPUI Component です。

利用するアプリの `Cargo.toml` でクレートへのパスを指定し、GPUI Component の初期化後にテーマを適用します。

```toml
[dependencies]
gpui-todo-fluent-ui = { path = "../gpui-todo/crates/fluent-ui" }
```

```rust
gpui_component::init(cx);
gpui_todo_fluent_ui::apply_light_theme(cx);
```

`card` は手元の `Div` に背景、角丸、枠線を適用します。`navigation_item` は選択状態、補助テキスト、読み上げ名、クリック処理を受け取ります。

```rust
use gpui::ParentElement as _;
use gpui_todo_fluent_ui::{card, navigation_item};

let panel = card(gpui::div().child("カードの内容"));
let item = navigation_item(
    "inbox",
    "受信箱",
    "3",
    "受信箱 3 件",
    true,
    |_, _, _| {},
);
```

このクレートだけを検査するにはワークスペースで `cargo check --locked -p gpui-todo-fluent-ui` を実行します。
