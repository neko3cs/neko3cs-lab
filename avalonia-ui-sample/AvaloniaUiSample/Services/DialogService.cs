using Avalonia.Controls;
using Avalonia.Platform.Storage;
using AvaloniaUiSample.Views;

namespace AvaloniaUiSample.Services;

/// <summary>
/// ViewModel から Window に依存せずダイアログを開くためのサービス。
/// </summary>
public interface IDialogService
{
    Task ShowMessageAsync(string title, string message);
    Task<bool> ShowConfirmAsync(string title, string message);
    Task<string?> ShowInputAsync(string title, string message, string defaultText = "");
    Task<string?> PickFileAsync();
    Task<string?> PickFolderAsync();
}

public sealed class DialogService(Window owner) : IDialogService
{
    public Task ShowMessageAsync(string title, string message)
        => new MessageDialog(title, message, MessageDialogKind.Message).ShowDialog<object?>(owner);

    public async Task<bool> ShowConfirmAsync(string title, string message)
        => await new MessageDialog(title, message, MessageDialogKind.Confirm).ShowDialog<bool?>(owner) == true;

    public Task<string?> ShowInputAsync(string title, string message, string defaultText = "")
        => new InputDialog(title, message, defaultText).ShowDialog<string?>(owner);

    public async Task<string?> PickFileAsync()
    {
        var files = await owner.StorageProvider.OpenFilePickerAsync(new FilePickerOpenOptions
        {
            Title = "ファイルを選択",
            AllowMultiple = false,
            FileTypeFilter = [FilePickerFileTypes.All, FilePickerFileTypes.TextPlain],
        });
        return files.Count > 0 ? files[0].Name : null;
    }

    public async Task<string?> PickFolderAsync()
    {
        var folders = await owner.StorageProvider.OpenFolderPickerAsync(new FolderPickerOpenOptions
        {
            Title = "フォルダを選択",
        });
        return folders.Count > 0 ? folders[0].Name : null;
    }
}
