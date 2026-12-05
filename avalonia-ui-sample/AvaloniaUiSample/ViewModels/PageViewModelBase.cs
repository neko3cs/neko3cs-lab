using CommunityToolkit.Mvvm.ComponentModel;

namespace AvaloniaUiSample.ViewModels;

/// <summary>
/// サイドメニューから切り替える各ページの基底クラス。
/// </summary>
public abstract partial class PageViewModelBase(string title, string icon) : ObservableObject
{
    /// <summary>サイドメニューに表示する名前</summary>
    public string Title { get; } = title;

    /// <summary>サイドメニューに表示するアイコン (絵文字)</summary>
    public string Icon { get; } = icon;

    /// <summary>
    /// ページ内でオーバーレイダイアログを表示中か。
    /// true の間は MainWindow 側でヘッダーとサイドメニューを無効化し、疑似モーダルにする。
    /// </summary>
    [ObservableProperty]
    public partial bool IsOverlayOpen { get; set; }
}
