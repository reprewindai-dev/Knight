import { OSTemplatePreset } from '../types/canvas';

export const OS_TEMPLATE_PRESETS: OSTemplatePreset[] = [
  {
    id: 'night-knight',
    name: 'Night Knight SRE',
    vertical: 'Late-Night Maintenance',
    description:
      'Low-fatigue command surface for overnight deployments, 3 AM cliff checks, and live spectrum monitoring.',
    osBrandName: 'The Night Knight by Veklom',
    osTagline: 'Late-Night Maintenance & Cliff Command',
    defaultAuditId: 'veklom-rcpt-1332',
    boardTheme: 'midnight',
    accentHex: '#FBBF24',
    chalkColorHex: '#FBBF24',
    openPanelIds: ['telemetry3d', 'visualGauges', 'notesPad'],
    starterNote:
      'Night Watch Shift Handoff\n- Verify 64B cache padding & WAL mode before 02:00 UTC cutover.',
  },
  {
    id: 'fintech-rail',
    name: 'FinTech Rail OS',
    vertical: 'Payments & Treasury',
    description:
      'Sub-millisecond settlement rail console focused on idempotency intents, lock saturation, and WAL durability.',
    osBrandName: 'NovaPay Rail OS',
    osTagline: 'Sub-ms Ledger & Idempotency Guard',
    defaultAuditId: 'veklom-semm-02',
    boardTheme: 'obsidian',
    accentHex: '#38BDF8',
    chalkColorHex: '#38BDF8',
    openPanelIds: ['telemetry3d', 'visualGauges', 'cliffControls', 'notesPad'],
    starterNote:
      'Settlement Rail Pre-Flight\n- Confirm intent token persistence prior to outbound gateway dispatch.',
  },
  {
    id: 'medgrid-triage',
    name: 'MedGrid Triage OS',
    vertical: 'Clinical & Biotech Ops',
    description:
      'Blueprint clinical routing & hardware contention board built for zero-backlog hospital telemetry.',
    osBrandName: 'Apex MedGrid OS',
    osTagline: 'Clinical Telemetry & Zero-Backlog Routing',
    defaultAuditId: 'veklom-semm-04',
    boardTheme: 'blueprint',
    accentHex: '#34D399',
    chalkColorHex: '#34D399',
    openPanelIds: ['telemetry3d', 'visualGauges', 'lifecycleSpec'],
    starterNote:
      'Clinical Telemetry Gate\n- Isolate bedside device queues and lock automatic fallback thresholds.',
  },
  {
    id: 'agent-factory',
    name: 'AI Agent Factory OS',
    vertical: 'Autonomous Workflows',
    description:
      'Dual-plane operator board for capability-isolated AI workers, closed-schema validation, and kill switches.',
    osBrandName: 'Veklom Agent Factory',
    osTagline: 'Capability-Isolated Workers & Contract Gates',
    defaultAuditId: 'veklom-semm-03',
    boardTheme: 'green',
    accentHex: '#F472B6',
    chalkColorHex: '#F472B6',
    openPanelIds: ['telemetry3d', 'upstreamGate', 'notesPad'],
    starterNote:
      'Agent Factory Isolation Checklist\n- Zero credentials inside untrusted document readers; enforce closed JSON contracts.',
  },
  {
    id: 'clean-whitelabel',
    name: 'Clean White-Label Slate',
    vertical: 'Client Custom Build',
    description:
      'Minimal open spatial board ready to brand, wire to your backend API, and export as a client OS.',
    osBrandName: 'Client Custom OS',
    osTagline: 'White-Label Spatial Command Surface',
    defaultAuditId: 'veklom-rcpt-1332',
    boardTheme: 'obsidian',
    accentHex: '#F1F5F9',
    chalkColorHex: '#F1F5F9',
    openPanelIds: ['notesPad', 'osStudio'],
    starterNote:
      'Custom White-Label Build\n- Rename the OS, pick a board look, arrange panels, and export your JSON blueprint.',
  },
];
