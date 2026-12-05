using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace AvaloniaUiSample.ViewModels;

public partial class ButtonsPageViewModel : PageViewModelBase
{
    public ButtonsPageViewModel() : base("ボタン", "🔘")
    {
    }

    [ObservableProperty]
    public partial string LastAction { get; set; } = "まだ何も押されていません";

    [ObservableProperty]
    public partial int ClickCount { get; set; }

    [ObservableProperty]
    public partial int RepeatCount { get; set; }

    [ObservableProperty]
    public partial bool IsToggled { get; set; }

    [ObservableProperty]
    public partial bool IsSwitchOn { get; set; } = true;

    [ObservableProperty]
    public partial bool IsChecked { get; set; }

    [ObservableProperty]
    public partial string SelectedSize { get; set; } = "M";

    [ObservableProperty]
    public partial bool IsBusy { get; set; }

    [RelayCommand]
    private void Click()
    {
        ClickCount++;
        LastAction = $"Button がクリックされました ({ClickCount} 回目)";
    }

    [RelayCommand]
    private void Repeat()
    {
        RepeatCount++;
        LastAction = $"RepeatButton: 押している間カウントアップ ({RepeatCount})";
    }

    [RelayCommand]
    private void Menu(string item) => LastAction = $"メニュー「{item}」が選択されました";

    [RelayCommand]
    private void SelectSize(string size)
    {
        SelectedSize = size;
        LastAction = $"RadioButton: サイズ {size} を選択";
    }

    // AsyncRelayCommand は実行中に自動で CanExecute=false になり、ボタンが無効化される
    [RelayCommand]
    private async Task LongRunning()
    {
        IsBusy = true;
        LastAction = "非同期処理を実行中... (2 秒)";
        await Task.Delay(TimeSpan.FromSeconds(2));
        LastAction = "非同期処理が完了しました";
        IsBusy = false;
    }

    partial void OnIsToggledChanged(bool value) => LastAction = $"ToggleButton: {(value ? "ON" : "OFF")}";

    partial void OnIsSwitchOnChanged(bool value) => LastAction = $"ToggleSwitch: {(value ? "ON" : "OFF")}";

    partial void OnIsCheckedChanged(bool value) => LastAction = $"CheckBox: {(value ? "チェックあり" : "チェックなし")}";
}
