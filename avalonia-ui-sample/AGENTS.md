# Project Context: AvaloniaUiSample

A desktop sample app for trying common Avalonia UI 12 controls (DataGrid table, Expander accordion, buttons, dialogs, SplitView side menu) and cross-platform publishing to Windows / macOS / Linux.

## Stack
- .NET 10, Avalonia 12.2.1 (FluentTheme), Avalonia.Controls.DataGrid 12.1.2, CommunityToolkit.Mvvm 8.4.2
- DataGrid is versioned independently from Avalonia core; check NuGet for a matching version before bumping `AvaloniaVersion`.

## Architecture
- MVVM. `MainWindowViewModel.Pages` drives the SplitView side menu; `SelectedPage` is shown via a `ContentControl`, and `App.axaml` `DataTemplates` map each `*PageViewModel` to its View (no reflection-based ViewLocator). Add a new page by creating a ViewModel deriving from `PageViewModelBase`, a View, a DataTemplate in `App.axaml`, and an entry in `Pages`.
- Dialogs go through `IDialogService` (`Services/DialogService.cs`) so ViewModels never touch `Window`. Modal dialogs are small custom Windows (`MessageDialog`, `InputDialog`) because Avalonia has no built-in MessageBox.
- Compiled bindings are on by default in Avalonia 12: every View needs `x:DataType`.

## Build / Run / Publish
- Run: `dotnet run --project AvaloniaUiSample`
- Publish: `./publish.sh [RID...]` → `publish/`. macOS RIDs produce an ad-hoc signed `.app`; other RIDs are single-file. Native `.pdb` files from SkiaSharp/HarfBuzzSharp (~100 MB) are deleted on purpose.

## Gotchas
- Inside the Claude Code sandbox the app crashes at startup with `Avalonia.Native was not able to start the RenderTimer (-6661)` because WindowServer access is blocked; run GUI launches outside the sandbox.
- Cross-RID publish downloads runtime packs into `~/.nuget/packages`, which the sandbox also blocks.
- `TextBox.Watermark` is obsolete in v12; use `PlaceholderText`.
