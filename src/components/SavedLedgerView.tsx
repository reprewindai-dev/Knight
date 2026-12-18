import React, { useState } from 'react';
import { Search, Trash2, ArrowUpRight } from 'lucide-react';
import { AuditCase, AuditDomain } from '../types/audit';

interface SavedLedgerViewProps {
  audits: AuditCase[];
  activeAuditId: string;
  onSelectAudit: (id: string) => void;
  onDeleteCustomAudit: (id: string) => void;
  onOpenNewAudit: () => void;
}

const DOMAINS: ('All' | AuditDomain)[] = [
  'All',
  'Distributed Systems',
  'AI & Agent Security',
  'Payments & Rails',
  'Infrastructure Economics',
  '3D Spatial-Neural',
];

export const SavedLedgerView: React.FC<SavedLedgerViewProps> = ({
  audits,
  activeAuditId,
  onSelectAudit,
  onDeleteCustomAudit,
  onOpenNewAudit,
}) => {
  const [query, setQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState<'All' | AuditDomain>('All');

  const filtered = audits.filter((item) => {
    const matchesDomain =
      domainFilter === 'All' || item.domain === domainFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.receiptCode.toLowerCase().includes(q) ||
      item.consensusDogma.toLowerCase().includes(q);
    return matchesDomain && matchesQuery;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="text-xs font-medium text-amber-400">
            Cryptographic Audit Ledger
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-100">
            Canonical &amp; Custom Night-Watch Receipts
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Every custom architecture audit is hashed locally with SHA-256 and persisted across browser sessions.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewAudit}
          className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
        >
          New Audit
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by receipt, title, or dogma..."
            className="w-full rounded-lg border border-white/10 bg-[#121824] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#121824] p-1">
          {DOMAINS.map((domain) => (
            <button
              key={domain}
              type="button"
              onClick={() => setDomainFilter(domain)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                domainFilter === domain
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {domain}
            </button>
          ))}
        </div>
      </div>

      {/* Ledger Table */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-[#121824] p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-200">
            No audit receipts match your current filter.
          </p>
          <p className="text-xs text-slate-400">
            Clear your search query or run a fresh Night Knight audit.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDomainFilter('All');
            }}
            className="rounded-lg border border-white/10 bg-[#0B0F17] px-4 py-2 text-xs font-medium text-slate-200 hover:border-white/25"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-[#121824] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs font-medium text-slate-400">
                  <th className="px-5 py-3">Receipt</th>
                  <th className="px-5 py-3">Audit Case</th>
                  <th className="px-5 py-3">Domain</th>
                  <th className="px-5 py-3">Canonical Digest</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filtered.map((item) => {
                  const isCurrent = item.id === activeAuditId;
                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors hover:bg-white/[0.02] ${
                        isCurrent ? 'bg-amber-500/[0.05]' : ''
                      }`}
                    >
                      <td className="px-5 py-4 font-mono text-xs text-amber-400 whitespace-nowrap">
                        {item.receiptCode}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-100">{item.title}</p>
                        <p className="mt-0.5 text-xs text-slate-400 line-clamp-1">
                          {item.consensusDogma}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-300 whitespace-nowrap">
                        {item.domain}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-slate-400 whitespace-nowrap tabular-nums">
                        {item.canonicalDigest}
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectAudit(item.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/50 hover:text-amber-300"
                          >
                            Inspect
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          {item.isCustom && (
                            <button
                              type="button"
                              aria-label={`Delete ${item.title}`}
                              onClick={() => onDeleteCustomAudit(item.id)}
                              className="rounded-md border border-white/10 bg-[#0B0F17] p-1.5 text-slate-400 hover:border-rose-500/50 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
