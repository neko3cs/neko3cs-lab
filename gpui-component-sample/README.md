# GPUI Component Sample

[GPUI](https://www.gpui.rs/)（Zed エディタ由来の GPU 描画 UI フレームワーク）と、その上に作られた UI コンポーネント集 [gpui-component](https://github.com/longbridge/gpui-kit) を使って、代表的なコントロールを試せるデスクトップアプリのサンプルです。

## 試せるコントロール

左のサイドメニュー（`Sidebar`）でページを切り替えます。

| ページ | 使っているコンポーネント | 内容 |
| --- | --- | --- |
| Table | `DataTable` / `TableDelegate` | 列ごとのソート、行選択（`TableEvent::SelectRow` の購読）、ダイアログからの行追加 |
| Accordion | `Accordion` | 単一展開 / 複数展開の切り替え、枠線なし、無効化された項目 |
| Button | `Button` | バリアント（Primary / Danger など）、アウトライン、サイズ、アイコン、無効・ローディング状態、カウンター |
| Dialog | `Dialog` / `AlertDialog` / `Sheet` | シンプルなダイアログ、確認ダイアログ、入力フォーム付きダイアログ、シート |

そのほか、以下も組み込んでいます。

- `Sidebar` の折りたたみ（`SidebarToggleButton`）
- ライト / ダークテーマの切り替え（`Theme::change`）
- テーマに追従するカスタムタイトルバー（`TitleBar` + `TitleBar::window_options()`）
- トースト通知（`window.push_notification`）

## 動作環境

- Rust（edition 2024 / stable 1.100 で動作確認）
- macOS（Windows / Linux でも動作する想定ですが未確認です）

## 実行方法

```bash
cargo run
```

初回は依存クレートのビルドに数分かかります。

## 構成

```text
src/
├── main.rs          # アプリ起動・ウィンドウ生成（Root でラップ）
├── app.rs           # サイドメニューとページ切り替え
├── styles.rs        # 共通スタイル（メソッドチェーンに名前を付けたもの）
├── components/
│   └── section.rs   # 見出し付きセクション（RenderOnce の部品）
└── pages/
    ├── table.rs     # テーブル
    ├── accordion.rs # アコーディオン
    ├── button/      # ボタン
    │   ├── mod.rs   # 状態とイベントハンドラ
    │   └── view.rs  # 見た目（impl Render）
    └── dialog.rs    # ダイアログ・シート
```

`pages/button/` は Angular のコンポーネントにならって役割ごとにファイルを分けています。

| Angular | このサンプル |
| --- | --- |
| `*.component.ts` | `mod.rs`（状態と、`cx.listener(Self::increment)` で渡すハンドラメソッド） |
| `*.component.html` | `view.rs`（要素の組み立てだけ） |
| `*.component.scss` | `styles.rs`（`AppStyles` トレイトのメソッドを CSS クラスのように使う） |
| 子コンポーネント | `components/`（`#[derive(IntoElement)]` + `RenderOnce`） |

## 実装メモ

- gpui-component 0.12 は `gpui-pre`（GPUI のプレリリース版クレート）に依存しているため、`gpui` は `gpui-pre` を、プラットフォーム層は `gpui-pre-platform` をバージョン固定で指定しています（`Cargo.toml` 参照）。
- アイコンを表示するには `gpui-kit-assets::Assets` をアセットソースとして登録する必要があります。
- ダイアログや通知はウィンドウのルートを `gpui_component::Root` でラップしていないと表示されません。
- `gpui_component::init(cx)` はコンポーネントを使う前に一度だけ呼びます。

## 参考

- [longbridge/gpui-kit (gpui-component)](https://github.com/longbridge/gpui-kit)
- [gpui-component - docs.rs](https://docs.rs/gpui-component/)
- [GPUI](https://www.gpui.rs/)
