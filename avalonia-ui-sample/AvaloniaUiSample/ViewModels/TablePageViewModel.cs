using System.Collections.ObjectModel;
using AvaloniaUiSample.Models;
using AvaloniaUiSample.Services;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace AvaloniaUiSample.ViewModels;

public partial class TablePageViewModel : PageViewModelBase
{
    private static readonly string[] Departments = ["開発部", "営業部", "人事部", "総務部", "デザイン部"];
    private static readonly string[] FamilyNames = ["佐藤", "鈴木", "高橋", "田中", "伊藤", "渡辺", "山本", "中村", "小林", "加藤"];
    private static readonly string[] GivenNames = ["太郎", "花子", "健太", "美咲", "翔", "結衣", "大輔", "陽菜", "蓮", "さくら"];

    private readonly IDialogService _dialogService;
    private readonly List<Employee> _allEmployees;

    public TablePageViewModel(IDialogService dialogService) : base("テーブル", "📋")
    {
        _dialogService = dialogService;
        _allEmployees = [.. Enumerable.Range(1, 30).Select(CreateEmployee)];
        Employees = new ObservableCollection<Employee>(_allEmployees);
    }

    public string[] DepartmentOptions => Departments;

    /// <summary>DataGrid の ItemsSource。フィルター結果を反映する</summary>
    public ObservableCollection<Employee> Employees { get; }

    [ObservableProperty]
    [NotifyCanExecuteChangedFor(nameof(RemoveSelectedCommand))]
    public partial Employee? SelectedEmployee { get; set; }

    [ObservableProperty]
    public partial string FilterText { get; set; } = "";

    [ObservableProperty]
    public partial bool IsReadOnly { get; set; }

    public string Summary => $"{Employees.Count} 件表示 / 全 {_allEmployees.Count} 件";

    partial void OnFilterTextChanged(string value) => ApplyFilter();

    [RelayCommand]
    private void AddEmployee()
    {
        var employee = CreateEmployee(_allEmployees.Count == 0 ? 1 : _allEmployees.Max(x => x.Id) + 1);
        _allEmployees.Add(employee);
        ApplyFilter();
        // フィルターで非表示になった行を選択すると、見えない行が削除対象になってしまう
        SelectedEmployee = Employees.Contains(employee) ? employee : null;
    }

    [RelayCommand(CanExecute = nameof(CanRemoveSelected))]
    private async Task RemoveSelected()
    {
        if (SelectedEmployee is not { } target)
        {
            return;
        }

        var ok = await _dialogService.ShowConfirmAsync("削除の確認", $"「{target.Name}」を削除しますか？");
        if (!ok)
        {
            return;
        }

        _allEmployees.Remove(target);
        ApplyFilter();
    }

    private bool CanRemoveSelected() => SelectedEmployee is not null;

    private void ApplyFilter()
    {
        var keyword = FilterText.Trim();
        Employees.Clear();
        foreach (var employee in _allEmployees.Where(x =>
                     keyword.Length == 0 ||
                     x.Name.Contains(keyword, StringComparison.OrdinalIgnoreCase) ||
                     x.Department.Contains(keyword, StringComparison.OrdinalIgnoreCase)))
        {
            Employees.Add(employee);
        }
        OnPropertyChanged(nameof(Summary));
    }

    private static Employee CreateEmployee(int id)
    {
        // サンプルデータは ID から決定的に生成する (起動のたびに同じ内容になる)
        var random = new Random(id);
        return new Employee
        {
            Id = id,
            Name = $"{FamilyNames[random.Next(FamilyNames.Length)]} {GivenNames[random.Next(GivenNames.Length)]}",
            Department = Departments[random.Next(Departments.Length)],
            Age = random.Next(22, 60),
            JoinedAt = new DateTime(2010, 4, 1).AddDays(random.Next(0, 5500)),
            IsRemote = random.Next(2) == 0,
        };
    }
}
