import { AuditCase } from '../types/audit';
import { ChalkSticker, FloatingPanelWindow, Point2D } from '../types/canvas';

export const SNAP_DISTANCE_PX = 195;
export const WIRE_ATTACH_RADIUS_PX = 24;
export const STICKER_WIDTH = 228;
export const STICKER_HEIGHT = 108;

/**
 * Generates a 36x36 multi-facet beveled 3D pencil SVG cursor with live ink tip color
 * and hotspot pinned at (3, 32) right at the graphite point.
 */
export function build3DPencilCursor(activeChalkColor: string): string {
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
  <defs>
    <filter id="s" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="1" dy="2" stdDeviation="1.4" flood-color="#000000" flood-opacity="0.55"/>
    </filter>
  </defs>
  <g filter="url(#s)" transform="translate(0,0)">
    <!-- Painted hexagonal 3D body facets -->
    <polygon points="10,20 26,4 29,7 13,23" fill="#334155"/>
    <polygon points="13,23 29,7 31,9 15,25" fill="#1E293B"/>
    <polygon points="8,18 24,2 26,4 10,20" fill="#475569"/>
    <!-- Brass ferrule & eraser cap -->
    <polygon points="24,2 27,0 34,7 31,9" fill="#D97706"/>
    <polygon points="27,0 30,2 36,8 34,7" fill="#FBBF24"/>
    <!-- Wood shaved cone -->
    <polygon points="8,18 15,25 6,30" fill="#E2B98B"/>
    <polygon points="8,18 11,21 6,30" fill="#F3CFA4"/>
    <!-- Live active ink tip -->
    <polygon points="6,30 9,28 3,32" fill="${activeChalkColor}"/>
    <circle cx="3.3" cy="31.7" r="1.1" fill="${activeChalkColor}"/>
  </g>
</svg>`.trim();

  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 3 32, crosshair`;
}

export interface StickerTemplate {
  code: string;
  label: string;
  tag: string;
  accentColor: string;
  noteSnippet: string;
}

export const EXTRA_CARD_TEMPLATES: StickerTemplate[] = [
  {
    code: 'GUARD-WAL',
    label: 'Sync WAL Guard',
    tag: 'Durability',
    accentColor: '#34D399',
    noteSnippet: 'Enforce synchronous WAL flush before acknowledging local SHM slot.',
  },
  {
    code: 'PAD-64B',
    label: '64B Cache-Line Pad',
    tag: 'Contention',
    accentColor: '#38BDF8',
    noteSnippet: 'Align ring-buffer producer/consumer slots to 64-byte hardware cache lines.',
  },
  {
    code: 'BP-80',
    label: '80% Backpressure',
    tag: 'Flow Control',
    accentColor: '#FBBF24',
    noteSnippet: 'Throttle local ingress whenever downstream settlement queue depth crosses 80%.',
  },
  {
    code: 'CAP-GATE',
    label: 'Capability Isolation',
    tag: 'AI Security',
    accentColor: '#F472B6',
    noteSnippet: 'Run untrusted content in zero-credential reader; enforce closed-schema executor.',
  },
  {
    code: 'IDEM-KEY',
    label: 'Idempotency Intent',
    tag: 'Payments',
    accentColor: '#38BDF8',
    noteSnippet: 'Persist unique intent token in local ledger prior to outbound payment gateway call.',
  },
];

export function getViewportDimensions(): { vw: number; vh: number } {
  if (typeof window === 'undefined') {
    return { vw: 1440, vh: 900 };
  }
  return {
    vw: Math.max(960, window.innerWidth),
    vh: Math.max(680, window.innerHeight),
  };
}

export function buildInitialStickersForAudit(
  audit: AuditCase,
  vw?: number,
  vh?: number
): ChalkSticker[] {
  const dims = getViewportDimensions();
  const width = vw ?? dims.vw;
  const height = vh ?? dims.vh;

  const margin = 20;
  const gap = 18;
  const usableW = Math.max(760, width - margin * 2);
  const cardW = Math.max(200, Math.floor((usableW - gap * 3) / 4));
  // Anchor guard cards cleanly above the bottom dock while leaving a middle drafting gap
  const cardY = Math.max(442, height - 208);

  const g0 = audit.falsificationGuards[0];
  const g1 = audit.falsificationGuards[1];
  const g2 = audit.falsificationGuards[2];

  return [
    {
      id: `${audit.id}-stk-cliff`,
      code: audit.receiptCode,
      label: '3 AM Collapse Cliff',
      tag: audit.domain,
      accentColor: '#F472B6',
      noteSnippet: `[${audit.receiptCode}] Collapse risk: ${audit.upstreamGate.collapseAssumption}`,
      x: margin,
      y: cardY,
      width: cardW,
      tiltDeg: -0.4,
      pinned: false,
    },
    {
      id: `${audit.id}-stk-g0`,
      code: 'GUARD-01',
      label: g0 ? g0.title : 'Primary Guard',
      tag: g0 ? g0.measuredBound : '0 lost',
      accentColor: '#34D399',
      noteSnippet: g0 ? `${g0.contract} (${g0.measuredBound})` : '',
      x: margin + (cardW + gap),
      y: cardY,
      width: cardW,
      tiltDeg: 0.3,
      pinned: false,
    },
    {
      id: `${audit.id}-stk-g1`,
      code: 'GUARD-02',
      label: g1 ? g1.title : 'Alignment Guard',
      tag: g1 ? g1.measuredBound : '< 2 us',
      accentColor: '#38BDF8',
      noteSnippet: g1 ? `${g1.contract} (${g1.measuredBound})` : '',
      x: margin + (cardW + gap) * 2,
      y: cardY,
      width: cardW,
      tiltDeg: -0.25,
      pinned: false,
    },
    {
      id: `${audit.id}-stk-g2`,
      code: 'GUARD-03',
      label: g2 ? g2.title : 'Backpressure Gate',
      tag: g2 ? g2.measuredBound : 'Bounded',
      accentColor: '#FBBF24',
      noteSnippet: g2 ? `${g2.contract} (${g2.measuredBound})` : '',
      x: margin + (cardW + gap) * 3,
      y: cardY,
      width: cardW,
      tiltDeg: 0.35,
      pinned: false,
    },
  ];
}

export function buildDefaultPanels(
  vw?: number,
  vh?: number
): FloatingPanelWindow[] {
  const dims = getViewportDimensions();
  const width = vw ?? dims.vw;
  const height = vh ?? dims.vh;

  const margin = 20;
  const gap = 18;
  const topY = 18;
  const usableW = Math.max(880, width - margin * 2 - gap * 2);

  const w3d = Math.round(usableW * 0.41);
  const wGauges = Math.round(usableW * 0.32);
  const wNotes = Math.max(260, usableW - w3d - wGauges);

  const x3d = margin;
  const xGauges = x3d + w3d + gap;
  const xNotes = xGauges + wGauges + gap;

  const centerModalX = Math.max(24, Math.round((width - 660) / 2));
  const centerModalY = Math.max(48, Math.round((height - 460) / 2));

  return [
    {
      id: 'telemetry3d',
      title: '3D Frequency & Contention Manifold',
      subtitle: '64-Band Live Hardware & Load Spectrum',
      x: x3d,
      y: topY,
      width: w3d,
      minimized: false,
      pinned: false,
      zIndex: 22,
    },
    {
      id: 'visualGauges',
      title: 'At-a-Glance Stability Shape',
      subtitle: 'Headroom Donut & 5-Axis Physical Margin',
      x: xGauges,
      y: topY,
      width: wGauges,
      minimized: false,
      pinned: false,
      zIndex: 21,
    },
    {
      id: 'notesPad',
      title: 'Night-Watch Scratchpad',
      subtitle: 'Tap any card or jot live call notes',
      x: xNotes,
      y: topY,
      width: wNotes,
      minimized: false,
      pinned: false,
      zIndex: 20,
    },
    {
      id: 'cliffControls',
      title: 'Cliff Simulator Controls',
      subtitle: 'Throughput, WAL, Padding & Faults',
      x: Math.max(24, Math.round((width - 420) / 2)),
      y: Math.max(64, Math.round((height - 420) / 2)),
      width: 420,
      minimized: true,
      pinned: false,
      zIndex: 18,
    },
    {
      id: 'upstreamGate',
      title: 'Upstream Gate & Competing Paths',
      subtitle: 'Anti-Sycophancy Audit & 3 Topologies',
      x: centerModalX,
      y: centerModalY,
      width: 680,
      minimized: true,
      pinned: false,
      zIndex: 17,
    },
    {
      id: 'debateTriad',
      title: '3-Persona Escalating Debate',
      subtitle: 'Seismic Reflex · Reality Anchor · Archaeologist',
      x: centerModalX,
      y: centerModalY,
      width: 680,
      minimized: true,
      pinned: false,
      zIndex: 16,
    },
    {
      id: 'semmelweisSieve',
      title: 'Semmelweis 6-Stage Sieve',
      subtitle: 'Eliminative Causality Audit',
      x: centerModalX,
      y: centerModalY,
      width: 640,
      minimized: true,
      pinned: false,
      zIndex: 15,
    },
    {
      id: 'lifecycleSpec',
      title: 'Human-Machine Lifecycle & JSON Spec',
      subtitle: 'Pre-Flight Sign-off & Machine Contracts',
      x: centerModalX,
      y: centerModalY,
      width: 620,
      minimized: true,
      pinned: false,
      zIndex: 14,
    },
    {
      id: 'osStudio',
      title: 'OS Template Factory',
      subtitle: 'White-Label Presets, Brand Kit & Blueprint Export',
      x: Math.max(24, Math.round((width - 580) / 2)),
      y: centerModalY,
      width: 580,
      minimized: true,
      pinned: false,
      zIndex: 25,
    },
  ];
}

export function getStickerCenter(sticker: ChalkSticker): Point2D {
  const w = sticker.width ?? STICKER_WIDTH;
  return {
    x: sticker.x + w / 2,
    y: sticker.y + STICKER_HEIGHT / 2,
  };
}

export function findStickerNearPoint(
  stickers: ChalkSticker[],
  point: Point2D,
  padPx: number = WIRE_ATTACH_RADIUS_PX
): ChalkSticker | undefined {
  return stickers.find((s) => {
    const w = s.width ?? STICKER_WIDTH;
    return (
      point.x >= s.x - padPx &&
      point.x <= s.x + w + padPx &&
      point.y >= s.y - padPx &&
      point.y <= s.y + STICKER_HEIGHT + padPx
    );
  });
}

export function buildOrthogonalBusPath(from: Point2D, to: Point2D): {
  path: string;
  mid: Point2D;
} {
  const midX = (from.x + to.x) / 2;
  const path = `M ${from.x} ${from.y} L ${midX} ${from.y} L ${midX} ${to.y} L ${to.x} ${to.y}`;
  return {
    path,
    mid: { x: midX, y: (from.y + to.y) / 2 },
  };
}
