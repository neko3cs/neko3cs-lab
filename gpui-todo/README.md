# GPUI ToDo

FP-Studio の GPUI 移行に向けて、日本語のテキスト入力、ローカル保存、デスクトップアプリの配布・更新を試すサンプルです。Rust、GPUI、GPUI Kit のコンポーネントを使用し、青いアクセントと淡いグレーのサイドバーを持つ Fluent UI 調の画面にしています。

## 起動と操作

```sh
cd gpui-todo
cargo run --locked
```

Rust は `rust-toolchain.toml` で 1.100.0 に固定しています。Windows は Visual Studio Build Tools の C++ ワークロードと Windows SDK（リリースビルドは `fxc.exe` を使用）、macOS は Xcode のツールチェーンを使います。Windows の配布物を生成する場合は .NET 8 ランタイムと .NET SDK も必要です。

- 名前を入力し、Enter または「追加」で登録します。「編集」から名前を直し、「保存」または Enter で確定します。
- チェックボックスで完了と未完了を切り替えます。左のメニューで一覧を絞り込めます。
- データは Windows では `%LOCALAPPDATA%\neko3cs\GPUI Todo\data\todos.sqlite3`、macOS では `~/Library/Application Support/com.neko3cs.GPUI-Todo/todos.sqlite3` に保存します。独立した試験データは起動前に `GPUI_TODO_DATA_DIR` へ保存先ディレクトリを指定できます。
- アプリがネットワークへアクセスするのは、ユーザーが更新確認またはダウンロードを選んだときです。

## フォルダー構成

```text
gpui-todo/
├── crates/fluent-ui/    # 他の GPUI アプリでも使えるテーマと画面部品
├── src/
│   ├── main.rs         # アプリの初期化とウィンドウ生成
│   ├── lib.rs          # アプリとテストから共用するモジュールの入口
│   ├── view/           # GPUI による画面描画、入力イベント、フォーカス
│   ├── viewmodel/      # タスク編集、一覧と絞り込みの状態
│   ├── model/          # ToDo のデータ型と SQLite への保存
│   └── utils/          # OS 別の配布・更新サービス
└── tests/
    ├── integrations/   # ViewModel と SQLite を結合した機能単位のテスト
    └── e2e/            # GPUI の画面にマウスとキー入力を送り、利用手順を再現
```

`mod.rs` はモジュール宣言と再エクスポートの入口です。型と処理は `view/todo.rs` や `model/todo.rs` のように、それぞれの実装ファイルに置きます。

単体テストは対象の実装ファイル末尾の `#[cfg(test)]` モジュールに置きます。結合テストと E2E は `Cargo.toml` の `[[test]]` で登録しています。E2E は GPUI のテスト用ウィンドウで実行し、デバッグビルドの要素セレクターで操作対象を特定します。端末の IME や OS のウィンドウ操作は実機確認の対象です。

```sh
cargo fmt --all --check
cargo test --workspace --locked
cargo test --locked --test integrations
cargo test --locked --test e2e
```

[Fluent UI 調の部品クレート](crates/fluent-ui/README.md)は Rust のパス依存として他の GPUI アプリから利用できます。

## 配布物の生成

| OS | コマンド（`gpui-todo/` で実行） | 出力 |
| --- | --- | --- |
| Windows x64 | `dotnet tool restore` の後、PowerShell 7 で `./scripts/package-windows.ps1` | `dist/windows-<version>/` に Velopack の Setup、フルパッケージ、フィードなど |
| macOS Apple Silicon / Intel | 対象アーキテクチャの Mac で `bash scripts/package-macos.sh` | `dist/gpui-todo-<version>-macos-<arch>.dmg` |

Windows の更新チャネルは `gpui-todo-win-x64` です。Setup は未署名です。macOS は ad-hoc 署名で DMG を作成します。公証済みの配布を求める環境では Developer ID 署名と公証が別途必要です。

[GitHub Actions](../.github/workflows/gpui-todo.yml) は Windows x64、macOS Apple Silicon、macOS Intel でテストします。`Cargo.toml` と `Cargo.lock` のバージョンを揃えてから `release-0.1.0` のようなタグを push すると、各 OS の配布物を生成し、すべてのジョブが成功した時点で同じタグのドラフト Release に添付します。

アプリは公開後に更新を検知します。更新元の公開リポジトリは `neko3cs/neko3cs-lab` が既定で、CI は実行元リポジトリをビルド時に設定します。公開フォークをローカルでビルドする場合は、ビルド前に `GPUI_TODO_UPDATE_REPOSITORY=owner/repository` を設定できます。

## 2 バージョンで更新を試す

### Windows

1. `0.1.0` の Setup でインストールします。ToDo を何件か作り、1 件を完了にします。アプリを閉じて開き直し、データを確認します。
2. `Cargo.toml` を `0.1.1` に上げ、`cargo update --workspace --offline` でロックファイルを更新して、配布物を作ります。
3. GitHub を使う場合、`release-0.1.1` のドラフトに Setup、`*-full.nupkg`、`releases.gpui-todo-win-x64.json` が揃っていることを確認します。ドラフトの段階と、通常リリースとして公開した後の両方で旧版の「更新を確認」を試します。ローカルで試す場合は PowerShell から `$env:GPUI_TODO_LOCAL_FEED = (Resolve-Path dist/windows-0.1.1).Path` を設定し、同じ PowerShell からインストール済みの旧版を起動します。
4. 「更新を確認」→「ダウンロード」→「再起動して適用」を選びます。再起動後に左下が `0.1.1` となり、ToDo の名前と完了状態が保たれていることを確認します。未保存の入力がある場合は、保存または消去してから再起動します。

### macOS

1. v0.1.0 の DMG を開き、アプリを Applications に移動して起動します。ToDo を作り、再起動後の復元を確認します。
2. 同じ CPU アーキテクチャの v0.1.1 DMG をドラフトに添付して公開します。v0.1.0 の「更新を確認」で v0.1.1 が表示され、「DMG をダウンロード」でブラウザーが開くことを確認します。
3. アプリを終了して Applications の .app を置き換えます。v0.1.1 の起動と ToDo の復元を確認します。

## 検証結果

| 項目 | 結果 |
| --- | --- |
| Windows x64 の配布 | v0.1.0 と v0.1.1 の配布物を生成。v0.1.0 の Setup は 22,235,994 バイト（約 21.2 MiB） |
| Windows x64 の操作・保存 | UI Automation で日本語のタスク名を入力し、追加、編集、完了、絞り込み、アプリ再起動後の復元、削除を確認 |
| Windows x64 の更新 | v0.1.0 を Setup で試験用の場所にインストール。ローカルフィードから v0.1.1 の検出、ダウンロード、再起動、更新後のタスク名と完了状態の保持を確認 |
| GitHub Actions / GitHub Releases | ワークフローの静的検査済み。ドラフトへの実際の添付と、公開後のアプリからの検知は未確認 |
| macOS | DMG 生成スクリプトの構文と更新確認コードの型検査済み。DMG の生成、起動、更新検知は実機で未確認 |

両バージョンの配布物を生成すると、`dist/windows-0.1.0/` の Setup と `dist/windows-0.1.1/` のローカルフィードで更新試験を再現できます。

## FP-Studio への適用判断

この試作で確認する対象は ToDo の入力・一覧・保存と、同アプリのバージョン間更新です。FP 計測ビューと既存 DB の移行は、FP-Studio の画面・データを用いる段階で確認します。日本語 IME の候補選択と確定、Tab / Shift+Tab の順序、編集後のフォーカス復帰、Narrator / VoiceOver の読み上げは両 OS で確認してください。

Electron 版との性能比較は未計測です。比較する際は同じ端末、OS、リリースビルドと同程度のデータ（例として 1,000 件）を使います。Setup / DMG のバイト数、アプリ起動から入力できるまでの時間、起動 30 秒後のプロセス群のメモリ、一覧のスクロール時の操作感を条件とともに記録します。

## 参照先

- [GPUI Kit](https://github.com/longbridge/gpui-kit)
- [Velopack の Rust ガイド](https://docs.velopack.io/getting-started/rust)
- [Velopack と GitHub Releases](https://docs.velopack.io/distributing/self-hosting#github)
