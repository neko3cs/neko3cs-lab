#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

use gpui::{App, AppContext as _, Bounds, WindowBounds, WindowOptions, px, size};
use gpui_component::{Root, TitleBar};
use gpui_todo::{view::TodoView, viewmodel::TodoViewModel};

fn main() {
    #[cfg(windows)]
    velopack::VelopackApp::build()
        .set_auto_apply_on_startup(false)
        .run();

    gpui_platform::application()
        .with_assets(gpui_kit_assets::Assets)
        .run(|cx: &mut App| {
            gpui_component::init(cx);
            gpui_todo_fluent_ui::apply_light_theme(cx);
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
                    let model = TodoViewModel::open_default();
                    let view = cx.new(|cx| TodoView::new(model, window, cx));
                    cx.new(|cx| Root::new(view, window, cx))
                },
            )
            .expect("failed to open the ToDo window");
            cx.activate(true);
        });
}
