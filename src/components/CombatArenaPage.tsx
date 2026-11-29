import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PeriscopeOverlay } from '@/components/PeriscopeOverlay';
import { SandboxSpawnerModal } from '@/components/SandboxSpawnerModal';
import { TacticalSonarMap } from '@/components/TacticalSonarMap';
import { GameWorldEngine, type EngineStartConfig } from '@/game/GameWorldEngine';
import { VESSEL_BLUEPRINTS } from '@/game/data/vessels';
import { SubmarineSceneController } from '@/game/renderer/SubmarineSceneController';
import { careerStore } from '@/services/careerStore';
import { platformService } from '@/services/platformService';
import { soundEngine } from '@/services/soundEngine';
import type {
  CameraViewMode,
  PeriscopeSensorMode,
  ThrottleSetting,
  WorldSnapshot,
} from '@/types/game';

interface CombatArenaPageProps {
  startConfig: EngineStartConfig;
  onExitToCommandCenter: () => void;
}

const THROTTLE_SHORT: Record<ThrottleSetting, string> = {
  BACK_FULL: 'BACK FULL',
  ALL_STOP: 'ALL STOP',
  AHEAD_1_3: 'AHEAD 1/3',
  AHEAD_2_3: 'AHEAD 2/3',
  AHEAD_STD: 'AHEAD STD',
  AHEAD_FULL: 'AHEAD FULL',
  FLANK: 'FLANK',
};

export const CombatArenaPage: React.FC<CombatArenaPageProps> = ({
  startConfig,
  onExitToCommandCenter,
}) => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameWorldEngine | null>(null);
  const sceneCtrlRef = useRef<SubmarineSceneController | null>(null);
  const seenAudioEventsRef = useRef<Set<string>>(new Set());
  const rewardsRecordedRef = useRef(false);

  const [snapshot, setSnapshot] = useState<WorldSnapshot | null>(null);
  const [viewMode, setViewMode] = useState<CameraViewMode>('orbit');
  const [periscopeZoom, setPeriscopeZoom] = useState<1 | 4 | 12>(1);
  const [periscopeSensor, setPeriscopeSensor] = useState<PeriscopeSensorMode>('optical');
  const [periscopeBearing, setPeriscopeBearing] = useState(0);
  const [spawnerOpen, setSpawnerOpen] = useState(false);
  const [debriefOpen, setDebriefOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => careerStore.getProfile().soundEnabled);

  const switchView = useCallback((nextView: CameraViewMode) => {
    const engine = engineRef.current;
    const ctrl = sceneCtrlRef.current;
    if (!engine) return;

    if (nextView === 'periscope') {
      const snap = engine.getSnapshot();
      if (!snap.player.periscopeRaised) {
        engine.togglePeriscope();
      }
      const selected = snap.vessels.find((v) => v.id === snap.selectedTargetId);
      if (selected) {
        ctrl?.snapPeriscopeToBearing(selected.bearingDeg);
      } else {
        ctrl?.snapPeriscopeToBearing(snap.player.headingDeg);
      }
    }
    ctrl?.setViewMode(nextView);
    setViewMode(nextView);
  }, []);

  // Initialize Simulation Engine & Three.js WebGL Controller
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new GameWorldEngine(startConfig);
    engineRef.current = engine;
    rewardsRecordedRef.current = false;

    let sceneCtrl: SubmarineSceneController | null = null;
    try {
      sceneCtrl = new SubmarineSceneController(host);
      sceneCtrlRef.current = sceneCtrl;
    } catch (err) {
      console.error('WebGL initialization fallback:', err);
      sceneCtrlRef.current = null;
    }

    const initialSnap = engine.getSnapshot();
    setSnapshot({
      ...initialSnap,
      player: {
        ...initialSnap.player,
        tubes: initialSnap.player.tubes.map((t) => ({ ...t })),
      },
      vessels: initialSnap.vessels.map((v) => ({ ...v })),
      projectiles: initialSnap.projectiles.map((pr) => ({ ...pr })),
      objectives: initialSnap.objectives.map((o) => ({ ...o })),
      recentEvents: [...initialSnap.recentEvents],
    });

    let animId = 0;
    let lastTime = performance.now();
    let uiSyncAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      engine.step(dt);
      const snap = engine.getSnapshot();
      sceneCtrl?.renderSnapshot(snap, dt);

      // Process sound & haptic triggers for new combat events
      soundEngine.updateAmbientReactorHum(
        snap.player.speedKnots,
        snap.player.cavitating,
        snap.paused || snap.missionStatus !== 'active',
      );

      for (const ev of snap.recentEvents) {
        if (seenAudioEventsRef.current.has(ev.id)) continue;
        seenAudioEventsRef.current.add(ev.id);
        if (ev.type === 'torpedo_launch') {
          soundEngine.playTorpedoLaunch();
          void platformService.impactLight();
        } else if (ev.type === 'missile_launch' || ev.type === 'missile_broach') {
          soundEngine.playMissileLaunch();
          void platformService.impactLight();
        } else if (ev.type === 'explosion_hit' || ev.type === 'vessel_sunk') {
          soundEngine.playExplosion(ev.magnitude ?? 1.0);
          void platformService.impactHeavy();
        } else if (ev.type === 'active_ping') {
          soundEngine.playActiveSonarPing(ev.severity === 'warning');
        } else if (ev.type === 'incoming_torpedo') {
          soundEngine.playTorpedoAlarm();
          void platformService.notifyWarning();
        } else if (ev.type === 'decoy_deployed') {
          soundEngine.playDecoyDeploy();
        }
      }

      if (snap.missionStatus !== 'active' && !rewardsRecordedRef.current) {
        rewardsRecordedRef.current = true;
        careerStore.recordCombatRewards({
          creditsEarned: snap.sessionCreditsEarned,
          tonnageSunk: snap.sessionTonnageSunk,
          shipsSunk: snap.sessionShipsSunk,
          completedMissionId: snap.missionStatus === 'victory' ? snap.missionId : undefined,
        });
        setDebriefOpen(true);
      }

      uiSyncAccum += dt;
      if (uiSyncAccum >= 0.08) {
        uiSyncAccum = 0;
        if (sceneCtrl) {
          setPeriscopeBearing(sceneCtrl.getPeriscopeBearingDeg());
        }
        setSnapshot({
          ...snap,
          player: {
            ...snap.player,
            tubes: snap.player.tubes.map((t) => ({ ...t })),
          },
          vessels: snap.vessels.map((v) => ({ ...v })),
          projectiles: snap.projectiles.map((p) => ({ ...p })),
          objectives: snap.objectives.map((o) => ({ ...o })),
          recentEvents: [...snap.recentEvents],
        });
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      soundEngine.updateAmbientReactorHum(0, false, true);
      sceneCtrl?.dispose();
      engineRef.current = null;
      sceneCtrlRef.current = null;
    };
  }, [startConfig]);

  // Desktop / Tablet Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      switch (e.key.toLowerCase()) {
        case 'w':
          engine.stepThrottle(1);
          break;
        case 's':
          engine.stepThrottle(-1);
          break;
        case 'a':
          engine.setRudderInput(-1);
          break;
        case 'd':
          engine.setRudderInput(1);
          break;
        case 'q':
          engine.adjustTargetDepth(-15);
          break;
        case 'e':
          engine.adjustTargetDepth(15);
          break;
        case ' ':
          e.preventDefault();
          engine.fireTorpedo();
          break;
        case 'h':
          engine.fireVlsMissile('ugm84_harpoon');
          break;
        case 't':
          engine.fireVlsMissile('tomahawk_strike');
          break;
        case 'p':
          engine.triggerActivePing();
          break;
        case 'c':
          engine.deployDecoy();
          break;
        case 'z':
          engine.toggleSilentRunning();
          break;
        case 'tab':
          e.preventDefault();
          engine.cycleSelectedTarget();
          break;
        case '1':
          switchView('orbit');
          break;
        case '2':
          switchView('periscope');
          break;
        case '3':
          switchView('sonar');
          break;
        case '4':
          switchView('weapon');
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (e.key.toLowerCase() === 'a' || e.key.toLowerCase() === 'd') {
        engine.setRudderInput(0);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [switchView]);

  const handleExtractPatrol = () => {
    const engine = engineRef.current;
    if (engine && !rewardsRecordedRef.current) {
      const snap = engine.getSnapshot();
      rewardsRecordedRef.current = true;
      careerStore.recordCombatRewards({
        creditsEarned: snap.sessionCreditsEarned,
        tonnageSunk: snap.sessionTonnageSunk,
        shipsSunk: snap.sessionShipsSunk,
      });
    }
    engine?.setPaused(true);
    setDebriefOpen(true);
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    soundEngine.setEnabled(next);
    const prof = careerStore.getProfile();
    careerStore.setAudioPreferences(next, prof.hapticsEnabled);
  };

  const p = snapshot?.player ?? null;
  const selectedTarget =
    snapshot?.vessels.find((v) => v.id === snapshot.selectedTargetId && !v.destroyed) ?? null;
  const selectedBp = selectedTarget ? VESSEL_BLUEPRINTS[selectedTarget.blueprintId] : null;
  const incomingTorpedoes =
    snapshot?.projectiles.filter((pr) => pr.ownerId !== 'player' && !pr.exploded) ?? [];
  const activeWireTorpedoes =
    snapshot?.projectiles.filter(
      (pr) => pr.ownerId === 'player' && pr.weaponType === 'mk48_torpedo' && pr.wireIntact,
    ) ?? [];
  const belowLayer =
    snapshot && p ? p.depthMeters > snapshot.thermoclineDepthMeters : false;

  return (
    <div
      className={`sr-arena-root ${viewMode === 'periscope' && periscopeSensor === 'flir' ? 'sr-flir-filter' : ''}`}
    >
      {/* 3D Three.js WebGL Viewport — always mounted so canvasHostRef is available on initial render */}
      <div ref={canvasHostRef} className="sr-canvas-host" />

      {snapshot && p && (
        <>
          {/* Tactical Sonar Map Fullscreen Station */}
          {viewMode === 'sonar' && (
            <TacticalSonarMap
              snapshot={snapshot}
              onSelectTarget={(id) => engineRef.current?.selectTarget(id)}
              onSetCourseHeading={(hdg) => engineRef.current?.setTargetHeading(hdg)}
            />
          )}

          {/* Photonic Attack Periscope Reticle & Controls */}
          {viewMode === 'periscope' && (
            <PeriscopeOverlay
              snapshot={snapshot}
              bearingDeg={periscopeBearing}
              zoom={periscopeZoom}
              sensorMode={periscopeSensor}
              selectedTarget={selectedTarget}
              onChangeZoom={(z) => {
                setPeriscopeZoom(z);
                sceneCtrlRef.current?.setPeriscopeZoom(z);
              }}
              onToggleSensorMode={() =>
                setPeriscopeSensor((prev) => (prev === 'optical' ? 'flir' : 'optical'))
              }
              onSnapToTarget={() => {
                if (selectedTarget) {
                  sceneCtrlRef.current?.snapPeriscopeToBearing(selectedTarget.bearingDeg);
                }
              }}
            />
          )}

      {/* HUD Overlay Layer */}
      <div className="sr-hud-layer">
        {/* TOP ROW: Submarine Telemetry + View Switcher + Mission/DEFCON Status */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 6,
            }}
          >
            {/* Own-Ship Telemetry Strip */}
            <div className="sr-hud-panel" style={{ display: 'flex', alignItems: 'center' }}>
              <div className="sr-telemetry-chip">
                <span className="sr-telemetry-label">HDG</span>
                <span className="sr-telemetry-value">
                  {String(Math.round(p.headingDeg)).padStart(3, '0')}°
                </span>
              </div>
              <div className="sr-telemetry-chip">
                <span className="sr-telemetry-label">SPD</span>
                <span
                  className="sr-telemetry-value"
                  style={{ color: p.cavitating ? '#fb923c' : '#f0f9ff' }}
                >
                  {p.speedKnots.toFixed(1)} kt {p.cavitating ? 'CAV!' : ''}
                </span>
              </div>
              <div className="sr-telemetry-chip">
                <span className="sr-telemetry-label">DEPTH ({belowLayer ? 'BELOW LYR' : 'ABOVE LYR'})</span>
                <span className="sr-telemetry-value" style={{ color: belowLayer ? '#38bdf8' : '#f0f9ff' }}>
                  {Math.round(p.depthMeters)}m → {p.targetDepthMeters}m
                </span>
              </div>
              <div className="sr-telemetry-chip">
                <span className="sr-telemetry-label">ACOUSTIC</span>
                <span className="sr-telemetry-value">{p.radiatedNoiseDb} dB</span>
              </div>
              <div className="sr-telemetry-chip">
                <span className="sr-telemetry-label">HULL</span>
                <span
                  className="sr-telemetry-value"
                  style={{
                    color:
                      p.hullIntegrity < p.maxHullIntegrity * 0.35
                        ? '#ef4444'
                        : '#4ade80',
                  }}
                >
                  {Math.round((p.hullIntegrity / p.maxHullIntegrity) * 100)}%
                </span>
              </div>
            </div>

            {/* Hybrid Camera View Switcher */}
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`sr-tactical-btn ${viewMode === 'orbit' ? 'active' : ''}`}
                onClick={() => switchView('orbit')}
              >
                3D SUB
              </button>
              <button
                type="button"
                className={`sr-tactical-btn ${viewMode === 'periscope' ? 'active' : ''}`}
                onClick={() => switchView('periscope')}
              >
                PERISCOPE
              </button>
              <button
                type="button"
                className={`sr-tactical-btn ${viewMode === 'sonar' ? 'active' : ''}`}
                onClick={() => switchView('sonar')}
              >
                SONAR MAP
              </button>
              {snapshot.followedProjectileId && (
                <button
                  type="button"
                  className={`sr-tactical-btn ${viewMode === 'weapon' ? 'active' : ''}`}
                  onClick={() => switchView('weapon')}
                >
                  WEAPON CAM
                </button>
              )}
              {snapshot.mode === 'sandbox' && (
                <button
                  type="button"
                  className="sr-tactical-btn fire"
                  onClick={() => setSpawnerOpen(true)}
                >
                  + SPAWN SHIPS
                </button>
              )}
              <button type="button" className="sr-tactical-btn" onClick={toggleSound}>
                {soundOn ? 'SFX ON' : 'MUTED'}
              </button>
              <button type="button" className="sr-tactical-btn danger" onClick={handleExtractPatrol}>
                EXTRACT
              </button>
            </div>
          </div>

          {/* Second Sub-Row: Target Tracking Card + Mode/DEFCON/Event Ticker */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            {/* Active Sonar Target Card */}
            <div
              className="sr-hud-panel sr-pointer-auto"
              style={{ padding: '6px 11px', minWidth: 250, maxWidth: 360 }}
            >
              {selectedTarget ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
                  <div>
                    <div className="sr-mono" style={{ fontSize: 10, color: '#67e8f9' }}>
                      LOCKED CONTACT • BRG {String(selectedTarget.bearingDeg).padStart(3, '0')}° •{' '}
                      {(selectedTarget.rangeMeters / 1000).toFixed(2)} KM
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      {selectedTarget.classified
                        ? `${selectedTarget.name} (${selectedBp?.classification})`
                        : `UNCLASSIFIED SONAR CONTACT (${Math.round(selectedTarget.sonarQuality)}% TMA)`}
                    </div>
                    <div className="sr-mono" style={{ fontSize: 10, color: '#94a3b8' }}>
                      SPD {selectedTarget.speedKnots.toFixed(0)} kt • DEP{' '}
                      {Math.round(selectedTarget.depthMeters)}m • HULL{' '}
                      {Math.round((selectedTarget.hull / selectedTarget.maxHull) * 100)}%
                    </div>
                  </div>
                  <button
                    type="button"
                    className="sr-tactical-btn"
                    onClick={() => engineRef.current?.cycleSelectedTarget()}
                  >
                    NEXT TGT
                  </button>
                </div>
              ) : (
                <div className="sr-mono" style={{ fontSize: 11, color: '#94a3b8' }}>
                  NO TARGET LOCKED — TAP PING OR SONAR MAP
                </div>
              )}
            </div>

            {/* Incoming Torpedo Alert OR Status/Radio Ticker */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
              <div className="sr-hud-panel sr-mono" style={{ padding: '5px 10px', fontSize: 11 }}>
                {snapshot.mode === 'open_world' && (
                  <span style={{ color: snapshot.defcon <= 2 ? '#f87171' : '#38bdf8' }}>
                    DEFCON {snapshot.defcon} • SUNK: {snapshot.sessionShipsSunk} (
                    {(snapshot.sessionTonnageSunk / 1000).toFixed(0)}k TONS) • +{snapshot.sessionCreditsEarned} CR
                  </span>
                )}
                {snapshot.mode === 'ww3_mission' && snapshot.objectives[0] && (
                  <span style={{ color: '#fde047' }}>
                    WW3 OBJECTIVE: {snapshot.objectives[0].currentCount} /{' '}
                    {snapshot.objectives[0].requiredCount} PRIMARY TARGETS SUNK
                  </span>
                )}
                {snapshot.mode === 'sandbox' && (
                  <span style={{ color: '#67e8f9' }}>
                    FREE-ROAM SANDBOX • SUNK: {snapshot.sessionShipsSunk} SHIPS
                  </span>
                )}
              </div>

              {incomingTorpedoes.length > 0 && (
                <div
                  className="sr-hud-panel sr-mono sr-alert-blink"
                  style={{
                    padding: '6px 12px',
                    background: 'rgba(153, 27, 27, 0.9)',
                    borderColor: '#ef4444',
                    color: '#fee2e2',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  ⚠ {incomingTorpedoes.length} INCOMING TORPEDO IN THE WATER! DEPLOY DECOY & EVADE!
                </div>
              )}

              {snapshot.recentEvents[0] && (
                <div
                  className="sr-hud-panel sr-mono"
                  style={{
                    padding: '4px 10px',
                    fontSize: 10,
                    maxWidth: 420,
                    color:
                      snapshot.recentEvents[0].severity === 'critical'
                        ? '#fca5a5'
                        : snapshot.recentEvents[0].severity === 'success'
                          ? '#86efac'
                          : '#bae6fd',
                  }}
                >
                  {snapshot.recentEvents[0].message}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* BOTTOM ROW: Dual-Thumb Mobile Helm/Dive Console (Left) & Weapons/Sonar Console (Right) */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          {/* LEFT: Helm Rudder, Propulsion Throttle & Dive Depth */}
          <div
            className="sr-hud-panel sr-pointer-auto"
            style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}
          >
            {/* Rudder Steering */}
            <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
              <button
                type="button"
                className="sr-tactical-btn"
                onPointerDown={() => engineRef.current?.setRudderInput(-1)}
                onPointerUp={() => engineRef.current?.setRudderInput(0)}
                onPointerLeave={() => engineRef.current?.setRudderInput(0)}
              >
                ◄ PORT
              </button>
              <button
                type="button"
                className="sr-tactical-btn"
                onClick={() => {
                  engineRef.current?.setRudderInput(0);
                  engineRef.current?.setTargetHeading(p.headingDeg);
                }}
              >
                STEADY
              </button>
              <button
                type="button"
                className="sr-tactical-btn"
                onPointerDown={() => engineRef.current?.setRudderInput(1)}
                onPointerUp={() => engineRef.current?.setRudderInput(0)}
                onPointerLeave={() => engineRef.current?.setRudderInput(0)}
              >
                STBD ►
              </button>
              <button
                type="button"
                className={`sr-tactical-btn ${p.silentRunning ? 'active' : ''}`}
                onClick={() => engineRef.current?.toggleSilentRunning()}
              >
                {p.silentRunning ? 'SILENT ON' : 'SILENT'}
              </button>
            </div>

            {/* Throttle & Depth Quick Controls */}
            <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="sr-tactical-btn"
                onClick={() => engineRef.current?.stepThrottle(-1)}
              >
                SPD -
              </button>
              <span
                className="sr-mono"
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  minWidth: 82,
                  textAlign: 'center',
                  color: '#67e8f9',
                }}
              >
                {THROTTLE_SHORT[p.throttle]}
              </span>
              <button
                type="button"
                className="sr-tactical-btn"
                onClick={() => engineRef.current?.stepThrottle(1)}
              >
                SPD +
              </button>

              <button
                type="button"
                className="sr-tactical-btn"
                onClick={() => engineRef.current?.setTargetDepth(16)}
              >
                16m PD
              </button>
              <button
                type="button"
                className="sr-tactical-btn"
                onClick={() =>
                  engineRef.current?.setTargetDepth(snapshot.thermoclineDepthMeters + 30)
                }
              >
                DEEP LYR
              </button>
              <button
                type="button"
                className="sr-tactical-btn"
                onClick={() => engineRef.current?.adjustTargetDepth(-20)}
              >
                UP 20m
              </button>
              <button
                type="button"
                className="sr-tactical-btn"
                onClick={() => engineRef.current?.adjustTargetDepth(20)}
              >
                DIVE 20m
              </button>
            </div>
          </div>

          {/* RIGHT: Torpedo Tubes, Wire Guidance, VLS Missiles, Active Ping & Decoy */}
          <div
            className="sr-hud-panel sr-pointer-auto"
            style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}
          >
            {/* Torpedo Tube Status Indicators & Wire Steering */}
            <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
              {p.tubes.map((t) => (
                <span
                  key={t.index}
                  className="sr-mono"
                  style={{
                    fontSize: 10,
                    padding: '2px 6px',
                    borderRadius: 4,
                    background: t.ready ? 'rgba(34, 197, 94, 0.22)' : 'rgba(245, 158, 11, 0.2)',
                    border: `1px solid ${t.ready ? '#22c55e' : '#f59e0b'}`,
                    color: t.ready ? '#86efac' : '#fde68a',
                  }}
                >
                  T{t.index} {t.ready ? 'RDY' : `${Math.ceil(t.reloadRemainingSec)}s`}
                </span>
              ))}

              {activeWireTorpedoes.length > 0 && (
                <>
                  <button
                    type="button"
                    className="sr-tactical-btn active"
                    onClick={() => engineRef.current?.steerWireTorpedoes(-12)}
                  >
                    WIRE ◄
                  </button>
                  <button
                    type="button"
                    className="sr-tactical-btn active"
                    onClick={() => engineRef.current?.steerWireTorpedoes(12)}
                  >
                    WIRE ►
                  </button>
                </>
              )}
            </div>

            {/* Primary Weapon Fire & Countermeasure Triggers */}
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="sr-tactical-btn"
                disabled={p.activePingCooldownSec > 0}
                onClick={() => engineRef.current?.triggerActivePing()}
              >
                PING {p.activePingCooldownSec > 0 ? `${Math.ceil(p.activePingCooldownSec)}s` : ''}
              </button>

              <button
                type="button"
                className="sr-tactical-btn"
                disabled={p.decoyCooldownSec > 0 || (!snapshot.sandbox.infiniteAmmo && p.decoyReserve <= 0)}
                onClick={() => engineRef.current?.deployDecoy()}
              >
                DECOY ({snapshot.sandbox.infiniteAmmo ? '∞' : p.decoyReserve})
              </button>

              <button
                type="button"
                className="sr-tactical-btn"
                disabled={
                  p.vlsCooldownSec > 0 || (!snapshot.sandbox.infiniteAmmo && p.harpoonReserve <= 0)
                }
                onClick={() => engineRef.current?.fireVlsMissile('ugm84_harpoon')}
              >
                HARPOON ({snapshot.sandbox.infiniteAmmo ? '∞' : p.harpoonReserve})
              </button>

              <button
                type="button"
                className="sr-tactical-btn"
                disabled={
                  p.vlsCooldownSec > 0 || (!snapshot.sandbox.infiniteAmmo && p.tomahawkReserve <= 0)
                }
                onClick={() => engineRef.current?.fireVlsMissile('tomahawk_strike')}
              >
                TOMAHAWK ({snapshot.sandbox.infiniteAmmo ? '∞' : p.tomahawkReserve})
              </button>

              <button
                type="button"
                className="sr-tactical-btn fire"
                disabled={!p.tubes.some((t) => t.ready)}
                onClick={() => engineRef.current?.fireTorpedo()}
              >
                FIRE MK-48 ({snapshot.sandbox.infiniteAmmo ? '∞' : p.torpedoReserve})
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sandbox Spawner & Environment Drawer */}
      <SandboxSpawnerModal
        isOpen={spawnerOpen}
        settings={snapshot.sandbox}
        onClose={() => setSpawnerOpen(false)}
        onSpawnVessel={(bpId, count) => engineRef.current?.spawnSandboxVessel(bpId, count)}
        onSpawnCarrierGroup={() => engineRef.current?.spawnCarrierStrikeGroup()}
        onUpdateSettings={(patch) => engineRef.current?.updateSandboxSettings(patch)}
      />

      {/* Patrol / WW3 Mission Debrief Overlay */}
      {debriefOpen && (
        <div
          className="sr-pointer-auto"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 30,
            background: 'rgba(2, 8, 19, 0.86)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div
            className="sr-glass-card"
            style={{
              maxWidth: 460,
              width: '100%',
              padding: 24,
              textAlign: 'center',
              border: '1px solid rgba(0, 229, 255, 0.45)',
            }}
          >
            <div className="sr-badge-pill" style={{ marginBottom: 10 }}>
              {snapshot.missionStatus === 'failed'
                ? 'SUBMARINE LOST IN ACTION'
                : snapshot.missionStatus === 'victory'
                  ? 'WW3 MISSION ACCOMPLISHED'
                  : 'PATROL EXTRACTION COMPLETE'}
            </div>
            <h2 style={{ margin: '6px 0 14px', fontSize: 22 }}>AFTER-ACTION REPORT</h2>
            <div
              className="sr-mono"
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 10,
                marginBottom: 20,
                textAlign: 'left',
                background: 'rgba(3, 15, 31, 0.75)',
                padding: 14,
                borderRadius: 10,
              }}
            >
              <div>VESSELS SUNK:</div>
              <div style={{ textAlign: 'right', color: '#38bdf8' }}>{snapshot.sessionShipsSunk}</div>
              <div>TONNAGE SUNK:</div>
              <div style={{ textAlign: 'right', color: '#38bdf8' }}>
                {snapshot.sessionTonnageSunk.toLocaleString()} TONS
              </div>
              <div>CREDITS EARNED:</div>
              <div style={{ textAlign: 'right', color: '#4ade80' }}>
                +{snapshot.sessionCreditsEarned.toLocaleString()} CR
              </div>
              <div>HULL INTEGRITY:</div>
              <div style={{ textAlign: 'right' }}>
                {Math.round((p.hullIntegrity / p.maxHullIntegrity) * 100)}%
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              {snapshot.missionStatus === 'active' && (
                <button
                  type="button"
                  className="sr-tactical-btn"
                  onClick={() => {
                    engineRef.current?.setPaused(false);
                    setDebriefOpen(false);
                  }}
                >
                  RESUME PATROL
                </button>
              )}
              <button
                type="button"
                className="sr-tactical-btn active"
                onClick={onExitToCommandCenter}
              >
                RETURN TO NAVAL COMMAND
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
