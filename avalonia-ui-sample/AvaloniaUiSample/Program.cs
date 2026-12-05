using Avalonia;

namespace AvaloniaUiSample;

internal static class Program
{
    // Avalonia の初期化前に SynchronizationContext 依存のコードを呼ばないこと
    [STAThread]
    public static void Main(string[] args) => BuildAvaloniaApp()
        .StartWithClassicDesktopLifetime(args);

    // Visual Studio / Rider のプレビューアもこのメソッドを使う
    public static AppBuilder BuildAvaloniaApp()
        => AppBuilder.Configure<App>()
            .UsePlatformDetect()
            .LogToTrace();
}
