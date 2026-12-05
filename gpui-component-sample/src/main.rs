mod app;
mod components;
mod pages;
mod styles;

use gpui::{App, AppContext as _, Bounds, WindowBounds, WindowOptions, px, size};
use gpui_component::{Root, TitleBar};

use crate::app::Gallery;

fn main() {
    gpui_platform::application()
        .with_assets(gpui_kit_assets::Assets)
        .run(|cx: &mut App| {
            // コンポーネントを使う前に必ず初期化する
            gpui_component::init(cx);

            let bounds = Bounds::centered(None, size(px(1100.), px(720.)), cx);
            cx.open_window(
                WindowOptions {
                    window_bounds: Some(WindowBounds::Windowed(bounds)),
                    // タイトルバーを透明にし、アプリ側の TitleBar で描画する
                    ..TitleBar::window_options()
                },
                |window, cx| {
                    let view = cx.new(|cx| Gallery::new(window, cx));
                    // Root がダイアログや通知などのオーバーレイを描画する
                    cx.new(|cx| Root::new(view, window, cx))
                },
            )
            .expect("failed to open window");

            cx.activate(true);
        });
}
