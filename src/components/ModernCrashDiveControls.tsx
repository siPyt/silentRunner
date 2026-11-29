import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import type { ProjectedVesselMarker } from '@/game/renderer/SubmarineSceneController';
import type { ThrottleSetting, WorldSnapshot } from '@/types/game';

/**
 * 1. Crash Dive-Inspired Modern Digital Gyrocompass Dial
 * Tap or drag anywhere on the ring to set exact submarine course!
 * Also displays bearing pips for all detected ships & locked target on the outer bezel.
 */
interface InteractiveCompassProps {
  headingDeg: number;
  targetHeadingDeg: number;
  vessels: WorldSnapshot['vessels'];
  selectedTargetId: string | null;
  onSetCourse: (deg: number) => void;
  onNudgeRudder: (dir: -1 | 0 | 1) => void;
}

export const InteractiveCompassDial: React.FC<InteractiveCompassProps> = ({
  headingDeg,
  targetHeadingDeg,
  vessels,
  selectedTargetId,
  onSetCourse,
  onNudgeRudder,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const updateCourseFromPointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) < 8) return;
    const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    onSetCourse(Math.round(deg));
  };

  const cmdRad = (targetHeadingDeg * Math.PI) / 180;

  return (
    <div
      className="sr-hud-panel sr-pointer-auto"
      style={{
        padding: '8px 10px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 5,
      }}
    >
      <div className="sr-mono" style={{ fontSize: 10, color: '#67e8f9', fontWeight: 700 }}>
        HDG {String(Math.round(headingDeg)).padStart(3, '0')}° →{' '}
        <span style={{ color: '#fbbf24' }}>
          {String(Math.round(targetHeadingDeg)).padStart(3, '0')}°
        </span>
      </div>

      <svg
        ref={svgRef}
        width="124"
        height="124"
        viewBox="0 0 124 124"
        style={{ cursor: 'pointer', touchAction: 'none' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          draggingRef.current = true;
          (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
          updateCourseFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateCourseFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      >
        {/* Outer glass bezel */}
        <circle
          cx="62"
          cy="62"
          r="56"
          fill="rgba(2, 12, 26, 0.92)"
          stroke="rgba(0, 229, 255, 0.42)"
          strokeWidth="2"
        />
        <circle
          cx="62"
          cy="62"
          r="43"
          fill="none"
          stroke="rgba(0, 229, 255, 0.16)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* Degree tick marks every 30 deg */}
        {Array.from({ length: 12 }, (_, idx) => {
          const a = (idx * 30 * Math.PI) / 180;
          const inner = idx % 3 === 0 ? 46 : 50;
          return (
            <line
              key={idx}
              x1={62 + Math.sin(a) * inner}
              y1={62 - Math.cos(a) * inner}
              x2={62 + Math.sin(a) * 55}
              y2={62 - Math.cos(a) * 55}
              stroke={idx % 3 === 0 ? '#7dd3fc' : 'rgba(125, 211, 252, 0.4)'}
              strokeWidth={idx % 3 === 0 ? 1.8 : 1}
            />
          );
        })}

        {/* Cardinal labels */}
        <text x="62" y="18" textAnchor="middle" fill="#38bdf8" fontSize="10" fontFamily="monospace" fontWeight="bold">
          N
        </text>
        <text x="108" y="65" textAnchor="middle" fill="#7dd3fc" fontSize="9" fontFamily="monospace">
          E
        </text>
        <text x="62" y="113" textAnchor="middle" fill="#7dd3fc" fontSize="9" fontFamily="monospace">
          S
        </text>
        <text x="16" y="65" textAnchor="middle" fill="#7dd3fc" fontSize="9" fontFamily="monospace">
          W
        </text>

        {/* Contact Bearing Pips on outer rim */}
        {vessels
          .filter((v) => !v.destroyed && v.detected)
          .map((v) => {
            const bRad = (v.bearingDeg * Math.PI) / 180;
            const px = 62 + Math.sin(bRad) * 53;
            const py = 62 - Math.cos(bRad) * 53;
            const isSel = v.id === selectedTargetId;
            return (
              <circle
                key={v.id}
                cx={px}
                cy={py}
                r={isSel ? 4.5 : 2.8}
                fill={isSel ? '#ef4444' : v.category === 'civilian' ? '#fbbf24' : '#fb7185'}
                stroke={isSel ? '#ffffff' : 'none'}
                strokeWidth={1.2}
              />
            );
          })}

        {/* Commanded Target Heading Bug (Amber dashed line + outer triangle) */}
        <line
          x1="62"
          y1="62"
          x2={62 + Math.sin(cmdRad) * 48}
          y2={62 - Math.cos(cmdRad) * 48}
          stroke="#fbbf24"
          strokeWidth="1.6"
          strokeDasharray="3 3"
        />
        <circle
          cx={62 + Math.sin(cmdRad) * 48}
          cy={62 - Math.cos(cmdRad) * 48}
          r="4"
          fill="#f59e0b"
        />

        {/* Actual Submarine Heading Silhouette & Needle */}
        <g transform={`translate(62, 62) rotate(${headingDeg})`}>
          <line x1="0" y1="14" x2="0" y2="-42" stroke="#00e5ff" strokeWidth="2.4" />
          <polygon points="0,-46 -4.5,-36 4.5,-36" fill="#00e5ff" />
          {/* Miniature SSN hull icon */}
          <rect x="-3.5" y="-14" width="7" height="26" rx="3.5" fill="#38bdf8" opacity="0.85" />
        </g>
      </svg>

      {/* Manual Rudder Hold Buttons */}
      <div style={{ display: 'flex', gap: 4, width: '100%' }}>
        <button
          type="button"
          className="sr-tactical-btn"
          style={{ flex: 1, padding: '5px 4px', fontSize: 10 }}
          onPointerDown={() => onNudgeRudder(-1)}
          onPointerUp={() => onNudgeRudder(0)}
          onPointerLeave={() => onNudgeRudder(0)}
        >
          ◄ PORT
        </button>
        <button
          type="button"
          className="sr-tactical-btn"
          style={{ flex: 1, padding: '5px 4px', fontSize: 10 }}
          onPointerDown={() => onNudgeRudder(1)}
          onPointerUp={() => onNudgeRudder(0)}
          onPointerLeave={() => onNudgeRudder(0)}
        >
          STBD ►
        </button>
      </div>
    </div>
  );
};

/**
 * 2. Crash Dive-Inspired Interactive Vertical Hydrostatic Depth Gauge + CRASH DIVE Button!
 * Shows Surface (0m), Periscope (18m), VLS Missile Max (55m), Thermocline Layer (~105m), and Crush Zone!
 */
interface InteractiveDepthLadderProps {
  isSpace?: boolean;
  depthMeters: number;
  targetDepthMeters: number;
  thermoclineDepthMeters: number;
  maxSafeDepthMeters: number;
  onSetDepth: (depthMeters: number) => void;
  onCrashDive: () => void;
}

export const InteractiveDepthLadder: React.FC<InteractiveDepthLadderProps> = ({
  isSpace = false,
  depthMeters,
  targetDepthMeters,
  thermoclineDepthMeters,
  maxSafeDepthMeters,
  onSetDepth,
  onCrashDive,
}) => {
  const barRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const gaugeMax = Math.min(360, maxSafeDepthMeters);

  const setFromY = (clientY: number) => {
    const el = barRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    onSetDepth(Math.round(frac * gaugeMax));
  };

  const actualPct = Math.min(100, (depthMeters / gaugeMax) * 100);
  const targetPct = Math.min(100, (targetDepthMeters / gaugeMax) * 100);
  const layerPct = Math.min(100, (thermoclineDepthMeters / gaugeMax) * 100);
  const vlsPct = Math.min(100, (55 / gaugeMax) * 100);

  return (
    <div
      className="sr-hud-panel sr-pointer-auto"
      style={{
        padding: '8px 9px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
      }}
    >
      <div className="sr-mono" style={{ fontSize: 10, color: '#67e8f9', fontWeight: 700 }}>
        {isSpace ? 'ALT' : 'DEP'} {Math.round(depthMeters)}m
      </div>

      <div style={{ display: 'flex', gap: 6, alignItems: 'stretch' }}>
        {/* Draggable Vertical Depth Column */}
        <div
          ref={barRef}
          style={{
            position: 'relative',
            width: 34,
            height: 132,
            borderRadius: 6,
            background: 'linear-gradient(180deg, #0b5269 0%, #05263b 45%, #020c1a 88%, #450a0a 100%)',
            border: '1px solid rgba(0, 229, 255, 0.38)',
            cursor: 'ns-resize',
            touchAction: 'none',
            overflow: 'hidden',
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            draggingRef.current = true;
            (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
            setFromY(e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            setFromY(e.clientY);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
        >
          {/* Periscope Band (0 - 20m) */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: `${(20 / gaugeMax) * 100}%`,
              background: 'rgba(34, 197, 94, 0.25)',
              borderBottom: '1px dashed #4ade80',
            }}
          />

          {/* 55m VLS Max Launch Line */}
          <div
            style={{
              position: 'absolute',
              top: `${vlsPct}%`,
              left: 0,
              right: 0,
              borderBottom: '1px dotted rgba(251, 191, 36, 0.7)',
            }}
          />

          {/* Thermocline Shimmer Band */}
          <div
            style={{
              position: 'absolute',
              top: `${Math.max(0, layerPct - 3)}%`,
              left: 0,
              right: 0,
              height: '7%',
              background: 'rgba(0, 229, 255, 0.32)',
              borderTop: '1px solid #22d3ee',
              borderBottom: '1px solid #22d3ee',
            }}
          />

          {/* Commanded Depth Bug (Amber bar) */}
          <div
            style={{
              position: 'absolute',
              top: `calc(${targetPct}% - 2px)`,
              left: 0,
              right: 0,
              height: 4,
              background: '#f59e0b',
            }}
          />

          {/* Current Submarine Depth Indicator (Bright Cyan Chevron/Bar) */}
          <div
            style={{
              position: 'absolute',
              top: `calc(${actualPct}% - 3px)`,
              left: 2,
              right: 2,
              height: 6,
              borderRadius: 3,
              background: '#00e5ff',
              boxShadow: '0 0 8px #00e5ff',
            }}
          />
        </div>

        {/* Quick Modern Depth / Orbital Presets */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 4 }}>
          <button
            type="button"
            className="sr-tactical-btn"
            style={{ padding: '4px 7px', fontSize: 10 }}
            onClick={() => onSetDepth(0)}
          >
            {isSpace ? 'HIGH ORB' : 'SURF 0m'}
          </button>
          <button
            type="button"
            className="sr-tactical-btn"
            style={{ padding: '4px 7px', fontSize: 10 }}
            onClick={() => onSetDepth(16)}
          >
            {isSpace ? 'ECLIPTIC' : 'PERI 16m'}
          </button>
          <button
            type="button"
            className="sr-tactical-btn"
            style={{ padding: '4px 7px', fontSize: 10 }}
            onClick={() => onSetDepth(42)}
          >
            {isSpace ? 'LOW ORB' : 'VLS 42m'}
          </button>
          <button
            type="button"
            className="sr-tactical-btn danger"
            style={{ padding: '5px 7px', fontSize: 10, fontWeight: 800 }}
            onClick={onCrashDive}
          >
            {isSpace ? 'CLOAK DIVE' : 'CRASH DIVE'}
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * 3. Modern Nuclear Reactor / Pump-Jet Engine Order Telegraph (EOT)
 * Direct one-tap speed notches just like Crash Dive!
 */
interface ModernTelegraphProps {
  isSpace?: boolean;
  throttle: ThrottleSetting;
  speedKnots: number;
  silentRunning: boolean;
  caterpillarDrive?: boolean;
  cloaked?: boolean;
  cloakEnergyPct?: number;
  cloakCooldownSec?: number;
  cavitating: boolean;
  onSelectThrottle: (t: ThrottleSetting) => void;
  onToggleSilent: () => void;
  onToggleCaterpillar?: () => void;
  onToggleCloak?: () => void;
}

const TELEGRAPH_RUNGS: Array<{ id: ThrottleSetting; label: string }> = [
  { id: 'FLANK', label: 'FLANK' },
  { id: 'AHEAD_FULL', label: 'FULL' },
  { id: 'AHEAD_STD', label: 'STD' },
  { id: 'AHEAD_1_3', label: '1/3' },
  { id: 'ALL_STOP', label: 'STOP' },
  { id: 'BACK_FULL', label: 'REV' },
];

export const ModernTelegraphThrottle: React.FC<ModernTelegraphProps> = ({
  isSpace = false,
  throttle,
  speedKnots,
  silentRunning,
  caterpillarDrive = false,
  cloaked = false,
  cloakCooldownSec = 0,
  cavitating,
  onSelectThrottle,
  onToggleSilent,
  onToggleCaterpillar,
  onToggleCloak,
}) => {
  const stealthActive = isSpace ? cloaked : caterpillarDrive || silentRunning;
  return (
    <div
      className="sr-hud-panel sr-pointer-auto"
      style={{
        padding: '8px 8px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 3,
      }}
    >
      <div
        className="sr-mono"
        style={{
          fontSize: 10,
          fontWeight: 700,
          color: cavitating ? '#fb923c' : '#67e8f9',
        }}
      >
        {speedKnots.toFixed(1)} {isSpace ? 'KM/S' : 'KT'} {cavitating ? (isSpace ? '• FLARE!' : '• CAV!') : ''}
      </div>

      {TELEGRAPH_RUNGS.map((rung) => {
        const active = throttle === rung.id;
        return (
          <button
            key={rung.id}
            type="button"
            className={`sr-tactical-btn ${active ? (rung.id === 'FLANK' ? 'fire' : 'active') : ''}`}
            style={{ width: 68, padding: '3.5px 6px', fontSize: 10 }}
            onClick={() => onSelectThrottle(rung.id)}
          >
            {rung.label}
          </button>
        );
      })}

      <button
        type="button"
        title={
          isSpace
            ? 'Engage Active Phase-Cloak (Undetectable until weapons fire)'
            : 'Engage Magnetohydrodynamic Caterpillar Drive — Silent Tunnel Thrusters (Undetectable until weapons fire)'
        }
        className={`sr-tactical-btn ${stealthActive ? 'active' : cloakCooldownSec > 0 ? 'danger' : ''}`}
        disabled={!stealthActive && cloakCooldownSec > 0}
        style={{
          width: 68,
          padding: '4px 4px',
          fontSize: 9,
          marginTop: 2,
          borderColor: stealthActive
            ? '#00e5ff'
            : cloakCooldownSec > 0
              ? '#f59e0b'
              : undefined,
        }}
        onClick={
          isSpace
            ? (onToggleCloak ?? onToggleSilent)
            : (onToggleCaterpillar ?? onToggleSilent)
        }
      >
        {stealthActive
          ? isSpace
            ? 'CLOAK ON'
            : 'CAT MHD ON'
          : cloakCooldownSec > 0
            ? `WAIT ${cloakCooldownSec.toFixed(1)}s`
            : isSpace
              ? 'CLOAK [K]'
              : 'CAT MHD [K]'}
      </button>
    </div>
  );
};

/**
 * 4. Always-Visible Corner Mini-Sonar Radar (Tap to open Full Tactical Sonar Plot)
 */
interface CornerMiniSonarProps {
  snapshot: WorldSnapshot;
  onExpandSonar: () => void;
}

export const CornerMiniSonar: React.FC<CornerMiniSonarProps> = ({ snapshot, onExpandSonar }) => {
  const range = 3600;
  const rPx = 46;
  const scale = rPx / range;
  const p = snapshot.player;

  return (
    <div
      className="sr-hud-panel sr-pointer-auto"
      onClick={onExpandSonar}
      title="Tap to open full-screen AN/BQQ-10 Tactical Sonar Map"
      style={{
        padding: 6,
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 2,
      }}
    >
      <svg width="104" height="104" viewBox="0 0 104 104">
        <circle
          cx="52"
          cy="52"
          r={rPx}
          fill="rgba(2, 14, 28, 0.92)"
          stroke="rgba(0, 229, 255, 0.45)"
          strokeWidth="1.5"
        />
        <circle
          cx="52"
          cy="52"
          r={rPx * 0.5}
          fill="none"
          stroke="rgba(0, 229, 255, 0.16)"
          strokeDasharray="2 3"
        />

        {/* Own heading cone */}
        <g transform={`translate(52, 52) rotate(${p.headingDeg})`}>
          <polygon points="0,0 -14,-44 14,-44" fill="rgba(0, 229, 255, 0.11)" />
          <line x1="0" y1="0" x2="0" y2="-16" stroke="#00e5ff" strokeWidth="2" />
          <circle cx="0" cy="0" r="2.8" fill="#00e5ff" />
        </g>

        {/* Vessels */}
        {snapshot.vessels
          .filter((v) => !v.destroyed && v.detected)
          .map((v) => {
            const dx = (v.position.x - p.position.x) * scale;
            const dy = (v.position.z - p.position.z) * scale;
            const dist = Math.hypot(dx, dy);
            const clampFactor = dist > rPx - 4 ? (rPx - 4) / dist : 1;
            const sx = 52 + dx * clampFactor;
            const sy = 52 + dy * clampFactor;
            const isSel = v.id === snapshot.selectedTargetId;
            return (
              <g key={v.id}>
                <circle
                  cx={sx}
                  cy={sy}
                  r={isSel ? 4 : 2.8}
                  fill={v.category === 'civilian' ? '#fbbf24' : '#f43f5e'}
                  stroke={isSel ? '#ffffff' : 'none'}
                  strokeWidth="1.2"
                />
              </g>
            );
          })}

        {/* Strategic Mainland / Moon / Earth Strike Targets */}
        {snapshot.landTargets.map((lt) => {
          const dx = (lt.position.x - p.position.x) * scale;
          const dy = (lt.position.z - p.position.z) * scale;
          const dist = Math.hypot(dx, dy);
          const clampFactor = dist > rPx - 4 ? (rPx - 4) / dist : 1;
          const sx = 52 + dx * clampFactor;
          const sy = 52 + dy * clampFactor;
          const isSel = lt.id === snapshot.selectedLandTargetId;
          return (
            <rect
              key={lt.id}
              x={sx - 3}
              y={sy - 3}
              width="6"
              height="6"
              fill={lt.destroyed ? '#64748b' : '#f97316'}
              stroke={isSel ? '#fef08a' : 'none'}
              strokeWidth="1.2"
            />
          );
        })}

        {/* Active Torpedoes & Missiles */}
        {snapshot.projectiles.map((pr) => {
          const dx = (pr.position.x - p.position.x) * scale;
          const dy = (pr.position.z - p.position.z) * scale;
          if (Math.hypot(dx, dy) > rPx) return null;
          return (
            <circle
              key={pr.id}
              cx={52 + dx}
              cy={52 + dy}
              r={pr.weaponType === 'trident_nuke' ? '3.4' : '2.2'}
              fill={
                pr.ownerId !== 'player'
                  ? '#ef4444'
                  : pr.weaponType === 'trident_nuke'
                    ? '#fde047'
                    : '#4ade80'
              }
            />
          );
        })}
      </svg>
      <span className="sr-mono" style={{ fontSize: 9, color: '#67e8f9' }}>
        SONAR MAP ⤢
      </span>
    </div>
  );
};

/**
 * 5. Periscope / Optics 60-FPS Target Brackets, Ship Info & Life Bars
 * (Rendered ONLY in Periscope / Optics Scope — 3D Mode stays 100% pure ships with zero HUD clutter!)
 */
export interface FloatingTargetMarkersHandle {
  syncPositions: (markers: ProjectedVesselMarker[]) => void;
}

interface FloatingTargetOverlayProps {
  markers: ProjectedVesselMarker[];
  onSelectTarget: (id: string) => void;
  onSelectLandTarget?: (id: string) => void;
}

export const FloatingTargetMarkers = forwardRef<
  FloatingTargetMarkersHandle,
  FloatingTargetOverlayProps
>(({ markers, onSelectTarget, onSelectLandTarget }, ref) => {
  const nodeMapRef = useRef<Map<string, HTMLDivElement>>(new Map());

  useImperativeHandle(
    ref,
    () => ({
      syncPositions: (liveMarkers: ProjectedVesselMarker[]) => {
        for (const m of liveMarkers) {
          const el = nodeMapRef.current.get(m.id);
          if (el) {
            el.style.transform = `translate3d(${m.xPx.toFixed(1)}px, ${m.yPx.toFixed(1)}px, 0) translate(-50%, -50%)`;
            el.style.opacity = m.onScreen ? '0.98' : '0.74';
          }
        }
      },
    }),
    [],
  );

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 6, pointerEvents: 'none' }}>
      {markers.map((m) => {
        const color = m.isLandTarget
          ? m.destroyed
            ? '#64748b'
            : m.isSelected
              ? '#fde047'
              : '#f97316'
          : m.isSelected
            ? '#00e5ff'
            : m.isMissionTarget
              ? '#facc15'
              : m.category === 'civilian'
                ? '#fbbf24'
                : '#fb7185';
        const lifeColor =
          m.hullPct > 60 ? '#4ade80' : m.hullPct > 30 ? '#fbbf24' : '#ef4444';

        return (
          <div
            key={m.id}
            ref={(el) => {
              if (el) {
                nodeMapRef.current.set(m.id, el);
              } else {
                nodeMapRef.current.delete(m.id);
              }
            }}
            className="sr-pointer-auto"
            onClick={(e) => {
              e.stopPropagation();
              if (m.isLandTarget) {
                onSelectLandTarget?.(m.id);
              } else {
                onSelectTarget(m.id);
              }
            }}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              transform: `translate3d(${m.xPx.toFixed(1)}px, ${m.yPx.toFixed(1)}px, 0) translate(-50%, -50%)`,
              willChange: 'transform',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              opacity: m.onScreen ? 0.98 : 0.74,
            }}
          >
            {/* Tactical Periscope Target Bracket */}
            <div
              style={{
                width: m.isSelected ? 28 : 20,
                height: m.isSelected ? 28 : 20,
                border: `2px solid ${color}`,
                borderRadius: m.isLandTarget ? '50%' : 0,
                transform: m.isLandTarget ? 'none' : 'rotate(45deg)',
                boxShadow: m.isSelected ? `0 0 12px ${color}` : '0 0 6px rgba(0,0,0,0.8)',
                background: m.isSelected
                  ? m.isLandTarget
                    ? 'rgba(249, 115, 22, 0.25)'
                    : 'rgba(0, 229, 255, 0.16)'
                  : 'transparent',
              }}
            />

            {/* Periscope Target Info + Always-Visible LIFE Bar */}
            <div
              className="sr-mono"
              style={{
                marginTop: 6,
                padding: '4px 8px',
                minWidth: m.isLandTarget ? 120 : 148,
                borderRadius: 5,
                background: 'rgba(2, 10, 22, 0.88)',
                border: `1px solid ${color}`,
                color: '#f8fafc',
                fontSize: 9.5,
                whiteSpace: 'nowrap',
                textAlign: 'center',
              }}
            >
              <div>
                <span style={{ color, fontWeight: 700 }}>
                  {m.onScreen ? '' : '◄ '}
                  {m.label}
                </span>{' '}
                • {(m.rangeMeters / 1000).toFixed(2)}km
              </div>

              {!m.isLandTarget && (
                <>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 8,
                      fontSize: 8.8,
                      color: '#cbd5e1',
                      marginTop: 2,
                    }}
                  >
                    <span>
                      {m.classLabel} • {m.speedKnots.toFixed(0)}KT
                    </span>
                    <span style={{ color: lifeColor, fontWeight: 700 }}>
                      LIFE {m.hullPct}%
                    </span>
                  </div>
                  <div
                    style={{
                      marginTop: 3,
                      width: '100%',
                      height: 4.5,
                      background: 'rgba(255,255,255,0.16)',
                      borderRadius: 3,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${m.hullPct}%`,
                        height: '100%',
                        background: lifeColor,
                        borderRadius: 3,
                      }}
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
});
FloatingTargetMarkers.displayName = 'FloatingTargetMarkers';
