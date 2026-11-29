import React from 'react';
import type { PeriscopeSensorMode, WorldSnapshot, WorldVessel } from '@/types/game';

interface PeriscopeOverlayProps {
  snapshot: WorldSnapshot;
  bearingDeg: number;
  zoom: 1 | 4 | 12;
  sensorMode: PeriscopeSensorMode;
  selectedTarget: WorldVessel | null;
  onChangeZoom: (zoom: 1 | 4 | 12) => void;
  onToggleSensorMode: () => void;
  onSnapToTarget: () => void;
}

export const PeriscopeOverlay: React.FC<PeriscopeOverlayProps> = ({
  snapshot,
  bearingDeg,
  zoom,
  sensorMode,
  selectedTarget,
  onChangeZoom,
  onToggleSensorMode,
  onSnapToTarget,
}) => {
  const isSpace = snapshot.domain === 'space';
  const submergedTooDeep = !isSpace && snapshot.player.depthMeters > 22.5;
  const accent = sensorMode === 'flir' ? '#4ade80' : '#38bdf8';

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 5,
        pointerEvents: 'none',
        boxShadow: 'inset 0 0 110px 42px rgba(0, 0, 0, 0.88)',
      }}
    >
      {/* Crosshair Stadia Reticle */}
      <svg
        viewBox="0 0 400 400"
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          width: 'min(74vw, 74vh)',
          height: 'min(74vw, 74vh)',
          transform: 'translate(-50%, -50%)',
          opacity: 0.78,
        }}
      >
        <circle cx="200" cy="200" r="185" fill="none" stroke={accent} strokeWidth="1.4" />
        <line x1="15" y1="200" x2="182" y2="200" stroke={accent} strokeWidth="1" />
        <line x1="218" y1="200" x2="385" y2="200" stroke={accent} strokeWidth="1" />
        <line x1="200" y1="20" x2="200" y2="182" stroke={accent} strokeWidth="1" />
        <line x1="200" y1="218" x2="200" y2="380" stroke={accent} strokeWidth="1" />
        {/* Stadia range tick marks */}
        {[-60, -40, -20, 20, 40, 60].map((offset) => (
          <line
            key={offset}
            x1={200 + offset}
            y1="195"
            x2={200 + offset}
            y2="205"
            stroke={accent}
            strokeWidth="1"
          />
        ))}
        <rect x="193" y="193" width="14" height="14" fill="none" stroke={accent} strokeWidth="1.2" />
      </svg>

      {/* Bearing Readout & Controls */}
      <div
        style={{
          position: 'absolute',
          top: 'calc(env(safe-area-inset-top, 0px) + 64px)',
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <div
          className="sr-hud-panel sr-mono"
          style={{
            padding: '5px 14px',
            color: accent,
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          {isSpace ? 'ORBITAL IR TELESCOPE' : 'AN/BVS-1 PHOTONIC MAST'} • BRG{' '}
          {String(Math.round(bearingDeg)).padStart(3, '0')}° • {zoom}X{' '}
          {sensorMode === 'flir' ? 'FLIR IR' : 'OPTICAL'}
        </div>
      </div>

      {/* Periscope Quick Action Bar */}
      <div
        className="sr-pointer-auto"
        style={{
          position: 'absolute',
          top: 'calc(env(safe-area-inset-top, 0px) + 104px)',
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          gap: 6,
          flexWrap: 'wrap',
          justifyContent: 'center',
        }}
      >
        {([1, 4, 12] as const).map((z) => (
          <button
            key={z}
            type="button"
            className={`sr-tactical-btn ${zoom === z ? 'active' : ''}`}
            onClick={() => onChangeZoom(z)}
          >
            {z}X
          </button>
        ))}
        <button
          type="button"
          className={`sr-tactical-btn ${sensorMode === 'flir' ? 'active' : ''}`}
          onClick={onToggleSensorMode}
        >
          {sensorMode === 'flir' ? 'FLIR ON' : 'FLIR IR'}
        </button>
        {selectedTarget && (
          <button type="button" className="sr-tactical-btn" onClick={onSnapToTarget}>
            SLEW TO TARGET ({selectedTarget.bearingDeg}°)
          </button>
        )}
      </div>

      {submergedTooDeep && (
        <div
          className="sr-hud-panel sr-mono sr-alert-blink"
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            padding: '12px 20px',
            borderColor: '#f59e0b',
            color: '#fde68a',
            fontSize: 13,
            textAlign: 'center',
          }}
        >
          MAST SUBMERGED ({Math.round(snapshot.player.depthMeters)}m) — ASCEND TO ≤ 20m PERISCOPE
          DEPTH FOR SURFACE OPTICS
        </div>
      )}
    </div>
  );
};
