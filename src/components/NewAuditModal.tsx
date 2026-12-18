import React, { useState } from 'react';
import { X } from 'lucide-react';
import { AuditCase, AuditDomain } from '../types/audit';
import { buildCustomNightAudit } from '../engine/auditEngine';

interface NewAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateAudit: (created: AuditCase) => void;
}

const DOMAIN_OPTIONS: AuditDomain[] = [
  'Distributed Systems',
  'AI & Agent Security',
  'Payments & Rails',
  'Infrastructure Economics',
  '3D Spatial-Neural',
];

export const NewAuditModal: React.FC<NewAuditModalProps> = ({
  isOpen,
  onClose,
  onCreateAudit,
}) => {
  const [title, setTitle] = useState('');
  const [domain, setDomain] = useState<AuditDomain>('AI & Agent Security');
  const [consensusDogma, setConsensusDogma] = useState('');
  const [systemDescription, setSystemDescription] = useState('');
  const [opsPerSec, setOpsPerSec] = useState(50000);
  const [multiNode, setMultiNode] = useState(true);
  const [durabilityCritical, setDurabilityCritical] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !consensusDogma.trim() || !systemDescription.trim()) return;
    setSubmitting(true);
    try {
      const created = await buildCustomNightAudit({
        title,
        domain,
        consensusDogma,
        systemDescription,
        opsPerSec,
        multiNode,
        durabilityCritical,
      });
      onCreateAudit(created);
      setTitle('');
      setConsensusDogma('');
      setSystemDescription('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-audit-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-xl rounded-xl border border-white/15 bg-[#121824] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2
              id="new-audit-title"
              className="font-display text-lg font-semibold text-slate-100"
            >
              Run New Night Knight Audit
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Expose hidden collapse cliffs, generate 3 executable guards, and seal a SHA-256 receipt.
            </p>
          </div>

          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="audit-title"
                className="block text-xs font-medium text-slate-300"
              >
                System or Decision Title
              </label>
              <input
                id="audit-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Stripe Webhook Queue + Redis Locks"
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="audit-domain"
                className="block text-xs font-medium text-slate-300"
              >
                Domain Lens
              </label>
              <select
                id="audit-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value as AuditDomain)}
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
              >
                {DOMAIN_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="audit-dogma"
              className="block text-xs font-medium text-slate-300"
            >
              Consensus Dogma (What is everyone assuming is safe or fast?)
            </label>
            <input
              id="audit-dogma"
              type="text"
              required
              value={consensusDogma}
              onChange={(e) => setConsensusDogma(e.target.value)}
              placeholder="e.g. Add exponential retries and a Postgres boolean flag"
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="audit-desc"
              className="block text-xs font-medium text-slate-300"
            >
              Architecture / Flow Details
            </label>
            <textarea
              id="audit-desc"
              rows={3}
              required
              value={systemDescription}
              onChange={(e) => setSystemDescription(e.target.value)}
              placeholder="Describe the hot path, state store, credentials, or external dependencies..."
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-1">
            <div className="space-y-1.5">
              <label
                htmlFor="audit-ops"
                className="block text-xs font-medium text-slate-300"
              >
                Peak Ops / Sec
              </label>
              <input
                id="audit-ops"
                type="number"
                min={10}
                max={1000000}
                value={opsPerSec}
                onChange={(e) => setOpsPerSec(Number(e.target.value) || 1000)}
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-xs text-slate-100 focus:border-amber-500 focus:outline-none tabular-nums"
              />
            </div>

            <label className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={multiNode}
                onChange={(e) => setMultiNode(e.target.checked)}
                className="accent-amber-500"
              />
              Multi-node network
            </label>

            <label className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={durabilityCritical}
                onChange={(e) => setDurabilityCritical(e.target.checked)}
                className="accent-amber-500"
              />
              Zero-loss critical
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:text-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
            >
              {submitting ? 'Sealing Audit...' : 'Run Night Audit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
