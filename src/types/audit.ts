export type PathType = 'conventional' | 'subtractive' | 'boundary_stress';

export type AuditDomain =
  | 'Distributed Systems'
  | 'AI & Agent Security'
  | 'Payments & Rails'
  | 'Infrastructure Economics'
  | '3D Spatial-Neural';

export type WalMode = 'none' | 'async' | 'sync';

export type FailureInjection = 'none' | 'node_crash' | 'core_burst' | 'network_flood';

export interface CompetingPath {
  id: PathType;
  label: string;
  title: string;
  mechanism: string;
  hiddenCost: string;
  failureMode: string;
  falsifyingTest: string;
}

export interface PersonaPosition {
  persona: 'Seismic Reflex' | 'Reality Anchor' | 'Protocol Archaeologist';
  lens: string;
  target: string;
  argument: string;
  oneUpClaim: string;
  physicalBound: string;
}

export interface DebateRound {
  round: 1 | 2 | 3;
  title: string;
  pressureBar: number;
  disagreementResidual: number;
  statusLabel: string;
  summary: string;
  reasonOpened: string;
  positions: PersonaPosition[];
}

export interface FalsificationGuard {
  id: string;
  agent: string;
  category: 'MECHANISM' | 'HIDDEN_COST' | 'BOUNDARY';
  title: string;
  attack: string;
  breakingPoint: string;
  guardAdded: string;
  contract: string;
  measuredBound: string;
  triggeredBy: FailureInjection;
}

export interface StructuredClaim {
  id: string;
  category: 'performance' | 'guard' | 'safety';
  statement: string;
  falsifier: string;
  status: 'PROMOTED' | 'WATCH' | 'FALSIFIED';
}

export interface SemmelweisSieve {
  spokenAloudAbsurdity: string;
  indubitableInventory: string;
  millsAgreement: string;
  millsDifference: string;
  millsConcomitantVariation: string;
  kolletschkaBridge: string;
  interventionVariable: string;
  interventionMetric: string;
  interventionFalsification: string;
  counterReflexDeployment: string;
  isomorphismScore: string;
}

export interface SimulationParams {
  path: PathType;
  opsPerSec: number;
  nodeCount: number;
  batchSize: number;
  walMode: WalMode;
  cacheLinePadding: boolean;
  networkLatencyUs: number;
}

export interface SimulationResult {
  localLatencyUs: number;
  contentionPenaltyUs: number;
  effectiveLocalLatencyUs: number;
  lockFailureRatePct: number;
  uncommittedExposureEvents: number;
  globalCommitOverheadPct: number;
  networkReductionFactor: number;
  verdict: 'SURVIVED' | 'DEGRADED' | 'COLLAPSED';
  verdictReason: string;
  checks: {
    label: string;
    target: string;
    actual: string;
    passed: boolean;
  }[];
}

export interface AuditCase {
  id: string;
  receiptCode: string;
  epoch: number;
  timestamp: string;
  domain: AuditDomain;
  title: string;
  subtitle: string;
  consensusDogma: string;
  canonicalDigest: string;
  parentHash: string;
  isCustom?: boolean;
  upstreamGate: {
    neutralizedQuestion: string;
    premiseAudit: string;
    systemBoundary: string;
    bindingConstraint: string;
    collapseAssumption: string;
    falsifiableClaim: string;
    cheapestTest: string;
    facts: string[];
    unknowns: string[];
  };
  competingPaths: CompetingPath[];
  debateRounds: DebateRound[];
  tippingSpark: string;
  falsificationGuards: FalsificationGuard[];
  claims: StructuredClaim[];
  advisorDebrief: {
    headlineDiscovery: string;
    whyMissed: string;
    simpleAnalogy: string;
    strongestObjection: string;
    decisionRule: string;
    buildSteps: string[];
  };
  semmelweisSieve: SemmelweisSieve;
  simulatorDefaults: SimulationParams;
}

export interface LiveTelemetrySample {
  timestamp: number;
  localRamNsPerOp: number;
  loopbackRttMs: number | null;
  eventLoopJitterMs: number;
  fps: number;
  ratioNetworkToLocal: number | null;
  /** 16 frequency/load bands x 4 channels = 64 normalized values (0..1) */
  channelBands: {
    localHotPath: number[];
    cacheContention: number[];
    durabilityRisk: number[];
    networkSaturation: number[];
  };
}

export interface LifecycleStep {
  id: string;
  phase: '01. Pre-Flight' | '02. Canary & Gate' | '03. Rollback Trigger' | '04. Machine Handoff';
  humanAction: string;
  machineContract: string;
  passCondition: string;
}

