using Avalonia;
using Avalonia.Styling;
using Avalonia.Threading;
using AvaloniaUiSample.Services;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace AvaloniaUiSample.ViewModels;

public partial class MainWindowViewModel : ObservableObject
{
    public MainWindowViewModel(IDialogService dialogService)
    {
        Pages =
        [
            new TablePageViewModel(dialogService),
            new AccordionPageViewModel(),
            new ButtonsPageViewModel(),
            new DialogPageViewModel(dialogService),
        ];
        SelectedPage = Pages[0];
        // 起動時は OS のテーマに従うので、スイッチの初期状態も実際のテーマに合わせる
        IsDarkTheme = Application.Current?.ActualThemeVariant == ThemeVariant.Dark;
    }

    public IReadOnlyList<PageViewModelBase> Pages { get; }

    /// <summary>サイドメニューで選択中のページ。右側の ContentControl に表示される</summary>
    [ObservableProperty]
    public partial PageViewModelBase? SelectedPage { get; set; }

    partial void OnSelectedPageChanged(PageViewModelBase? oldValue, PageViewModelBase? newValue)
    {
        // Cmd/Ctrl+クリックで選択を外された場合は、直前のページを選択し直して空白ページを防ぐ。
        // (AlwaysSelected だと先頭ページへ飛んでしまうため、ここで元に戻す)
        if (newValue is null && oldValue is not null)
        {
            Dispatcher.UIThread.Post(() => SelectedPage = oldValue);
        }
    }

    /// <summary>サイドメニュー (SplitView.Pane) を開いているか</summary>
    [ObservableProperty]
    public partial bool IsPaneOpen { get; set; } = true;

    [ObservableProperty]
    public partial bool IsDarkTheme { get; set; }

    [RelayCommand]
    private void TogglePane() => IsPaneOpen = !IsPaneOpen;

    partial void OnIsDarkThemeChanged(bool value)
    {
        if (Application.Current is { } app)
        {
            app.RequestedThemeVariant = value ? ThemeVariant.Dark : ThemeVariant.Light;
        }
    }
}
