using AvaloniaUiSample.Services;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace AvaloniaUiSample.ViewModels;

public partial class DialogPageViewModel(IDialogService dialogService) : PageViewModelBase("ダイアログ", "💬")
{
    [ObservableProperty]
    public partial string Result { get; set; } = "ダイアログの結果がここに表示されます";

    /// <summary>ウィンドウ内オーバーレイ (疑似モーダル) の表示状態</summary>
    [ObservableProperty]
    public partial bool IsOverlayOpen { get; set; }

    [RelayCommand]
    private async Task ShowMessage()
    {
        await dialogService.ShowMessageAsync("お知らせ", "これはモーダルのメッセージダイアログです。");
        Result = "メッセージダイアログを閉じました";
    }

    [RelayCommand]
    private async Task ShowConfirm()
    {
        var ok = await dialogService.ShowConfirmAsync("確認", "処理を続行しますか？");
        Result = ok ? "確認ダイアログ: OK が押されました" : "確認ダイアログ: キャンセルされました";
    }

    [RelayCommand]
    private async Task ShowInput()
    {
        var name = await dialogService.ShowInputAsync("入力", "お名前を入力してください", "Avalonia 太郎");
        Result = name is null ? "入力ダイアログ: キャンセルされました" : $"入力ダイアログ: 「{name}」が入力されました";
    }

    [RelayCommand]
    private async Task PickFile()
    {
        var file = await dialogService.PickFileAsync();
        Result = file is null ? "ファイル選択: キャンセルされました" : $"ファイル選択: {file}";
    }

    [RelayCommand]
    private async Task PickFolder()
    {
        var folder = await dialogService.PickFolderAsync();
        Result = folder is null ? "フォルダ選択: キャンセルされました" : $"フォルダ選択: {folder}";
    }

    [RelayCommand]
    private void OpenOverlay() => IsOverlayOpen = true;

    [RelayCommand]
    private void CloseOverlay(string answer)
    {
        IsOverlayOpen = false;
        Result = $"オーバーレイダイアログ: 「{answer}」が選択されました";
    }
}
