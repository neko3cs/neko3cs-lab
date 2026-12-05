using Avalonia.Controls;
using Avalonia.Interactivity;

namespace AvaloniaUiSample.Views;

public partial class InputDialog : Window
{
    // XAML ローダー (プレビューア) 用
    public InputDialog() => InitializeComponent();

    public InputDialog(string title, string message, string defaultText) : this()
    {
        Title = title;
        MessageText.Text = message;
        InputBox.Text = defaultText;
        Opened += (_, _) =>
        {
            InputBox.Focus();
            InputBox.SelectAll();
        };
    }

    // 戻り値は入力文字列。キャンセル時は null
    private void OnOk(object? sender, RoutedEventArgs e) => Close(InputBox.Text ?? "");

    private void OnCancel(object? sender, RoutedEventArgs e) => Close(null);
}
