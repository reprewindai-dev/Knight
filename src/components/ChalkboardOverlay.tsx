import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Eraser,
  GripVertical,
  Layers,
  Move,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  AuditCase,
  FailureInjection,
  LiveTelemetrySample,
  PathType,
  SimulationParams,
  WalMode,
} from '../types/audit';
import {
  BoardTheme,
  BusWire,
  CHALK_COLORS,
  ChalkSticker,
  ChalkStroke,
  FloatingPanelId,
  FloatingPanelWindow,
  OSTemplatePreset,
  Point2D,
  ToolMode,
  WhiteLabelConfig,
} from '../types/canvas';
import { OS_TEMPLATE_PRESETS } from '../data/osTemplates';
import { computeSystemCliff, formatAuditMarkdown } from '../engine/auditEngine';
import {
  build3DPencilCursor,
  buildDefaultPanels,
  buildInitialStickersForAudit,
  buildOrthogonalBusPath,
  EXTRA_CARD_TEMPLATES,
  findStickerNearPoint,
  getStickerCenter,
  SNAP_DISTANCE_PX,
  STICKER_HEIGHT,
  STICKER_WIDTH,
  StickerTemplate,
} from './PencilUtils';
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from './ui/ContextMenu';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from './ui/DropdownMenu';
import { FloatingWindow } from './FloatingWindow';
import { NightWatch3DViewport } from './NightWatch3DViewport';
import { VisualTelemetryGauges } from './VisualTelemetryGauges';
import { HumanMachineLifecycle } from './HumanMachineLifecycle';
import { OSFactoryStudio } from './OSFactoryStudio';

interface ChalkboardOverlayProps {
  audits: AuditCase[];
  activeAudit: AuditCase;
  simParams: SimulationParams;
  activeFailure: FailureInjection;
  liveSample: LiveTelemetrySample | null;
  isLiveProbing: boolean;
  completedStepIds: string[];
  onSelectAudit: (id: string) => void;
  onChangeParams: (next: SimulationParams) => void;
  onChangeFailure: (next: FailureInjection) => void;
  onToggleProbing: () => void;
  onRunProbeNow: () => void;
  onToggleStep: (stepId: string) => void;
  onOpenNewAuditModal: () => void;
  onDeleteCustomAudit: (id: string) => void;
}

const LONG_PRESS_MS = 320;
const WHITE_LABEL_STORAGE_KEY = 'veklom_os_factory_config_v1';
const WORKSPACE_STORAGE_KEY = 'veklom_night_knight_workspace_v1';

const DEFAULT_TEMPLATE = OS_TEMPLATE_PRESETS[0];

const SHORT_PANEL_LABELS: Record<FloatingPanelId, string> = {
  telemetry3d: '3D',
  visualGauges: 'Gauges',
  notesPad: 'Notes',
  cliffControls: 'Cliff',
  upstreamGate: 'Gate',
  debateTriad: 'Debate',
  semmelweisSieve: 'Sieve',
  lifecycleSpec: 'Lifecycle',
  osStudio: 'Studio',
};

interface SavedWorkspace {
  boardTheme?: BoardTheme;
  toolMode?: ToolMode;
  activeChalkColor?: string;
  connectNearby?: boolean;
  strokes?: ChalkStroke[];
  busWires?: BusWire[];
  stickers?: ChalkSticker[];
  panels?: FloatingPanelWindow[];
  dockPos?: Point2D | null;
  notes?: string;
}

function loadSavedWorkspace(): SavedWorkspace {
  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SavedWorkspace) : {};
  } catch {
    return {};
  }
}

function mergePanelsWithDefaults(saved?: FloatingPanelWindow[]): FloatingPanelWindow[] {
  const defaults = buildDefaultPanels();
  if (!Array.isArray(saved) || saved.length === 0) return defaults;
  return defaults.map((def) => {
    const found = saved.find((s) => s.id === def.id);
    // Only pinned windows persist custom placement across reloads; unpinned snap to ideal default
    if (found && found.pinned) {
      return {
        ...def,
        x: found.x,
        y: found.y,
        width: found.width,
        minimized: found.minimized,
        pinned: true,
        zIndex: found.zIndex,
      };
    }
    return def;
  });
}

function mergeStickersWithDefaults(
  audit: AuditCase,
  saved?: ChalkSticker[]
): ChalkSticker[] {
  const defaults = buildInitialStickersForAudit(audit);
  if (!Array.isArray(saved) || saved.length === 0) return defaults;

  const pinnedSaved = saved.filter((s) => s.pinned);
  const mergedDefaults = defaults.map((def) => {
    const foundPinned = pinnedSaved.find((s) => s.id === def.id);
    return foundPinned ? { ...def, ...foundPinned, pinned: true } : def;
  });

  const extraPinned = pinnedSaved.filter(
    (s) => !defaults.some((d) => d.id === s.id)
  );
  return [...mergedDefaults, ...extraPinned];
}

export const ChalkboardOverlay: React.FC<ChalkboardOverlayProps> = ({
  audits,
  activeAudit,
  simParams,
  activeFailure,
  liveSample,
  isLiveProbing,
  completedStepIds,
  onSelectAudit,
  onChangeParams,
  onChangeFailure,
  onToggleProbing,
  onRunProbeNow,
  onToggleStep,
  onOpenNewAuditModal,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const lastRightClickRef = useRef<Point2D>({ x: 240, y: 180 });
  const pendingTemplateNoteRef = useRef<string | null>(null);
  const manuallyMovedPanelsRef = useRef<Set<FloatingPanelId>>(new Set());
  const manuallyMovedStickersRef = useRef<Set<string>>(new Set());

  const [initialWorkspace] = useState<SavedWorkspace>(() => loadSavedWorkspace());

  const [whiteLabel, setWhiteLabel] = useState<WhiteLabelConfig>(() => {
    try {
      const raw = localStorage.getItem(WHITE_LABEL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.osBrandName === 'string') {
          return parsed as WhiteLabelConfig;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return {
      templateId: DEFAULT_TEMPLATE.id,
      osBrandName: DEFAULT_TEMPLATE.osBrandName,
      osTagline: DEFAULT_TEMPLATE.osTagline,
      accentHex: DEFAULT_TEMPLATE.accentHex,
      backendEndpointHint: '',
    };
  });

  const [boardTheme, setBoardTheme] = useState<BoardTheme>(
    () => initialWorkspace.boardTheme ?? DEFAULT_TEMPLATE.boardTheme
  );
  const [toolMode, setToolMode] = useState<ToolMode>(
    () => initialWorkspace.toolMode ?? 'draw'
  );
  const [activeChalkColor, setActiveChalkColor] = useState<string>(
    () => initialWorkspace.activeChalkColor ?? CHALK_COLORS[1].hex
  );
  const [connectNearby, setConnectNearby] = useState<boolean>(
    () => initialWorkspace.connectNearby ?? true
  );

  const [strokes, setStrokes] = useState<ChalkStroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<ChalkStroke | null>(null);
  const [busWires, setBusWires] = useState<BusWire[]>([]);

  const [stickers, setStickers] = useState<ChalkSticker[]>(() =>
    mergeStickersWithDefaults(activeAudit, initialWorkspace.stickers)
  );
  const [grabbedStickerId, setGrabbedStickerId] = useState<string | null>(null);
  const [panels, setPanels] = useState<FloatingPanelWindow[]>(() =>
    mergePanelsWithDefaults(initialWorkspace.panels)
  );
  const [topZ, setTopZ] = useState<number>(() =>
    Math.max(30, ...mergePanelsWithDefaults(initialWorkspace.panels).map((p) => p.zIndex + 1))
  );
  const [selectedDebateRound, setSelectedDebateRound] = useState<1 | 2 | 3>(1);

  const [dockPos, setDockPos] = useState<Point2D | null>(null);
  const [isDockGrabbed, setIsDockGrabbed] = useState<boolean>(false);

  const [notes, setNotes] = useState<string>(
    () =>
      initialWorkspace.notes ??
      `Night Watch · ${activeAudit.receiptCode}\n- Collapse cliff: ${activeAudit.upstreamGate.collapseAssumption}\n`
  );
  const [receiptCopied, setReceiptCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(WHITE_LABEL_STORAGE_KEY, JSON.stringify(whiteLabel));
    } catch {
      // Ignore storage quota errors
    }
    if (typeof document !== 'undefined' && whiteLabel.osBrandName.trim()) {
      document.title = whiteLabel.osBrandName.trim();
    }
  }, [whiteLabel]);

  // Persist ONLY pinned panels & pinned stickers + brand/theme/notes so unpinned items always wake up cleanly
  useEffect(() => {
    try {
      localStorage.setItem(
        WORKSPACE_STORAGE_KEY,
        JSON.stringify({
          boardTheme,
          toolMode,
          activeChalkColor,
          connectNearby,
          stickers: stickers.filter((s) => s.pinned),
          panels: panels.filter((p) => p.pinned),
          notes,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    boardTheme,
    toolMode,
    activeChalkColor,
    connectNearby,
    stickers,
    panels,
    notes,
  ]);

  // Auto-reflow unpinned panels & cards uniformly when entering Fullscreen or resizing the window
  useEffect(() => {
    const handleResize = () => {
      const freshPanels = buildDefaultPanels();
      const freshStickers = buildInitialStickersForAudit(activeAudit);

      setPanels((prev) =>
        prev.map((p) => {
          if (p.pinned || manuallyMovedPanelsRef.current.has(p.id)) return p;
          const match = freshPanels.find((fp) => fp.id === p.id);
          return match
            ? { ...p, x: match.x, y: match.y, width: match.width }
            : p;
        })
      );

      setStickers((prev) =>
        prev.map((s) => {
          if (s.pinned || manuallyMovedStickersRef.current.has(s.id)) return s;
          const match = freshStickers.find((fs) => fs.id === s.id);
          return match
            ? { ...s, x: match.x, y: match.y, width: match.width }
            : s;
        })
      );
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [activeAudit]);

  // Reset stickers & notes cleanly via effect when switching audit case
  const lastAuditIdRef = useRef<string>(activeAudit.id);
  useEffect(() => {
    if (lastAuditIdRef.current === activeAudit.id) return;
    lastAuditIdRef.current = activeAudit.id;
    setStickers(buildInitialStickersForAudit(activeAudit));
    setBusWires([]);
    const templateNote = pendingTemplateNoteRef.current;
    pendingTemplateNoteRef.current = null;
    setNotes(
      templateNote ??
        `Night Watch · ${activeAudit.receiptCode}\n- Collapse cliff: ${activeAudit.upstreamGate.collapseAssumption}\n`
    );
  }, [activeAudit]);

  const simResult = computeSystemCliff(simParams, activeFailure);
  const pencilCursor = useMemo(
    () => build3DPencilCursor(activeChalkColor),
    [activeChalkColor]
  );

  // Drawing pointer tracking
  const drawStateRef = useRef<{
    drawing: boolean;
    startPoint: Point2D;
    startStickerId?: string;
    points: Point2D[];
  }>({
    drawing: false,
    startPoint: { x: 0, y: 0 },
    points: [],
  });

  // Sticker drag + long-press tracking
  const stickerDragRef = useRef<{
    id: string | null;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({
    id: null,
    startClientX: 0,
    startClientY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });

  const stickerLongPressRef = useRef<{
    timer: number | null;
    stickerId: string | null;
    startClientX: number;
    startClientY: number;
  }>({
    timer: null,
    stickerId: null,
    startClientX: 0,
    startClientY: 0,
  });

  // Bottom dock drag + long-press tracking
  const dockDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const dockLongPressRef = useRef<{
    timer: number | null;
    startX: number;
    startY: number;
    pointerId: number | null;
  }>({
    timer: null,
    startX: 0,
    startY: 0,
    pointerId: null,
  });

  const suppressDockClickRef = useRef<boolean>(false);

  const clearStickerLongPress = () => {
    if (stickerLongPressRef.current.timer !== null) {
      window.clearTimeout(stickerLongPressRef.current.timer);
      stickerLongPressRef.current.timer = null;
    }
  };

  const clearDockLongPress = () => {
    if (dockLongPressRef.current.timer !== null) {
      window.clearTimeout(dockLongPressRef.current.timer);
      dockLongPressRef.current.timer = null;
    }
  };

  useEffect(() => {
    return () => {
      clearStickerLongPress();
      clearDockLongPress();
    };
  }, []);

  const getRelativePoint = (clientX: number, clientY: number): Point2D => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: clientX, y: clientY };
    return {
      x: Math.round(clientX - rect.left),
      y: Math.round(clientY - rect.top),
    };
  };

  const appendNote = (snippet: string) => {
    if (!snippet) return;
    setNotes((prev) => {
      const trimmed = prev.trimEnd();
      return trimmed ? `${trimmed}\n- ${snippet}` : `- ${snippet}`;
    });
  };

  const focusPanel = (id: FloatingPanelId) => {
    setTopZ((prevZ) => {
      const nextZ = prevZ + 1;
      setPanels((prev) =>
        prev.map((p) => (p.id === id ? { ...p, zIndex: nextZ } : p))
      );
      return nextZ;
    });
  };

  const movePanel = (id: FloatingPanelId, x: number, y: number) => {
    manuallyMovedPanelsRef.current.add(id);
    setPanels((prev) => prev.map((p) => (p.id === id ? { ...p, x, y } : p)));
  };

  const togglePinPanel = (id: FloatingPanelId) => {
    setPanels((prev) =>
      prev.map((p) => (p.id === id ? { ...p, pinned: !p.pinned } : p))
    );
  };

  const minimizePanel = (id: FloatingPanelId) => {
    setPanels((prev) =>
      prev.map((p) => (p.id === id ? { ...p, minimized: true } : p))
    );
  };

  const spawnPanelAt = (id: FloatingPanelId, atPoint?: Point2D) => {
    setTopZ((prevZ) => {
      const nextZ = prevZ + 1;
      setPanels((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;
          const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
          const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
          const clampedX = atPoint
            ? Math.max(16, Math.min(vw - Math.min(p.width, vw - 32) - 16, atPoint.x))
            : p.x;
          const clampedY = atPoint
            ? Math.max(16, Math.min(vh - 280, atPoint.y))
            : p.y;
          return {
            ...p,
            minimized: false,
            x: clampedX,
            y: clampedY,
            zIndex: nextZ,
          };
        })
      );
      return nextZ;
    });
  };

  const addStickerFromTemplate = (
    tpl: StickerTemplate,
    atPoint?: Point2D
  ) => {
    const pt = atPoint ?? {
      x: 44 + ((stickers.length * 42) % 640),
      y: 430 + ((stickers.length * 24) % 90),
    };
    const nextSticker: ChalkSticker = {
      id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code: tpl.code,
      label: tpl.label,
      tag: tpl.tag,
      accentColor: tpl.accentColor,
      noteSnippet: tpl.noteSnippet,
      x: Math.max(16, pt.x - STICKER_WIDTH / 2),
      y: Math.max(16, pt.y - STICKER_HEIGHT / 2),
      tiltDeg: Number(((Math.random() - 0.5) * 1.8).toFixed(2)),
      pinned: false,
    };
    setStickers((prev) => [...prev, nextSticker]);
  };

  const handleCanvasContextMenuCapture = (
    e: React.MouseEvent<HTMLDivElement>
  ) => {
    lastRightClickRef.current = getRelativePoint(e.clientX, e.clientY);
  };

  // --- Unified Canvas Pointer Handlers (with Smart Input Pass-Through) ---
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (
      target.closest(
        'button, textarea, input, select, a, label, [data-no-chalk="true"]'
      )
    ) {
      return;
    }
    if (toolMode !== 'draw') return;

    const pt = getRelativePoint(e.clientX, e.clientY);
    const nearSticker = findStickerNearPoint(stickers, pt);

    e.currentTarget.setPointerCapture(e.pointerId);
    drawStateRef.current = {
      drawing: true,
      startPoint: pt,
      startStickerId: nearSticker?.id,
      points: [pt],
    };

    setActiveStroke({
      id: `live-${Date.now()}`,
      color: activeChalkColor,
      points: [pt],
    });
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawStateRef.current.drawing) return;
    const pt = getRelativePoint(e.clientX, e.clientY);
    drawStateRef.current.points.push(pt);
    setActiveStroke({
      id: 'live',
      color: activeChalkColor,
      points: [...drawStateRef.current.points],
    });
  };

  const finishDrawStroke = (clientX: number, clientY: number) => {
    const endPt = getRelativePoint(clientX, clientY);
    const { startPoint, startStickerId, points } = drawStateRef.current;
    drawStateRef.current.drawing = false;
    drawStateRef.current.startStickerId = undefined;
    drawStateRef.current.points = [];
    setActiveStroke(null);

    const dist = Math.hypot(endPt.x - startPoint.x, endPt.y - startPoint.y);
    const endSticker = findStickerNearPoint(stickers, endPt);

    if (startStickerId && endSticker && startStickerId !== endSticker.id) {
      // Magnetic Auto-Wire between two cards!
      const alreadyWired = busWires.some(
        (w) =>
          (w.fromId === startStickerId && w.toId === endSticker.id) ||
          (w.fromId === endSticker.id && w.toId === startStickerId)
      );
      if (!alreadyWired) {
        setBusWires((prev) => [
          ...prev,
          {
            id: `wire-${Date.now()}`,
            fromId: startStickerId,
            toId: endSticker.id,
            color: activeChalkColor,
            label: 'ADDED TO PLAN',
          },
        ]);
        const fromCard = stickers.find((s) => s.id === startStickerId);
        if (fromCard) appendNote(fromCard.noteSnippet);
        appendNote(endSticker.noteSnippet);
      }
      return;
    }

    if (dist >= 6 && points.length >= 2) {
      setStrokes((prev) => [
        ...prev,
        {
          id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          color: activeChalkColor,
          points,
        },
      ]);
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawStateRef.current.drawing) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
    finishDrawStroke(e.clientX, e.clientY);
  };

  // --- Sticker Pointer Handlers (Immediate Drag = Draw/Wire, 320ms Long-Press = Grab & Move) ---
  const handleStickerPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    sticker: ChalkSticker
  ) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;

    e.stopPropagation();

    if (toolMode === 'move') {
      if (sticker.pinned) {
        appendNote(sticker.noteSnippet);
        return;
      }

      e.currentTarget.setPointerCapture(e.pointerId);
      setGrabbedStickerId(sticker.id);
      stickerDragRef.current = {
        id: sticker.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: sticker.x,
        origY: sticker.y,
        moved: false,
      };
      return;
    }

    // Pencil mode: immediate drag (>= 6px before 320ms) draws/wires;
    // holding still for 320ms grabs the card so you can move it anywhere.
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getRelativePoint(e.clientX, e.clientY);
    drawStateRef.current = {
      drawing: false,
      startPoint: pt,
      startStickerId: sticker.id,
      points: [pt],
    };

    clearStickerLongPress();
    const targetId = sticker.id;
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = sticker.x;
    const origY = sticker.y;

    stickerLongPressRef.current = {
      timer: !sticker.pinned
        ? window.setTimeout(() => {
            stickerLongPressRef.current.timer = null;
            drawStateRef.current.drawing = false;
            drawStateRef.current.startStickerId = undefined;
            drawStateRef.current.points = [];
            setActiveStroke(null);
            setGrabbedStickerId(targetId);
            stickerDragRef.current = {
              id: targetId,
              startClientX,
              startClientY,
              origX,
              origY,
              moved: false,
            };
          }, LONG_PRESS_MS)
        : null,
      stickerId: targetId,
      startClientX,
      startClientY,
    };
  };

  const handleStickerPointerMove = (
    e: React.PointerEvent<HTMLDivElement>,
    sticker: ChalkSticker
  ) => {
    if (stickerDragRef.current.id === sticker.id) {
      e.stopPropagation();
      const dx = e.clientX - stickerDragRef.current.startClientX;
      const dy = e.clientY - stickerDragRef.current.startClientY;
      if (Math.hypot(dx, dy) >= 6) {
        stickerDragRef.current.moved = true;
      }

      const nextX = Math.max(12, stickerDragRef.current.origX + dx);
      const nextY = Math.max(12, stickerDragRef.current.origY + dy);

      manuallyMovedStickersRef.current.add(sticker.id);
      setStickers((prev) =>
        prev.map((s) => (s.id === sticker.id ? { ...s, x: nextX, y: nextY } : s))
      );
      return;
    }

    if (
      toolMode === 'draw' &&
      stickerLongPressRef.current.stickerId === sticker.id
    ) {
      e.stopPropagation();
      const dist = Math.hypot(
        e.clientX - stickerLongPressRef.current.startClientX,
        e.clientY - stickerLongPressRef.current.startClientY
      );
      if (!drawStateRef.current.drawing) {
        if (dist < 6) return;
        clearStickerLongPress();
        drawStateRef.current.drawing = true;
      }

      const pt = getRelativePoint(e.clientX, e.clientY);
      drawStateRef.current.points.push(pt);
      setActiveStroke({
        id: 'live',
        color: activeChalkColor,
        points: [...drawStateRef.current.points],
      });
    }
  };

  const handleStickerPointerUp = (
    e: React.PointerEvent<HTMLDivElement>,
    sticker: ChalkSticker
  ) => {
    const wasTracking =
      stickerDragRef.current.id === sticker.id ||
      stickerLongPressRef.current.stickerId === sticker.id;
    if (!wasTracking) return;

    e.stopPropagation();
    clearStickerLongPress();
    stickerLongPressRef.current.stickerId = null;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    if (stickerDragRef.current.id === sticker.id) {
      const wasMoved = stickerDragRef.current.moved;
      stickerDragRef.current.id = null;
      setGrabbedStickerId(null);

      if (!wasMoved) {
        if (toolMode === 'move') {
          appendNote(sticker.noteSnippet);
        }
        return;
      }

      if (connectNearby) {
        const movedSticker = stickers.find((s) => s.id === sticker.id);
        if (!movedSticker) return;
        const centerA = getStickerCenter(movedSticker);

        const nearby = stickers.find((other) => {
          if (other.id === movedSticker.id) return false;
          const centerB = getStickerCenter(other);
          return (
            Math.hypot(centerA.x - centerB.x, centerA.y - centerB.y) <=
            SNAP_DISTANCE_PX
          );
        });

        if (nearby) {
          const exists = busWires.some(
            (w) =>
              (w.fromId === movedSticker.id && w.toId === nearby.id) ||
              (w.fromId === nearby.id && w.toId === movedSticker.id)
          );
          if (!exists) {
            setBusWires((prev) => [
              ...prev,
              {
                id: `wire-prox-${Date.now()}`,
                fromId: movedSticker.id,
                toId: nearby.id,
                color: activeChalkColor,
                label: 'ADDED TO PLAN',
              },
            ]);
          }
        }
      }
      return;
    }

    if (drawStateRef.current.drawing) {
      finishDrawStroke(e.clientX, e.clientY);
      return;
    }

    drawStateRef.current.startStickerId = undefined;
    drawStateRef.current.points = [];
    appendNote(sticker.noteSnippet);
  };

  // --- Bottom Command Dock Drag + 320ms Long-Press Handlers ---
  const beginDockDrag = (
    clientX: number,
    clientY: number,
    pointerId: number
  ) => {
    const dockEl = dockRef.current;
    const rect = dockEl?.getBoundingClientRect();
    const origX = dockPos ? dockPos.x : rect ? rect.left : 24;
    const origY = dockPos
      ? dockPos.y
      : rect
      ? rect.top
      : typeof window !== 'undefined'
      ? window.innerHeight - 64
      : 680;

    setIsDockGrabbed(true);
    dockDragRef.current = {
      active: true,
      startX: clientX,
      startY: clientY,
      origX,
      origY,
    };

    try {
      dockEl?.setPointerCapture(pointerId);
    } catch {
      // Ignore if pointer already released
    }
  };

  const handleDockGripPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    clearDockLongPress();
    beginDockDrag(e.clientX, e.clientY, e.pointerId);
  };

  const handleDockPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    // Let the grip handle drag immediately, and let the Radix + menu open immediately
    if (
      target.closest('[data-dock-grip="true"], button[aria-haspopup="menu"]')
    ) {
      return;
    }

    e.stopPropagation();
    clearDockLongPress();
    const startX = e.clientX;
    const startY = e.clientY;
    const pointerId = e.pointerId;

    dockLongPressRef.current = {
      timer: window.setTimeout(() => {
        dockLongPressRef.current.timer = null;
        suppressDockClickRef.current = true;
        beginDockDrag(startX, startY, pointerId);
      }, LONG_PRESS_MS),
      startX,
      startY,
      pointerId,
    };
  };

  const handleDockPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dockLongPressRef.current.timer !== null) {
      const moved = Math.hypot(
        e.clientX - dockLongPressRef.current.startX,
        e.clientY - dockLongPressRef.current.startY
      );
      if (moved >= 6) {
        clearDockLongPress();
      }
    }

    if (!dockDragRef.current.active) return;
    e.stopPropagation();
    const dx = e.clientX - dockDragRef.current.startX;
    const dy = e.clientY - dockDragRef.current.startY;
    const rect = dockRef.current?.getBoundingClientRect();
    const width = rect?.width ?? 360;
    const height = rect?.height ?? 48;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

    const clampedX = Math.max(
      8,
      Math.min(Math.max(8, vw - width - 8), dockDragRef.current.origX + dx)
    );
    const clampedY = Math.max(
      8,
      Math.min(Math.max(8, vh - height - 8), dockDragRef.current.origY + dy)
    );
    setDockPos({ x: Math.round(clampedX), y: Math.round(clampedY) });
  };

  const handleDockPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    clearDockLongPress();
    if (!dockDragRef.current.active) return;
    e.stopPropagation();
    dockDragRef.current.active = false;
    setIsDockGrabbed(false);
    try {
      dockRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    window.setTimeout(() => {
      suppressDockClickRef.current = false;
    }, 0);
  };

  const handleCopyMarkdownReceipt = async () => {
    const md = formatAuditMarkdown(activeAudit, simResult);
    try {
      await navigator.clipboard.writeText(md);
      setReceiptCopied(true);
      setTimeout(() => setReceiptCopied(false), 1800);
    } catch {
      setReceiptCopied(false);
    }
  };

  const handleApplyTemplate = (preset: OSTemplatePreset) => {
    manuallyMovedPanelsRef.current.clear();
    manuallyMovedStickersRef.current.clear();
    setWhiteLabel((prev) => ({
      templateId: preset.id,
      osBrandName: preset.osBrandName,
      osTagline: preset.osTagline,
      accentHex: preset.accentHex,
      backendEndpointHint: prev.backendEndpointHint,
    }));
    setBoardTheme(preset.boardTheme);
    setActiveChalkColor(preset.chalkColorHex);
    setPanels(
      buildDefaultPanels().map((p) => ({
        ...p,
        minimized: !preset.openPanelIds.includes(p.id),
      }))
    );
    if (preset.defaultAuditId !== activeAudit.id) {
      pendingTemplateNoteRef.current = preset.starterNote;
      onSelectAudit(preset.defaultAuditId);
    } else {
      setNotes(preset.starterNote);
    }
  };

  const handleResetWorkspace = () => {
    manuallyMovedPanelsRef.current.clear();
    manuallyMovedStickersRef.current.clear();
    setPanels(buildDefaultPanels());
    setStickers(buildInitialStickersForAudit(activeAudit));
    setBusWires([]);
    setStrokes([]);
    setDockPos(null);
    setNotes(
      `Night Watch · ${activeAudit.receiptCode}\n- Collapse cliff: ${activeAudit.upstreamGate.collapseAssumption}\n`
    );
    try {
      localStorage.removeItem(WORKSPACE_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const themeClass =
    boardTheme === 'green'
      ? 'theme-grid-bg'
      : boardTheme === 'obsidian'
      ? 'theme-grid-obsidian'
      : boardTheme === 'blueprint'
      ? 'theme-grid-blueprint'
      : 'theme-grid-midnight';

  const minimizedPanels = panels.filter(
    (p) => p.minimized && p.id !== 'osStudio'
  );
  const currentRound =
    activeAudit.debateRounds.find((r) => r.round === selectedDebateRound) ??
    activeAudit.debateRounds[0];

  const renderBoardMenuItems = (isDropdown: boolean) => {
    const Sub = isDropdown ? DropdownMenuSub : ContextMenuSub;
    const SubTrigger = isDropdown ? DropdownMenuSubTrigger : ContextMenuSubTrigger;
    const SubContent = isDropdown ? DropdownMenuSubContent : ContextMenuSubContent;
    const Item = isDropdown ? DropdownMenuItem : ContextMenuItem;
    const CheckboxItem = isDropdown ? DropdownMenuCheckboxItem : ContextMenuCheckboxItem;
    const Label = isDropdown ? DropdownMenuLabel : ContextMenuLabel;
    const Separator = isDropdown ? DropdownMenuSeparator : ContextMenuSeparator;

    const spawnPt = isDropdown ? undefined : lastRightClickRef.current;

    return (
      <>
        <Label>{whiteLabel.osBrandName || 'Command OS'}</Label>

        <Sub>
          <SubTrigger>OS Template Factory</SubTrigger>
          <SubContent>
            {OS_TEMPLATE_PRESETS.map((preset) => (
              <CheckboxItem
                key={preset.id}
                checked={whiteLabel.templateId === preset.id}
                onSelect={() => handleApplyTemplate(preset)}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: preset.accentHex }}
                  />
                  <span>{preset.name}</span>
                </span>
              </CheckboxItem>
            ))}
            <Separator />
            <Item onSelect={() => spawnPanelAt('osStudio', spawnPt)}>
              <span className="text-amber-300">Open Brand &amp; Template Studio...</span>
            </Item>
          </SubContent>
        </Sub>

        <Sub>
          <SubTrigger>Switch Audit Case</SubTrigger>
          <SubContent>
            {audits.map((item) => (
              <Item
                key={item.id}
                onSelect={() => onSelectAudit(item.id)}
              >
                <span className="truncate">
                  {item.receiptCode} · {item.title}
                </span>
                {item.id === activeAudit.id && (
                  <span className="ml-2 font-mono text-[10px] text-amber-400">
                    Active
                  </span>
                )}
              </Item>
            ))}
            <Separator />
            <Item onSelect={onOpenNewAuditModal}>
              <span className="text-amber-300">+ New Custom Audit...</span>
            </Item>
          </SubContent>
        </Sub>

        <Sub>
          <SubTrigger>Spawn Mini-Panel Here</SubTrigger>
          <SubContent>
            {panels.map((p) => (
              <Item key={p.id} onSelect={() => spawnPanelAt(p.id, spawnPt)}>
                <span className="truncate">{p.title}</span>
                {!p.minimized && (
                  <span className="ml-2 font-mono text-[10px] text-emerald-400">
                    Open
                  </span>
                )}
              </Item>
            ))}
          </SubContent>
        </Sub>

        <Sub>
          <SubTrigger>Add Guard Card Here</SubTrigger>
          <SubContent>
            {EXTRA_CARD_TEMPLATES.map((tpl) => (
              <Item
                key={tpl.code}
                onSelect={() => addStickerFromTemplate(tpl, spawnPt)}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: tpl.accentColor }}
                  />
                  {tpl.label}
                </span>
                <span className="ml-2 font-mono text-[10px] text-slate-400">
                  {tpl.code}
                </span>
              </Item>
            ))}
          </SubContent>
        </Sub>

        <Separator />

        <Sub>
          <SubTrigger>Inject Fault</SubTrigger>
          <SubContent>
            {(
              [
                { id: 'none', label: 'Nominal Load' },
                { id: 'node_crash', label: 'Node Power Loss' },
                { id: 'core_burst', label: '64-Core Burst' },
                { id: 'network_flood', label: 'Network Saturation' },
              ] as { id: FailureInjection; label: string }[]
            ).map((f) => (
              <CheckboxItem
                key={f.id}
                checked={activeFailure === f.id}
                onSelect={() => onChangeFailure(f.id)}
              >
                {f.label}
              </CheckboxItem>
            ))}
          </SubContent>
        </Sub>

        <Sub>
          <SubTrigger>Pencil Ink Color</SubTrigger>
          <SubContent>
            {CHALK_COLORS.map((c) => (
              <CheckboxItem
                key={c.hex}
                checked={activeChalkColor === c.hex}
                onSelect={() => {
                  setActiveChalkColor(c.hex);
                  setToolMode('draw');
                }}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: c.hex }}
                  />
                  {c.name}
                </span>
              </CheckboxItem>
            ))}
          </SubContent>
        </Sub>

        <Sub>
          <SubTrigger>Board Look</SubTrigger>
          <SubContent>
            <CheckboxItem
              checked={boardTheme === 'midnight'}
              onSelect={() => setBoardTheme('midnight')}
            >
              Midnight Slate
            </CheckboxItem>
            <CheckboxItem
              checked={boardTheme === 'obsidian'}
              onSelect={() => setBoardTheme('obsidian')}
            >
              Clean Obsidian
            </CheckboxItem>
            <CheckboxItem
              checked={boardTheme === 'green'}
              onSelect={() => setBoardTheme('green')}
            >
              Drafting Green
            </CheckboxItem>
            <CheckboxItem
              checked={boardTheme === 'blueprint'}
              onSelect={() => setBoardTheme('blueprint')}
            >
              Blueprint Steel
            </CheckboxItem>
          </SubContent>
        </Sub>

        <Separator />

        <CheckboxItem
          checked={toolMode === 'draw'}
          onSelect={() => setToolMode((m) => (m === 'draw' ? 'move' : 'draw'))}
        >
          3D Pencil Draw Mode
        </CheckboxItem>

        <CheckboxItem
          checked={connectNearby}
          onSelect={() => setConnectNearby((v) => !v)}
        >
          Connect Nearby Cards
        </CheckboxItem>

        <Separator />

        <Item onSelect={() => setStrokes([])}>Clear Chalk Strokes</Item>
        <Item onSelect={handleCopyMarkdownReceipt}>
          {receiptCopied ? 'Receipt Copied!' : 'Copy Markdown Receipt'}
        </Item>
        <Item onSelect={handleResetWorkspace}>Restore Default Layout</Item>
      </>
    );
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          ref={stageRef}
          onContextMenuCapture={handleCanvasContextMenuCapture}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          style={{
            cursor: toolMode === 'draw' ? pencilCursor : 'default',
          }}
          className={`${themeClass} relative h-screen w-screen overflow-hidden select-none`}
        >
          {/* Minimal Ambient Title Waterline (Bottom-Left, Quiet, Zero Navbar Spine) */}
          <div className="pointer-events-none absolute left-4 bottom-4 z-10 hidden xl:flex items-center gap-2 font-mono text-[11px] text-slate-400/80">
            <span className="font-semibold text-slate-200">
              {whiteLabel.osBrandName || 'The Night Knight by Veklom'}
            </span>
            <span aria-hidden="true">·</span>
            <span style={{ color: whiteLabel.accentHex }}>
              {activeAudit.receiptCode}
            </span>
            <span aria-hidden="true">·</span>
            <span>{whiteLabel.osTagline}</span>
          </div>

          {/* Full-Bleed Dashed Pencil & Bus-Wiring SVG Layer */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          >
            {/* Bus Wires Connecting Sticker Nodes */}
            {busWires.map((wire) => {
              const fromCard = stickers.find((s) => s.id === wire.fromId);
              const toCard = stickers.find((s) => s.id === wire.toId);
              if (!fromCard || !toCard) return null;
              const fromPt = getStickerCenter(fromCard);
              const toPt = getStickerCenter(toCard);
              const { path, mid } = buildOrthogonalBusPath(fromPt, toPt);

              return (
                <g key={wire.id}>
                  <path
                    d={path}
                    fill="none"
                    stroke={wire.color}
                    strokeOpacity={0.3}
                    strokeWidth={3}
                  />
                  <path
                    d={path}
                    fill="none"
                    stroke={wire.color}
                    strokeWidth={2}
                    strokeDasharray="6 6"
                    className="bus-pulse-flow"
                  />
                  <circle cx={fromPt.x} cy={fromPt.y} r={4} fill={wire.color} />
                  <circle cx={toPt.x} cy={toPt.y} r={4} fill={wire.color} />
                  <rect
                    x={mid.x - 48}
                    y={mid.y - 10}
                    width={96}
                    height={20}
                    rx={6}
                    fill="#0B0F17"
                    stroke={wire.color}
                    strokeOpacity={0.65}
                  />
                  <text
                    x={mid.x}
                    y={mid.y + 3.5}
                    textAnchor="middle"
                    fill="#F1F5F9"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {wire.label}
                  </text>
                </g>
              );
            })}

            {/* Saved Freehand Pencil Strokes */}
            {strokes.map((stroke) => (
              <path
                key={stroke.id}
                d={stroke.points
                  .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                  .join(' ')}
                fill="none"
                stroke={stroke.color}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="6 5"
              />
            ))}

            {/* Active Live Pencil Stroke */}
            {activeStroke && activeStroke.points.length > 1 && (
              <path
                d={activeStroke.points
                  .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                  .join(' ')}
                fill="none"
                stroke={activeStroke.color}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="6 5"
              />
            )}
          </svg>

          {/* Draggable, Pinnable Building-Block Stickers with Nested ContextMenu */}
          {stickers.map((sticker) => {
            const isStickerGrabbed = grabbedStickerId === sticker.id;
            return (
              <ContextMenu key={sticker.id}>
                <ContextMenuTrigger asChild>
                  <div
                    data-no-chalk="true"
                    onPointerDown={(e) => handleStickerPointerDown(e, sticker)}
                    onPointerMove={(e) => handleStickerPointerMove(e, sticker)}
                    onPointerUp={(e) => handleStickerPointerUp(e, sticker)}
                    onPointerCancel={(e) => handleStickerPointerUp(e, sticker)}
                    style={{
                      left: `${sticker.x}px`,
                      top: `${sticker.y}px`,
                      width: `${sticker.width ?? STICKER_WIDTH}px`,
                      minHeight: `${STICKER_HEIGHT}px`,
                      transform: `rotate(${isStickerGrabbed ? 0 : sticker.tiltDeg}deg)`,
                      cursor: isStickerGrabbed
                        ? 'grabbing'
                        : toolMode === 'draw'
                        ? pencilCursor
                        : sticker.pinned
                        ? 'pointer'
                        : 'grab',
                    }}
                    className={`absolute z-15 rounded-xl border bg-[#121824]/95 p-3.5 transition-shadow ${
                      isStickerGrabbed
                        ? 'z-35 border-amber-400 ring-2 ring-amber-400/40 shadow-2xl'
                        : 'border-white/15 shadow-xl hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-mono text-[10px] font-semibold"
                        style={{ color: sticker.accentColor }}
                      >
                        {sticker.code}
                      </span>
                      <span
                        className={`font-mono text-[10px] truncate ${
                          isStickerGrabbed ? 'text-amber-300 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {isStickerGrabbed
                          ? 'GRABBED'
                          : sticker.pinned
                          ? 'PINNED'
                          : sticker.tag}
                      </span>
                    </div>

                    <p className="mt-1.5 font-display text-sm font-semibold text-slate-100 leading-snug">
                      {sticker.label}
                    </p>
                    <p className="mt-1 text-[11px] leading-snug text-slate-400 line-clamp-2">
                      {sticker.noteSnippet}
                    </p>
                  </div>
                </ContextMenuTrigger>

              <ContextMenuContent>
                <ContextMenuLabel>{sticker.code}</ContextMenuLabel>
                <ContextMenuItem onSelect={() => appendNote(sticker.noteSnippet)}>
                  Add Idea to Your Notes
                </ContextMenuItem>
                <ContextMenuCheckboxItem
                  checked={sticker.pinned}
                  onSelect={() =>
                    setStickers((prev) =>
                      prev.map((s) =>
                        s.id === sticker.id ? { ...s, pinned: !s.pinned } : s
                      )
                    )
                  }
                >
                  Pin in Place
                </ContextMenuCheckboxItem>
                <ContextMenuSub>
                  <ContextMenuSubTrigger>Card Color</ContextMenuSubTrigger>
                  <ContextMenuSubContent>
                    {CHALK_COLORS.map((c) => (
                      <ContextMenuCheckboxItem
                        key={c.hex}
                        checked={sticker.accentColor === c.hex}
                        onSelect={() =>
                          setStickers((prev) =>
                            prev.map((s) =>
                              s.id === sticker.id
                                ? { ...s, accentColor: c.hex }
                                : s
                            )
                          )
                        }
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: c.hex }}
                          />
                          {c.name}
                        </span>
                      </ContextMenuCheckboxItem>
                    ))}
                  </ContextMenuSubContent>
                </ContextMenuSub>
                <ContextMenuSeparator />
                <ContextMenuItem
                  onSelect={() =>
                    setStickers((prev) => [
                      ...prev,
                      {
                        ...sticker,
                        id: `copy-${Date.now()}`,
                        x: sticker.x + 28,
                        y: sticker.y + 28,
                        pinned: false,
                      },
                    ])
                  }
                >
                  Make a Copy
                </ContextMenuItem>
                <ContextMenuItem
                  onSelect={() => {
                    setStickers((prev) => prev.filter((s) => s.id !== sticker.id));
                    setBusWires((prev) =>
                      prev.filter(
                        (w) => w.fromId !== sticker.id && w.toId !== sticker.id
                      )
                    );
                  }}
                >
                  <span className="text-rose-400">Remove Card</span>
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
            );
          })}

          {/* Draggable, Minimizable Floating Mini-Panels */}
          {panels.map((panel) => {
            if (panel.minimized) return null;

            return (
              <FloatingWindow
                key={panel.id}
                panel={panel}
                onFocus={focusPanel}
                onMove={movePanel}
                onTogglePin={togglePinPanel}
                onMinimize={minimizePanel}
              >
                {panel.id === 'telemetry3d' && (
                  <div className="space-y-3">
                    <NightWatch3DViewport
                      compact
                      simParams={simParams}
                      simResult={simResult}
                      activeFailure={activeFailure}
                      liveSample={liveSample}
                      isLiveProbing={isLiveProbing}
                      onToggleProbing={onToggleProbing}
                      onRunProbeNow={onRunProbeNow}
                      onChangeFailure={onChangeFailure}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                      <span>{simResult.verdictReason}</span>
                      <button
                        type="button"
                        onClick={() => spawnPanelAt('cliffControls')}
                        className="font-mono text-[11px] font-semibold text-amber-400 hover:underline shrink-0"
                      >
                        Tune Parameters
                      </button>
                    </div>
                  </div>
                )}

                {panel.id === 'visualGauges' && (
                  <div className="space-y-4">
                    <VisualTelemetryGauges
                      simParams={simParams}
                      simResult={simResult}
                      liveSample={liveSample}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                      <span className="text-xs text-slate-400 truncate max-w-[260px]">
                        {activeAudit.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => spawnPanelAt('upstreamGate')}
                        className="font-mono text-[11px] font-semibold text-amber-400 hover:underline shrink-0"
                      >
                        Inspect Gate
                      </button>
                    </div>
                  </div>
                )}

                {panel.id === 'notesPad' && (
                  <div className="space-y-3">
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={11}
                      placeholder="Tap any card or jot live maintenance notes during a call..."
                      className="w-full cursor-text rounded-lg border border-white/10 bg-[#0B0F17] p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          appendNote(
                            `[${new Date().toLocaleTimeString()}] ${simResult.verdict}: ${simResult.effectiveLocalLatencyUs}us`
                          )
                        }
                        className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-white/25"
                      >
                        + Stamp Telemetry
                      </button>
                      <button
                        type="button"
                        onClick={() => setNotes('')}
                        className="rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-[11px] font-medium text-slate-400 hover:text-rose-300"
                      >
                        Clear Notes
                      </button>
                    </div>
                  </div>
                )}

                {panel.id === 'cliffControls' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-1.5">
                      {(
                        [
                          { id: 'conventional', label: 'Conventional (TCP Rail)' },
                          { id: 'subtractive', label: 'Subtractive (Volatile SHM)' },
                          { id: 'boundary_stress', label: 'Hybrid (Padded SHM + Sync WAL)' },
                        ] as { id: PathType; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeParams({ ...simParams, path: opt.id })}
                          className={`rounded-lg border px-3 py-2 text-left text-xs font-medium ${
                            simParams.path === opt.id
                              ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                              : 'border-white/10 bg-[#0B0F17] text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Load Throughput</span>
                        <span className="font-mono text-slate-200 tabular-nums">
                          {simParams.opsPerSec.toLocaleString()} ops/s
                        </span>
                      </div>
                      <input
                        type="range"
                        min={5000}
                        max={250000}
                        step={5000}
                        value={simParams.opsPerSec}
                        onChange={(e) =>
                          onChangeParams({
                            ...simParams,
                            opsPerSec: Number(e.target.value),
                          })
                        }
                        className="w-full accent-amber-500"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Batch Window</span>
                        <span className="font-mono text-slate-200 tabular-nums">
                          {simParams.batchSize} events
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={2000}
                        step={10}
                        value={simParams.batchSize}
                        onChange={(e) =>
                          onChangeParams({
                            ...simParams,
                            batchSize: Number(e.target.value),
                          })
                        }
                        className="w-full accent-amber-500"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span className="text-[11px] text-slate-400">WAL Mode</span>
                        <div className="flex rounded-lg border border-white/10 bg-[#0B0F17] p-0.5">
                          {(['none', 'async', 'sync'] as WalMode[]).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() =>
                                onChangeParams({ ...simParams, walMode: m })
                              }
                              className={`flex-1 rounded py-1 text-[11px] capitalize ${
                                simParams.walMode === m
                                  ? 'bg-amber-500 text-slate-950 font-semibold'
                                  : 'text-slate-400'
                              }`}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[11px] text-slate-400">64B Padding</span>
                        <div className="flex rounded-lg border border-white/10 bg-[#0B0F17] p-0.5">
                          {[false, true].map((enabled) => (
                            <button
                              key={String(enabled)}
                              type="button"
                              onClick={() =>
                                onChangeParams({
                                  ...simParams,
                                  cacheLinePadding: enabled,
                                })
                              }
                              className={`flex-1 rounded py-1 text-[11px] ${
                                simParams.cacheLinePadding === enabled
                                  ? 'bg-amber-500 text-slate-950 font-semibold'
                                  : 'text-slate-400'
                              }`}
                            >
                              {enabled ? 'On' : 'Off'}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {panel.id === 'upstreamGate' && (
                  <div className="space-y-4 text-xs">
                    <div className="space-y-2 rounded-lg border border-white/10 bg-[#0B0F17] p-3.5">
                      <p className="font-semibold text-amber-400">
                        Premise Audit &amp; Collapse Assumption
                      </p>
                      <p className="text-slate-200 leading-relaxed">
                        {activeAudit.upstreamGate.premiseAudit}
                      </p>
                      <p className="text-rose-300 leading-relaxed">
                        <strong>Collapse: </strong>
                        {activeAudit.upstreamGate.collapseAssumption}
                      </p>
                      <p className="text-emerald-300 leading-relaxed">
                        <strong>Cheapest Test: </strong>
                        {activeAudit.upstreamGate.cheapestTest}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {activeAudit.competingPaths.map((cp) => (
                        <button
                          key={cp.id}
                          type="button"
                          onClick={() =>
                            onChangeParams({ ...simParams, path: cp.id })
                          }
                          className={`rounded-lg border p-3 text-left transition-colors ${
                            simParams.path === cp.id
                              ? 'border-amber-500/60 bg-amber-500/10'
                              : 'border-white/10 bg-[#0B0F17] hover:border-white/25'
                          }`}
                        >
                          <p className="font-mono text-[10px] text-amber-400">
                            {cp.label}
                          </p>
                          <p className="mt-1 font-semibold text-slate-100">
                            {cp.title}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {cp.failureMode}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {panel.id === 'debateTriad' && (
                  <div className="space-y-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-300">
                        {currentRound.title} · {currentRound.statusLabel}
                      </span>
                      <div className="flex gap-1 rounded-lg border border-white/10 bg-[#0B0F17] p-1">
                        {activeAudit.debateRounds.map((r) => (
                          <button
                            key={r.round}
                            type="button"
                            onClick={() => setSelectedDebateRound(r.round)}
                            className={`rounded px-2.5 py-1 font-mono text-[11px] ${
                              selectedDebateRound === r.round
                                ? 'bg-amber-500 text-slate-950 font-semibold'
                                : 'text-slate-400'
                            }`}
                          >
                            R{r.round} · {r.pressureBar} Bar
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {currentRound.positions.map((pos) => (
                        <div
                          key={pos.persona}
                          className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-1.5"
                        >
                          <p className="font-semibold text-slate-100">
                            {pos.persona}
                          </p>
                          <p className="text-[11px] text-slate-400">{pos.lens}</p>
                          <p className="text-slate-300 leading-relaxed">
                            {pos.argument}
                          </p>
                          <p className="font-mono text-[10px] text-amber-400">
                            {pos.physicalBound}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {panel.id === 'semmelweisSieve' && (
                  <div className="space-y-3 text-xs">
                    <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3">
                      <p className="font-semibold text-amber-400">
                        01. Spoken-Aloud Absurdity
                      </p>
                      <p className="mt-1 text-slate-200 leading-relaxed">
                        {activeAudit.semmelweisSieve.spokenAloudAbsurdity}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3">
                        <p className="font-semibold text-slate-300">
                          02. Indubitable Inventory
                        </p>
                        <p className="mt-1 text-slate-400">
                          {activeAudit.semmelweisSieve.indubitableInventory}
                        </p>
                      </div>
                      <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3">
                        <p className="font-semibold text-slate-300">
                          04. Kolletschka Bridge
                        </p>
                        <p className="mt-1 text-slate-400">
                          {activeAudit.semmelweisSieve.kolletschkaBridge}
                        </p>
                      </div>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-1">
                      <p className="font-semibold text-emerald-400">
                        05. Chlorinated Lime Intervention
                      </p>
                      <p className="text-slate-200">
                        {activeAudit.semmelweisSieve.interventionVariable}
                      </p>
                      <p className="text-rose-300">
                        {activeAudit.semmelweisSieve.interventionFalsification}
                      </p>
                    </div>
                  </div>
                )}

                {panel.id === 'lifecycleSpec' && (
                  <HumanMachineLifecycle
                    audit={activeAudit}
                    simResult={simResult}
                    liveSample={liveSample}
                    completedStepIds={completedStepIds}
                    onToggleStep={onToggleStep}
                  />
                )}

                {panel.id === 'osStudio' && (
                  <OSFactoryStudio
                    config={whiteLabel}
                    boardTheme={boardTheme}
                    panels={panels}
                    stickers={stickers}
                    busWires={busWires}
                    activeAuditReceipt={activeAudit.receiptCode}
                    onApplyTemplate={handleApplyTemplate}
                    onUpdateConfig={setWhiteLabel}
                    onChangeBoardTheme={setBoardTheme}
                    onChangeAccent={(hex) => {
                      setWhiteLabel((prev) => ({ ...prev, accentHex: hex }));
                      setActiveChalkColor(hex);
                    }}
                  />
                )}
              </FloatingWindow>
            );
          })}

          {/* Tiny 4-Icon Floating Dock + Minimized Panel Drawer (Movable Anywhere) */}
          <div
            ref={dockRef}
            data-no-chalk="true"
            onPointerDown={handleDockPointerDown}
            onPointerMove={handleDockPointerMove}
            onPointerUp={handleDockPointerUp}
            onPointerCancel={handleDockPointerUp}
            onClickCapture={(e) => {
              if (suppressDockClickRef.current) {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            style={
              dockPos
                ? {
                    left: `${dockPos.x}px`,
                    top: `${dockPos.y}px`,
                    cursor: isDockGrabbed ? 'grabbing' : undefined,
                  }
                : {
                    cursor: isDockGrabbed ? 'grabbing' : undefined,
                  }
            }
            className={`fixed z-40 flex max-w-[94vw] flex-nowrap items-center gap-1.5 overflow-x-auto rounded-2xl border bg-[#0F1521]/95 px-2.5 py-1.5 shadow-2xl transition-shadow ${
              dockPos ? '' : 'bottom-4 left-1/2 -translate-x-1/2'
            } ${
              isDockGrabbed
                ? 'border-amber-400 ring-2 ring-amber-400/40'
                : 'border-white/15'
            }`}
          >
            {/* Instant Dock Drag Handle */}
            <div
              data-dock-grip="true"
              onPointerDown={handleDockGripPointerDown}
              title="Drag command dock anywhere (or long-press dock for 0.3s)"
              aria-label="Drag command dock anywhere"
              className={`flex h-8 w-5 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white/5 hover:text-slate-200 shrink-0 ${
                isDockGrabbed ? 'cursor-grabbing text-amber-300' : 'cursor-grab'
              }`}
            >
              <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
            </div>

            {/* Mirrored + Board Menu Dropdown for Touch/Trackpad */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  title="Board Menu"
                  aria-label="Open Board Menu"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-slate-950 transition-colors hover:bg-amber-400 shrink-0"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start">
                {renderBoardMenuItems(true)}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Draw / Move Toggle */}
            <button
              type="button"
              onClick={() =>
                setToolMode((m) => (m === 'draw' ? 'move' : 'draw'))
              }
              title={
                toolMode === 'draw'
                  ? '3D Pencil Draw Mode (click to switch to Move)'
                  : 'Select & Move Mode (click to switch to Draw)'
              }
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                toolMode === 'draw'
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-white/10 bg-[#0B0F17] text-slate-200'
              }`}
            >
              {toolMode === 'draw' ? (
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Move className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{toolMode === 'draw' ? 'Pencil' : 'Move'}</span>
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: activeChalkColor }}
              />
            </button>

            {/* Clear Chalk Strokes */}
            <button
              type="button"
              onClick={() => {
                setStrokes([]);
                setBusWires([]);
              }}
              title="Clear chalk strokes & wires"
              aria-label="Clear chalk strokes and wires"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#0B0F17] text-slate-300 transition-colors hover:border-white/25 hover:text-slate-100 shrink-0"
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {/* New Custom Audit Shortcut */}
            <button
              type="button"
              onClick={onOpenNewAuditModal}
              title="New Custom Night Audit"
              aria-label="New Custom Night Audit"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-amber-500/40 hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span className="hidden sm:inline">Audit</span>
            </button>

            {/* CapCut-Style OS Template Factory Shortcut */}
            <button
              type="button"
              onClick={() => spawnPanelAt('osStudio')}
              title="OS Template Factory & White-Label Brand Kit"
              aria-label="Open OS Template Factory"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-amber-500/40 hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              <Layers className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <span className="hidden sm:inline">Templates</span>
            </button>

            {/* Minimized Drawer Chips (Compact Single Row) */}
            {minimizedPanels.length > 0 && (
              <div className="flex items-center gap-1 border-l border-white/10 pl-1.5 shrink-0">
                {minimizedPanels.map((mp) => (
                  <button
                    key={mp.id}
                    type="button"
                    title={`Open ${mp.title}`}
                    onClick={() => spawnPanelAt(mp.id)}
                    className="rounded-lg border border-white/10 bg-[#0B0F17] px-2 py-1 font-mono text-[11px] text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-300 whitespace-nowrap shrink-0"
                  >
                    + {SHORT_PANEL_LABELS[mp.id]}
                  </button>
                ))}
              </div>
            )}

            {/* Quick Reset */}
            <button
              type="button"
              onClick={handleResetWorkspace}
              title="Restore default layout"
              aria-label="Restore default layout"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#0B0F17] text-slate-400 transition-colors hover:border-white/25 hover:text-slate-100 shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </ContextMenuTrigger>

      {/* Outer Canvas Native Right-Click Command OS */}
      <ContextMenuContent>{renderBoardMenuItems(false)}</ContextMenuContent>
    </ContextMenu>
  );
};
