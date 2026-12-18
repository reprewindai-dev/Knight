import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  RotateCcw,
} from 'lucide-react';
import {
  AuditCase,
  FailureInjection,
  LiveTelemetrySample,
  PathType,
  SimulationParams,
  WalMode,
} from '../types/audit';
import { computeSystemCliff } from '../engine/auditEngine';
import { NightWatch3DViewport } from './NightWatch3DViewport';

interface CliffSimulatorProps {
  audit: AuditCase;
  params: SimulationParams;
  failure: FailureInjection;
  liveSample: LiveTelemetrySample | null;
  isLiveProbing: boolean;
  onToggleProbing: () => void;
  onRunProbeNow: () => void;
  onChangeParams: (next: SimulationParams) => void;
  onChangeFailure: (next: FailureInjection) => void;
  onReset: () => void;
}

const PATH_OPTIONS: { id: PathType; label: string }[] = [
  { id: 'conventional', label: 'Conventional (TCP / Unisolated)' },
  { id: 'subtractive', label: 'Subtractive (Volatile / Unguarded)' },
  { id: 'boundary_stress', label: 'Hybrid (Padded SHM + Sync WAL)' },
];

const FAILURE_OPTIONS: { id: FailureInjection; label: string }[] = [
  { id: 'none', label: 'Nominal Load' },
  { id: 'node_crash', label: 'Node Power Loss' },
  { id: 'core_burst', label: '64-Core Burst' },
  { id: 'network_flood', label: 'Network Saturation' },
];

export const CliffSimulator: React.FC<CliffSimulatorProps> = ({
  audit,
  params,
  failure,
  liveSample,
  isLiveProbing,
  onToggleProbing,
  onRunProbeNow,
  onChangeParams,
  onChangeFailure,
  onReset,
}) => {
  const result = computeSystemCliff(params, failure);

  const conventionalCompare = computeSystemCliff(
    { ...params, path: 'conventional' },
    failure
  );
  const subtractiveCompare = computeSystemCliff(
    { ...params, path: 'subtractive', walMode: 'none', cacheLinePadding: false },
    failure
  );
  const hybridCompare = computeSystemCliff(
    { ...params, path: 'boundary_stress', walMode: 'sync', cacheLinePadding: true },
    failure
  );

  const chartRows = [
    {
      label: 'Conventional TCP Rail',
      latency: conventionalCompare.effectiveLocalLatencyUs,
      exposure: conventionalCompare.uncommittedExposureEvents,
      verdict: conventionalCompare.verdict,
    },
    {
      label: 'Pure Volatile SHM (Unpadded)',
      latency: subtractiveCompare.effectiveLocalLatencyUs,
      exposure: subtractiveCompare.uncommittedExposureEvents,
      verdict: subtractiveCompare.verdict,
    },
    {
      label: 'Hybrid Padded SHM + Sync WAL',
      latency: hybridCompare.effectiveLocalLatencyUs,
      exposure: hybridCompare.uncommittedExposureEvents,
      verdict: hybridCompare.verdict,
    },
  ];

  const maxLog = Math.log10(Math.max(10, ...chartRows.map((r) => r.latency + 1)));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="text-xs font-medium text-amber-400">
            Physical Cliff Simulator · {audit.receiptCode}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-100">
            Latency, Contention &amp; Durability Stress Bench
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Adjust throughput, durability mode, cache-line alignment, and fault injection to watch the 3D frequency manifold and invariants respond in real time.
          </p>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#121824] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-white/20 hover:text-slate-100 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Baseline
        </button>
      </div>

      {/* Live 3D Frequency Manifold */}
      <NightWatch3DViewport
        simParams={params}
        simResult={result}
        activeFailure={failure}
        liveSample={liveSample}
        isLiveProbing={isLiveProbing}
        onToggleProbing={onToggleProbing}
        onRunProbeNow={onRunProbeNow}
        onChangeFailure={onChangeFailure}
      />

      {/* Verdict Banner */}
      <div
        className={`flex flex-col gap-3 rounded-xl border p-5 sm:flex-row sm:items-center sm:justify-between ${
          result.verdict === 'SURVIVED'
            ? 'border-emerald-500/30 bg-emerald-950/20'
            : result.verdict === 'DEGRADED'
            ? 'border-amber-500/30 bg-amber-950/20'
            : 'border-rose-500/30 bg-rose-950/20'
        }`}
      >
        <div className="flex items-start gap-3">
          {result.verdict === 'SURVIVED' ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
          ) : result.verdict === 'DEGRADED' ? (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
          ) : (
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
          )}
          <div>
            <p className="text-sm font-semibold text-slate-100">
              System Verdict:{' '}
              <span
                className={
                  result.verdict === 'SURVIVED'
                    ? 'text-emerald-400'
                    : result.verdict === 'DEGRADED'
                    ? 'text-amber-400'
                    : 'text-rose-400'
                }
              >
                {result.verdict}
              </span>
            </p>
            <p className="mt-0.5 text-sm text-slate-300">{result.verdictReason}</p>
          </div>
        </div>

        <div className="font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0">
          {params.opsPerSec.toLocaleString()} ops/s · Batch {params.batchSize}
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <p className="text-xs font-medium text-slate-400">Effective Local Latency</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
            {result.effectiveLocalLatencyUs.toLocaleString()} us
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            Base {result.localLatencyUs} us + {result.contentionPenaltyUs} us contention
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <p className="text-xs font-medium text-slate-400">Lock Failure Rate</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
            {result.lockFailureRatePct}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Retry thrash under active arrival rate
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <p className="text-xs font-medium text-slate-400">Crash Exposure Window</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
            {result.uncommittedExposureEvents.toLocaleString()} events
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {params.walMode === 'sync'
              ? 'Guarded by synchronous WAL'
              : 'Unflushed events lost on sudden kill'}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
          <p className="text-xs font-medium text-slate-400">Network Rail Compression</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
            {result.networkReductionFactor.toLocaleString()}x
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            Global commit overhead {result.globalCommitOverheadPct}%
          </p>
        </div>
      </div>

      {/* Controls + Side-by-Side Comparison */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <section className="lg:col-span-5 rounded-xl border border-white/10 bg-[#121824] p-6 space-y-5">
          <h3 className="font-display text-base font-semibold text-slate-100">
            Architecture &amp; Load Controls
          </h3>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-400">
              Execution Topology Path
            </span>
            <div className="grid grid-cols-1 gap-2">
              {PATH_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeParams({ ...params, path: opt.id })}
                  className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                    params.path === opt.id
                      ? 'border-amber-500/60 bg-amber-500/10 text-amber-300'
                      : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:border-white/20'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  <span className="font-mono text-[11px] text-slate-400 ml-2 shrink-0">
                    {params.path === opt.id ? 'Active' : 'Select'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="sim-ops" className="font-medium text-slate-400">
                Workload Throughput
              </label>
              <span className="font-mono text-slate-200 tabular-nums">
                {params.opsPerSec.toLocaleString()} ops/sec
              </span>
            </div>
            <input
              id="sim-ops"
              type="range"
              min={5000}
              max={250000}
              step={5000}
              value={params.opsPerSec}
              onChange={(e) =>
                onChangeParams({ ...params, opsPerSec: Number(e.target.value) })
              }
              className="w-full accent-amber-500"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="sim-batch" className="font-medium text-slate-400">
                Global Settlement Batch Size
              </label>
              <span className="font-mono text-slate-200 tabular-nums">
                {params.batchSize} events
              </span>
            </div>
            <input
              id="sim-batch"
              type="range"
              min={10}
              max={2000}
              step={10}
              value={params.batchSize}
              onChange={(e) =>
                onChangeParams({ ...params, batchSize: Number(e.target.value) })
              }
              className="w-full accent-amber-500"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="sim-rtt" className="font-medium text-slate-400">
                Network / TCP Floor Latency
              </label>
              <span className="font-mono text-slate-200 tabular-nums">
                {params.networkLatencyUs} us
              </span>
            </div>
            <input
              id="sim-rtt"
              type="range"
              min={200}
              max={5000}
              step={100}
              value={params.networkLatencyUs}
              onChange={(e) =>
                onChangeParams({
                  ...params,
                  networkLatencyUs: Number(e.target.value),
                })
              }
              className="w-full accent-amber-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-400">
                WAL Durability Mode
              </span>
              <div className="flex rounded-lg border border-white/10 bg-[#0B0F17] p-1">
                {(['none', 'async', 'sync'] as WalMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeParams({ ...params, walMode: mode })}
                    className={`flex-1 rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                      params.walMode === mode
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-400">
                64B Cache-Line Padding
              </span>
              <div className="flex rounded-lg border border-white/10 bg-[#0B0F17] p-1">
                {[false, true].map((enabled) => (
                  <button
                    key={String(enabled)}
                    type="button"
                    onClick={() =>
                      onChangeParams({ ...params, cacheLinePadding: enabled })
                    }
                    className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                      params.cacheLinePadding === enabled
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {enabled ? 'Enabled' : 'Off'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <span className="block text-xs font-medium text-slate-400">
              Inject Adversarial Fault
            </span>
            <div className="grid grid-cols-2 gap-2">
              {FAILURE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeFailure(opt.id)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap truncate ${
                    failure === opt.id
                      ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                      : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:border-white/20'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="lg:col-span-7 space-y-6">
          {/* Logarithmic Latency Comparison */}
          <section className="rounded-xl border border-white/10 bg-[#121824] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-100">
                  Cross-Path Physical Comparison (Log Scale)
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Comparing all three architectural paths under your active load and fault injection.
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400">
                Target &lt;= 2.0 us · 0 lost events
              </span>
            </div>

            <div className="mt-6 space-y-5">
              {chartRows.map((row) => {
                const widthPct = Math.max(
                  4,
                  Math.min(100, (Math.log10(row.latency + 1) / maxLog) * 100)
                );
                const statusColor =
                  row.verdict === 'SURVIVED'
                    ? 'bg-emerald-500'
                    : row.verdict === 'DEGRADED'
                    ? 'bg-amber-500'
                    : 'bg-rose-500';

                return (
                  <div key={row.label} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-200">{row.label}</span>
                      <div className="flex items-center gap-3 font-mono tabular-nums text-slate-300">
                        <span>{row.latency.toLocaleString()} us</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span>{row.exposure} lost</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span
                          className={
                            row.verdict === 'SURVIVED'
                              ? 'text-emerald-400'
                              : row.verdict === 'DEGRADED'
                              ? 'text-amber-400'
                              : 'text-rose-400'
                          }
                        >
                          {row.verdict}
                        </span>
                      </div>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0B0F17]">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${statusColor}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Falsification Invariant Table */}
          <section className="rounded-xl border border-white/10 bg-[#121824] overflow-hidden">
            <div className="border-b border-white/10 px-6 py-4">
              <h3 className="font-display text-base font-semibold text-slate-100">
                Falsification Bound Matrix
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs font-medium text-slate-400">
                    <th className="px-6 py-3">Invariant Check</th>
                    <th className="px-6 py-3">Bound Target</th>
                    <th className="px-6 py-3 text-right">Measured</th>
                    <th className="px-6 py-3 text-right">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {result.checks.map((check) => (
                    <tr key={check.label} className="hover:bg-white/[0.02]">
                      <td className="px-6 py-3.5 font-medium text-slate-200">
                        {check.label}
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs text-slate-400 tabular-nums">
                        {check.target}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-xs text-slate-200 tabular-nums">
                        {check.actual}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-xs font-semibold">
                        <span
                          className={
                            check.passed ? 'text-emerald-400' : 'text-rose-400'
                          }
                        >
                          {check.passed ? 'PASS' : 'FALSIFIED'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
