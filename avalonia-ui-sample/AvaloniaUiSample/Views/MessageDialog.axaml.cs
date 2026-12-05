using Avalonia.Controls;
using Avalonia.Interactivity;

namespace AvaloniaUiSample.Views;

public enum MessageDialogKind
{
    /// <summary>OK ボタンのみ</summary>
    Message,
    /// <summary>OK / キャンセル</summary>
    Confirm,
}

public partial class MessageDialog : Window
{
    // XAML ローダー (プレビューア) 用
    public MessageDialog() => InitializeComponent();

    public MessageDialog(string title, string message, MessageDialogKind kind) : this()
    {
        Title = title;
        MessageText.Text = message;
        CancelButton.IsVisible = kind == MessageDialogKind.Confirm;
    }

    private void OnOk(object? sender, RoutedEventArgs e) => Close(true);

    private void OnCancel(object? sender, RoutedEventArgs e) => Close(false);
}
