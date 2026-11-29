import {
  IonBadge,
  IonContent,
  IonPage,
} from '@ionic/react';
import React, { useEffect, useState } from 'react';
import type { EngineStartConfig } from '@/game/GameWorldEngine';
import { getEffectiveSubStats, SUBMARINE_BLUEPRINTS } from '@/game/data/submarines';
import { THEATER_SECTORS, WW3_MISSIONS } from '@/game/data/theatersAndMissions';
import { careerStore } from '@/services/careerStore';
import { platformService } from '@/services/platformService';
import type {
  CareerProfile,
  SubmarineClassId,
  SubmarineUpgrades,
} from '@/types/game';

interface CommandCenterPageProps {
  onLaunchSortie: (config: EngineStartConfig) => void;
}

type HubTab = 'open_world' | 'ww3' | 'sandbox' | 'drydock';

const UPGRADE_TRACKS: Array<{
  key: keyof SubmarineUpgrades;
  title: string;
  effect: string;
  baseCost: number;
}> = [
  {
    key: 'hullCoatingLevel',
    title: 'Anechoic Stealth Tiles',
    effect: '-3.5 dB radiated noise per tier',
    baseCost: 700,
  },
  {
    key: 'propulsorLevel',
    title: 'Shrouded Pump-Jet Rotor',
    effect: '+2 kts flank speed & +2.5 kts cavitation margin',
    baseCost: 800,
  },
  {
    key: 'sonarArrayLevel',
    title: 'Conformal Passive Sonar Array',
    effect: '+5.5 dB passive sonar sensitivity & faster TMA',
    baseCost: 750,
  },
  {
    key: 'weaponsBayLevel',
    title: 'Automated Hydraulic Torpedo Rack',
    effect: '-1.5s tube reload & +2 acoustic decoys',
    baseCost: 850,
  },
];

export const CommandCenterPage: React.FC<CommandCenterPageProps> = ({ onLaunchSortie }) => {
  const [profile, setProfile] = useState<CareerProfile>(() => careerStore.getProfile());
  const [activeTab, setActiveTab] = useState<HubTab>('open_world');
  const [selectedTheaterId, setSelectedTheaterId] = useState<string>(THEATER_SECTORS[0]!.id);

  useEffect(() => {
    void careerStore.hydrateNative();
    return careerStore.subscribe(setProfile);
  }, []);

  const activeSubBp = SUBMARINE_BLUEPRINTS[profile.selectedSubClass];
  const activeUpgrades = profile.upgrades[profile.selectedSubClass];
  const effectiveStats = getEffectiveSubStats(activeSubBp, activeUpgrades);

  const launchMode = (
    mode: EngineStartConfig['mode'],
    opts?: { theaterId?: string; missionId?: string },
  ) => {
    onLaunchSortie({
      mode,
      subClassId: profile.selectedSubClass,
      upgrades: profile.upgrades[profile.selectedSubClass],
      theaterId: opts?.theaterId,
      missionId: opts?.missionId,
    });
  };

  return (
    <IonPage>
      <IonContent className="sr-hub-content">
        <div className="sr-grid-bg">
          <div style={{ maxWidth: 1080, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Top Hero Command Banner */}
            <div
              className="sr-glass-card"
              style={{
                padding: '18px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="sr-badge-pill">SUBLANT / COMSUBPAC</span>
                  <span className="sr-mono" style={{ fontSize: 11, color: '#94a3b8' }}>
                    {platformService.getPlatformLabel()}
                  </span>
                </div>
                <h1 style={{ margin: '8px 0 4px', fontSize: 28, letterSpacing: '0.04em' }}>
                  SILENT RUNNING
                </h1>
                <div style={{ fontSize: 13, color: '#94a3b8' }}>
                  Modern 3D Nuclear Attack Submarine Combat — Open World Shipping & WW3 Naval Strike
                </div>
              </div>

              <div
                className="sr-mono"
                style={{
                  display: 'flex',
                  gap: 14,
                  background: 'rgba(2, 11, 24, 0.78)',
                  padding: '10px 16px',
                  borderRadius: 12,
                  border: '1px solid rgba(0, 229, 255, 0.25)',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontSize: 10, color: '#67e8f9' }}>ACTIVE BOAT</div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{activeSubBp.name}</div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: '#67e8f9' }}>CREDITS</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#4ade80' }}>
                    {profile.credits.toLocaleString()} CR
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: '#67e8f9' }}>CAREER TONNAGE</div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>
                    {(profile.totalTonnageSunk / 1000).toFixed(0)}k TONS ({profile.totalShipsSunk})
                  </div>
                </div>
              </div>
            </div>

            {/* Mode Navigation Bar */}
            <div
              className="sr-glass-card"
              style={{
                padding: 6,
                display: 'grid',
                gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                gap: 6,
              }}
            >
              {(
                [
                  { id: 'open_world', label: 'OPEN WORLD PATROL' },
                  { id: 'ww3', label: 'WW3 MISSIONS' },
                  { id: 'sandbox', label: 'SANDBOX SPAWNER' },
                  { id: 'drydock', label: 'FLEET DRYDOCK' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`sr-tactical-btn ${activeTab === tab.id ? 'active' : ''}`}
                  style={{ padding: '10px 8px', width: '100%' }}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* TAB 1: OPEN WORLD CAREER PATROL */}
            {activeTab === 'open_world' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="sr-glass-card" style={{ padding: 16 }}>
                  <div className="sr-mono" style={{ fontSize: 12, color: '#67e8f9', marginBottom: 4 }}>
                    UNRESTRICTED GLOBAL MARITIME HUNT + DEFCON ESCALATION
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
                    Stalk commercial container ships, VLCC supertankers, LNG carriers, luxury
                    superyachts, and naval patrols across five global choke points. Every vessel you
                    sink awards salvage credits—and escalates regional alert from{' '}
                    <strong>DEFCON 5 → DEFCON 1</strong>, dispatching ASW Frigates, Destroyers, and
                    Hunter-Killer Submarines!
                  </p>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                    gap: 12,
                  }}
                >
                  {THEATER_SECTORS.map((sec) => {
                    const selected = sec.id === selectedTheaterId;
                    return (
                      <div
                        key={sec.id}
                        className="sr-glass-card"
                        onClick={() => setSelectedTheaterId(sec.id)}
                        style={{
                          padding: 16,
                          cursor: 'pointer',
                          borderColor: selected ? '#00e5ff' : 'rgba(0, 229, 255, 0.22)',
                          boxShadow: selected ? '0 0 18px rgba(0, 229, 255, 0.22)' : undefined,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: 10,
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <span className="sr-mono" style={{ fontSize: 11, color: '#38bdf8' }}>
                              {sec.coordinatesLabel}
                            </span>
                            <IonBadge color={sec.shippingDensity === 'warzone' ? 'danger' : 'primary'}>
                              {sec.shippingDensity.toUpperCase()}
                            </IonBadge>
                          </div>
                          <h3 style={{ margin: '6px 0 3px', fontSize: 16 }}>{sec.name}</h3>
                          <p style={{ margin: 0, fontSize: 12, color: '#94a3b8', lineHeight: 1.45 }}>
                            {sec.description}
                          </p>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            borderTop: '1px solid rgba(148, 163, 184, 0.15)',
                            paddingTop: 10,
                          }}
                        >
                          <span className="sr-mono" style={{ fontSize: 11, color: '#cbd5e1' }}>
                            FLOOR {sec.waterDepthMeters}m • LAYER {sec.thermoclineDepthMeters}m
                          </span>
                          <button
                            type="button"
                            className="sr-tactical-btn active"
                            style={{ padding: '8px 14px' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              launchMode('open_world', { theaterId: sec.id });
                            }}
                          >
                            DEPLOY PATROL
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: WORLD WAR 3 CAMPAIGN MISSIONS */}
            {activeTab === 'ww3' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {WW3_MISSIONS.map((m, idx) => {
                  const completed = profile.completedMissions.includes(m.id);
                  return (
                    <div
                      key={m.id}
                      className="sr-glass-card"
                      style={{
                        padding: 16,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 14,
                      }}
                    >
                      <div style={{ flex: '1 1 520px' }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                          <span className="sr-badge-pill">
                            MISSION 0{idx + 1} • {m.codeName}
                          </span>
                          <IonBadge
                            color={
                              m.difficulty === 'EXTREME'
                                ? 'danger'
                                : m.difficulty === 'HIGH'
                                  ? 'warning'
                                  : 'primary'
                            }
                          >
                            {m.difficulty}
                          </IonBadge>
                          {completed && <IonBadge color="success">COMPLETED</IonBadge>}
                        </div>
                        <h3 style={{ margin: '8px 0 6px', fontSize: 18 }}>{m.title}</h3>
                        <p style={{ margin: '0 0 8px', fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
                          {m.briefing}
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          {m.intelSummary.map((line) => (
                            <span
                              key={line}
                              className="sr-mono"
                              style={{ fontSize: 11, color: '#7dd3fc' }}
                            >
                              ▸ {line}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-end',
                          gap: 8,
                        }}
                      >
                        <div className="sr-mono" style={{ fontSize: 13, color: '#4ade80', fontWeight: 700 }}>
                          BOUNTY: +{m.rewardCredits.toLocaleString()} CR
                        </div>
                        <button
                          type="button"
                          className="sr-tactical-btn fire"
                          style={{ padding: '10px 16px' }}
                          onClick={() => launchMode('ww3_mission', { missionId: m.id })}
                        >
                          LAUNCH WW3 SORTIE
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 3: PURE FREE-ROAM SANDBOX */}
            {activeTab === 'sandbox' && (
              <div className="sr-glass-card" style={{ padding: 22 }}>
                <span className="sr-badge-pill">UNRESTRICTED NAVAL PROVING GROUNDS</span>
                <h2 style={{ margin: '10px 0 8px' }}>
                  Free-Roam Open Ocean Sandbox — Sink Any Ship On Demand
                </h2>
                <p style={{ color: '#cbd5e1', fontSize: 14, lineHeight: 1.6, maxWidth: 760 }}>
                  Enter open ocean with infinite Mk-48 ADCAP wire-guided torpedoes, UGM-84
                  Sub-Harpoons, and Tactical Tomahawks enabled by default. Tap{' '}
                  <strong>[+ SPAWN SHIPS]</strong> anytime in-game to drop Ultra-Large Container
                  Ships, VLCC Crude Supertankers, Oligarch Mega-Yachts, Kirov Battlecruisers, Borei
                  SSBNs, or a full Carrier Strike Group directly off your bow, and switch weather
                  from Golden Sunset to Raging Arctic Storm!
                </p>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 16 }}>
                  <button
                    type="button"
                    className="sr-tactical-btn active"
                    style={{ padding: '12px 22px', fontSize: 13 }}
                    onClick={() => launchMode('sandbox', { theaterId: 'giuk_gap' })}
                  >
                    ENTER SANDBOX OCEAN RANGE
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: SUBMARINE FLEET DRYDOCK & UPGRADES */}
            {activeTab === 'drydock' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Submarine Class Selector */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                    gap: 12,
                  }}
                >
                  {(['virginia', 'astute', 'seawolf'] as SubmarineClassId[]).map((subId) => {
                    const bp = SUBMARINE_BLUEPRINTS[subId];
                    const unlocked = profile.unlockedSubs.includes(subId);
                    const isSelected = profile.selectedSubClass === subId;
                    return (
                      <div
                        key={subId}
                        className="sr-glass-card"
                        style={{
                          padding: 16,
                          borderColor: isSelected ? '#00e5ff' : undefined,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: 10,
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span className="sr-mono" style={{ fontSize: 11, color: '#67e8f9' }}>
                              {bp.hullCode} • {bp.nation}
                            </span>
                            {isSelected && <IonBadge color="success">ACTIVE</IonBadge>}
                          </div>
                          <h3 style={{ margin: '6px 0 4px', fontSize: 18 }}>{bp.name}</h3>
                          <p style={{ margin: 0, fontSize: 12, color: '#94a3b8', lineHeight: 1.45 }}>
                            {bp.description}
                          </p>
                          <div
                            className="sr-mono"
                            style={{
                              marginTop: 10,
                              fontSize: 11,
                              color: '#cbd5e1',
                              display: 'grid',
                              gridTemplateColumns: '1fr 1fr',
                              gap: 4,
                            }}
                          >
                            <span>MAX SPD: {bp.maxSpeedKnots} kts</span>
                            <span>TEST DEP: {bp.testDepthMeters}m</span>
                            <span>TUBES: {bp.torpedoTubeCount}x 533mm</span>
                            <span>VLS CELLS: {bp.vlsCellCount}</span>
                          </div>
                        </div>

                        {unlocked ? (
                          <button
                            type="button"
                            className={`sr-tactical-btn ${isSelected ? 'active' : ''}`}
                            style={{ padding: '9px 14px', width: '100%' }}
                            disabled={isSelected}
                            onClick={() => careerStore.selectSubmarine(subId)}
                          >
                            {isSelected ? 'COMMANDING' : 'TAKE COMMAND'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="sr-tactical-btn fire"
                            style={{ padding: '9px 14px', width: '100%' }}
                            disabled={profile.credits < bp.unlockCostCredits}
                            onClick={() => careerStore.unlockSubmarine(subId, bp.unlockCostCredits)}
                          >
                            COMMISSION ({bp.unlockCostCredits.toLocaleString()} CR)
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Upgrades for Currently Selected Submarine */}
                <div className="sr-glass-card" style={{ padding: 16 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 12,
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <div>
                      <div className="sr-mono" style={{ fontSize: 11, color: '#67e8f9' }}>
                        NAVAL SHIPYARD REFIT — {activeSubBp.name.toUpperCase()}
                      </div>
                      <div className="sr-mono" style={{ fontSize: 12, color: '#cbd5e1', marginTop: 2 }}>
                        EFFECTIVE FLANK: {effectiveStats.maxSpeedKnots} kts • QUIET BASE:{' '}
                        {effectiveStats.baseNoiseDb.toFixed(1)} dB • RELOAD:{' '}
                        {effectiveStats.reloadSeconds.toFixed(1)}s
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                      gap: 10,
                    }}
                  >
                    {UPGRADE_TRACKS.map((trk) => {
                      const lvl = activeUpgrades[trk.key];
                      const nextCost = trk.baseCost * (lvl + 1);
                      return (
                        <div
                          key={trk.key}
                          style={{
                            background: 'rgba(2, 11, 24, 0.72)',
                            border: '1px solid rgba(56, 189, 248, 0.2)',
                            borderRadius: 10,
                            padding: 12,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: 10,
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <strong style={{ fontSize: 13 }}>{trk.title}</strong>
                              <span className="sr-mono" style={{ fontSize: 11, color: '#38bdf8' }}>
                                TIER {lvl}/3
                              </span>
                            </div>
                            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                              {trk.effect}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="sr-tactical-btn active"
                            style={{ padding: '8px 12px', width: '100%' }}
                            disabled={lvl >= 3 || profile.credits < nextCost}
                            onClick={() =>
                              careerStore.purchaseUpgrade(
                                profile.selectedSubClass,
                                trk.key,
                                nextCost,
                              )
                            }
                          >
                            {lvl >= 3 ? 'MAX TIER' : `UPGRADE (${nextCost} CR)`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};
