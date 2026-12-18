import React from 'react';
import {
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { LiveTelemetrySample, SimulationParams, SimulationResult } from '../types/audit';

interface VisualTelemetryGaugesProps {
  simParams: SimulationParams;
  simResult: SimulationResult;
  liveSample: LiveTelemetrySample | null;
}

export const VisualTelemetryGauges: React.FC<VisualTelemetryGaugesProps> = ({
  simParams,
  simResult,
  liveSample,
}) => {
  const speedScore = Math.max(
    5,
    Math.min(100, Math.round(100 - Math.log10(simParams.opsPerSec > 0 ? simResult.effectiveLocalLatencyUs + 1 : 1) * 24))
  );
  const durabilityScore =
    simResult.uncommittedExposureEvents === 0
      ? 100
      : Math.max(8, Math.round(100 - Math.min(92, (simResult.uncommittedExposureEvents / Math.max(10, simParams.batchSize)) * 92)));
  const cacheScore = simParams.cacheLinePadding
    ? Math.max(60, Math.round(100 - simResult.contentionPenaltyUs * 4))
    : Math.max(15, Math.round(100 - simResult.contentionPenaltyUs * 3.2));
  const railScore = Math.max(10, Math.round(100 - simResult.lockFailureRatePct));
  const loopJitter = liveSample?.eventLoopJitterMs ?? 0.4;
  const loopScore = Math.max(20, Math.round(100 - loopJitter * 8));

  const stabilityPct = Math.round(
    (speedScore + durabilityScore + cacheScore + railScore + loopScore) / 5
  );

  const donutData = [
    { name: 'Safe Headroom', value: stabilityPct, color: stabilityPct >= 75 ? '#10B981' : stabilityPct >= 50 ? '#F59E0B' : '#EF4444' },
    { name: 'Cliff Exposure', value: Math.max(1, 100 - stabilityPct), color: '#1E293B' },
  ];

  const radarData = [
    { axis: 'Speed', score: speedScore },
    { axis: 'Durability', score: durabilityScore },
    { axis: 'Cache', score: cacheScore },
    { axis: 'Rail', score: railScore },
    { axis: 'Loop', score: loopScore },
  ];

  const strokeColor =
    simResult.verdict === 'SURVIVED'
      ? '#10B981'
      : simResult.verdict === 'DEGRADED'
      ? '#F59E0B'
      : '#EF4444';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-center">
        {/* Donut Visual Headroom */}
        <div className="relative h-[170px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={donutData}
                dataKey="value"
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={68}
                startAngle={90}
                endAngle={-270}
                stroke="none"
                isAnimationActive={false}
              >
                {donutData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0B0F17',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '8px',
                  fontSize: '11px',
                  color: '#F1F5F9',
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-2xl font-bold text-slate-100 tabular-nums">
              {stabilityPct}%
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              MARGIN
            </span>
          </div>
        </div>

        {/* 5-Axis Stability Shape */}
        <div className="h-[180px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart
              data={radarData}
              cx="50%"
              cy="50%"
              outerRadius="58%"
              margin={{ top: 10, right: 22, bottom: 10, left: 22 }}
            >
              <PolarGrid stroke="rgba(148, 163, 184, 0.2)" />
              <PolarAngleAxis
                dataKey="axis"
                tick={{ fill: '#94A3B8', fontSize: 10 }}
              />
              <Radar
                dataKey="score"
                stroke={strokeColor}
                fill={strokeColor}
                fillOpacity={0.25}
                isAnimationActive={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0B0F17',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '8px',
                  fontSize: '11px',
                  color: '#F1F5F9',
                }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Glanceable 3-Signal Visual Strip */}
      <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center">
        <div>
          <p className="text-[11px] text-slate-400">Hot Path</p>
          <p className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {simResult.effectiveLocalLatencyUs} us
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-400">Lock Fail</p>
          <p className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {simResult.lockFailureRatePct}%
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-400">Crash Risk</p>
          <p className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
            {simResult.uncommittedExposureEvents} ev
          </p>
        </div>
      </div>
    </div>
  );
};
