using CommunityToolkit.Mvvm.ComponentModel;

namespace AvaloniaUiSample.Models;

/// <summary>
/// テーブル (DataGrid) に表示する行データ。セル編集を UI に反映するため ObservableObject にしている。
/// </summary>
public partial class Employee : ObservableObject
{
    [ObservableProperty]
    public partial int Id { get; set; }

    [ObservableProperty]
    public partial string Name { get; set; } = "";

    [ObservableProperty]
    public partial string Department { get; set; } = "";

    [ObservableProperty]
    public partial int Age { get; set; }

    [ObservableProperty]
    public partial DateTime JoinedAt { get; set; }

    [ObservableProperty]
    public partial bool IsRemote { get; set; }
}
