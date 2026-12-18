export type BoardTheme = 'midnight' | 'obsidian' | 'green' | 'blueprint';

export type ToolMode = 'draw' | 'move';

export interface ChalkColorPreset {
  name: string;
  hex: string;
}

export const CHALK_COLORS: ChalkColorPreset[] = [
  { name: 'Ocean Blue', hex: '#38BDF8' },
  { name: 'Warm Gold', hex: '#FBBF24' },
  { name: 'Mint Green', hex: '#34D399' },
  { name: 'Bright Pink', hex: '#F472B6' },
  { name: 'Chalk White', hex: '#F1F5F9' },
];

export interface Point2D {
  x: number;
  y: number;
}

export interface ChalkStroke {
  id: string;
  color: string;
  points: Point2D[];
}

export interface BusWire {
  id: string;
  fromId: string;
  toId: string;
  color: string;
  label: string;
}

export interface ChalkSticker {
  id: string;
  code: string;
  label: string;
  tag: string;
  accentColor: string;
  noteSnippet: string;
  x: number;
  y: number;
  width?: number;
  tiltDeg: number;
  pinned: boolean;
}

export type FloatingPanelId =
  | 'telemetry3d'
  | 'visualGauges'
  | 'cliffControls'
  | 'notesPad'
  | 'upstreamGate'
  | 'debateTriad'
  | 'semmelweisSieve'
  | 'lifecycleSpec'
  | 'osStudio';

export interface FloatingPanelWindow {
  id: FloatingPanelId;
  title: string;
  subtitle: string;
  x: number;
  y: number;
  width: number;
  minimized: boolean;
  pinned: boolean;
  zIndex: number;
}

export interface OSTemplatePreset {
  id: string;
  name: string;
  vertical: string;
  description: string;
  osBrandName: string;
  osTagline: string;
  defaultAuditId: string;
  boardTheme: BoardTheme;
  accentHex: string;
  chalkColorHex: string;
  openPanelIds: FloatingPanelId[];
  starterNote: string;
}

export interface WhiteLabelConfig {
  templateId: string;
  osBrandName: string;
  osTagline: string;
  accentHex: string;
  backendEndpointHint: string;
}
