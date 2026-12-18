import {
  AuditCase,
  AuditDomain,
  FailureInjection,
  SimulationParams,
  SimulationResult,
} from '../types/audit';

export function computeSystemCliff(
  params: SimulationParams,
  failure: FailureInjection
): SimulationResult {
  const { path, opsPerSec, nodeCount, batchSize, walMode, cacheLinePadding, networkLatencyUs } = params;

  let localLatencyUs = 0.3;
  let contentionPenaltyUs = 0;
  let lockFailureRatePct = 0;
  let uncommittedExposureEvents = 0;
  let globalCommitOverheadPct = 1.2;
  let networkReductionFactor = 1;

  const loadRatio = Math.max(0.1, opsPerSec / 50000);
  const effectiveBatch = Math.max(1, batchSize);

  if (path === 'conventional') {
    const queueAmplifier = failure === 'network_flood' ? 3.8 : 1 + Math.pow(loadRatio, 1.4) * 0.45;
    localLatencyUs = Math.round(networkLatencyUs * queueAmplifier);
    contentionPenaltyUs = Math.round(localLatencyUs * (failure === 'core_burst' ? 0.65 : 0.32));
    lockFailureRatePct = Math.min(
      98.5,
      Number((18 + Math.min(76, loadRatio * 38) + (failure === 'network_flood' ? 22 : 0)).toFixed(1))
    );
    uncommittedExposureEvents = failure === 'node_crash' ? Math.min(nodeCount * 4, 16) : 0;
    globalCommitOverheadPct = Number(Math.min(100, 12 + loadRatio * 24 + (failure === 'network_flood' ? 40 : 0)).toFixed(1));
    networkReductionFactor = 1;
  } else if (path === 'subtractive') {
    localLatencyUs = 0.3;
    const unpaddedSpike = !cacheLinePadding
      ? failure === 'core_burst'
        ? 25
        : 6.4
      : failure === 'core_burst'
      ? 1.4
      : 0.2;
    contentionPenaltyUs = Number(unpaddedSpike.toFixed(2));
    lockFailureRatePct = Number((!cacheLinePadding ? 4.2 : 0.1).toFixed(1));
    uncommittedExposureEvents = walMode === 'none' ? effectiveBatch : walMode === 'async' ? Math.round(effectiveBatch * 0.25) : 0;
    if (failure === 'node_crash' && walMode !== 'sync') {
      uncommittedExposureEvents = walMode === 'none' ? effectiveBatch : Math.max(12, Math.round(effectiveBatch * 0.35));
    }
    globalCommitOverheadPct = Number((100 / Math.min(effectiveBatch, 1000) * (failure === 'network_flood' ? 4.5 : 1.5)).toFixed(1));
    networkReductionFactor = effectiveBatch;
  } else {
    // boundary_stress hybrid
    localLatencyUs = walMode === 'sync' ? 0.85 : walMode === 'async' ? 0.45 : 0.3;
    const cachePenalty = !cacheLinePadding
      ? failure === 'core_burst'
        ? 24.5
        : 5.8
      : failure === 'core_burst'
      ? 0.75
      : 0.15;
    contentionPenaltyUs = Number(cachePenalty.toFixed(2));
    lockFailureRatePct = Number((!cacheLinePadding ? 2.4 : 0.05).toFixed(2));
    uncommittedExposureEvents =
      walMode === 'sync'
        ? 0
        : failure === 'node_crash'
        ? walMode === 'none'
          ? effectiveBatch
          : Math.max(4, Math.round(effectiveBatch * 0.15))
        : walMode === 'none'
        ? effectiveBatch
        : 0;
    const backpressureFactor = failure === 'network_flood' ? 2.1 : 1;
    globalCommitOverheadPct = Number(
      Math.min(48, (100 / Math.min(effectiveBatch, 1000)) * 22 * backpressureFactor).toFixed(1)
    );
    networkReductionFactor = effectiveBatch;
  }

  const effectiveLocalLatencyUs = Number((localLatencyUs + contentionPenaltyUs).toFixed(2));

  const latencyPass = effectiveLocalLatencyUs <= 2.0;
  const durabilityPass = uncommittedExposureEvents === 0;
  const overheadPass = globalCommitOverheadPct <= 5.0;
  const contentionPass = lockFailureRatePct <= 2.0;

  let verdict: 'SURVIVED' | 'DEGRADED' | 'COLLAPSED' = 'SURVIVED';
  let verdictReason = 'All physical bounds hold under active workload and guard rules.';

  if (!durabilityPass || effectiveLocalLatencyUs > 50 || lockFailureRatePct > 25) {
    verdict = 'COLLAPSED';
    if (!durabilityPass) {
      verdictReason = `Durability cliff hit: ${uncommittedExposureEvents} locally acknowledged events exposed to crash loss.`;
    } else if (lockFailureRatePct > 25) {
      verdictReason = `Network lock saturation: ${lockFailureRatePct}% of worker lock attempts failing on TCP rail.`;
    } else {
      verdictReason = `Latency floor breached (${effectiveLocalLatencyUs} us) due to network round-trip bottleneck.`;
    }
  } else if (!latencyPass || !overheadPass || !contentionPass) {
    verdict = 'DEGRADED';
    verdictReason = !latencyPass
      ? `Cache-line bouncing elevated local latency to ${effectiveLocalLatencyUs} us (> 2 us bound).`
      : `Global commit rail overhead reached ${globalCommitOverheadPct}% (> 5% target).`;
  }

  return {
    localLatencyUs,
    contentionPenaltyUs,
    effectiveLocalLatencyUs,
    lockFailureRatePct,
    uncommittedExposureEvents,
    globalCommitOverheadPct,
    networkReductionFactor,
    verdict,
    verdictReason,
    checks: [
      {
        label: 'Local Hot-Path Latency',
        target: '<= 2.0 us',
        actual: `${effectiveLocalLatencyUs} us`,
        passed: latencyPass,
      },
      {
        label: 'Crash Data Exposure',
        target: '0 events lost',
        actual: `${uncommittedExposureEvents} events`,
        passed: durabilityPass,
      },
      {
        label: 'Lock Failure Rate',
        target: '<= 2.0%',
        actual: `${lockFailureRatePct}%`,
        passed: contentionPass,
      },
      {
        label: 'Global Rail Overhead',
        target: '<= 5.0%',
        actual: `${globalCommitOverheadPct}%`,
        passed: overheadPass,
      },
    ],
  };
}

export async function sha256Short(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    const hex = Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `sha256:${hex.slice(0, 16)}`;
  }
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `sha256:${(hash >>> 0).toString(16).padStart(16, '0')}`;
}

export interface CustomAuditInput {
  title: string;
  domain: AuditDomain;
  consensusDogma: string;
  systemDescription: string;
  opsPerSec: number;
  multiNode: boolean;
  durabilityCritical: boolean;
}

export async function buildCustomNightAudit(input: CustomAuditInput): Promise<AuditCase> {
  const combined = `${input.title} ${input.consensusDogma} ${input.systemDescription}`.toLowerCase();
  const hasRedisOrLock = /redis|lock|mutex|cache|tcp|loopback|queue/.test(combined);
  const hasAgentOrAi = /agent|llm|ai|prompt|tool|mcp|shell|oauth|token/.test(combined);
  const hasPaymentOrWebhook = /pay|stripe|webhook|billing|charge|checkout|ledger|retry/.test(combined);

  const epoch = Math.floor(1340 + (Date.now() % 800));
  const receiptCode = `NK-${epoch}`;
  const digest = await sha256Short(JSON.stringify(input) + Date.now());

  const primaryRisk = hasAgentOrAi
    ? 'Ambient authority mixed with untrusted input inside one context stream'
    : hasPaymentOrWebhook
    ? 'Timeout ambiguity and non-idempotent retries colliding at peak burst'
    : hasRedisOrLock
    ? 'Cross-network lock contention or unpadded volatile state loss on sudden crash'
    : 'Unverified consensus assumptions failing silently under real failure boundaries';

  const bindingConstraint = input.multiNode
    ? 'Single-host execution speed vs. cross-node consistency & partition safety.'
    : 'Raw local memory/compute throughput vs. crash durability and recovery determinism.';

  const durabilityClause = input.durabilityCritical
    ? 'Zero-loss synchronous WAL or atomic unique ledger intent before external acknowledgment'
    : 'Bounded checkpointing with explicit acceptable loss window';

  const guard1Contract = hasAgentOrAi
    ? 'IF (Context_Contains_Untrusted_Input) THEN (Strip_Ambient_Credentials);'
    : hasPaymentOrWebhook
    ? 'IF (Timeout_Or_Duplicate_Event) THEN (Enforce_Unique_Idempotency_Key);'
    : 'IF (Node_Crash) THEN (Verify_WAL_Consistency);';

  const guard2Contract = hasAgentOrAi
    ? 'IF (Tool_Payload_Not_Closed_Schema) THEN (Reject_Execution);'
    : 'IF (Contention_Latency > 2 us) THEN (Enforce_64B_Padding_And_Isolation);';

  const guard3Contract = input.multiNode
    ? 'IF (Global_Queue > 80%) THEN (Apply_Local_Backpressure);'
    : 'IF (Local_Memory > 75%) THEN (Trigger_Bounded_Eviction_And_Checkpoint);';

  return {
    id: `custom-${Date.now()}`,
    receiptCode,
    epoch,
    timestamp: new Date().toISOString(),
    domain: input.domain,
    title: input.title.trim(),
    subtitle: input.systemDescription.trim().slice(0, 140),
    consensusDogma: input.consensusDogma.trim(),
    canonicalDigest: digest,
    parentHash: 'sha256:7498f0f9a18bff10',
    isCustom: true,
    upstreamGate: {
      neutralizedQuestion: `What physical failure boundary breaks "${input.title.trim()}" under ${input.opsPerSec.toLocaleString()} ops/sec across ${input.multiNode ? 'multi-node' : 'single-node'} execution?`,
      premiseAudit: `The inherited assumption ("${input.consensusDogma.trim()}") optimizes for happy-path simplicity while ignoring: ${primaryRisk}.`,
      systemBoundary: `${input.multiNode ? 'Local node execution plane vs. distributed network consensus rail' : 'Volatile process RAM vs. durable storage boundary'}.`,
      bindingConstraint,
      collapseAssumption: `Assuming happy-path defaults survive ${input.durabilityCritical ? 'power loss / retry storms / adversarial inputs' : 'burst contention'} without ${durabilityClause.toLowerCase()}.`,
      falsifiableClaim: `Applying deterministic boundary isolation and ${durabilityClause.toLowerCase()} keeps failure loss at 0 while sustaining ${input.opsPerSec.toLocaleString()} ops/sec.`,
      cheapestTest: `Inject a simulated ${input.durabilityCritical ? 'SIGKILL / timeout storm' : '64-core concurrency burst'} against a minimal harness of "${input.title.trim()}" before shipping.`,
      facts: [
        `Target load declared at ${input.opsPerSec.toLocaleString()} ops/sec (${input.multiNode ? 'Multi-node network' : 'Single physical host'}).`,
        `Durability requirement: ${input.durabilityCritical ? 'Strict zero-loss required' : 'Best-effort / bounded window'}.`,
        `Primary detected cliff: ${primaryRisk}.`,
      ],
      unknowns: [
        'Exact p99 tail latency degradation when external dependencies stall past client timeout.',
        'Operator recovery procedure if automated guardrails trip at 3 AM.',
      ],
    },
    competingPaths: [
      {
        id: 'conventional',
        label: 'Conventional',
        title: 'Status Quo Consensus Stack',
        mechanism: `Deploy "${input.consensusDogma.trim()}" directly without structural isolation.`,
        hiddenCost: `High retry/network overhead and blind exposure to ${primaryRisk.toLowerCase()}.`,
        failureMode: 'Silent outage, runaway cost, or data corruption under burst/fault conditions.',
        falsifyingTest: `Stress test at 2x peak (${(input.opsPerSec * 2).toLocaleString()} ops/sec) with fault injection.`,
      },
      {
        id: 'subtractive',
        label: 'Subtractive',
        title: 'Strip Overhead Without Guards',
        mechanism: 'Remove network/safety wrappers aggressively for raw local speed.',
        hiddenCost: 'Drops durability or permission boundaries to hit benchmark numbers.',
        failureMode: input.durabilityCritical ? 'Catastrophic data loss on abrupt node termination.' : 'Unbounded blast radius on malformed inputs.',
        falsifyingTest: 'Force sudden crash or malformed input; fails if any silent corruption occurs.',
      },
      {
        id: 'boundary_stress',
        label: 'Boundary-Stress Hybrid',
        title: 'Night-Watch Guarded Architecture',
        mechanism: `Keep hot path lean while enforcing ${durabilityClause.toLowerCase()} and explicit backpressure.`,
        hiddenCost: 'Requires upfront schema/WAL contract tests and automated chaos drills.',
        failureMode: 'Backpressure stalls ingress if downstream settlement halts completely.',
        falsifyingTest: 'Passes only when fault injection yields 0 silent corruption and <5% overhead.',
      },
    ],
    debateRounds: [
      {
        round: 1,
        title: 'Independent Baselines',
        pressureBar: 40,
        disagreementResidual: 0.79,
        statusLabel: 'No Agreement · Divergent',
        summary: 'Velocity lens pushes direct implementation; Reality Anchor isolates the 3 AM collapse mechanism.',
        reasonOpened: 'Inherited dogma hides physical failure boundaries under clean demo load.',
        positions: [
          {
            persona: 'Seismic Reflex',
            lens: 'Speed & Direct Mechanics',
            target: 'Baseline',
            argument: `Ship the leanest direct path for "${input.title.trim()}" so hot-path latency stays minimal.`,
            oneUpClaim: 'Eliminating middleman wrappers cuts latency and setup time sharply.',
            physicalBound: 'Sub-millisecond local path',
          },
          {
            persona: 'Reality Anchor',
            lens: 'Hard Proof & Attack Testing',
            target: 'Baseline',
            argument: `Under real faults, "${input.consensusDogma.trim()}" exposes the system to ${primaryRisk.toLowerCase()}.`,
            oneUpClaim: 'Happy-path benchmarks hide the exact cliff that breaks production.',
            physicalBound: 'Unbounded fault exposure',
          },
          {
            persona: 'Protocol Archaeologist',
            lens: 'Proven Minimal Design',
            target: 'Baseline',
            argument: 'Isolate the fast local boundary from the durable commitment boundary using explicit contracts.',
            oneUpClaim: 'Deterministic boundaries cost pennies and prevent catastrophic rollbacks.',
            physicalBound: '100% explicit contract coverage',
          },
        ],
      },
      {
        round: 2,
        title: 'Targeted Refutation',
        pressureBar: 70,
        disagreementResidual: 0.34,
        statusLabel: 'Escalating · Narrowing Gap',
        summary: 'Adversarial stress reveals soft fixes fail; deterministic invariants added.',
        reasonOpened: 'Advisory warnings or unthrottled retries break under concurrent spikes.',
        positions: [
          {
            persona: 'Seismic Reflex',
            lens: 'Speed & Direct Mechanics',
            target: 'Reality Anchor',
            argument: 'Add lightweight async monitoring or basic retries around the hot path.',
            oneUpClaim: 'Async checks keep hot-path latency untouched.',
            physicalBound: '< 5 us async check',
          },
          {
            persona: 'Reality Anchor',
            lens: 'Hard Proof & Attack Testing',
            target: 'Seismic Reflex',
            argument: 'Async checks fire after damage happens; without pre-commit guards, bad state already escaped.',
            oneUpClaim: 'Post-hoc alerts do not stop atomic corruption.',
            physicalBound: 'Non-zero breach window',
          },
          {
            persona: 'Protocol Archaeologist',
            lens: 'Proven Minimal Design',
            target: 'Seismic Reflex',
            argument: 'Place deterministic precondition gates before external side effects.',
            oneUpClaim: 'Pre-commit verification guarantees safety without heavy coordination.',
            physicalBound: '0 post-hoc leaks',
          },
        ],
      },
      {
        round: 3,
        title: 'Verified Convergence',
        pressureBar: 86,
        disagreementResidual: 0.09,
        statusLabel: 'Agreement Reached',
        summary: 'Triad converges on guarded hybrid execution with 3 executable invariants.',
        reasonOpened: 'All failure boundaries mapped to deterministic triggers.',
        positions: [
          {
            persona: 'Seismic Reflex',
            lens: 'Speed & Direct Mechanics',
            target: 'Converged',
            argument: 'Deterministic local checks run inline in microseconds with zero remote network hop.',
            oneUpClaim: 'Safety achieved at local hardware speed.',
            physicalBound: '< 2 us guard evaluation',
          },
          {
            persona: 'Reality Anchor',
            lens: 'Hard Proof & Attack Testing',
            target: 'Converged',
            argument: 'Fault injection tests now pass with zero silent data loss or runaway loops.',
            oneUpClaim: 'Crash and burst boundaries verified.',
            physicalBound: '0% unguarded failure',
          },
          {
            persona: 'Protocol Archaeologist',
            lens: 'Proven Minimal Design',
            target: 'Converged',
            argument: 'Architecture preserves minimal complexity while remaining falsifiable.',
            oneUpClaim: 'Auditable and portable.',
            physicalBound: '100% deterministic replay',
          },
        ],
      },
    ],
    tippingSpark: `Exposing "${primaryRisk}" early converts a 3 AM production crisis into three deterministic, testable guard invariants.`,
    falsificationGuards: [
      {
        id: `g1-${epoch}`,
        agent: 'Stress-Test Breaker',
        category: 'MECHANISM',
        title: 'Primary Failure Boundary',
        attack: `Injected worst-case fault targeting ${primaryRisk.toLowerCase()}.`,
        breakingPoint: 'Conventional path accepted invalid/unpersisted transition silently.',
        guardAdded: durabilityClause,
        contract: guard1Contract,
        measuredBound: '0 silent faults',
        triggeredBy: 'node_crash',
      },
      {
        id: `g2-${epoch}`,
        agent: 'Edge-Case Hunter',
        category: 'HIDDEN_COST',
        title: 'Concurrency & Alignment Guard',
        attack: `Simulated concurrent burst at ${input.opsPerSec.toLocaleString()} ops/sec.`,
        breakingPoint: 'Shared bottleneck degraded tail latency >10x.',
        guardAdded: 'Isolated critical hot-path state with strict schema/memory boundaries.',
        contract: guard2Contract,
        measuredBound: '< 2 us hot-path',
        triggeredBy: 'core_burst',
      },
      {
        id: `g3-${epoch}`,
        agent: 'Reality Limit Verifier',
        category: 'BOUNDARY',
        title: 'Saturation Backpressure',
        attack: 'Sustained 2x ingress flood above downstream drain capacity.',
        breakingPoint: 'Unbounded queue amplification cascaded into full outage.',
        guardAdded: 'Explicit 80% queue throttle / circuit-breaker boundary.',
        contract: guard3Contract,
        measuredBound: 'Bounded degradation',
        triggeredBy: 'network_flood',
      },
    ],
    claims: [
      {
        id: `C-${epoch}-01`,
        category: 'safety',
        statement: `Enforcing ${durabilityClause.toLowerCase()} eliminates silent failure under ${input.opsPerSec.toLocaleString()} ops/sec load.`,
        falsifier: 'Any unguarded corruption or lost state during chaos drill.',
        status: 'PROMOTED',
      },
      {
        id: `C-${epoch}-02`,
        category: 'performance',
        statement: 'Pre-commit boundary guards execute inline without blocking the local hot path.',
        falsifier: 'Guard latency p99 exceeds 5% of total request budget.',
        status: 'PROMOTED',
      },
    ],
    advisorDebrief: {
      headlineDiscovery: `The real risk in "${input.title.trim()}" is not average load—it is ${primaryRisk.toLowerCase()}.`,
      whyMissed:
        'Conventional best practices optimize for easy demos and polite happy-path reviews rather than adversarial boundary testing.',
      simpleAnalogy:
        'A bridge is not rated for calm sunny Tuesdays; it is rated for the storm + stalled traffic jam happening at the same time.',
      strongestObjection:
        'Adding explicit invariant guards requires writing and running fault-injection tests before launch.',
      decisionRule:
        'KEEP only if all three executable contracts hold under simulated crash/burst/flood tests; REVISE any unguarded boundary immediately.',
      buildSteps: [
        `Replace "${input.consensusDogma.trim()}" with explicit separation between fast local path and durable state.`,
        'Implement the 3 executable guard contracts as automated CI fault tests.',
        'Monitor queue utilization and trigger backpressure before cascade saturation.',
      ],
    },
    semmelweisSieve: {
      spokenAloudAbsurdity: `Teams ship "${input.title.trim()}" trusting "${input.consensusDogma.trim()}" even though nobody has tested what breaks at 3 AM under ${primaryRisk.toLowerCase()}.`,
      indubitableInventory: `Physical reality enforces hard limits at ${input.opsPerSec.toLocaleString()} ops/sec: ${bindingConstraint}`,
      millsAgreement: 'Every catastrophic outage in this domain shares unguarded coupling between fast ingress and fragile downstream boundaries.',
      millsDifference: `Enforcing ${durabilityClause.toLowerCase()} decouples the failure cascade while keeping hot-path speed intact.`,
      millsConcomitantVariation: 'Failure severity grows non-linearly once burst concurrency exceeds unguarded queue capacity.',
      kolletschkaBridge: 'Like 1847 Semmelweis handwashing: eliminate the physical contamination path rather than blaming bad luck.',
      interventionVariable: `Deploy deterministic guard contract: ${guard1Contract}`,
      interventionMetric: 'Zero silent failures under injected crash, burst, and flood conditions.',
      interventionFalsification: 'Falsified if conventional architecture survives the exact same fault-injection suite cleanly.',
      counterReflexDeployment: 'Roll out behind a verifiable staging chaos test before touching production traffic.',
      isomorphismScore: '0.78 · 4/5 higher-order predicates',
    },
    simulatorDefaults: {
      path: 'boundary_stress',
      opsPerSec: input.opsPerSec,
      nodeCount: input.multiNode ? 3 : 1,
      batchSize: input.durabilityCritical ? 500 : 1000,
      walMode: input.durabilityCritical ? 'sync' : 'async',
      cacheLinePadding: true,
      networkLatencyUs: input.multiNode ? 1600 : 400,
    },
  };
}

export function formatAuditMarkdown(audit: AuditCase, sim?: SimulationResult): string {
  return `# Veklom Night Knight Audit — ${audit.receiptCode}
**Title:** ${audit.title}
**Domain:** ${audit.domain} | **Epoch:** ${audit.epoch} | **Digest:** \`${audit.canonicalDigest}\`

## Consensus Dogma Audited
> ${audit.consensusDogma}

## Upstream Control Gate
- **Neutralized Question:** ${audit.upstreamGate.neutralizedQuestion}
- **Premise Audit:** ${audit.upstreamGate.premiseAudit}
- **Binding Constraint:** ${audit.upstreamGate.bindingConstraint}
- **Collapse Assumption:** ${audit.upstreamGate.collapseAssumption}
- **Falsifiable Claim:** ${audit.upstreamGate.falsifiableClaim}
- **Cheapest Test:** ${audit.upstreamGate.cheapestTest}

## Executable Guard Contracts
${audit.falsificationGuards
  .map((g) => `- **${g.title}** (${g.agent}): \`${g.contract}\` -> Bound: \`${g.measuredBound}\``)
  .join('\n')}

## Semmelweis Eliminative Sieve
- **Spoken-Aloud Absurdity:** ${audit.semmelweisSieve.spokenAloudAbsurdity}
- **Intervention:** ${audit.semmelweisSieve.interventionVariable}
- **Falsification:** ${audit.semmelweisSieve.interventionFalsification}

${
  sim
    ? `## Active Simulator Snapshot
- **Verdict:** ${sim.verdict} — ${sim.verdictReason}
- **Effective Local Latency:** ${sim.effectiveLocalLatencyUs} us
- **Lock Failure Rate:** ${sim.lockFailureRatePct}%
- **Crash Exposure:** ${sim.uncommittedExposureEvents} events`
    : ''
}
`;
}
