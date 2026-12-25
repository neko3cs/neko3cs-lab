using System.Collections.Concurrent;

namespace SqlBenchmark;

public sealed class LatencyRecorder
{
    private readonly ConcurrentBag<double> _samplesMs = new();

    public void Record(double elapsedMs) => _samplesMs.Add(elapsedMs);

    public (double AvgMs, double P50Ms, double P95Ms, double P99Ms, double MaxMs) ComputeStats()
    {
        var arr = _samplesMs.ToArray();
        if (arr.Length == 0)
        {
            return (0, 0, 0, 0, 0);
        }

        Array.Sort(arr);
        double avg = arr.Average();
        double p50 = Percentile(arr, 0.50);
        double p95 = Percentile(arr, 0.95);
        double p99 = Percentile(arr, 0.99);
        double max = arr[^1];
        return (avg, p50, p95, p99, max);
    }

    private static double Percentile(double[] sorted, double p)
    {
        int index = (int)Math.Ceiling(p * sorted.Length) - 1;
        index = Math.Clamp(index, 0, sorted.Length - 1);
        return sorted[index];
    }
}

public sealed record ScenarioResult(
    string EngineName,
    string ScenarioName,
    long ProcessedItems,
    string UnitLabel,
    TimeSpan Elapsed,
    double AvgLatencyMs,
    double P50LatencyMs,
    double P95LatencyMs,
    double P99LatencyMs,
    double MaxLatencyMs,
    long RetryCount,
    long ErrorCount)
{
    public double ThroughputPerSec => Elapsed.TotalSeconds > 0
        ? ProcessedItems / Elapsed.TotalSeconds
        : 0;
}

public static class ResultPrinter
{
    public static void PrintScenario(ScenarioResult r)
    {
        Console.WriteLine(
            $"  [{r.EngineName}] {r.ScenarioName}: " +
            $"{r.ProcessedItems:N0} {r.UnitLabel} in {r.Elapsed.TotalSeconds:F2}s " +
            $"({r.ThroughputPerSec:N0} {r.UnitLabel}/s) | " +
            $"Lat(ms) avg={r.AvgLatencyMs:F2} p50={r.P50LatencyMs:F2} p95={r.P95LatencyMs:F2} p99={r.P99LatencyMs:F2} max={r.MaxLatencyMs:F2} | " +
            $"retries={r.RetryCount:N0} errors={r.ErrorCount:N0}");
    }

    public static void PrintComparisonTable(IReadOnlyList<ScenarioResult> results)
    {
        Console.WriteLine();
        Console.WriteLine("=== Benchmark Summary ===");
        Console.WriteLine(
            $"{"Scenario",-28} | {"Engine",-14} | {"Time(s)",9} | {"Throughput",16} | {"P50(ms)",9} | {"P95(ms)",9} | {"P99(ms)",9} | {"Retries",8} | {"Errors",6}");
        Console.WriteLine(new string('-', 130));

        foreach (var r in results)
        {
            string tp = $"{r.ThroughputPerSec:N0} {r.UnitLabel}/s";
            Console.WriteLine(
                $"{r.ScenarioName,-28} | {r.EngineName,-14} | {r.Elapsed.TotalSeconds,9:F2} | {tp,16} | {r.P50LatencyMs,9:F2} | {r.P95LatencyMs,9:F2} | {r.P99LatencyMs,9:F2} | {r.RetryCount,8:N0} | {r.ErrorCount,6:N0}");
        }
    }
}
