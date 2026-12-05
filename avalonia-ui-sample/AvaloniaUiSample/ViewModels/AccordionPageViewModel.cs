using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace AvaloniaUiSample.ViewModels;

public partial class AccordionItem(string header, string content) : ObservableObject
{
    public string Header { get; } = header;
    public string Content { get; } = content;

    [ObservableProperty]
    public partial bool IsExpanded { get; set; }
}

public partial class AccordionPageViewModel : PageViewModelBase
{
    public AccordionPageViewModel() : base("アコーディオン", "🪗")
    {
        Faqs =
        [
            new("Avalonia UI とは？", "WPF に近い XAML ベースの書き方で、Windows / macOS / Linux / iOS / Android / WebAssembly 向けアプリを作れる .NET の UI フレームワークです。"),
            new("WPF との違いは？", "スタイルが CSS ライクなセレクター (Style Selector) で書けること、描画を Skia で自前で行うため OS 間で見た目が揃うことなどが大きな違いです。"),
            new("アコーディオンはどう作る？", "Avalonia には専用の Accordion コントロールはありませんが、Expander を縦に並べることで実現できます。このページの「1 つだけ開く」モードは ViewModel 側で他の項目の IsExpanded を false にしています。"),
            new("DataGrid は標準で使える？", "Avalonia.Controls.DataGrid という別パッケージです。App.axaml でテーマ (Fluent.xaml) を読み込む必要があります。"),
        ];

        foreach (var item in Faqs)
        {
            item.PropertyChanged += (sender, e) =>
            {
                if (e.PropertyName == nameof(AccordionItem.IsExpanded) && sender is AccordionItem { IsExpanded: true } opened)
                {
                    CollapseOthers(opened);
                }
            };
        }
    }

    public IReadOnlyList<AccordionItem> Faqs { get; }

    /// <summary>true のとき、常に 1 項目だけ開いた状態にする</summary>
    [ObservableProperty]
    public partial bool IsSingleExpandMode { get; set; } = true;

    [RelayCommand]
    private void ExpandAll()
    {
        IsSingleExpandMode = false;
        foreach (var item in Faqs)
        {
            item.IsExpanded = true;
        }
    }

    [RelayCommand]
    private void CollapseAll()
    {
        foreach (var item in Faqs)
        {
            item.IsExpanded = false;
        }
    }

    partial void OnIsSingleExpandModeChanged(bool value)
    {
        // モードを ON に戻したら、最初に開いている項目だけを残す
        if (value && Faqs.FirstOrDefault(x => x.IsExpanded) is { } first)
        {
            CollapseOthers(first);
        }
    }

    private void CollapseOthers(AccordionItem opened)
    {
        if (!IsSingleExpandMode)
        {
            return;
        }

        foreach (var item in Faqs.Where(x => x != opened))
        {
            item.IsExpanded = false;
        }
    }
}
