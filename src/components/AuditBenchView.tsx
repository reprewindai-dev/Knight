import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  SlidersHorizontal,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import {
  AuditCase,
  FailureInjection,
  LiveTelemetrySample,
  PathType,
  SimulationParams,
} from '../types/audit';
import { computeSystemCliff, formatAuditMarkdown } from '../engine/auditEngine';
import { NightWatch3DViewport } from './NightWatch3DViewport';
import { HumanMachineLifecycle } from './HumanMachineLifecycle';

interface AuditBenchViewProps {
  audit: AuditCase;
  simParams: SimulationParams;
  activeFailure: FailureInjection;
  liveSample: LiveTelemetrySample | null;
  isLiveProbing: boolean;
  completedStepIds: string[];
  onToggleStep: (stepId: string) => void;
  onToggleProbing: () => void;
  onRunProbeNow: () => void;
  onSelectPathForSim: (path: PathType) => void;
  onOpenSimulator: () => void;
  onInjectFailure: (failure: FailureInjection) => void;
}

export const AuditBenchView: React.FC<AuditBenchViewProps> = ({
  audit,
  simParams,
  activeFailure,
  liveSample,
  isLiveProbing,
  completedStepIds,
  onToggleStep,
  onToggleProbing,
  onRunProbeNow,
  onSelectPathForSim,
  onOpenSimulator,
  onInjectFailure,
}) => {
  const [selectedRound, setSelectedRound] = useState<1 | 2 | 3>(1);
  const [copied, setCopied] = useState(false);

  const currentRound =
    audit.debateRounds.find((r) => r.round === selectedRound) ??
    audit.debateRounds[0];

  const simSnapshot = computeSystemCliff(simParams, activeFailure);

  const handleCopyMarkdown = async () => {
    const md = formatAuditMarkdown(audit, simSnapshot);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob(
      [JSON.stringify({ audit, simulation: simSnapshot, liveSample }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${audit.receiptCode.toLowerCase()}-audit.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-10">
      {/* Header & Actions */}
      <header className="flex flex-col gap-5 border-b border-white/10 pb-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-medium text-amber-400">Veklom Night Watch</span>
            <span aria-hidden="true">/</span>
            <span>{audit.domain}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{audit.receiptCode}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">Epoch {audit.epoch}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-500">{audit.canonicalDigest}</span>
          </div>

          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl text-balance">
            {audit.title}
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-400">
            {audit.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#121824] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-white/20 whitespace-nowrap shrink-0"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
            {copied ? 'Copied Receipt' : 'Copy Markdown'}
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#121824] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-white/20 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            Export JSON
          </button>

          <button
            type="button"
            onClick={onOpenSimulator}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Tune Cliff Simulator
          </button>
        </div>
      </header>

      {/* Instant 5-Second 3D Frequency & Contention Telemetry */}
      <NightWatch3DViewport
        simParams={simParams}
        simResult={simSnapshot}
        activeFailure={activeFailure}
        liveSample={liveSample}
        isLiveProbing={isLiveProbing}
        onToggleProbing={onToggleProbing}
        onRunProbeNow={onRunProbeNow}
        onChangeFailure={onInjectFailure}
      />

      {/* 30-Second Human Glance & Full-Lifecycle Human/Machine Handoff */}
      <HumanMachineLifecycle
        audit={audit}
        simResult={simSnapshot}
        liveSample={liveSample}
        completedStepIds={completedStepIds}
        onToggleStep={onToggleStep}
      />

      {/* Section 01: Upstream Control Gate */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            01. Upstream Control Gate &amp; Anti-Sycophancy Audit
          </h2>
          <span className="text-xs text-slate-500">
            Strips inherited consensus assumptions
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-[#121824] p-5 space-y-4">
            <div>
              <p className="text-xs font-semibold text-slate-400">
                Neutralized Question
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-100">
                {audit.upstreamGate.neutralizedQuestion}
              </p>
            </div>
            <div className="border-t border-white/10 pt-4">
              <p className="text-xs font-semibold text-slate-400">
                Premise Audit
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-300">
                {audit.upstreamGate.premiseAudit}
              </p>
            </div>
            <div className="border-t border-white/10 pt-4">
              <p className="text-xs font-semibold text-rose-400">
                Collapse Assumption
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-200">
                {audit.upstreamGate.collapseAssumption}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#121824] p-5 space-y-4">
            <div>
              <p className="text-xs font-semibold text-slate-400">
                Binding Physical Constraint
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-100">
                {audit.upstreamGate.bindingConstraint}
              </p>
            </div>
            <div className="border-t border-white/10 pt-4">
              <p className="text-xs font-semibold text-emerald-400">
                Falsifiable Claim
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-200">
                {audit.upstreamGate.falsifiableClaim}
              </p>
            </div>
            <div className="border-t border-white/10 pt-4">
              <p className="text-xs font-semibold text-amber-400">
                Cheapest Discriminating Test
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-200">
                {audit.upstreamGate.cheapestTest}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 02: Three Competing Paths */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            02. Three Competing Architectural Paths
          </h2>
          <span className="text-xs text-slate-400">
            Select a path to load it into the Cliff Simulator
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {audit.competingPaths.map((path) => {
            const isSelected = simParams.path === path.id;
            return (
              <div
                key={path.id}
                className={`flex flex-col justify-between rounded-xl border p-5 transition-colors ${
                  isSelected
                    ? 'border-amber-500/60 bg-amber-500/[0.06]'
                    : 'border-white/10 bg-[#121824]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-amber-400">
                      {path.label}
                    </span>
                    {isSelected && (
                      <span className="font-mono text-[11px] font-semibold text-amber-300">
                        Active in Simulator
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-base font-semibold text-slate-100">
                    {path.title}
                  </h3>

                  <dl className="space-y-2.5 text-xs leading-relaxed">
                    <div>
                      <dt className="font-semibold text-slate-400">Mechanism</dt>
                      <dd className="mt-0.5 text-slate-200">{path.mechanism}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-400">Hidden Cost</dt>
                      <dd className="mt-0.5 text-slate-300">{path.hiddenCost}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-rose-400">Failure Mode</dt>
                      <dd className="mt-0.5 text-slate-300">{path.failureMode}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-400">Falsifying Test</dt>
                      <dd className="mt-0.5 font-mono text-[11px] text-slate-300">
                        {path.falsifyingTest}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-5 pt-4 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => onSelectPathForSim(path.id)}
                    className={`w-full rounded-lg py-2 px-3 text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'border border-white/10 bg-[#0B0F17] text-slate-200 hover:border-white/25'
                    }`}
                  >
                    {isSelected ? 'Stress-Test in Simulator' : 'Load Path in Simulator'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 03: Escalating 3-Persona Debate */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              03. Escalating 3-Persona Debate
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {currentRound.summary}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Debate rounds"
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1"
          >
            {audit.debateRounds.map((r) => (
              <button
                key={r.round}
                type="button"
                role="tab"
                aria-selected={selectedRound === r.round}
                onClick={() => setSelectedRound(r.round)}
                className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedRound === r.round
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Round {r.round} · {r.pressureBar} Bar
              </button>
            ))}
          </div>
        </div>

        {/* Convergence Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#121824] px-5 py-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-slate-200">
              {currentRound.title}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-amber-400">{currentRound.statusLabel}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-slate-400">{currentRound.reasonOpened}</span>
          </div>
          <div className="font-mono tabular-nums text-slate-300 shrink-0">
            Disagreement Residual: {currentRound.disagreementResidual.toFixed(2)}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {currentRound.positions.map((pos) => (
            <article
              key={pos.persona}
              className="rounded-xl border border-white/10 bg-[#121824] p-5 space-y-3"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-slate-100">
                  {pos.persona}
                </h3>
                <span className="text-xs text-slate-400">{pos.lens}</span>
              </div>
              <p className="text-sm leading-relaxed text-slate-300">
                {pos.argument}
              </p>
              <div className="border-t border-white/10 pt-3 space-y-1.5">
                <p className="text-xs text-slate-200">
                  <span className="font-semibold text-slate-400">Claim: </span>
                  {pos.oneUpClaim}
                </p>
                <p className="font-mono text-xs text-amber-400 tabular-nums">
                  Bound: {pos.physicalBound}
                </p>
              </div>
            </article>
          ))}
        </div>

        <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.05] px-5 py-3.5 text-sm text-slate-200">
          <span className="font-semibold text-amber-400">Breakthrough Spark: </span>
          {audit.tippingSpark}
        </div>
      </section>

      {/* Section 04: Executable Guard Contracts & Fault Injection */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              04. Background Falsification Agents &amp; Executable Guards
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Trigger an attack mode below to verify how executable guard contracts protect the active topology.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'none', label: 'Baseline' },
                { id: 'node_crash', label: 'Inject Node Crash' },
                { id: 'core_burst', label: 'Inject 64-Core Burst' },
                { id: 'network_flood', label: 'Inject Network Flood' },
              ] as { id: FailureInjection; label: string }[]
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => onInjectFailure(btn.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeFailure === btn.id
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-white/10 bg-[#121824] text-slate-300 hover:border-white/20'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {audit.falsificationGuards.map((guard) => {
            const isTriggered = activeFailure === guard.triggeredBy;
            const pathProtected =
              simParams.path === 'boundary_stress' &&
              (guard.triggeredBy !== 'node_crash' || simParams.walMode === 'sync') &&
              (guard.triggeredBy !== 'core_burst' || simParams.cacheLinePadding);

            return (
              <article
                key={guard.id}
                className={`rounded-xl border p-5 space-y-3 transition-colors ${
                  isTriggered
                    ? pathProtected
                      ? 'border-emerald-500/50 bg-emerald-950/20'
                      : 'border-rose-500/50 bg-rose-950/20'
                    : 'border-white/10 bg-[#121824]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-400">
                    {guard.agent} · {guard.category}
                  </span>
                  {isTriggered && (
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                        pathProtected ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {pathProtected ? (
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {pathProtected ? 'GUARD HELD' : 'EXPOSED'}
                    </span>
                  )}
                </div>

                <h3 className="font-display text-base font-semibold text-slate-100">
                  {guard.title}
                </h3>

                <div className="space-y-2 text-xs text-slate-300">
                  <p>
                    <span className="font-semibold text-slate-400">Attack: </span>
                    {guard.attack}
                  </p>
                  <p>
                    <span className="font-semibold text-rose-400">Breaking Point: </span>
                    {guard.breakingPoint}
                  </p>
                  <p>
                    <span className="font-semibold text-emerald-400">Guard Added: </span>
                    {guard.guardAdded}
                  </p>
                </div>

                <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3">
                  <code className="block font-mono text-[11px] text-amber-300 break-words">
                    {guard.contract}
                  </code>
                  <p className="mt-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                    Measured Bound: {guard.measuredBound}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Section 05: Advisor Debrief & Extracted Claims */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#121824] p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-100">
            05. Strategic Debrief &amp; Decision Rule
          </h2>
          <p className="text-sm font-medium text-slate-100">
            {audit.advisorDebrief.headlineDiscovery}
          </p>
          <p className="text-xs leading-relaxed text-slate-400">
            <strong className="text-slate-300">Simple Mental Model: </strong>
            {audit.advisorDebrief.simpleAnalogy}
          </p>
          <p className="text-xs leading-relaxed text-slate-400">
            <strong className="text-rose-400">Strongest Objection: </strong>
            {audit.advisorDebrief.strongestObjection}
          </p>
          <div className="border-t border-white/10 pt-3">
            <p className="font-mono text-xs text-amber-300">
              {audit.advisorDebrief.decisionRule}
            </p>
          </div>
          <ol className="space-y-1.5 pt-1 text-xs text-slate-300 list-decimal list-inside">
            {audit.advisorDebrief.buildSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#121824] overflow-hidden">
          <div className="border-b border-white/10 px-6 py-4">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Extracted Falsifiable Claims ({audit.claims.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="px-5 py-3 font-medium">Claim ID</th>
                  <th className="px-5 py-3 font-medium">Invariant Statement &amp; Falsifier</th>
                  <th className="px-5 py-3 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {audit.claims.map((claim) => (
                  <tr key={claim.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5 align-top font-mono text-slate-300 whitespace-nowrap">
                      {claim.id}
                    </td>
                    <td className="px-5 py-3.5 space-y-1">
                      <p className="text-slate-200 leading-relaxed">{claim.statement}</p>
                      <p className="font-mono text-[11px] text-slate-400">
                        Falsifier: {claim.falsifier}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 align-top text-right font-mono font-semibold text-emerald-400 whitespace-nowrap">
                      {claim.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
