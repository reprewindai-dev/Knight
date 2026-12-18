import {
  AuditCase,
  FailureInjection,
  LifecycleStep,
  LiveTelemetrySample,
  SimulationParams,
  SimulationResult,
} from '../types/audit';
import { computeSystemCliff } from './auditEngine';

// Pre-allocated 64KB ring buffer proxy in browser RAM (zero GC per probe)
const SCRATCH_RING = new Uint32Array(16384);

export function measureLocalMemoryNsPerOp(): number {
  const iterations = 65536;
  const mask = SCRATCH_RING.length - 1;
  const t0 = performance.now();
  let acc = 0;
  for (let i = 0; i < iterations; i++) {
    const idx = (i * 17) & mask;
    SCRATCH_RING[idx] = (SCRATCH_RING[idx] + 1) | 0;
    acc ^= SCRATCH_RING[idx];
  }
  const elapsedMs = Math.max(0.001, performance.now() - t0);
  // Prevent dead-code elimination using acc
  if (acc === -1) console.debug(acc);
  return Number(((elapsedMs * 1_000_000) / iterations).toFixed(1));
}

export async function measureLoopbackRttMs(): Promise<number | null> {
  try {
    const t0 = performance.now();
    const res = await fetch('/metadata.json', { cache: 'no-store' });
    if (!res.ok) return null;
    await res.text();
    return Number((performance.now() - t0).toFixed(2));
  } catch {
    return null;
  }
}

export function buildSpectrumSample(
  params: SimulationParams,
  failure: FailureInjection,
  localRamNsPerOp: number,
  loopbackRttMs: number | null,
  eventLoopJitterMs: number,
  fps: number,
  phaseTimeSec: number
): LiveTelemetrySample {
  const bands = 16;
  const localHotPath: number[] = [];
  const cacheContention: number[] = [];
  const durabilityRisk: number[] = [];
  const networkSaturation: number[] = [];

  const jitterFactor = Math.min(0.25, eventLoopJitterMs / 40);

  for (let i = 0; i < bands; i++) {
    const loadScale = 0.25 + (i / (bands - 1)) * 1.35; // 25% .. 160% of nominal opsPerSec
    const bandSim = computeSystemCliff(
      {
        ...params,
        opsPerSec: Math.round(params.opsPerSec * loadScale),
      },
      failure
    );

    // Subtle real harmonic oscillation driven by actual measured event-loop jitter
    const harmonicRipple =
      Math.sin(phaseTimeSec * 1.8 + i * 0.45) * (0.02 + jitterFactor * 0.08);

    // 1. Local Hot-Path Latency (log-scaled 0.1 us .. 10,000 us -> 0.05..1.0)
    const latNorm = Math.min(
      1,
      Math.max(0.05, Math.log10(bandSim.localLatencyUs + 1) / 4 + harmonicRipple)
    );
    localHotPath.push(Number(latNorm.toFixed(3)));

    // 2. Cache-Line / Contention Spike (0..25+ us)
    const contNorm = Math.min(
      1,
      Math.max(
        0.04,
        bandSim.contentionPenaltyUs / 26 +
          (params.cacheLinePadding ? 0.02 : 0.12) +
          harmonicRipple * 0.7
      )
    );
    cacheContention.push(Number(contNorm.toFixed(3)));

    // 3. Durability Exposure (0..batchSize)
    const durNorm = Math.min(
      1,
      Math.max(
        0.03,
        bandSim.uncommittedExposureEvents > 0
          ? 0.35 + (bandSim.uncommittedExposureEvents / Math.max(100, params.batchSize)) * 0.65
          : 0.05
      )
    );
    durabilityRisk.push(Number(durNorm.toFixed(3)));

    // 4. Network Queue & Lock Saturation
    const netNorm = Math.min(
      1,
      Math.max(
        0.04,
        (bandSim.lockFailureRatePct / 100) * 0.7 +
          (bandSim.globalCommitOverheadPct / 100) * 0.3 +
          harmonicRipple * 0.5
      )
    );
    networkSaturation.push(Number(netNorm.toFixed(3)));
  }

  const ratioNetworkToLocal =
    loopbackRttMs !== null && localRamNsPerOp > 0
      ? Math.round((loopbackRttMs * 1_000_000) / localRamNsPerOp)
      : null;

  return {
    timestamp: Date.now(),
    localRamNsPerOp,
    loopbackRttMs,
    eventLoopJitterMs: Number(eventLoopJitterMs.toFixed(2)),
    fps: Math.round(fps),
    ratioNetworkToLocal,
    channelBands: {
      localHotPath,
      cacheContention,
      durabilityRisk,
      networkSaturation,
    },
  };
}

export function deriveLifecycleSteps(audit: AuditCase): LifecycleStep[] {
  const g0 = audit.falsificationGuards[0];
  const g1 = audit.falsificationGuards[1] ?? g0;
  const g2 = audit.falsificationGuards[2] ?? g0;

  return [
    {
      id: `${audit.id}-step-1`,
      phase: '01. Pre-Flight',
      humanAction: `Verify the collapse assumption is isolated: ${audit.upstreamGate.collapseAssumption}`,
      machineContract: g0 ? g0.contract : 'ASSERT(precondition_verified == true);',
      passCondition: g0 ? g0.measuredBound : '0 unguarded exposures',
    },
    {
      id: `${audit.id}-step-2`,
      phase: '02. Canary & Gate',
      humanAction: `Run cheapest discriminating test before full rollout: ${audit.upstreamGate.cheapestTest}`,
      machineContract: g1 ? g1.contract : 'ASSERT(canary_p99 <= bound);',
      passCondition: g1 ? g1.measuredBound : '< 2 us hot-path',
    },
    {
      id: `${audit.id}-step-3`,
      phase: '03. Rollback Trigger',
      humanAction: `Bind automated late-night circuit breaker so degradation halts cleanly without pager cascades.`,
      machineContract: g2 ? g2.contract : 'IF (Queue > 80%) THEN (Throttle_And_Rollback);',
      passCondition: g2 ? g2.measuredBound : 'Bounded degradation',
    },
    {
      id: `${audit.id}-step-4`,
      phase: '04. Machine Handoff',
      humanAction: `Seal canonical receipt (${audit.receiptCode}) and hand deterministic invariants to CI / AI agents.`,
      machineContract: `SEAL(${audit.canonicalDigest}) -> APPLY("${audit.advisorDebrief.decisionRule}")`,
      passCondition: `${audit.claims.length} promoted claim(s) verified`,
    },
  ];
}

export function buildMachineLifecycleSpec(
  audit: AuditCase,
  sim: SimulationResult,
  probe: LiveTelemetrySample | null
): string {
  const spec = {
    schema: 'veklom.night-knight.lifecycle/v1',
    receipt: audit.receiptCode,
    epoch: audit.epoch,
    canonical_digest: audit.canonicalDigest,
    domain: audit.domain,
    title: audit.title,
    readiness_verdict: sim.verdict,
    readiness_reason: sim.verdictReason,
    physical_bounds: sim.checks.map((c) => ({
      invariant: c.label,
      target: c.target,
      measured: c.actual,
      passed: c.passed,
    })),
    executable_guards: audit.falsificationGuards.map((g) => ({
      id: g.id,
      category: g.category,
      rule: g.contract,
      bound: g.measuredBound,
    })),
    live_hardware_probe: probe
      ? {
          local_ram_ns_per_op: probe.localRamNsPerOp,
          loopback_http_rtt_ms: probe.loopbackRttMs,
          event_loop_jitter_ms: probe.eventLoopJitterMs,
          network_to_local_ratio: probe.ratioNetworkToLocal,
        }
      : null,
    lifecycle_stages: deriveLifecycleSteps(audit),
    decision_rule: audit.advisorDebrief.decisionRule,
  };

  return JSON.stringify(spec, null, 2);
}
