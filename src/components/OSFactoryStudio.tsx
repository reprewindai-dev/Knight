import React, { useState } from 'react';
import { Check, Copy, Download, Layers } from 'lucide-react';
import { OS_TEMPLATE_PRESETS } from '../data/osTemplates';
import {
  BoardTheme,
  BusWire,
  CHALK_COLORS,
  ChalkSticker,
  FloatingPanelWindow,
  OSTemplatePreset,
  WhiteLabelConfig,
} from '../types/canvas';

interface OSFactoryStudioProps {
  config: WhiteLabelConfig;
  boardTheme: BoardTheme;
  panels: FloatingPanelWindow[];
  stickers: ChalkSticker[];
  busWires: BusWire[];
  activeAuditReceipt: string;
  onApplyTemplate: (preset: OSTemplatePreset) => void;
  onUpdateConfig: (next: WhiteLabelConfig) => void;
  onChangeBoardTheme: (theme: BoardTheme) => void;
  onChangeAccent: (hex: string) => void;
}

const BOARD_THEME_OPTIONS: { id: BoardTheme; label: string; previewClass: string }[] = [
  { id: 'midnight', label: 'Midnight Slate', previewClass: 'theme-grid-midnight' },
  { id: 'obsidian', label: 'Clean Obsidian', previewClass: 'theme-grid-obsidian' },
  { id: 'green', label: 'Drafting Green', previewClass: 'theme-grid-bg' },
  { id: 'blueprint', label: 'Blueprint Steel', previewClass: 'theme-grid-blueprint' },
];

export const OSFactoryStudio: React.FC<OSFactoryStudioProps> = ({
  config,
  boardTheme,
  panels,
  stickers,
  busWires,
  activeAuditReceipt,
  onApplyTemplate,
  onUpdateConfig,
  onChangeBoardTheme,
  onChangeAccent,
}) => {
  const [copied, setCopied] = useState(false);

  const buildBlueprintJson = () => {
    const blueprint = {
      schema: 'veklom.os-factory.blueprint/v1',
      template_id: config.templateId,
      brand: {
        name: config.osBrandName,
        tagline: config.osTagline,
        accent_hex: config.accentHex,
        board_theme: boardTheme,
      },
      backend_contract: {
        endpoint_url: config.backendEndpointHint || null,
        telemetry_mode: 'client-hardware-probe + deterministic-ir',
        active_audit_receipt: activeAuditReceipt,
      },
      workspace_layout: {
        open_panels: panels
          .filter((p) => !p.minimized)
          .map((p) => ({ id: p.id, x: p.x, y: p.y, width: p.width, pinned: p.pinned })),
        cards: stickers.map((s) => ({
          code: s.code,
          label: s.label,
          tag: s.tag,
          x: s.x,
          y: s.y,
          pinned: s.pinned,
        })),
        wired_links: busWires.map((w) => ({
          from: w.fromId,
          to: w.toId,
          label: w.label,
        })),
      },
    };
    return JSON.stringify(blueprint, null, 2);
  };

  const handleCopyBlueprint = async () => {
    try {
      await navigator.clipboard.writeText(buildBlueprintJson());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadBlueprint = () => {
    const json = buildBlueprintJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slug =
      config.osBrandName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'custom-os';
    link.href = url;
    link.download = `${slug}-blueprint.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 text-xs">
      {/* 1. CapCut-Style Enterprise OS Template Strip */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-slate-200 font-semibold">
            <Layers className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <span>01. Enterprise OS Templates</span>
          </div>
          <span className="font-mono text-[10px] text-slate-400">
            Instant client-side switch · $0 server cost
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {OS_TEMPLATE_PRESETS.map((preset) => {
            const isSelected = config.templateId === preset.id;
            const themePreview =
              BOARD_THEME_OPTIONS.find((t) => t.id === preset.boardTheme)
                ?.previewClass ?? 'theme-grid-midnight';

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyTemplate(preset)}
                className={`flex items-start gap-3 rounded-lg border p-2.5 text-left transition-colors ${
                  isSelected
                    ? 'border-amber-400/70 bg-amber-500/10'
                    : 'border-white/10 bg-[#0B0F17] hover:border-white/25'
                }`}
              >
                {/* Mini Live Grid Swatch */}
                <div
                  className={`${themePreview} relative h-12 w-14 shrink-0 overflow-hidden rounded-md border border-white/15`}
                >
                  <div
                    className="absolute inset-x-1.5 top-1.5 h-1.5 rounded-sm"
                    style={{ backgroundColor: preset.accentHex }}
                  />
                  <div className="absolute bottom-1.5 left-1.5 right-1.5 flex gap-1">
                    <div className="h-3 flex-1 rounded-xs bg-white/15" />
                    <div className="h-3 flex-1 rounded-xs bg-white/10" />
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100 truncate">
                      {preset.name}
                    </span>
                    {isSelected && (
                      <span className="font-mono text-[10px] text-amber-300 shrink-0">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[10px] text-slate-400 truncate">
                    {preset.vertical}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400 line-clamp-2 leading-snug">
                    {preset.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. White-Label Brand Kit */}
      <div className="space-y-3 border-t border-white/10 pt-4">
        <p className="font-semibold text-slate-200">
          02. White-Label Brand Kit
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="block text-[11px] text-slate-400">
              OS Brand Name
            </span>
            <input
              type="text"
              value={config.osBrandName}
              onChange={(e) =>
                onUpdateConfig({ ...config, osBrandName: e.target.value })
              }
              placeholder="e.g. Apex Ops OS"
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] text-slate-400">
              Subtitle / Role
            </span>
            <input
              type="text"
              value={config.osTagline}
              onChange={(e) =>
                onUpdateConfig({ ...config, osTagline: e.target.value })
              }
              placeholder="e.g. Production Operations"
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="block text-[11px] text-slate-400">
            Backend API Endpoint Hook (optional — binds this frontend to your existing backend)
          </span>
          <input
            type="text"
            value={config.backendEndpointHint}
            onChange={(e) =>
              onUpdateConfig({ ...config, backendEndpointHint: e.target.value })
            }
            placeholder="https://api.client-domain.com/v1/telemetry"
            className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 font-mono text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
          />
        </label>

        {/* Board Look & Accent Ink */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="block text-[11px] text-slate-400">
              Canvas Grid Look
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {BOARD_THEME_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeBoardTheme(t.id)}
                  className={`rounded-md border px-2 py-1.5 text-left text-[11px] transition-colors whitespace-nowrap truncate ${
                    boardTheme === t.id
                      ? 'border-amber-400/70 bg-amber-500/15 text-amber-200 font-medium'
                      : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:border-white/25'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] text-slate-400">
              Brand Accent &amp; Pencil Ink
            </span>
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2">
              {CHALK_COLORS.map((c) => {
                const active = config.accentHex === c.hex;
                return (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.name}
                    aria-label={`Select ${c.name} accent`}
                    onClick={() => onChangeAccent(c.hex)}
                    className={`h-6 w-6 rounded-full border transition-transform ${
                      active
                        ? 'scale-110 border-white ring-2 ring-white/30'
                        : 'border-white/20 hover:scale-105'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Export White-Label Blueprint */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
        <span className="text-[11px] text-slate-400">
          Export current layout, cards, and branding as static JSON
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyBlueprint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 whitespace-nowrap"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
            <span>{copied ? 'Blueprint Copied' : 'Copy Blueprint'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadBlueprint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download JSON</span>
          </button>
        </div>
      </div>
    </div>
  );
};
