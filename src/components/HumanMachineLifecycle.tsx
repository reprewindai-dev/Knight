import React, { useState } from 'react';
import { Check, CheckSquare, Copy, Square, Cpu, User } from 'lucide-react';
import {
  AuditCase,
  LiveTelemetrySample,
  SimulationResult,
} from '../types/audit';
import {
  buildMachineLifecycleSpec,
  deriveLifecycleSteps,
} from '../engine/liveTelemetryProbe';

interface HumanMachineLifecycleProps {
  audit: AuditCase;
  simResult: SimulationResult;
  liveSample: LiveTelemetrySample | null;
  completedStepIds: string[];
  onToggleStep: (stepId: string) => void;
}

export const HumanMachineLifecycle: React.FC<HumanMachineLifecycleProps> = ({
  audit,
  simResult,
  liveSample,
  completedStepIds,
  onToggleStep,
}) => {
  const [viewMode, setViewMode] = useState<'human' | 'machine'>('human');
  const [copiedSpec, setCopiedSpec] = useState(false);

  const steps = deriveLifecycleSteps(audit);
  const completedCount = steps.filter((s) => completedStepIds.includes(s.id)).length;
  const machineSpecJson = buildMachineLifecycleSpec(audit, simResult, liveSample);

  const handleCopySpec = async () => {
    try {
      await navigator.clipboard.writeText(machineSpecJson);
      setCopiedSpec(true);
      setTimeout(() => setCopiedSpec(false), 1800);
    } catch {
      setCopiedSpec(false);
    }
  };

  const readinessLabel =
    simResult.verdict === 'SURVIVED' && completedCount === steps.length
      ? 'Cleared for Maintenance'
      : simResult.verdict === 'SURVIVED'
      ? 'Physics Nominal · Checklist Open'
      : simResult.verdict === 'DEGRADED'
      ? 'Hold · Guard Tuning Required'
      : 'Blocked · Collapse Cliff Active';

  const readinessClass =
    simResult.verdict === 'SURVIVED'
      ? 'text-emerald-400'
      : simResult.verdict === 'DEGRADED'
      ? 'text-amber-400'
      : 'text-rose-400';

  return (
    <section className="space-y-6">
      {/* 30-Second Human Glance Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#121824] p-4 space-y-1.5">
          <p className="text-xs font-medium text-rose-400">3 AM Failure Risk</p>
          <p className="text-xs leading-relaxed text-slate-200 line-clamp-3">
            {audit.upstreamGate.collapseAssumption}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#121824] p-4 space-y-1.5">
          <p className="text-xs font-medium text-emerald-400">Primary Guard Action</p>
          <p className="text-xs leading-relaxed text-slate-200 line-clamp-3">
            {audit.advisorDebrief.headlineDiscovery}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#121824] p-4 space-y-1.5">
          <p className="text-xs font-medium text-slate-400">Measured Host Physics</p>
          <p className="font-mono text-lg font-semibold text-slate-100 tabular-nums">
            {liveSample?.ratioNetworkToLocal != null
              ? `${liveSample.ratioNetworkToLocal.toLocaleString()}x gap`
              : `${liveSample?.localRamNsPerOp ?? '--'} ns RAM`}
          </p>
          <p className="font-mono text-[11px] text-slate-400 tabular-nums">
            Local {liveSample?.localRamNsPerOp ?? '--'} ns vs. Net{' '}
            {liveSample?.loopbackRttMs != null ? `${liveSample.loopbackRttMs} ms` : '--'}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#121824] p-4 space-y-1.5">
          <p className="text-xs font-medium text-slate-400">Maintenance Readiness</p>
          <p className={`font-display text-base font-semibold ${readinessClass}`}>
            {readinessLabel}
          </p>
          <p className="font-mono text-[11px] text-slate-400 tabular-nums">
            {completedCount}/{steps.length} lifecycle gates signed
          </p>
        </div>
      </div>

      {/* Dual Human / Machine Full-Lifecycle Console */}
      <div className="rounded-xl border border-white/10 bg-[#121824] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Full-Lifecycle Execution &amp; Human-Machine Handoff
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Switch between human pre-flight sign-off and deterministic machine contract output.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B0F17] p-1">
              <button
                type="button"
                onClick={() => setViewMode('human')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'human'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                Human Brief
              </button>
              <button
                type="button"
                onClick={() => setViewMode('machine')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'machine'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                Machine Spec
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopySpec}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 whitespace-nowrap shrink-0"
            >
              {copiedSpec ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
              {copiedSpec ? 'Copied Spec' : 'Copy Machine Spec'}
            </button>
          </div>
        </div>

        {viewMode === 'human' ? (
          <div className="divide-y divide-white/10">
            {steps.map((step) => {
              const checked = completedStepIds.includes(step.id);
              return (
                <div
                  key={step.id}
                  className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-start sm:justify-between hover:bg-white/[0.02]"
                >
                  <button
                    type="button"
                    onClick={() => onToggleStep(step.id)}
                    className="flex items-start gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
                  >
                    {checked ? (
                      <CheckSquare
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <Square
                        className="mt-0.5 h-4 w-4 shrink-0 text-slate-500"
                        aria-hidden="true"
                      />
                    )}
                    <div className="space-y-1">
                      <p className="font-mono text-xs font-semibold text-amber-400">
                        {step.phase}
                      </p>
                      <p
                        className={`text-sm leading-relaxed ${
                          checked ? 'text-slate-400 line-through' : 'text-slate-200'
                        }`}
                      >
                        {step.humanAction}
                      </p>
                      <code className="block font-mono text-[11px] text-slate-400">
                        {step.machineContract}
                      </code>
                    </div>
                  </button>

                  <div className="shrink-0 pl-7 sm:pl-4 sm:text-right">
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      Bound: {step.passCondition}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6">
            <pre className="max-h-[340px] overflow-auto rounded-lg border border-white/10 bg-[#0B0F17] p-4 font-mono text-xs leading-relaxed text-slate-200">
              {machineSpecJson}
            </pre>
          </div>
        )}
      </div>
    </section>
  );
};
