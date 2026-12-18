import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CANONICAL_AUDITS } from './data/canonicalAudits';
import {
  AuditCase,
  FailureInjection,
  LiveTelemetrySample,
  SimulationParams,
} from './types/audit';
import {
  buildSpectrumSample,
  measureLocalMemoryNsPerOp,
  measureLoopbackRttMs,
} from './engine/liveTelemetryProbe';
import { ChalkboardOverlay } from './components/ChalkboardOverlay';
import { NewAuditModal } from './components/NewAuditModal';

const STORAGE_KEY = 'veklom_night_knight_custom_audits_v1';
const LIFECYCLE_STORAGE_KEY = 'veklom_night_knight_lifecycle_steps_v1';
const SESSION_STORAGE_KEY = 'veklom_night_knight_session_v1';

interface SavedSession {
  activeAuditId?: string;
  simParams?: SimulationParams;
  activeFailure?: FailureInjection;
  isLiveProbing?: boolean;
}

function loadSavedSession(): SavedSession {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SavedSession) : {};
  } catch {
    return {};
  }
}

export const App: React.FC = () => {
  const [initialSession] = useState<SavedSession>(() => loadSavedSession());

  const [customAudits, setCustomAudits] = useState<AuditCase[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [completedStepIds, setCompletedStepIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LIFECYCLE_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const allAudits = [...customAudits, ...CANONICAL_AUDITS];

  const [activeAuditId, setActiveAuditId] = useState<string>(
    () => initialSession.activeAuditId ?? CANONICAL_AUDITS[0].id
  );
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);

  const activeAudit =
    allAudits.find((a) => a.id === activeAuditId) ?? CANONICAL_AUDITS[0];

  const [simParams, setSimParams] = useState<SimulationParams>(
    () => initialSession.simParams ?? activeAudit.simulatorDefaults
  );
  const [activeFailure, setActiveFailure] = useState<FailureInjection>(
    () => initialSession.activeFailure ?? 'none'
  );
  const [isLiveProbing, setIsLiveProbing] = useState(
    () => initialSession.isLiveProbing ?? true
  );
  const [liveSample, setLiveSample] = useState<LiveTelemetrySample | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({
          activeAuditId,
          simParams,
          activeFailure,
          isLiveProbing,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [activeAuditId, simParams, activeFailure, isLiveProbing]);

  const jitterRef = useRef<number>(0.4);
  const fpsRef = useRef<number>(60);
  const probeInFlightRef = useRef<boolean>(false);

  const runHardwareProbe = useCallback(async () => {
    if (probeInFlightRef.current) return;
    probeInFlightRef.current = true;
    try {
      const localNs = measureLocalMemoryNsPerOp();
      const loopbackMs = await measureLoopbackRttMs();
      const sample = buildSpectrumSample(
        simParams,
        activeFailure,
        localNs,
        loopbackMs,
        jitterRef.current,
        fpsRef.current,
        performance.now() / 1000
      );
      setLiveSample(sample);
    } finally {
      probeInFlightRef.current = false;
    }
  }, [simParams, activeFailure]);

  // Measure real main-thread event-loop jitter via rAF drift
  useEffect(() => {
    let rafId = 0;
    let lastStamp = performance.now();
    let smoothedJitter = 0.4;

    const measureFrame = (now: number) => {
      const dt = now - lastStamp;
      lastStamp = now;
      if (dt > 0 && dt < 250) {
        const expected = 16.67;
        const drift = Math.abs(dt - expected);
        smoothedJitter = smoothedJitter * 0.85 + drift * 0.15;
        jitterRef.current = smoothedJitter;
        fpsRef.current = Math.min(144, Math.max(10, 1000 / dt));
      }
      rafId = requestAnimationFrame(measureFrame);
    };

    rafId = requestAnimationFrame(measureFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Run initial and periodic real hardware probe
  useEffect(() => {
    runHardwareProbe();
    if (!isLiveProbing) return;
    const timer = window.setInterval(() => {
      runHardwareProbe();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [isLiveProbing, runHardwareProbe]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(customAudits));
    } catch {
      // Ignore storage quota errors
    }
  }, [customAudits]);

  useEffect(() => {
    try {
      localStorage.setItem(
        LIFECYCLE_STORAGE_KEY,
        JSON.stringify(completedStepIds)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [completedStepIds]);

  const handleToggleLifecycleStep = (stepId: string) => {
    setCompletedStepIds((prev) =>
      prev.includes(stepId) ? prev.filter((id) => id !== stepId) : [...prev, stepId]
    );
  };

  const handleSelectAudit = (id: string) => {
    const found = allAudits.find((a) => a.id === id);
    setActiveAuditId(id);
    if (found) {
      setSimParams(found.simulatorDefaults);
      setActiveFailure('none');
    }
  };

  const handleCreateAudit = (created: AuditCase) => {
    setCustomAudits((prev) => [created, ...prev]);
    setActiveAuditId(created.id);
    setSimParams(created.simulatorDefaults);
    setActiveFailure('none');
  };

  const handleDeleteCustomAudit = (id: string) => {
    setCustomAudits((prev) => prev.filter((item) => item.id !== id));
    if (activeAuditId === id) {
      const fallback = CANONICAL_AUDITS[0];
      setActiveAuditId(fallback.id);
      setSimParams(fallback.simulatorDefaults);
      setActiveFailure('none');
    }
  };

  return (
    <>
      <ChalkboardOverlay
        audits={allAudits}
        activeAudit={activeAudit}
        simParams={simParams}
        activeFailure={activeFailure}
        liveSample={liveSample}
        isLiveProbing={isLiveProbing}
        completedStepIds={completedStepIds}
        onSelectAudit={handleSelectAudit}
        onChangeParams={setSimParams}
        onChangeFailure={setActiveFailure}
        onToggleProbing={() => setIsLiveProbing((p) => !p)}
        onRunProbeNow={runHardwareProbe}
        onToggleStep={handleToggleLifecycleStep}
        onOpenNewAuditModal={() => setIsNewModalOpen(true)}
        onDeleteCustomAudit={handleDeleteCustomAudit}
      />

      <NewAuditModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onCreateAudit={handleCreateAudit}
      />
    </>
  );
};

export default App;
