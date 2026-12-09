#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod store;
mod updates;
mod view;

use gpui::{App, AppContext as _, Bounds, WindowBounds, WindowOptions, px, rgb, size};
use gpui_component::{Root, Theme, ThemeMode, TitleBar};

fn main() {
    #[cfg(windows)]
    velopack::VelopackApp::build()
        .set_auto_apply_on_startup(false)
        .run();

    gpui_platform::application()
        .with_assets(gpui_kit_assets::Assets)
        .run(|cx: &mut App| {
            gpui_component::init(cx);
            Theme::change(ThemeMode::Light, None, cx);
            Theme::update(cx, |theme| {
                theme.colors.primary = rgb(0x0f6cbd).into();
                theme.colors.ring = rgb(0x0f6cbd).into();
                theme.colors.button_primary = rgb(0x0f6cbd).into();
                theme.colors.button_primary_hover = rgb(0x115ea3).into();
                theme.colors.button_primary_active = rgb(0x0c3b5e).into();
            });
            cx.on_window_closed(|cx, _| cx.quit()).detach();

            let bounds = Bounds::centered(None, size(px(900.), px(640.)), cx);
            cx.open_window(
                WindowOptions {
                    window_bounds: Some(WindowBounds::Windowed(bounds)),
                    window_min_size: Some(size(px(650.), px(420.))),
                    ..TitleBar::window_options()
                },
                |window, cx| {
                    window.set_window_title("GPUI ToDo");
                    let view = cx.new(|cx| view::TodoView::new(window, cx));
                    cx.new(|cx| Root::new(view, window, cx))
                },
            )
            .expect("failed to open the ToDo window");
            cx.activate(true);
        });
}
