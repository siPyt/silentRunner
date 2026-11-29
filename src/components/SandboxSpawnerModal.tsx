import { IonBadge } from '@ionic/react';
import React from 'react';
import { ALL_VESSEL_BLUEPRINTS } from '@/game/data/vessels';
import type { SandboxSettings, TimeOfDay, VesselBlueprintId } from '@/types/game';

interface SandboxSpawnerModalProps {
  isOpen: boolean;
  settings: SandboxSettings;
  onClose: () => void;
  onSpawnVessel: (blueprintId: VesselBlueprintId, count: number) => void;
  onSpawnCarrierGroup: () => void;
  onUpdateSettings: (patch: Partial<SandboxSettings>) => void;
}

export const SandboxSpawnerModal: React.FC<SandboxSpawnerModalProps> = ({
  isOpen,
  settings,
  onClose,
  onSpawnVessel,
  onSpawnCarrierGroup,
  onUpdateSettings,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="sr-pointer-auto"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(2, 8, 19, 0.86)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        flexDirection: 'column',
        padding:
          'calc(env(safe-area-inset-top, 0px) + 14px) 16px calc(env(safe-area-inset-bottom, 0px) + 16px)',
      }}
    >
      <div
        className="sr-glass-card"
        style={{
          maxWidth: 980,
          width: '100%',
          margin: '0 auto',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid rgba(0, 229, 255, 0.24)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span className="sr-mono" style={{ fontSize: 14, fontWeight: 700, color: '#67e8f9' }}>
            SANDBOX TACTICAL SPAWNER & ENVIRONMENT
          </span>
          <button type="button" className="sr-tactical-btn danger" onClick={onClose}>
            CLOSE
          </button>
        </div>

        {/* Scrollable Content */}
        <div
          style={{
            padding: 16,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {/* Environment & Rules */}
          <div className="sr-glass-card" style={{ padding: 14 }}>
            <div className="sr-mono" style={{ fontSize: 11, color: '#67e8f9', marginBottom: 8 }}>
              SEA STATE & TIME OF DAY
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['dawn', 'day', 'sunset', 'night', 'storm'] as TimeOfDay[]).map((tod) => (
                <button
                  key={tod}
                  type="button"
                  className={`sr-tactical-btn ${settings.timeOfDay === tod ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ timeOfDay: tod })}
                >
                  {tod.toUpperCase()}
                </button>
              ))}
            </div>

            <div
              className="sr-mono"
              style={{ fontSize: 11, color: '#67e8f9', margin: '14px 0 8px' }}
            >
              ENEMY AI DISPOSITION
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'passive', label: 'PASSIVE TARGETS' },
                  { id: 'realistic', label: 'REALISTIC ASW' },
                  { id: 'hostile', label: 'FULL HOSTILE' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  className={`sr-tactical-btn ${settings.aiAggression === mode.id ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ aiAggression: mode.id })}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`sr-tactical-btn ${settings.infiniteAmmo ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ infiniteAmmo: !settings.infiniteAmmo })}
              >
                INFINITE AMMO: {settings.infiniteAmmo ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                className={`sr-tactical-btn ${settings.invulnerable ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ invulnerable: !settings.invulnerable })}
              >
                INVULNERABLE HULL: {settings.invulnerable ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Instant Task Force Preset */}
          <div
            className="sr-glass-card"
            style={{
              padding: 14,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div>
              <div className="sr-mono" style={{ fontWeight: 700, color: '#fde047' }}>
                CARRIER STRIKE GROUP FORMATION
              </div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>
                Spawns 1x Fleet Carrier, 1x Kirov Battlecruiser, 1x Destroyer & 1x ASW Frigate off
                your bow.
              </div>
            </div>
            <button
              type="button"
              className="sr-tactical-btn fire"
              onClick={() => {
                onSpawnCarrierGroup();
                onClose();
              }}
            >
              SPAWN STRIKE GROUP
            </button>
          </div>

          {/* Individual Vessel Spawner Grid */}
          <div className="sr-mono" style={{ fontSize: 12, color: '#67e8f9' }}>
            SPAWN ANY CIVILIAN OR MILITARY VESSEL AHEAD OF BOW
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              gap: 10,
            }}
          >
            {ALL_VESSEL_BLUEPRINTS.map((bp) => (
              <div
                key={bp.id}
                className="sr-glass-card"
                style={{
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <strong style={{ fontSize: 13 }}>{bp.name}</strong>
                    <IonBadge
                      color={
                        bp.category === 'civilian'
                          ? 'warning'
                          : bp.category === 'submarine'
                            ? 'danger'
                            : 'primary'
                      }
                    >
                      {bp.classification}
                    </IonBadge>
                  </div>
                  <div className="sr-mono" style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                    {bp.tonnageTons.toLocaleString()} Tons • Hull {bp.maxHull} •{' '}
                    {bp.cruiseSpeedKnots} kts
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="sr-tactical-btn active"
                    style={{ flex: 1 }}
                    onClick={() => {
                      onSpawnVessel(bp.id, 1);
                      onClose();
                    }}
                  >
                    SPAWN 1x
                  </button>
                  <button
                    type="button"
                    className="sr-tactical-btn"
                    onClick={() => {
                      onSpawnVessel(bp.id, 3);
                      onClose();
                    }}
                  >
                    CONVOY 3x
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
