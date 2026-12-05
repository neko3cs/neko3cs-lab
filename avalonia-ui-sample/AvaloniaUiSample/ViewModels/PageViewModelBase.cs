using CommunityToolkit.Mvvm.ComponentModel;

namespace AvaloniaUiSample.ViewModels;

/// <summary>
/// サイドメニューから切り替える各ページの基底クラス。
/// </summary>
public abstract class PageViewModelBase(string title, string icon) : ObservableObject
{
    /// <summary>サイドメニューに表示する名前</summary>
    public string Title { get; } = title;

    /// <summary>サイドメニューに表示するアイコン (絵文字)</summary>
    public string Icon { get; } = icon;
}
