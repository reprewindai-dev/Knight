import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, Minus, Pin, PinOff } from 'lucide-react';
import { FloatingPanelWindow } from '../types/canvas';

interface FloatingWindowProps {
  panel: FloatingPanelWindow;
  onFocus: (id: FloatingPanelWindow['id']) => void;
  onMove: (id: FloatingPanelWindow['id'], x: number, y: number) => void;
  onTogglePin: (id: FloatingPanelWindow['id']) => void;
  onMinimize: (id: FloatingPanelWindow['id']) => void;
  children: React.ReactNode;
}

const LONG_PRESS_MS = 320;

export const FloatingWindow: React.FC<FloatingWindowProps> = ({
  panel,
  onFocus,
  onMove,
  onTogglePin,
  onMinimize,
  children,
}) => {
  const [isGrabbed, setIsGrabbed] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const longPressRef = useRef<{
    timer: number | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    pointerId: number | null;
    el: HTMLElement | null;
  }>({
    timer: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    pointerId: null,
    el: null,
  });

  const clearLongPress = () => {
    if (longPressRef.current.timer !== null) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current.timer = null;
    }
  };

  useEffect(() => {
    return () => clearLongPress();
  }, []);

  if (panel.minimized) return null;

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus(panel.id);
    if (panel.pinned) return;

    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsGrabbed(true);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: panel.x,
      origY: panel.y,
    };
  };

  const handleSectionPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    onFocus(panel.id);
    if (e.button !== 0 || panel.pinned) return;

    const target = e.target as HTMLElement;
    // Do not hijack native controls, textareas, or 3D orbit canvas
    if (
      target.closest('button, input, textarea, select, a, label, canvas')
    ) {
      return;
    }

    clearLongPress();
    const el = e.currentTarget;
    const pointerId = e.pointerId;
    longPressRef.current = {
      timer: window.setTimeout(() => {
        longPressRef.current.timer = null;
        setIsGrabbed(true);
        dragRef.current = {
          active: true,
          startX: longPressRef.current.startX,
          startY: longPressRef.current.startY,
          origX: longPressRef.current.origX,
          origY: longPressRef.current.origY,
        };
        try {
          el.setPointerCapture(pointerId);
        } catch {
          // Ignore if pointer already released
        }
      }, LONG_PRESS_MS),
      startX: e.clientX,
      startY: e.clientY,
      origX: panel.x,
      origY: panel.y,
      pointerId,
      el,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (longPressRef.current.timer !== null) {
      const moved = Math.hypot(
        e.clientX - longPressRef.current.startX,
        e.clientY - longPressRef.current.startY
      );
      if (moved >= 6) {
        clearLongPress();
      }
    }

    if (!dragRef.current.active) return;
    e.stopPropagation();
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    onMove(
      panel.id,
      Math.max(12, dragRef.current.origX + dx),
      Math.max(12, dragRef.current.origY + dy)
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    clearLongPress();
    if (!dragRef.current.active) return;
    e.stopPropagation();
    dragRef.current.active = false;
    setIsGrabbed(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  return (
    <section
      data-no-chalk="true"
      onPointerDown={handleSectionPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{
        left: `${panel.x}px`,
        top: `${panel.y}px`,
        width: `min(${panel.width}px, calc(100vw - 24px))`,
        zIndex: panel.zIndex,
        cursor: isGrabbed ? 'grabbing' : undefined,
      }}
      className={`absolute rounded-xl border bg-[#0F1521]/95 shadow-2xl overflow-hidden flex flex-col max-h-[calc(100vh-96px)] transition-shadow ${
        isGrabbed
          ? 'border-amber-400 ring-2 ring-amber-400/35'
          : 'border-white/15'
      }`}
    >
      {/* Draggable Title Bar */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`flex items-center justify-between gap-3 border-b border-white/10 bg-[#141C2B] px-3.5 py-2.5 select-none ${
          panel.pinned
            ? 'cursor-default'
            : isGrabbed
            ? 'cursor-grabbing'
            : 'cursor-grab'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal
            className="h-3.5 w-3.5 shrink-0 text-slate-500"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="font-display text-xs font-semibold text-slate-100 truncate">
              {panel.title}
            </h2>
            <p className="font-mono text-[10px] text-slate-400 truncate">
              {isGrabbed ? 'Grabbed — drag anywhere' : panel.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title={panel.pinned ? 'Unpin window' : 'Pin window in place'}
            aria-label={panel.pinned ? 'Unpin window' : 'Pin window in place'}
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin(panel.id);
            }}
            className={`rounded-md p-1.5 transition-colors ${
              panel.pinned
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
            }`}
          >
            {panel.pinned ? (
              <Pin className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            title="Minimize to drawer"
            aria-label={`Minimize ${panel.title} to drawer`}
            onClick={(e) => {
              e.stopPropagation();
              onMinimize(panel.id);
            }}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-white/5 hover:text-slate-100"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Interior */}
      <div className="overflow-y-auto p-4">{children}</div>
    </section>
  );
};
