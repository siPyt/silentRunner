import React, { useEffect, useRef, useState } from 'react';
import { computeBearingDeg } from '@/game/sonar';
import type { WorldSnapshot } from '@/types/game';

interface TacticalSonarMapProps {
  snapshot: WorldSnapshot;
  onSelectTarget: (vesselId: string) => void;
  onSelectLandTarget?: (landTargetId: string) => void;
  onSetCourseHeading: (headingDeg: number) => void;
}

export const TacticalSonarMap: React.FC<TacticalSonarMapProps> = ({
  snapshot,
  onSelectTarget,
  onSelectLandTarget,
  onSetCourseHeading,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [maxRangeMeters, setMaxRangeMeters] = useState<3500 | 6000 | 9000>(6000);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || 600;
    const height = canvas.clientHeight || 450;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background phosphor-cyan tactical plot
    ctx.fillStyle = '#020b16';
    ctx.fillRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.41;
    const metersToPx = radius / maxRangeMeters;

    // Subtle tactical grid
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let x = cx % 44; x < width; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = cy % 44; y < height; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Concentric Range Rings
    ctx.font = '11px monospace';
    ctx.fillStyle = 'rgba(103, 232, 249, 0.65)';
    for (const frac of [0.33, 0.66, 1.0]) {
      const r = radius * frac;
      ctx.strokeStyle = frac === 1.0 ? 'rgba(0, 229, 255, 0.42)' : 'rgba(0, 229, 255, 0.18)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      const kmLabel = `${((maxRangeMeters * frac) / 1000).toFixed(1)}km`;
      ctx.fillText(kmLabel, cx + 6, cy - r + 13);
    }

    // Compass Cardinal Tick Marks (North = Up = +Z in world, East = Right = +X)
    const cardinals: Array<{ deg: number; label: string }> = [
      { deg: 0, label: '000° N' },
      { deg: 90, label: '090° E' },
      { deg: 180, label: '180° S' },
      { deg: 270, label: '270° W' },
    ];
    ctx.textAlign = 'center';
    ctx.fillStyle = '#38bdf8';
    for (const c of cardinals) {
      const rad = (c.deg * Math.PI) / 180;
      const lx = cx + Math.sin(rad) * (radius + 16);
      const ly = cy - Math.cos(rad) * (radius + 16) + 4;
      ctx.fillText(c.label, lx, ly);
    }

    // Animated Sonar Sweep Sector
    const sweepAngle = (snapshot.elapsedSec * 1.15) % (Math.PI * 2);
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
    grad.addColorStop(0, 'rgba(0, 229, 255, 0.16)');
    grad.addColorStop(1, 'rgba(0, 229, 255, 0.01)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, sweepAngle - 0.45, sweepAngle);
    ctx.closePath();
    ctx.fill();

    const p = snapshot.player;
    const worldToScreen = (wx: number, wz: number) => ({
      sx: cx + (wx - p.position.x) * metersToPx,
      sy: cy + (wz - p.position.z) * metersToPx,
    });

    // Northern Mainland Coastline Contour (Naval Mode)
    if (snapshot.domain !== 'space') {
      const coastStart = worldToScreen(-4600, -3720);
      const coastEnd = worldToScreen(4600, -3720);
      if (coastStart.sy > 0 && coastStart.sy < height) {
        ctx.fillStyle = 'rgba(22, 101, 52, 0.22)';
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(coastStart.sx, 0);
        for (let wx = -4600; wx <= 4600; wx += 240) {
          const waveZ = -3720 + Math.sin(wx * 0.0018) * 140 + Math.cos(wx * 0.0042 + 1.1) * 75;
          const pt = worldToScreen(wx, waveZ);
          ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.lineTo(coastEnd.sx, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Strategic Mainland / Moon / Earth Nuclear Strike Targets
    ctx.textAlign = 'left';
    for (const lt of snapshot.landTargets) {
      const { sx, sy } = worldToScreen(lt.position.x, lt.position.z);
      if (Math.hypot(sx - cx, sy - cy) > radius + 28) continue;
      const isSel = snapshot.selectedLandTargetId === lt.id;
      const col = lt.destroyed ? '#64748b' : isSel ? '#fde047' : '#f97316';
      ctx.strokeStyle = col;
      ctx.lineWidth = isSel ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 8, 0, Math.PI * 2);
      ctx.moveTo(sx - 12, sy);
      ctx.lineTo(sx + 12, sy);
      ctx.moveTo(sx, sy - 12);
      ctx.lineTo(sx, sy + 12);
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.font = 'bold 10px monospace';
      ctx.fillText(
        `☢ ${lt.name}${lt.destroyed ? ' [CRATERED]' : ''}`,
        sx + 13,
        sy + 3,
      );
    }

    // Own-Ship Submarine Vector & Desired Course Line
    const courseRad = (p.targetHeadingDeg * Math.PI) / 180;
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.4)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(courseRad) * 65, cy - Math.cos(courseRad) * 65);
    ctx.stroke();
    ctx.setLineDash([]);

    const ownRad = (p.headingDeg * Math.PI) / 180;
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(ownRad) * 22, cy - Math.cos(ownRad) * 22);
    ctx.stroke();

    // Acoustic Decoys
    for (const d of snapshot.decoys) {
      const { sx, sy } = worldToScreen(d.position.x, d.position.z);
      ctx.strokeStyle = '#a5f3fc';
      ctx.beginPath();
      ctx.arc(sx, sy, 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Active Torpedoes & VLS Missiles + Wire Guidance Link
    for (const proj of snapshot.projectiles) {
      const { sx, sy } = worldToScreen(proj.position.x, proj.position.z);
      if (proj.ownerId === 'player' && proj.wireIntact) {
        ctx.setLineDash([2, 4]);
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.5)';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle =
        proj.ownerId !== 'player'
          ? '#ef4444'
          : proj.weaponType === 'mk48_torpedo'
            ? '#4ade80'
            : '#f59e0b';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Detected Naval Contacts (NTDS Symbology)
    ctx.textAlign = 'left';
    for (const v of snapshot.vessels) {
      if (v.destroyed || !v.detected) continue;
      const { sx, sy } = worldToScreen(v.position.x, v.position.z);
      const distFromCenter = Math.hypot(sx - cx, sy - cy);
      if (distFromCenter > radius + 14) continue;

      const isSelected = snapshot.selectedTargetId === v.id;
      const color =
        v.category === 'civilian'
          ? '#fbbf24'
          : v.category === 'submarine'
            ? '#f43f5e'
            : '#fb7185';

      ctx.strokeStyle = isSelected ? '#ffffff' : color;
      ctx.lineWidth = isSelected ? 2.2 : 1.6;

      if (v.category === 'civilian') {
        // NTDS Neutral/Merchant Square
        ctx.strokeRect(sx - 6, sy - 6, 12, 12);
      } else if (v.category === 'submarine') {
        // NTDS Subsurface U-symbol
        ctx.beginPath();
        ctx.moveTo(sx - 7, sy - 5);
        ctx.lineTo(sx - 7, sy + 5);
        ctx.lineTo(sx + 7, sy + 5);
        ctx.lineTo(sx + 7, sy - 5);
        ctx.stroke();
      } else {
        // NTDS Hostile Surface Diamond
        ctx.beginPath();
        ctx.moveTo(sx, sy - 8);
        ctx.lineTo(sx + 8, sy);
        ctx.lineTo(sx, sy + 8);
        ctx.lineTo(sx - 8, sy);
        ctx.closePath();
        ctx.stroke();
      }

      // Heading vector leader
      const vRad = (v.headingDeg * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.sin(vRad) * 16, sy - Math.cos(vRad) * 16);
      ctx.stroke();

      if (isSelected) {
        ctx.strokeStyle = '#00e5ff';
        ctx.strokeRect(sx - 12, sy - 12, 24, 24);
      }

      ctx.fillStyle = isSelected ? '#ffffff' : color;
      ctx.font = '10px monospace';
      const tag = v.classified ? v.hullNumber : `S-${v.id.slice(-3)}`;
      ctx.fillText(`${tag} (${(v.rangeMeters / 1000).toFixed(1)}km)`, sx + 11, sy + 3);
    }

    ctx.restore();
  }, [snapshot, maxRangeMeters]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const radius = Math.min(rect.width, rect.height) * 0.41;
    const metersToPx = radius / maxRangeMeters;

    const p = snapshot.player;
    // Check if player tapped near a Strategic Mainland / Moon / Earth target
    for (const lt of snapshot.landTargets) {
      const sx = cx + (lt.position.x - p.position.x) * metersToPx;
      const sy = cy + (lt.position.z - p.position.z) * metersToPx;
      if (Math.hypot(clickX - sx, clickY - sy) <= 26) {
        onSelectLandTarget?.(lt.id);
        return;
      }
    }

    // Check if player tapped near a detected vessel
    for (const v of snapshot.vessels) {
      if (v.destroyed || !v.detected) continue;
      const sx = cx + (v.position.x - p.position.x) * metersToPx;
      const sy = cy + (v.position.z - p.position.z) * metersToPx;
      if (Math.hypot(clickX - sx, clickY - sy) <= 24) {
        onSelectTarget(v.id);
        return;
      }
    }

    // Otherwise set submarine helm heading toward tapped water bearing
    const worldX = p.position.x + (clickX - cx) / metersToPx;
    const worldZ = p.position.z + (clickY - cy) / metersToPx;
    const desiredBearing = computeBearingDeg(p.position, { x: worldX, y: 0, z: worldZ });
    onSetCourseHeading(desiredBearing);
  };

  return (
    <div
      className="sr-pointer-auto"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 4,
        background: '#020b16',
      }}
    >
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair' }}
      />
      <div
        style={{
          position: 'absolute',
          top: 'calc(env(safe-area-inset-top, 0px) + 64px)',
          right: 14,
          display: 'flex',
          gap: 6,
        }}
      >
        {([3500, 6000, 9000] as const).map((rng) => (
          <button
            key={rng}
            type="button"
            className={`sr-tactical-btn ${maxRangeMeters === rng ? 'active' : ''}`}
            onClick={() => setMaxRangeMeters(rng)}
          >
            {(rng / 1000).toFixed(1)} KM
          </button>
        ))}
      </div>
      <div
        className="sr-mono"
        style={{
          position: 'absolute',
          top: 'calc(env(safe-area-inset-top, 0px) + 68px)',
          left: 16,
          fontSize: 11,
          color: '#67e8f9',
          background: 'rgba(2, 12, 27, 0.8)',
          padding: '5px 10px',
          borderRadius: 6,
          border: '1px solid rgba(0, 229, 255, 0.25)',
        }}
      >
        AN/BQQ-10 SONAR PLOT • TAP CONTACT TO LOCK • TAP WATER TO SET COURSE • LAYER:{' '}
        {snapshot.thermoclineDepthMeters}m
      </div>
    </div>
  );
};
