import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CornerMiniSonar,
  FloatingTargetMarkers,
  type FloatingTargetMarkersHandle,
  InteractiveCompassDial,
  InteractiveDepthLadder,
  ModernTelegraphThrottle,
} from '@/components/ModernCrashDiveControls';
import { PeriscopeOverlay } from '@/components/PeriscopeOverlay';
import { SandboxSpawnerModal } from '@/components/SandboxSpawnerModal';
import { TacticalSonarMap } from '@/components/TacticalSonarMap';
import { WorldOceanGlobeMap } from '@/components/WorldOceanGlobeMap';
import { GameWorldEngine, type EngineStartConfig } from '@/game/GameWorldEngine';
import { VESSEL_BLUEPRINTS } from '@/game/data/vessels';
import { shortestAngleDeltaDeg } from '@/game/physics';
import {
  SubmarineSceneController,
  type ProjectedVesselMarker,
} from '@/game/renderer/SubmarineSceneController';
import { careerStore } from '@/services/careerStore';
import { platformService } from '@/services/platformService';
import { soundEngine } from '@/services/soundEngine';
import type {
  CameraViewMode,
  PeriscopeSensorMode,
  WorldSnapshot,
} from '@/types/game';

interface CombatArenaPageProps {
  startConfig: EngineStartConfig;
  onExitToCommandCenter: () => void;
}

export const CombatArenaPage: React.FC<CombatArenaPageProps> = ({
  startConfig,
  onExitToCommandCenter,
}) => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const markersOverlayRef = useRef<FloatingTargetMarkersHandle | null>(null);
  const engineRef = useRef<GameWorldEngine | null>(null);
  const sceneCtrlRef = useRef<SubmarineSceneController | null>(null);
  const seenAudioEventsRef = useRef<Set<string>>(new Set());
  const rewardsRecordedRef = useRef(false);
  const timeScaleRef = useRef<1 | 2 | 4>(1);
  const viewModeRef = useRef<CameraViewMode>('orbit');
  const autoWeaponCamRef = useRef(false);

  const [snapshot, setSnapshot] = useState<WorldSnapshot | null>(null);
  const [projectedMarkers, setProjectedMarkers] = useState<ProjectedVesselMarker[]>([]);
  const [orbitIsOffset, setOrbitIsOffset] = useState(false);
  const [viewMode, setViewMode] = useState<CameraViewMode>('orbit');
  const [timeScale, setTimeScale] = useState<1 | 2 | 4>(1);
  const [periscopeZoom, setPeriscopeZoom] = useState<1 | 4 | 12>(1);
  const [periscopeSensor, setPeriscopeSensor] = useState<PeriscopeSensorMode>('optical');
  const [periscopeBearing, setPeriscopeBearing] = useState(0);
  const [spawnerOpen, setSpawnerOpen] = useState(false);
  const [nukeMenuOpen, setNukeMenuOpen] = useState(false);
  const [nukeWitnessActive, setNukeWitnessActive] = useState(false);
  const [nukeFlashAlpha, setNukeFlashAlpha] = useState(0);
  const [debriefOpen, setDebriefOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => careerStore.getProfile().soundEnabled);

  const changeTimeScale = (scale: 1 | 2 | 4) => {
    timeScaleRef.current = scale;
    setTimeScale(scale);
  };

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
    if (nextView !== 'weapon') {
      autoWeaponCamRef.current = false;
    }
    ctrl?.setViewMode(nextView);
    viewModeRef.current = nextView;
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
      sceneCtrl = new SubmarineSceneController(
        host,
        startConfig.domain ?? 'naval',
        (pickedVesselId) => {
          engine.selectTarget(pickedVesselId);
          void platformService.impactLight();
        },
        (pickedLandId) => {
          engine.selectLandTarget(pickedLandId);
          void platformService.impactLight();
        },
      );
      sceneCtrl.setMarkersFrameListener((liveMarkers) => {
        markersOverlayRef.current?.syncPositions(liveMarkers);
      });
      sceneCtrlRef.current = sceneCtrl;
    } catch (err) {
      console.error('WebGL initialization fallback:', err);
      sceneCtrlRef.current = null;
    }

    const initialSnap = engine.getSnapshot();
    setSnapshot({
      ...initialSnap,
      globe: {
        ...initialSnap.globe,
        globalConvoys: initialSnap.globe.globalConvoys.map((c) => ({ ...c })),
      },
      player: {
        ...initialSnap.player,
        tubes: initialSnap.player.tubes.map((t) => ({ ...t })),
      },
      vessels: initialSnap.vessels.map((v) => ({ ...v })),
      landTargets: initialSnap.landTargets.map((lt) => ({ ...lt })),
      projectiles: initialSnap.projectiles.map((pr) => ({ ...pr })),
      objectives: initialSnap.objectives.map((o) => ({ ...o })),
      recentEvents: [...initialSnap.recentEvents],
    });

    let animId = 0;
    let lastTime = performance.now();
    let uiSyncAccum = 0;

    const tick = (now: number) => {
      const realDt = Math.min(0.06, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Step physics sub-steps cleanly when time compression (2x / 4x) is active
      const steps = timeScaleRef.current;
      for (let s = 0; s < steps; s++) {
        engine.step(realDt);
      }
      const snap = engine.getSnapshot();

      // Crash Dive-style Periscope TDC Solution boost when aiming crosshairs near a ship!
      if (
        viewModeRef.current === 'periscope' &&
        sceneCtrl &&
        (snap.domain === 'space' || snap.player.depthMeters <= 22.5) &&
        !snap.paused
      ) {
        const scopeBrg = sceneCtrl.getPeriscopeBearingDeg();
        for (const v of snap.vessels) {
          if (v.destroyed) continue;
          if (Math.abs(shortestAngleDeltaDeg(scopeBrg, v.bearingDeg)) <= 5.5) {
            v.sonarQuality = Math.min(100, v.sonarQuality + realDt * 45);
            v.detected = true;
            if (v.sonarQuality >= 55) v.classified = true;
          }
        }
      }

      sceneCtrl?.renderSnapshot(snap, realDt);

      // Process sound & haptic triggers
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
        } else if (ev.type === 'nuclear_launch') {
          soundEngine.playNuclearLaunch();
          void platformService.impactHeavy();
        } else if (ev.type === 'nuclear_detonation') {
          if (timeScaleRef.current > 1) {
            timeScaleRef.current = 1;
            setTimeScale(1);
          }
          soundEngine.playNuclearDetonation();
          void platformService.impactHeavy();
          setNukeFlashAlpha(0.36);
        } else if (ev.type === 'explosion_hit' || ev.type === 'vessel_sunk') {
          soundEngine.playExplosion(ev.magnitude ?? 1.0);
          void platformService.impactHeavy();
        } else if (ev.type === 'active_ping') {
          soundEngine.playActiveSonarPing(ev.severity === 'warning');
        } else if (ev.type === 'incoming_torpedo') {
          // Automatically drop out of time compression on incoming torpedo!
          if (timeScaleRef.current > 1) {
            timeScaleRef.current = 1;
            setTimeScale(1);
          }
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

      uiSyncAccum += realDt;
      if (uiSyncAccum >= 0.11) {
        uiSyncAccum = 0;
        if (sceneCtrl) {
          setPeriscopeBearing(sceneCtrl.getPeriscopeBearingDeg());
          if (viewModeRef.current === 'periscope') {
            setProjectedMarkers(sceneCtrl.getProjectedMarkers());
          }
          setOrbitIsOffset(sceneCtrl.isOrbitOffset());
          setNukeWitnessActive(sceneCtrl.hasActiveNukeWitness());
        }
        if (
          viewModeRef.current === 'weapon' &&
          autoWeaponCamRef.current &&
          !snap.followedProjectileId &&
          !sceneCtrl?.hasActiveNukeWitness()
        ) {
          autoWeaponCamRef.current = false;
          sceneCtrl?.setViewMode('orbit');
          viewModeRef.current = 'orbit';
          setViewMode('orbit');
        }
        setNukeFlashAlpha((prev) => (prev > 0.01 ? Math.max(0, prev - 0.16) : 0));
        setSnapshot({
          ...snap,
          globe: {
            ...snap.globe,
            globalConvoys: snap.globe.globalConvoys.map((c) => ({ ...c })),
          },
          player: {
            ...snap.player,
            tubes: snap.player.tubes.map((t) => ({ ...t })),
          },
          vessels: snap.vessels.map((v) => ({ ...v })),
          landTargets: snap.landTargets.map((lt) => ({ ...lt })),
          projectiles: snap.projectiles.map((pr) => ({ ...pr })),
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

  // Desktop / Tablet Keyboard Controls (WASD + Arrows + Hotkeys)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      switch (e.key.toLowerCase()) {
        case 'w':
        case 'arrowup':
          engine.stepThrottle(1);
          break;
        case 's':
        case 'arrowdown':
          engine.stepThrottle(-1);
          break;
        case 'a':
        case 'arrowleft':
          engine.setRudderInput(-1);
          break;
        case 'd':
        case 'arrowright':
          engine.setRudderInput(1);
          break;
        case 'q':
          engine.adjustTargetDepth(-15);
          break;
        case 'e':
          engine.adjustTargetDepth(15);
          break;
        case 'x':
          engine.crashDive();
          break;
        case ' ':
          e.preventDefault();
          engine.fireTorpedo();
          break;
        case 'h':
          handleLaunchMissile('ugm84_harpoon');
          break;
        case 't':
          handleLaunchMissile('tomahawk_strike');
          break;
        case 'n':
          handleLaunchNuke();
          break;
        case 'p':
          engine.triggerActivePing();
          break;
        case 'c':
          engine.deployDecoy();
          break;
        case 'z':
        case 'k':
          if (engine.getSnapshot().domain === 'space') {
            engine.toggleCloak();
          } else {
            engine.toggleCaterpillarDrive();
          }
          break;
        case 'm':
        case '5':
          if (engine.getSnapshot().domain === 'naval') {
            switchView(viewModeRef.current === 'world_map' ? 'orbit' : 'world_map');
          }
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
      const k = e.key.toLowerCase();
      if (k === 'a' || k === 'd' || k === 'arrowleft' || k === 'arrowright') {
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

  const handleLaunchMissile = (weaponType: 'ugm84_harpoon' | 'tomahawk_strike') => {
    const engine = engineRef.current;
    if (!engine) return;
    const snap = engine.getSnapshot();
    if (snap.domain !== 'space' && snap.player.depthMeters > 55) {
      engine.setTargetDepth(42);
    }
    engine.fireVlsMissile(weaponType);
  };

  const handleLaunchNuke = (explicitTargetId?: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    const snap = engine.getSnapshot();
    if (snap.domain !== 'space' && snap.player.depthMeters > 68) {
      engine.setTargetDepth(42);
    }
    const res = engine.fireNuclearMissile(explicitTargetId);
    if (res.projectile) {
      setNukeMenuOpen(false);
      autoWeaponCamRef.current = true;
      // Automatically engage SLBM / Orbital MIRV Nuke-Cam so the player watches boost, re-entry & detonation!
      switchView('weapon');
    }
  };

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
  const isSpace = snapshot?.domain === 'space';
  const activeNuclearProj =
    snapshot?.projectiles.find((pr) => pr.weaponType === 'trident_nuke' && !pr.exploded) ?? null;
  const selectedLandObj =
    snapshot?.selectedLandTargetId === '__FLEET__'
      ? null
      : snapshot?.landTargets.find((lt) => lt.id === snapshot.selectedLandTargetId) ??
        snapshot?.landTargets[0] ??
        null;
  const nukeTargetName =
    snapshot?.selectedLandTargetId === '__FLEET__'
      ? selectedTarget?.classified
        ? `FLEET: ${selectedTarget.name}`
        : 'LOCKED FLEET CONTACT'
      : selectedLandObj?.name ?? (isSpace ? 'Moon / Earth Colony' : 'Mainland Target');

  return (
    <div
      className={`sr-arena-root ${viewMode === 'periscope' && periscopeSensor === 'flir' ? 'sr-flir-filter' : ''}`}
    >
      {/* 3D Three.js WebGL Viewport */}
      <div ref={canvasHostRef} className="sr-canvas-host" />

      {/* Thermonuclear White-Gold Flash Overlay */}
      {nukeFlashAlpha > 0 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 45,
            pointerEvents: 'none',
            background:
              'radial-gradient(circle, rgba(255,253,240,0.98) 0%, rgba(254,215,170,0.72) 55%, rgba(234,88,12,0.35) 100%)',
            opacity: nukeFlashAlpha,
            transition: 'opacity 90ms linear',
          }}
        />
      )}

      {snapshot && p && (
        <>
          {/* Periscope / Optics 60-FPS Target Brackets & Life Bars (NEVER shown in 3D mode!) */}
          {viewMode === 'periscope' && (
            <FloatingTargetMarkers
              ref={markersOverlayRef}
              markers={projectedMarkers}
              onSelectTarget={(id) => engineRef.current?.selectTarget(id)}
              onSelectLandTarget={(id) => engineRef.current?.selectLandTarget(id)}
            />
          )}

          {/* Fullscreen Interactive Tactical Sonar Map */}
          {viewMode === 'sonar' && (
            <TacticalSonarMap
              snapshot={snapshot}
              onSelectTarget={(id) => engineRef.current?.selectTarget(id)}
              onSelectLandTarget={(id) => engineRef.current?.selectLandTarget(id)}
              onSetCourseHeading={(hdg) => engineRef.current?.setTargetHeading(hdg)}
            />
          )}

          {/* Crash Dive-Style Real-World Global Ocean Navigation Chart (Atlantic, Britain, France & All Seas) */}
          {!isSpace && viewMode === 'world_map' && (
            <WorldOceanGlobeMap
              mode="live"
              snapshot={snapshot}
              onPlotCourse={(lat, lon, label) => {
                engineRef.current?.plotGlobalCourse(lat, lon, label);
              }}
              onRelocateHere={(lat, lon, label) => {
                engineRef.current?.relocateToGlobalCoordinates(lat, lon, label);
              }}
              onInterceptConvoy={(convoyId) => {
                engineRef.current?.interceptGlobalConvoy(convoyId);
              }}
              onStepChartTransit={(mins) =>
                engineRef.current ? engineRef.current.stepGlobalChartTransit(mins) : null
              }
              onReturnTo3D={() => switchView('orbit')}
            />
          )}

          {/* AN/BVS-1 Photonic Attack Periscope Reticle, Target Info & LIFE Bar */}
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
                setPeriscopeSensor((prev) => {
                  const next = prev === 'optical' ? 'flir' : 'optical';
                  sceneCtrlRef.current?.setSensorMode(next);
                  return next;
                })
              }
              onSnapToTarget={() => {
                if (selectedTarget) {
                  sceneCtrlRef.current?.snapPeriscopeToBearing(selectedTarget.bearingDeg);
                }
              }}
              onAlignBowToTarget={() => {
                if (selectedTarget) {
                  engineRef.current?.setTargetHeading(selectedTarget.bearingDeg);
                }
              }}
              onCycleTarget={() => engineRef.current?.cycleSelectedTarget()}
            />
          )}

          {/* MAIN CRASH-DIVE MODERN SSN HUD OVERLAY */}
          <div className="sr-hud-layer">
            {/* TOP BAR: Target Fire-Control Card (Periscope/Sonar ONLY) + Status/Time-Scale (Center) + Mini-Sonar (Right) */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
            {/* Left: Locked Target TDC & LIFE Card (hidden in 3D mode!) + Classified VLF/Tightbeam EAM Orders */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 385, minWidth: 160 }}>
              {(viewMode === 'periscope' || viewMode === 'sonar') && (
              <div
                className="sr-hud-panel sr-pointer-auto"
                style={{ padding: '8px 12px', minWidth: 265, maxWidth: 385 }}
              >
                {selectedTarget ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <span className="sr-mono" style={{ fontSize: 10, color: '#67e8f9' }}>
                        BRG {String(selectedTarget.bearingDeg).padStart(3, '0')}° • RNG{' '}
                        {(selectedTarget.rangeMeters / 1000).toFixed(2)} KM
                      </span>
                      <span
                        className="sr-mono"
                        style={{
                          fontSize: 10,
                          color: selectedTarget.sonarQuality >= 75 ? '#4ade80' : '#fbbf24',
                        }}
                      >
                        LIFE {Math.max(0, Math.round((selectedTarget.hull / Math.max(1, selectedTarget.maxHull)) * 100))}% • TDC {Math.round(selectedTarget.sonarQuality)}%
                      </span>
                    </div>

                    <div style={{ fontSize: 13, fontWeight: 700, color: '#f8fafc' }}>
                      {selectedTarget.classified
                        ? `${selectedTarget.name} (${selectedBp?.classification})`
                        : `UNCLASSIFIED CONTACT (${selectedTarget.category.toUpperCase()})`}
                    </div>

                    {/* Hull Integrity (LIFE) & TDC Controls */}
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <div
                        style={{
                          flex: 1,
                          height: 6,
                          background: 'rgba(255,255,255,0.14)',
                          borderRadius: 3,
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.max(0, Math.round((selectedTarget.hull / Math.max(1, selectedTarget.maxHull)) * 100))}%`,
                            height: '100%',
                            background:
                              selectedTarget.hull / Math.max(1, selectedTarget.maxHull) > 0.6
                                ? '#4ade80'
                                : selectedTarget.hull / Math.max(1, selectedTarget.maxHull) > 0.3
                                  ? '#fbbf24'
                                  : '#ef4444',
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        className="sr-tactical-btn active"
                        style={{ padding: '3px 7px', fontSize: 9.5 }}
                        onClick={() => engineRef.current?.setTargetHeading(selectedTarget.bearingDeg)}
                      >
                        ALIGN BOW
                      </button>
                      <button
                        type="button"
                        className="sr-tactical-btn"
                        style={{ padding: '3px 7px', fontSize: 9.5 }}
                        onClick={() => engineRef.current?.cycleSelectedTarget()}
                      >
                        NEXT ▸
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="sr-mono" style={{ fontSize: 11, color: '#94a3b8' }}>
                    AIM SCOPE OR TAP CONTACT TO VIEW SHIP INFO & LIFE
                  </div>
                )}
              </div>
              )}

              {/* Realistic Classified VLF EAM / Quantum Tightbeam Orders Dispatch Card */}
              {snapshot.activeOrder && !snapshot.activeOrder.completed && (
                <div
                  className="sr-hud-panel sr-pointer-auto"
                  style={{
                    padding: '8px 11px',
                    borderLeft: `3px solid ${
                      snapshot.activeOrder.kind === 'nuke_city_close' ? '#f97316' : '#facc15'
                    }`,
                    background: 'rgba(6, 14, 28, 0.90)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                  }}
                >
                  <div
                    className="sr-mono"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 9.5,
                      color: '#fbbf24',
                      letterSpacing: '0.05em',
                    }}
                  >
                    <span>📡 {snapshot.activeOrder.precedence}</span>
                    <span>AUTH: {snapshot.activeOrder.authCode}</span>
                  </div>
                  <div className="sr-mono" style={{ fontSize: 9, color: '#94a3b8' }}>
                    FROM: {snapshot.activeOrder.issuer} • +{snapshot.activeOrder.rewardCredits} CR
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#fef08a' }}>
                    {snapshot.activeOrder.title}
                  </div>
                  <div
                    className="sr-mono"
                    style={{ fontSize: 9.8, color: '#cbd5e1', lineHeight: 1.38 }}
                  >
                    {snapshot.activeOrder.directiveText}
                  </div>

                  {/* Live Bearing, Range & Close-In Nuclear Launch Basket Telemetry */}
                  <div
                    className="sr-mono"
                    style={{
                      fontSize: 10,
                      padding: '4px 7px',
                      borderRadius: 5,
                      background:
                        snapshot.activeOrder.kind === 'nuke_city_close'
                          ? snapshot.activeOrder.inLaunchBasket
                            ? 'rgba(22, 163, 74, 0.28)'
                            : 'rgba(180, 83, 9, 0.26)'
                          : 'rgba(14, 165, 233, 0.16)',
                      color:
                        snapshot.activeOrder.kind === 'nuke_city_close'
                          ? snapshot.activeOrder.inLaunchBasket
                            ? '#86efac'
                            : '#fde68a'
                          : '#7dd3fc',
                      fontWeight: 700,
                    }}
                  >
                    BRG {String(snapshot.activeOrder.bearingDeg).padStart(3, '0')}° • RNG{' '}
                    {(snapshot.activeOrder.currentRangeMeters / 1000).toFixed(2)} KM
                    {snapshot.activeOrder.kind === 'nuke_city_close' &&
                      (snapshot.activeOrder.inLaunchBasket
                        ? ' • ✔ IN LAUNCH BASKET!'
                        : ` • CLOSE TO ≤${((snapshot.activeOrder.maxLaunchRangeMeters ?? 2650) / 1000).toFixed(1)} KM`)}
                  </div>

                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="sr-tactical-btn active"
                      style={{ padding: '3px 7px', fontSize: 9.5 }}
                      onClick={() =>
                        engineRef.current?.setTargetHeading(snapshot.activeOrder!.bearingDeg)
                      }
                    >
                      STEER TO ORDER
                    </button>
                    {snapshot.activeOrder.kind === 'nuke_city_close' &&
                      snapshot.activeOrder.inLaunchBasket && (
                        <button
                          type="button"
                          className="sr-tactical-btn fire"
                          style={{ padding: '3px 8px', fontSize: 9.5 }}
                          onClick={() =>
                            handleLaunchNuke(snapshot.activeOrder!.targetLandId)
                          }
                        >
                          ☢ EXECUTE EAM NUKE
                        </button>
                      )}
                    <button
                      type="button"
                      className="sr-tactical-btn"
                      style={{ padding: '3px 6px', fontSize: 9 }}
                      onClick={() => engineRef.current?.requestNewOrder('hunt_cargo')}
                    >
                      📦 CARGO
                    </button>
                    <button
                      type="button"
                      className="sr-tactical-btn"
                      style={{ padding: '3px 6px', fontSize: 9 }}
                      onClick={() => engineRef.current?.requestNewOrder('nuke_city_close')}
                    >
                      ☢ CITY EAM
                    </button>
                  </div>
                </div>
              )}
            </div>

              {/* Center: Hull Status, DEFCON/Mission Banner, Time Compression & Extract */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                <div
                  className="sr-hud-panel sr-pointer-auto"
                  style={{
                    padding: '5px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <span className="sr-mono" style={{ fontSize: 11, fontWeight: 700, color: '#4ade80' }}>
                    HULL {Math.round((p.hullIntegrity / p.maxHullIntegrity) * 100)}%
                  </span>
                  <span
                    className="sr-mono"
                    style={{
                      fontSize: 10,
                      color: (isSpace ? p.cloaked : p.caterpillarDrive || p.silentRunning)
                        ? '#38bdf8'
                        : p.cloakCooldownSec > 0
                          ? '#fbbf24'
                          : '#fca5a5',
                    }}
                  >
                    {(isSpace ? p.cloaked : p.caterpillarDrive || p.silentRunning)
                      ? isSpace
                        ? '👻 PHASE-CLOAKED (UNDETECTABLE)'
                        : '🔇 CATERPILLAR MHD (UNDETECTABLE)'
                      : p.cloakCooldownSec > 0
                        ? isSpace
                          ? `⚠ EXPOSED • CLOAK IN ${p.cloakCooldownSec.toFixed(1)}s`
                          : `⚠ TRANSIENT • MHD IN ${p.cloakCooldownSec.toFixed(1)}s`
                        : `EXPOSED (${p.radiatedNoiseDb}dB)`}
                  </span>

                  {(!snapshot.activeOrder || snapshot.activeOrder.completed) && (
                    <button
                      type="button"
                      className="sr-tactical-btn fire"
                      style={{ padding: '3px 8px', fontSize: 10 }}
                      onClick={() => engineRef.current?.requestNewOrder()}
                    >
                      📡 RECEIVE ORDERS
                    </button>
                  )}

                  {/* Crash Dive Time Dilation: 1x / 2x / 4x */}
                  <div style={{ display: 'flex', gap: 3 }}>
                    {([1, 2, 4] as const).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        className={`sr-tactical-btn ${timeScale === spd ? 'active' : ''}`}
                        style={{ padding: '3px 7px', fontSize: 10 }}
                        onClick={() => changeTimeScale(spd)}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>

                  {snapshot.mode === 'sandbox' && (
                    <button
                      type="button"
                      className="sr-tactical-btn fire"
                      style={{ padding: '4px 9px', fontSize: 10 }}
                      onClick={() => setSpawnerOpen(true)}
                    >
                      + SPAWN SHIPS
                    </button>
                  )}

                  <button
                    type="button"
                    className="sr-tactical-btn"
                    style={{ padding: '4px 8px', fontSize: 10 }}
                    onClick={toggleSound}
                  >
                    {soundOn ? '🔊' : '🔇'}
                  </button>

                  <button
                    type="button"
                    className="sr-tactical-btn danger"
                    style={{ padding: '4px 9px', fontSize: 10 }}
                    onClick={handleExtractPatrol}
                  >
                    EXTRACT
                  </button>
                </div>

                {/* Mission / DEFCON Score Pill + Live Global Ocean Coordinates */}
                <div
                  className="sr-hud-panel sr-mono sr-pointer-auto"
                  style={{
                    padding: '4px 10px',
                    fontSize: 10.5,
                    display: 'flex',
                    gap: 8,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                  }}
                >
                  {!isSpace && (
                    <span
                      title="Open Real-World Global Ocean Chart [M]"
                      onClick={() => switchView(viewMode === 'world_map' ? 'orbit' : 'world_map')}
                      style={{ color: '#fde047', cursor: 'pointer', fontWeight: 700 }}
                    >
                      🌍 {snapshot.sector.coordinatesLabel}
                    </span>
                  )}
                  {(snapshot.mode === 'open_world' ||
                    snapshot.mode === 'real_world' ||
                    snapshot.mode === 'classified_orders') && (
                    <span style={{ color: snapshot.defcon <= 2 ? '#f87171' : '#7dd3fc' }}>
                      DEFCON {snapshot.defcon} • ORDERS: {snapshot.ordersCompleted ?? 0} • SUNK:{' '}
                      {snapshot.sessionShipsSunk} ({(snapshot.sessionTonnageSunk / 1000).toFixed(0)}k
                      T) • +{snapshot.sessionCreditsEarned} CR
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
                      SANDBOX PROVING GROUNDS • SUNK: {snapshot.sessionShipsSunk}
                    </span>
                  )}
                </div>

                {activeNuclearProj && (
                  <div
                    className="sr-hud-panel sr-mono sr-alert-blink"
                    style={{
                      padding: '5px 14px',
                      background: 'rgba(124, 45, 18, 0.92)',
                      borderColor: '#f97316',
                      color: '#fef08a',
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  >
                    ☢ WARHEAD INBOUND → {activeNuclearProj.targetLabel?.toUpperCase()} (
                    {Math.round(activeNuclearProj.velocity.x * 100)}%)
                  </div>
                )}

                {incomingTorpedoes.length > 0 && (
                  <div
                    className="sr-hud-panel sr-mono sr-alert-blink"
                    style={{
                      padding: '6px 14px',
                      background: 'rgba(153, 27, 27, 0.92)',
                      borderColor: '#ef4444',
                      color: '#fee2e2',
                      fontSize: 11.5,
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <span>
                      ⚠ {incomingTorpedoes.length} INCOMING {isSpace ? 'MISSILE' : 'TORPEDO'}!{' '}
                      {p.cloakCooldownSec > 0
                        ? isSpace
                          ? `CLOAK READY IN ${p.cloakCooldownSec.toFixed(1)}s!`
                          : `MHD READY IN ${p.cloakCooldownSec.toFixed(1)}s!`
                        : isSpace
                          ? 'CLOAK NOW TO BREAK LOCK!'
                          : 'ENGAGE CATERPILLAR TO BREAK LOCK!'}
                    </span>
                    {!(isSpace ? p.cloaked : p.caterpillarDrive || p.silentRunning) && (
                      <button
                        type="button"
                        className="sr-tactical-btn active sr-pointer-auto"
                        disabled={p.cloakCooldownSec > 0}
                        style={{ padding: '4px 10px', fontSize: 10.5 }}
                        onClick={() =>
                          isSpace
                            ? engineRef.current?.toggleCloak()
                            : engineRef.current?.toggleCaterpillarDrive()
                        }
                      >
                        {p.cloakCooldownSec > 0
                          ? `WAIT ${p.cloakCooldownSec.toFixed(1)}s`
                          : isSpace
                            ? '⚡ ENGAGE CLOAK'
                            : '🔇 CATERPILLAR MHD'}
                      </button>
                    )}
                  </div>
                )}

                {snapshot.recentEvents[0] && (
                  <div
                    className="sr-hud-panel sr-mono"
                    style={{
                      padding: '3px 10px',
                      fontSize: 10,
                      maxWidth: 440,
                      textAlign: 'center',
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

              {/* Right: Always-Visible Live Mini-Sonar Radar */}
              {viewMode !== 'sonar' && (
                <CornerMiniSonar snapshot={snapshot} onExpandSonar={() => switchView('sonar')} />
              )}
            </div>

            {/* BOTTOM COCKPIT DECK: Left Crash-Dive Gauges | Center Station Toolbar | Right Modern Weapons */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              {/* BOTTOM-LEFT: Interactive Compass + Reactor Telegraph + Visual Depth Gauge */}
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6 }}>
                <InteractiveCompassDial
                  headingDeg={p.headingDeg}
                  targetHeadingDeg={p.targetHeadingDeg}
                  vessels={snapshot.vessels}
                  selectedTargetId={snapshot.selectedTargetId}
                  onSetCourse={(deg) => engineRef.current?.setTargetHeading(deg)}
                  onNudgeRudder={(dir) => engineRef.current?.setRudderInput(dir)}
                />

                <ModernTelegraphThrottle
                  isSpace={isSpace}
                  throttle={p.throttle}
                  speedKnots={p.speedKnots}
                  silentRunning={p.silentRunning}
                  caterpillarDrive={p.caterpillarDrive}
                  cloaked={p.cloaked}
                  cloakEnergyPct={p.cloakEnergyPct}
                  cloakCooldownSec={p.cloakCooldownSec}
                  cavitating={p.cavitating}
                  onSelectThrottle={(th) => engineRef.current?.setThrottle(th)}
                  onToggleSilent={() => engineRef.current?.toggleSilentRunning()}
                  onToggleCaterpillar={() => engineRef.current?.toggleCaterpillarDrive()}
                  onToggleCloak={() => engineRef.current?.toggleCloak()}
                />

                <InteractiveDepthLadder
                  isSpace={isSpace}
                  depthMeters={p.depthMeters}
                  targetDepthMeters={p.targetDepthMeters}
                  thermoclineDepthMeters={snapshot.thermoclineDepthMeters}
                  maxSafeDepthMeters={snapshot.seaFloorDepthMeters - 12}
                  onSetDepth={(dep) => engineRef.current?.setTargetDepth(dep)}
                  onCrashDive={() => engineRef.current?.crashDive()}
                />
              </div>

              {/* BOTTOM-CENTER: Crash Dive Station Switcher Dock */}
              <div
                className="sr-hud-panel sr-pointer-auto"
                style={{ padding: 6, display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}
              >
                <button
                  type="button"
                  className={`sr-tactical-btn ${viewMode === 'orbit' ? 'active' : ''}`}
                  onClick={() => switchView('orbit')}
                >
                  {isSpace ? '3D SHIP' : '3D SUB'}
                </button>
                {viewMode === 'orbit' && orbitIsOffset && (
                  <button
                    type="button"
                    className="sr-tactical-btn"
                    onClick={() => sceneCtrlRef.current?.resetOrbitBehindSub()}
                  >
                    RE-CENTER
                  </button>
                )}
                <button
                  type="button"
                  className={`sr-tactical-btn ${viewMode === 'periscope' ? 'active' : ''}`}
                  onClick={() => switchView('periscope')}
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: isSpace || p.depthMeters <= 22 ? '#22c55e' : '#64748b',
                      display: 'inline-block',
                    }}
                  />
                  {isSpace ? 'OPTICS' : 'PERISCOPE'}
                </button>
                <button
                  type="button"
                  className={`sr-tactical-btn ${viewMode === 'sonar' ? 'active' : ''}`}
                  onClick={() => switchView('sonar')}
                >
                  SONAR MAP
                </button>
                {!isSpace && (
                  <button
                    type="button"
                    className={`sr-tactical-btn ${viewMode === 'world_map' ? 'active' : ''}`}
                    onClick={() => switchView(viewMode === 'world_map' ? 'orbit' : 'world_map')}
                  >
                    🌍 WORLD MAP
                  </button>
                )}
                {(snapshot.followedProjectileId || nukeWitnessActive) && (
                  <button
                    type="button"
                    className={`sr-tactical-btn ${viewMode === 'weapon' ? 'active' : ''}`}
                    onClick={() => switchView('weapon')}
                  >
                    {nukeWitnessActive ? '☢ BLAST CAM' : 'WEAPON CAM'}
                  </button>
                )}
              </div>

              {/* BOTTOM-RIGHT: Modern SSN Weapons & Countermeasures Console */}
              <div
                className="sr-hud-panel sr-pointer-auto"
                style={{
                  padding: 8,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  alignItems: 'flex-end',
                }}
              >
                {/* Graphical Torpedo Tube Bank + Live Wire-Guidance Steer */}
                <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
                  {p.tubes.map((t) => (
                    <div
                      key={t.index}
                      className="sr-mono"
                      style={{
                        fontSize: 10,
                        padding: '3px 7px',
                        borderRadius: 5,
                        background: t.ready
                          ? 'rgba(34, 197, 94, 0.24)'
                          : 'rgba(245, 158, 11, 0.2)',
                        border: `1px solid ${t.ready ? '#22c55e' : '#f59e0b'}`,
                        color: t.ready ? '#86efac' : '#fde68a',
                        fontWeight: 700,
                      }}
                    >
                      T{t.index} {t.ready ? 'RDY' : `${Math.ceil(t.reloadRemainingSec)}s`}
                    </div>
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

                {/* VLS Cruise Missiles + Sonar/LIDAR Ping + Decoy Row */}
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="sr-tactical-btn"
                    disabled={p.activePingCooldownSec > 0}
                    onClick={() => engineRef.current?.triggerActivePing()}
                  >
                    {isSpace ? 'LIDAR' : 'PING'}{' '}
                    {p.activePingCooldownSec > 0 ? `${Math.ceil(p.activePingCooldownSec)}s` : ''}
                  </button>

                  <button
                    type="button"
                    className={`sr-tactical-btn ${incomingTorpedoes.length > 0 ? 'danger sr-alert-blink' : ''}`}
                    disabled={
                      p.decoyCooldownSec > 0 ||
                      (!snapshot.sandbox.infiniteAmmo && p.decoyReserve <= 0)
                    }
                    onClick={() => engineRef.current?.deployDecoy()}
                  >
                    {isSpace ? 'HOLO-DECOY' : 'DECOY'} (
                    {snapshot.sandbox.infiniteAmmo ? '∞' : p.decoyReserve})
                  </button>

                  <button
                    type="button"
                    className="sr-tactical-btn"
                    disabled={
                      p.vlsCooldownSec > 0 ||
                      (!snapshot.sandbox.infiniteAmmo && p.harpoonReserve <= 0)
                    }
                    onClick={() => handleLaunchMissile('ugm84_harpoon')}
                  >
                    {isSpace ? 'RAIL-HARPOON' : 'VLS HARPOON'} (
                    {snapshot.sandbox.infiniteAmmo ? '∞' : p.harpoonReserve})
                  </button>

                  <button
                    type="button"
                    className="sr-tactical-btn"
                    disabled={
                      p.vlsCooldownSec > 0 ||
                      (!snapshot.sandbox.infiniteAmmo && p.tomahawkReserve <= 0)
                    }
                    onClick={() => handleLaunchMissile('tomahawk_strike')}
                  >
                    {isSpace ? 'NOVA-9' : 'VLS TOMAHAWK'} (
                    {snapshot.sandbox.infiniteAmmo ? '∞' : p.tomahawkReserve})
                  </button>
                </div>

                {/* Strategic Nuclear SLBM / Orbital Planet-Cracker Strike Row + Target Picker */}
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    display: 'flex',
                    gap: 5,
                    alignItems: 'center',
                  }}
                >
                  {nukeMenuOpen && (
                    <div
                      className="sr-hud-panel"
                      style={{
                        position: 'absolute',
                        bottom: 'calc(100% + 6px)',
                        right: 0,
                        minWidth: 295,
                        padding: 8,
                        zIndex: 40,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                        border: '1px solid #f97316',
                        background: 'rgba(12, 10, 20, 0.96)',
                      }}
                    >
                      <div
                        className="sr-mono"
                        style={{ fontSize: 9.5, color: '#fdba74', fontWeight: 700, marginBottom: 2 }}
                      >
                        ☢ SELECT STRATEGIC NUCLEAR TARGET:
                      </div>
                      {snapshot.landTargets.map((lt) => {
                        const sel = snapshot.selectedLandTargetId === lt.id;
                        return (
                          <div
                            key={lt.id}
                            style={{ display: 'flex', gap: 4, alignItems: 'center' }}
                          >
                            <button
                              type="button"
                              className={`sr-tactical-btn ${sel ? 'fire' : ''}`}
                              style={{
                                justifyContent: 'space-between',
                                display: 'flex',
                                flex: 1,
                                fontSize: 10,
                                padding: '5px 8px',
                              }}
                              onClick={() => {
                                engineRef.current?.selectLandTarget(lt.id);
                                setNukeMenuOpen(false);
                              }}
                            >
                              <span>
                                ☢ {lt.name} {lt.destroyed ? '[CRATERED]' : ''}
                              </span>
                              <span style={{ color: '#fde047', marginLeft: 6 }}>
                                {lt.kind === 'planet_capital'
                                  ? 'PLANET'
                                  : lt.kind === 'moon_colony'
                                    ? 'MOON'
                                    : 'MAINLAND'}
                              </span>
                            </button>
                            <button
                              type="button"
                              className="sr-tactical-btn danger"
                              disabled={
                                p.nuclearCooldownSec > 0 ||
                                (!snapshot.sandbox.infiniteAmmo && p.nuclearReserve <= 0)
                              }
                              style={{ padding: '5px 7px', fontSize: 9.5, fontWeight: 700 }}
                              onClick={() => handleLaunchNuke(lt.id)}
                            >
                              FIRE
                            </button>
                          </div>
                        );
                      })}
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        <button
                          type="button"
                          className={`sr-tactical-btn ${snapshot.selectedLandTargetId === '__FLEET__' ? 'fire' : ''}`}
                          style={{
                            flex: 1,
                            fontSize: 10,
                            padding: '5px 8px',
                            textAlign: 'left',
                          }}
                          onClick={() => {
                            engineRef.current?.selectLandTarget('__FLEET__');
                            setNukeMenuOpen(false);
                          }}
                        >
                          ⚓ LOCKED FLEET / WARSHIP FORMATION
                        </button>
                        <button
                          type="button"
                          className="sr-tactical-btn danger"
                          disabled={
                            p.nuclearCooldownSec > 0 ||
                            (!snapshot.sandbox.infiniteAmmo && p.nuclearReserve <= 0)
                          }
                          style={{ padding: '5px 7px', fontSize: 9.5, fontWeight: 700 }}
                          onClick={() => handleLaunchNuke('__FLEET__')}
                        >
                          FIRE
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    className="sr-tactical-btn"
                    title="Choose Mainland City, Moon Colony, Earth, or Fleet target"
                    style={{
                      flex: 1,
                      fontSize: 9.5,
                      padding: '6px 8px',
                      borderColor: 'rgba(249, 115, 22, 0.6)',
                      color: '#fed7aa',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    onClick={() => setNukeMenuOpen((prev) => !prev)}
                  >
                    🎯 {nukeTargetName} ▾
                  </button>

                  <button
                    type="button"
                    className="sr-tactical-btn danger"
                    style={{
                      padding: '6px 11px',
                      fontSize: 10.5,
                      fontWeight: 800,
                      background:
                        'linear-gradient(135deg, rgba(185, 28, 28, 0.92), rgba(217, 119, 6, 0.92))',
                      borderColor: '#facc15',
                      color: '#fefce8',
                      whiteSpace: 'nowrap',
                    }}
                    disabled={
                      p.nuclearCooldownSec > 0 ||
                      (!snapshot.sandbox.infiniteAmmo && p.nuclearReserve <= 0)
                    }
                    onClick={() => handleLaunchNuke()}
                  >
                    ☢ {isSpace ? 'ORBITAL NUKE' : 'SLBM NUKE'} (
                    {snapshot.sandbox.infiniteAmmo ? '∞' : p.nuclearReserve})
                  </button>
                </div>

                {/* Big Tactile Primary Torpedo Fire Trigger */}
                <button
                  type="button"
                  className="sr-tactical-btn fire"
                  style={{ width: '100%', padding: '10px 16px', fontSize: 13 }}
                  disabled={!p.tubes.some((t) => t.ready)}
                  onClick={() => engineRef.current?.fireTorpedo()}
                >
                  {isSpace ? 'FIRE QUANTUM TORPEDO' : 'FIRE MK-48 ADCAP'} (
                  {snapshot.sandbox.infiniteAmmo ? '∞' : p.torpedoReserve})
                </button>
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
                zIndex: 70,
                background: 'rgba(2, 8, 19, 0.88)',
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
                  <div style={{ textAlign: 'right', color: '#38bdf8' }}>
                    {snapshot.sessionShipsSunk}
                  </div>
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
