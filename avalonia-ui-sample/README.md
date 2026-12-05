# Avalonia UI コントロールサンプル

Avalonia UI 12 で、よく使うコントロール (テーブル・アコーディオン・ボタン・ダイアログ・サイドメニュー) を一通り試せるデスクトップアプリのサンプルです。
1 つのコードから Windows / macOS / Linux 向けにビルドできます。

## 画面構成

左のサイドメニュー (`SplitView`) でページを切り替えます。ヘッダーの ☰ でメニューの開閉、右上のスイッチでライト / ダークテーマを切り替えられます。

| ページ | 使っているコントロール | 試せること |
| --- | --- | --- |
| テーブル | `DataGrid` | ソート、列幅変更・並べ替え、セル編集 (ComboBox / CheckBox 列)、フィルター、行の追加・削除 (確認ダイアログ付き)、読み取り専用切替 |
| アコーディオン | `Expander` | 「1 つだけ開く」モード、すべて開く / 閉じる、ネスト、展開方向 |
| ボタン | `Button` / `RepeatButton` / `HyperlinkButton` / `DropDownButton` / `SplitButton` / `ToggleButton` / `ToggleSwitch` / `CheckBox` / `RadioButton` | コマンドバインド、非同期コマンド実行中の自動無効化、Flyout メニュー |
| ダイアログ | `Window.ShowDialog` / `StorageProvider` / `Flyout` | メッセージ・確認・入力のモーダルダイアログ、OS 標準のファイル / フォルダ選択、ウィンドウ内オーバーレイ |

## このサンプルで分かったこと

- **サイドメニューは `SplitView` + `ListBox`**: `SelectedItem` を ViewModel にバインドし、右側の `ContentControl` に ViewModel をそのまま渡すと、`App.axaml` の `DataTemplates` が型に応じた View を選んでくれます (簡易 ViewLocator)。
- **アコーディオン専用コントロールはない**: `Expander` を `ItemsControl` で並べ、`IsExpanded` を ViewModel で制御すれば「1 つだけ開く」動作も作れます。
- **DataGrid は別パッケージ**: `Avalonia.Controls.DataGrid` を追加し、`App.axaml` で `avares://Avalonia.Controls.DataGrid/Themes/Fluent.xaml` を読み込む必要があります。バージョン番号は Avalonia 本体とは独立しています (本体 12.2.1 / DataGrid 12.1.2)。
- **ダイアログは自前の Window**: Avalonia には WPF の `MessageBox` 相当がないため、小さな `Window` を作って `ShowDialog<T>(owner)` で結果を受け取ります。ViewModel からは `IDialogService` 経由で呼び出し、View への依存を避けています。
- **Avalonia 12 では compiled binding が既定で有効**: すべての View に `x:DataType` を指定しています。`DataGridTemplateColumn` の中から親 ViewModel を参照するには `$parent[DataGrid].((vm:TablePageViewModel)DataContext)` のようにキャストします。
- **`TextBox.Watermark` は 12 で非推奨**: 代わりに `PlaceholderText` を使います。
- **クロスビルドは macOS 1 台で可能**: `dotnet publish -r <RID> --self-contained` で Windows / Linux 向けもそのまま出力できます。macOS 向けは `.app` バンドルを自分で組み立て、ad-hoc 署名 (`codesign --sign -`) します。

## 実行方法

前提: .NET 10 SDK

```bash
cd avalonia-ui-sample
dotnet run --project AvaloniaUiSample
```

## Windows / macOS / Linux 向けビルド

`publish.sh` で self-contained (ランタイム同梱) のバイナリを `publish/` に出力します。

```bash
./publish.sh                # win-x64 / win-arm64 / linux-x64 / linux-arm64 / osx-arm64 / osx-x64 をすべて出力
./publish.sh osx-arm64      # RID を指定して個別に出力
```

| RID | 出力 | 備考 |
| --- | --- | --- |
| `win-x64` / `win-arm64` | `publish/<RID>/AvaloniaUiSample.exe` | 単一ファイル |
| `linux-x64` / `linux-arm64` | `publish/<RID>/AvaloniaUiSample` | 単一ファイル。実行には X11 と fontconfig、日本語表示には日本語フォント (例: `fonts-noto-cjk`) が必要 |
| `osx-arm64` / `osx-x64` | `publish/AvaloniaUiSample-<RID>.app` | ad-hoc 署名済みの `.app` バンドル |

macOS では次のコマンドで起動できます。

```bash
open publish/AvaloniaUiSample-osx-arm64.app
```

ad-hoc 署名のため、他の Mac にコピーした場合は Gatekeeper に止められます。その場合は右クリック →「開く」で起動するか、配布用には Developer ID での署名と公証 (notarization) が必要です。

## 技術スタック

- .NET 10
- Avalonia UI 12.2.1 (FluentTheme)
- Avalonia.Controls.DataGrid 12.1.2
- CommunityToolkit.Mvvm 8.4.2 (`[ObservableProperty]` の partial プロパティ、`[RelayCommand]`)

## ディレクトリ構成

```text
avalonia-ui-sample/
├── AvaloniaUiSample.slnx
├── publish.sh                  # 各 OS 向け publish スクリプト
└── AvaloniaUiSample/
    ├── App.axaml               # テーマ、DataGrid スタイル、ViewModel→View の DataTemplate
    ├── Program.cs
    ├── Models/Employee.cs      # テーブルの行データ
    ├── Services/DialogService.cs
    ├── ViewModels/             # 各ページの ViewModel
    └── Views/                  # MainWindow、各ページ、MessageDialog / InputDialog
```
