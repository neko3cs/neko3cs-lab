namespace SqlBenchmark;

public interface IDbBenchmarkRunner
{
    string EngineName { get; }
    Task InitializeAsync(CancellationToken ct = default);
    Task<ScenarioResult> RunConcurrentWriteAsync(CancellationToken ct = default);
    Task<ScenarioResult> RunConcurrentRangeReadAsync(CancellationToken ct = default);
    Task<ScenarioResult> RunConcurrentPointLookupAsync(CancellationToken ct = default);
    Task<ScenarioResult> RunConcurrentMixedAsync(CancellationToken ct = default);
    Task CleanupAsync(CancellationToken ct = default);
}
