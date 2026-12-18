import React from 'react';
import { ArrowRight } from 'lucide-react';
import { AuditCase } from '../types/audit';

interface SemmelweisSieveViewProps {
  audit: AuditCase;
  onOpenNewAudit: () => void;
}

export const SemmelweisSieveView: React.FC<SemmelweisSieveViewProps> = ({
  audit,
  onOpenNewAudit,
}) => {
  const s = audit.semmelweisSieve;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="text-xs font-medium text-amber-400">
            Semmelweis Eliminative Sieve · {audit.receiptCode} · Relational Isomorphism {s.isomorphismScore}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-100">
            Strip Consensus Dogma Down to Physical Causality
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Six eliminative filters designed to expose absurd industry habits before they manifest as silent production failures.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewAudit}
          className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 whitespace-nowrap shrink-0"
        >
          Audit New Consensus Dogma
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Inherited Belief Banner */}
      <div className="rounded-xl border border-white/10 bg-[#121824] p-6">
        <p className="text-xs font-medium text-slate-400">
          Inherited Industry Consensus Being Audited
        </p>
        <p className="mt-2 font-display text-lg font-medium text-slate-100">
          &ldquo;{audit.consensusDogma}&rdquo;
        </p>
      </div>

      {/* 6-Stage Sieve Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <article className="rounded-xl border border-white/10 bg-[#121824] p-6 space-y-2.5">
          <p className="font-mono text-xs font-semibold text-amber-400">
            01. Spoken-Aloud Absurdity Audit
          </p>
          <p className="text-sm leading-relaxed text-slate-200">
            {s.spokenAloudAbsurdity}
          </p>
        </article>

        <article className="rounded-xl border border-white/10 bg-[#121824] p-6 space-y-2.5">
          <p className="font-mono text-xs font-semibold text-amber-400">
            02. Indubitable Inventory
          </p>
          <p className="text-sm leading-relaxed text-slate-200">
            {s.indubitableInventory}
          </p>
        </article>

        <article className="rounded-xl border border-white/10 bg-[#121824] p-6 space-y-3">
          <p className="font-mono text-xs font-semibold text-amber-400">
            03. Mill&apos;s Eliminative Sieve
          </p>
          <dl className="space-y-2.5 text-sm">
            <div>
              <dt className="text-xs font-semibold text-slate-400">Method of Agreement</dt>
              <dd className="mt-0.5 text-slate-200">{s.millsAgreement}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-slate-400">Method of Difference</dt>
              <dd className="mt-0.5 text-slate-200">{s.millsDifference}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-slate-400">Concomitant Variation</dt>
              <dd className="mt-0.5 text-slate-200">{s.millsConcomitantVariation}</dd>
            </div>
          </dl>
        </article>

        <article className="rounded-xl border border-white/10 bg-[#121824] p-6 space-y-2.5">
          <p className="font-mono text-xs font-semibold text-amber-400">
            04. Kolletschka Cross-Domain Bridge
          </p>
          <p className="text-sm leading-relaxed text-slate-200">
            {s.kolletschkaBridge}
          </p>
        </article>

        <article className="rounded-xl border border-white/10 bg-[#121824] p-6 space-y-3">
          <p className="font-mono text-xs font-semibold text-amber-400">
            05. Chlorinated Lime Intervention
          </p>
          <dl className="space-y-2.5 text-sm">
            <div>
              <dt className="text-xs font-semibold text-slate-400">Control Variable</dt>
              <dd className="mt-0.5 text-slate-200">{s.interventionVariable}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-slate-400">Measured Metric</dt>
              <dd className="mt-0.5 text-slate-200">{s.interventionMetric}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-slate-400">Falsification Criterion</dt>
              <dd className="mt-0.5 text-rose-300">{s.interventionFalsification}</dd>
            </div>
          </dl>
        </article>

        <article className="rounded-xl border border-white/10 bg-[#121824] p-6 space-y-2.5">
          <p className="font-mono text-xs font-semibold text-amber-400">
            06. Counter-Reflex Deployment
          </p>
          <p className="text-sm leading-relaxed text-slate-200">
            {s.counterReflexDeployment}
          </p>
        </article>
      </div>
    </div>
  );
};
