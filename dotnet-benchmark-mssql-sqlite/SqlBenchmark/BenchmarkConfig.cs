using BenchmarkDotNet.Columns;
using BenchmarkDotNet.Configs;
using BenchmarkDotNet.Diagnosers;
using BenchmarkDotNet.Engines;
using BenchmarkDotNet.Environments;
using BenchmarkDotNet.Jobs;
using BenchmarkDotNet.Order;

namespace SqlBenchmark;

public sealed class BenchmarkConfig : ManualConfig
{
    public BenchmarkConfig()
    {
        int warmupCount = int.TryParse(Environment.GetEnvironmentVariable("BENCH_WARMUP"), out int w) && w >= 0 ? w : 1;
        int iterationCount = int.TryParse(Environment.GetEnvironmentVariable("BENCH_ITERATIONS"), out int it) && it > 0 ? it : 3;

        // Use default out-of-process toolchain with RunStrategy.Monitoring so long-running
        // 6M-row macro-benchmarks do not hit InProcessEmitToolchain's 5-minute timeout.
        AddJob(Job.Default
            .WithStrategy(RunStrategy.Monitoring)
            .WithRuntime(CoreRuntime.Core10_0)
            .WithGcServer(true)
            .WithGcConcurrent(true)
            .WithWarmupCount(warmupCount)
            .WithIterationCount(iterationCount)
            .WithInvocationCount(1)
            .WithUnrollFactor(1));

        AddDiagnoser(MemoryDiagnoser.Default);

        AddColumnProvider(DefaultColumnProviders.Instance);
        AddColumn(StatisticColumn.Min);
        AddColumn(StatisticColumn.Max);
        AddColumn(StatisticColumn.Mean);
        AddColumn(StatisticColumn.Median);
        AddColumn(StatisticColumn.StdDev);
        AddColumn(RankColumn.Arabic);

        WithOrderer(new DefaultOrderer(SummaryOrderPolicy.FastestToSlowest));
    }
}
