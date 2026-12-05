//! アプリ共通のスタイル定義（Angular の .scss に相当）
//!
//! メソッドチェーンの組み合わせに名前を付けて、CSS のクラスのように使う。
//! `Styled` を実装する要素ならどれでも呼べる（例: `div().muted(cx)`）。

use gpui::{App, Styled};
use gpui_component::{ActiveTheme as _, StyledExt as _};

pub trait AppStyles: Styled + Sized {
    /// 補足的な小さめのテキスト
    fn muted(self, cx: &App) -> Self {
        self.text_sm().text_color(cx.theme().muted_foreground)
    }

    /// セクションの見出し
    fn section_title(self, cx: &App) -> Self {
        self.muted(cx).font_semibold()
    }

    /// ボタンを横に並べる行
    fn button_row(self) -> Self {
        self.gap_2().items_center()
    }
}

impl<T: Styled> AppStyles for T {}
