import { IonBadge, IonContent, IonPage } from '@ionic/react';
import React, { useEffect, useState } from 'react';
import { HeroShowroom3D } from '@/components/HeroShowroom3D';
import { WorldOceanGlobeMap } from '@/components/WorldOceanGlobeMap';
import type { EngineStartConfig } from '@/game/GameWorldEngine';
import {
  SOLAR_SYSTEM_SECTORS,
  SOLAR_WAR_MISSIONS,
  SPACE_SUB_METADATA,
} from '@/game/data/solarSystem';
import { getEffectiveSubStats, SUBMARINE_BLUEPRINTS } from '@/game/data/submarines';
import { THEATER_SECTORS, WW3_MISSIONS } from '@/game/data/theatersAndMissions';
import { SECTOR_INITIAL_COORDS } from '@/game/data/worldGlobeData';
import { careerStore } from '@/services/careerStore';
import { platformService } from '@/services/platformService';
import type {
  CareerProfile,
  SubmarineClassId,
  SubmarineUpgrades,
  TheaterDomain,
} from '@/types/game';

interface CommandCenterPageProps {
  onLaunchSortie: (config: EngineStartConfig) => void;
}

type HubTab = 'open_world' | 'ww3' | 'sandbox' | 'drydock';

const UPGRADE_TRACKS: Array<{
  key: keyof SubmarineUpgrades;
  navalTitle: string;
  spaceTitle: string;
  effect: string;
  baseCost: number;
}> = [
  {
    key: 'hullCoatingLevel',
    navalTitle: 'Anechoic Tiles & MHD Caterpillar Baffles',
    spaceTitle: 'Metamaterial Phase-Cloak Skin',
    effect: '-3.5 dB signature per tier',
    baseCost: 700,
  },
  {
    key: 'propulsorLevel',
    navalTitle: 'Shrouded Pump-Jet Rotor',
    spaceTitle: 'Magnetic Baffled Epstein Drive',
    effect: '+2 flank speed & +2.5 stealth thrust margin',
    baseCost: 800,
  },
  {
    key: 'sonarArrayLevel',
    navalTitle: 'Conformal Passive Sonar Array',
    spaceTitle: 'Gravimetric & Passive IR Array',
    effect: '+5.5 dB passive detection & faster TMA lock',
    baseCost: 750,
  },
  {
    key: 'weaponsBayLevel',
    navalTitle: 'Automated Hydraulic Torpedo Rack',
    spaceTitle: 'Autoloading Quantum Tube Carousel',
    effect: '-1.5s tube reload & +2 decoys',
    baseCost: 850,
  },
];

const SOLAR_ORBIT_NODES: Array<{
  sectorId: string;
  planet: string;
  moonsLabel: string;
  orbitR: number;
  angleDeg: number;
  color: string;
  size: number;
  hasRing?: boolean;
}> = [
  {
    sectorId: 'sol_earth_luna',
    planet: 'EARTH',
    moonsLabel: 'Luna (Shackleton)',
    orbitR: 54,
    angleDeg: -38,
    color: '#38bdf8',
    size: 7,
  },
  {
    sectorId: 'sol_mars_moons',
    planet: 'MARS',
    moonsLabel: 'Phobos • Deimos',
    orbitR: 84,
    angleDeg: 28,
    color: '#fb923c',
    size: 6.5,
  },
  {
    sectorId: 'sol_ceres_belt',
    planet: 'CERES BELT',
    moonsLabel: 'Vesta Refinery',
    orbitR: 114,
    angleDeg: 135,
    color: '#94a3b8',
    size: 5.5,
  },
  {
    sectorId: 'sol_jupiter_moons',
    planet: 'JUPITER',
    moonsLabel: 'Europa • Ganymede • Io',
    orbitR: 148,
    angleDeg: -122,
    color: '#f59e0b',
    size: 11,
  },
  {
    sectorId: 'sol_saturn_titan',
    planet: 'SATURN',
    moonsLabel: 'Titan • Enceladus',
    orbitR: 184,
    angleDeg: 62,
    color: '#fde047',
    size: 9.5,
    hasRing: true,
  },
  {
    sectorId: 'sol_neptune_triton',
    planet: 'NEPTUNE',
    moonsLabel: 'Triton Citadel',
    orbitR: 218,
    angleDeg: -165,
    color: '#0ea5e9',
    size: 8.5,
  },
];

export const CommandCenterPage: React.FC<CommandCenterPageProps> = ({ onLaunchSortie }) => {
  const [profile, setProfile] = useState<CareerProfile>(() => careerStore.getProfile());
  const [domain, setDomain] = useState<TheaterDomain>('naval');
  const [activeTab, setActiveTab] = useState<HubTab>('open_world');
  const [selectedTheaterId, setSelectedTheaterId] = useState<string>(THEATER_SECTORS[0]!.id);
  const [hubCoords, setHubCoords] = useState<{ lat: number; lon: number }>({
    lat: 50.18,
    lon: -1.45,
  });

  useEffect(() => {
    void careerStore.hydrateNative();
    return careerStore.subscribe(setProfile);
  }, []);

  const switchDomain = (nextDomain: TheaterDomain) => {
    setDomain(nextDomain);
    setSelectedTheaterId(
      nextDomain === 'space' ? SOLAR_SYSTEM_SECTORS[0]!.id : THEATER_SECTORS[0]!.id,
    );
  };

  const activeSubBp = SUBMARINE_BLUEPRINTS[profile.selectedSubClass];
  const spaceSubMeta = SPACE_SUB_METADATA[profile.selectedSubClass];
  const activeUpgrades = profile.upgrades[profile.selectedSubClass];
  const effectiveStats = getEffectiveSubStats(activeSubBp, activeUpgrades);

  const sectors = domain === 'space' ? SOLAR_SYSTEM_SECTORS : THEATER_SECTORS;
  const missions = domain === 'space' ? SOLAR_WAR_MISSIONS : WW3_MISSIONS;

  const launchMode = (
    mode: EngineStartConfig['mode'],
    opts?: { theaterId?: string; missionId?: string; initialLat?: number; initialLon?: number },
  ) => {
    onLaunchSortie({
      domain,
      mode,
      subClassId: profile.selectedSubClass,
      upgrades: profile.upgrades[profile.selectedSubClass],
      theaterId: opts?.theaterId,
      missionId: opts?.missionId,
      initialLat: opts?.initialLat,
      initialLon: opts?.initialLon,
    });
  };

  return (
    <IonPage>
      <IonContent className="sr-hub-content">
        <div className="sr-grid-bg">
          <div
            style={{
              maxWidth: 1100,
              margin: '0 auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            {/* Top Hero Command Banner + Dual-Theater Naval / Space Mode Switcher */}
            <div
              className="sr-glass-card"
              style={{
                padding: '16px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="sr-badge-pill">
                      {domain === 'space' ? 'SOLAR STEALTH COMMAND' : 'SUBLANT / COMSUBPAC'}
                    </span>
                    <span className="sr-mono" style={{ fontSize: 11, color: '#94a3b8' }}>
                      {platformService.getPlatformLabel()}
                    </span>
                  </div>
                  <h1 style={{ margin: '6px 0 3px', fontSize: 28, letterSpacing: '0.04em' }}>
                    SILENT RUNNING
                  </h1>
                  <div style={{ fontSize: 13, color: '#94a3b8' }}>
                    {domain === 'space'
                      ? 'Solar System Phase-Cloaking Stealth Cruiser — Hunt Moon Colony Convoys & Star-Fleets'
                      : 'Modern 3D Nuclear Attack Submarine — Red October MHD Caterpillar Drive & Real-World Global Ocean Patrol'}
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
                    <div style={{ fontSize: 10, color: '#67e8f9' }}>ACTIVE VESSEL</div>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>
                      {domain === 'space' ? spaceSubMeta.name : activeSubBp.name}
                    </div>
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

              {/* Dual-Theater Switcher: Ocean Submarine vs. Solar System Cloaking Space-Sub */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: 8,
                  paddingTop: 6,
                  borderTop: '1px solid rgba(0, 229, 255, 0.16)',
                }}
              >
                <button
                  type="button"
                  className={`sr-tactical-btn ${domain === 'naval' ? 'active' : ''}`}
                  style={{ padding: '11px 14px', fontSize: 12 }}
                  onClick={() => switchDomain('naval')}
                >
                  🌊 EARTH OCEAN SUBMARINE (UNDERWATER)
                </button>
                <button
                  type="button"
                  className={`sr-tactical-btn ${domain === 'space' ? 'fire' : ''}`}
                  style={{ padding: '11px 14px', fontSize: 12 }}
                  onClick={() => switchDomain('space')}
                >
                  🪐 SOLAR SYSTEM STEALTH SUB (PHASE-CLOAK)
                </button>
              </div>

              <HeroShowroom3D
                domain={domain}
                subClassId={profile.selectedSubClass}
                vesselName={domain === 'space' ? spaceSubMeta.name : activeSubBp.name}
                sectorId={selectedTheaterId}
              />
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
                  {
                    id: 'open_world',
                    label: domain === 'space' ? 'SOLAR SYSTEM MAP' : 'OPEN WORLD & REAL GLOBE',
                  },
                  { id: 'ww3', label: domain === 'space' ? 'SOLAR WAR MISSIONS' : 'WW3 MISSIONS' },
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

            {/* TAB 1: REAL-WORLD GLOBAL OCEAN CHART / OPEN WORLD PATROL / SOLAR SYSTEM MAP */}
            {activeTab === 'open_world' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {domain === 'naval' && (
                  <div
                    className="sr-glass-card"
                    style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
                  >
                    <WorldOceanGlobeMap
                      mode="hub"
                      hubCoords={hubCoords}
                      onSelectHubCoords={(lat, lon, regId) => {
                        setHubCoords({ lat, lon });
                        if (THEATER_SECTORS.some((s) => s.id === regId)) {
                          setSelectedTheaterId(regId);
                        }
                      }}
                    />

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                        paddingTop: 8,
                        borderTop: '1px solid rgba(56, 189, 248, 0.2)',
                      }}
                    >
                      <span className="sr-mono" style={{ fontSize: 11, color: '#7dd3fc' }}>
                        🔇 MHD CATERPILLAR DRIVE EQUIPPED • PRESS [M] IN-GAME ANYTIME TO TRAVERSE ATLANTIC, BRITAIN &amp; FRANCE!
                      </span>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="sr-tactical-btn fire"
                          style={{ padding: '11px 18px', fontSize: 12.5 }}
                          onClick={() =>
                            launchMode('real_world', {
                              theaterId: selectedTheaterId,
                              initialLat: hubCoords.lat,
                              initialLon: hubCoords.lon,
                            })
                          }
                        >
                          🌍 LAUNCH REAL WORLD GLOBE →
                        </button>
                        <button
                          type="button"
                          className="sr-tactical-btn active"
                          style={{ padding: '11px 16px', fontSize: 12.5 }}
                          onClick={() =>
                            launchMode('open_world', {
                              theaterId: selectedTheaterId,
                              initialLat: hubCoords.lat,
                              initialLon: hubCoords.lon,
                            })
                          }
                        >
                          🌊 LAUNCH OPEN WORLD PATROL →
                        </button>
                        <button
                          type="button"
                          className="sr-tactical-btn"
                          style={{ padding: '11px 15px', fontSize: 12 }}
                          onClick={() =>
                            launchMode('classified_orders', {
                              theaterId: selectedTheaterId,
                              initialLat: hubCoords.lat,
                              initialLon: hubCoords.lon,
                            })
                          }
                        >
                          📡 CLASSIFIED ORDERS →
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {domain === 'space' && (
                  <div
                    className="sr-glass-card"
                    style={{
                      padding: 16,
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                      gap: 18,
                      alignItems: 'center',
                    }}
                  >
                    {/* Interactive SVG Solar System Orbital Map */}
                    <div style={{ display: 'flex', justifyContent: 'center' }}>
                      <svg
                        viewBox="-245 -245 490 490"
                        style={{ width: '100%', maxWidth: 380, height: 'auto' }}
                      >
                        {/* Inner Mercury/Venus reference rings */}
                        <circle cx="0" cy="0" r="24" fill="none" stroke="rgba(148,163,184,0.18)" />
                        <circle cx="0" cy="0" r="38" fill="none" stroke="rgba(148,163,184,0.18)" />
                        <circle cx="19" cy="-14" r="2.5" fill="#94a3b8" />
                        <circle cx="-28" cy="25" r="3.5" fill="#fde68a" />

                        {/* Blazing Sun at Center */}
                        <circle cx="0" cy="0" r="14" fill="#fde047" />
                        <circle cx="0" cy="0" r="21" fill="rgba(251, 191, 36, 0.25)" />

                        {SOLAR_ORBIT_NODES.map((node) => {
                          const rad = (node.angleDeg * Math.PI) / 180;
                          const px = Math.cos(rad) * node.orbitR;
                          const py = Math.sin(rad) * node.orbitR;
                          const isSel = selectedTheaterId === node.sectorId;
                          return (
                            <g
                              key={node.sectorId}
                              style={{ cursor: 'pointer' }}
                              onClick={() => setSelectedTheaterId(node.sectorId)}
                            >
                              <circle
                                cx="0"
                                cy="0"
                                r={node.orbitR}
                                fill="none"
                                stroke={
                                  isSel ? 'rgba(0, 229, 255, 0.55)' : 'rgba(56, 189, 248, 0.16)'
                                }
                                strokeDasharray={node.sectorId === 'sol_ceres_belt' ? '3 4' : undefined}
                              />
                              {isSel && (
                                <circle
                                  cx={px}
                                  cy={py}
                                  r={node.size + 7}
                                  fill="rgba(0, 229, 255, 0.18)"
                                  stroke="#00e5ff"
                                  strokeWidth="1.6"
                                />
                              )}
                              {node.hasRing && (
                                <ellipse
                                  cx={px}
                                  cy={py}
                                  rx={node.size * 1.9}
                                  ry={node.size * 0.65}
                                  fill="none"
                                  stroke="#fef08a"
                                  strokeWidth="1.8"
                                  transform={`rotate(-22 ${px} ${py})`}
                                />
                              )}
                              <circle cx={px} cy={py} r={node.size} fill={node.color} />
                              <text
                                x={px}
                                y={py - node.size - 6}
                                textAnchor="middle"
                                fill={isSel ? '#ffffff' : '#bae6fd'}
                                fontSize="10"
                                fontFamily="monospace"
                                fontWeight="bold"
                              >
                                {node.planet}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    {/* Selected Planet & Moon Colonies Briefing Card */}
                    {(() => {
                      const activeSec =
                        SOLAR_SYSTEM_SECTORS.find((s) => s.id === selectedTheaterId) ??
                        SOLAR_SYSTEM_SECTORS[0]!;
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          <span className="sr-badge-pill">
                            {activeSec.coordinatesLabel} • PHASE-CLOAK HUNTING GROUND
                          </span>
                          <h2 style={{ margin: 0, fontSize: 22 }}>{activeSec.name}</h2>
                          <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1', lineHeight: 1.55 }}>
                            {activeSec.description}
                          </p>
                          <div className="sr-mono" style={{ fontSize: 11, color: '#67e8f9' }}>
                            COLONIZED MOONS & ORBITAL ANCHORAGES:
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {activeSec.planetVisual?.moons.map((mn) => (
                              <span key={mn.name} className="sr-badge-pill">
                                🌑 {mn.name}: {mn.colonyName}
                              </span>
                            ))}
                          </div>
                          <div style={{ marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="sr-tactical-btn fire"
                              style={{ padding: '11px 18px', fontSize: 12.5 }}
                              onClick={() =>
                                launchMode('classified_orders', { theaterId: activeSec.id })
                              }
                            >
                              📡 DEPLOY WITH CLASSIFIED ORDERS →
                            </button>
                            <button
                              type="button"
                              className="sr-tactical-btn active"
                              style={{ padding: '11px 16px', fontSize: 12.5 }}
                              onClick={() =>
                                launchMode('open_world', { theaterId: activeSec.id })
                              }
                            >
                              WARP &amp; DEPLOY CLOAKED PATROL →
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                    gap: 12,
                  }}
                >
                  {sectors.map((sec) => {
                    const selected = sec.id === selectedTheaterId;
                    return (
                      <div
                        key={sec.id}
                        className="sr-glass-card"
                        onClick={() => {
                          setSelectedTheaterId(sec.id);
                          const mapped = SECTOR_INITIAL_COORDS[sec.id];
                          if (mapped) setHubCoords(mapped);
                        }}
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
                            {domain === 'space'
                              ? `${sec.planetVisual?.moons.length ?? 1} MOON COLONIES`
                              : `FLOOR ${sec.waterDepthMeters}m • LAYER ${sec.thermoclineDepthMeters}m`}
                          </span>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="sr-tactical-btn fire"
                              style={{ padding: '8px 12px', fontSize: 11 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                launchMode('classified_orders', { theaterId: sec.id });
                              }}
                            >
                              📡 ORDERS PATROL
                            </button>
                            <button
                              type="button"
                              className="sr-tactical-btn active"
                              style={{ padding: '8px 11px', fontSize: 11 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                launchMode('open_world', { theaterId: sec.id });
                              }}
                            >
                              DEPLOY PATROL
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: WW3 / SOLAR WAR CAMPAIGN MISSIONS */}
            {activeTab === 'ww3' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {missions.map((m, idx) => {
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
                <span className="sr-badge-pill">
                  {domain === 'space'
                    ? 'SATURN RING ORBITAL PROVING GROUNDS'
                    : 'UNRESTRICTED NAVAL PROVING GROUNDS'}
                </span>
                <h2 style={{ margin: '10px 0 8px' }}>
                  {domain === 'space'
                    ? 'Solar System Free-Roam Sandbox — Phase-Cloak & Hunt Any Starship'
                    : 'Free-Roam Open Ocean Sandbox — Sink Any Ship On Demand'}
                </h2>
                <p style={{ color: '#cbd5e1', fontSize: 14, lineHeight: 1.6, maxWidth: 760 }}>
                  {domain === 'space'
                    ? 'Launch into orbit above Saturn, Titan & Enceladus with Active Phase Cloak and infinite Quantum Torpedoes & Nova-9 Cruise Missiles. Tap [+ SPAWN SHIPS] anytime to spawn Interplanetary Cargo Haulers, Helium-3 Supertankers, Centrifuge Luxury Liners, Spinal Railgun Destroyers, or an entire System Fleet Carrier Group!'
                    : 'Enter open ocean with infinite Mk-48 ADCAP wire-guided torpedoes, UGM-84 Sub-Harpoons, and Tactical Tomahawks enabled by default. Tap [+ SPAWN SHIPS] anytime in-game to drop Container Ships, VLCC Supertankers, Superyachts, Kirov Battlecruisers, or a full Carrier Strike Group directly off your bow!'}
                </p>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 16 }}>
                  <button
                    type="button"
                    className="sr-tactical-btn active"
                    style={{ padding: '12px 22px', fontSize: 13 }}
                    onClick={() =>
                      launchMode('sandbox', {
                        theaterId: domain === 'space' ? 'sol_saturn_titan' : 'giuk_gap',
                      })
                    }
                  >
                    ENTER SANDBOX OCEAN RANGE
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: SUBMARINE / STEALTH CRUISER DRYDOCK & UPGRADES */}
            {activeTab === 'drydock' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                    gap: 12,
                  }}
                >
                  {(['virginia', 'astute', 'seawolf'] as SubmarineClassId[]).map((subId) => {
                    const bp = SUBMARINE_BLUEPRINTS[subId];
                    const sMeta = SPACE_SUB_METADATA[subId];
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
                              {domain === 'space'
                                ? `${sMeta.hullCode} • ${sMeta.nation}`
                                : `${bp.hullCode} • ${bp.nation}`}
                            </span>
                            {isSelected && <IonBadge color="success">ACTIVE</IonBadge>}
                          </div>
                          <h3 style={{ margin: '6px 0 4px', fontSize: 18 }}>
                            {domain === 'space' ? sMeta.name : bp.name}
                          </h3>
                          <p style={{ margin: 0, fontSize: 12, color: '#94a3b8', lineHeight: 1.45 }}>
                            {domain === 'space' ? sMeta.description : bp.description}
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
                            <span>MAX SPD: {bp.maxSpeedKnots} {domain === 'space' ? 'km/s' : 'kts'}</span>
                            <span>{domain === 'space' ? 'CLOAK: PHASE' : `TEST DEP: ${bp.testDepthMeters}m`}</span>
                            <span>TUBES: {bp.torpedoTubeCount}x</span>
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

                <div className="sr-glass-card" style={{ padding: 16 }}>
                  <div style={{ marginBottom: 12 }}>
                    <div className="sr-mono" style={{ fontSize: 11, color: '#67e8f9' }}>
                      SHIPYARD REFIT —{' '}
                      {(domain === 'space' ? spaceSubMeta.name : activeSubBp.name).toUpperCase()}
                    </div>
                    <div className="sr-mono" style={{ fontSize: 12, color: '#cbd5e1', marginTop: 2 }}>
                      EFFECTIVE FLANK: {effectiveStats.maxSpeedKnots} • BASE SIGNATURE:{' '}
                      {effectiveStats.baseNoiseDb.toFixed(1)} dB • RELOAD:{' '}
                      {effectiveStats.reloadSeconds.toFixed(1)}s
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
                              <strong style={{ fontSize: 13 }}>
                                {domain === 'space' ? trk.spaceTitle : trk.navalTitle}
                              </strong>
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
