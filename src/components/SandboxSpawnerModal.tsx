import {
  IonBadge,
  IonButton,
  IonContent,
  IonHeader,
  IonModal,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToggle,
  IonToolbar,
} from '@ionic/react';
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
  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonTitle className="sr-mono" style={{ fontSize: 15 }}>
            SANDBOX TACTICAL SPAWNER & ENVIRONMENT
          </IonTitle>
          <IonButton slot="end" fill="clear" onClick={onClose}>
            CLOSE
          </IonButton>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Environment & Rules */}
          <div className="sr-glass-card" style={{ padding: 14 }}>
            <div className="sr-mono" style={{ fontSize: 12, color: '#67e8f9', marginBottom: 8 }}>
              SEA STATE & TIME OF DAY
            </div>
            <IonSegment
              value={settings.timeOfDay}
              onIonChange={(e) =>
                onUpdateSettings({ timeOfDay: (e.detail.value as TimeOfDay) ?? 'day' })
              }
            >
              {(['dawn', 'day', 'sunset', 'night', 'storm'] as const).map((tod) => (
                <IonSegmentButton key={tod} value={tod}>
                  <span className="sr-mono" style={{ fontSize: 11 }}>
                    {tod.toUpperCase()}
                  </span>
                </IonSegmentButton>
              ))}
            </IonSegment>

            <div
              className="sr-mono"
              style={{ fontSize: 12, color: '#67e8f9', margin: '14px 0 8px' }}
            >
              ENEMY AI DISPOSITION
            </div>
            <IonSegment
              value={settings.aiAggression}
              onIonChange={(e) =>
                onUpdateSettings({
                  aiAggression:
                    (e.detail.value as SandboxSettings['aiAggression']) ?? 'realistic',
                })
              }
            >
              <IonSegmentButton value="passive">
                <span className="sr-mono" style={{ fontSize: 11 }}>
                  PASSIVE TARGETS
                </span>
              </IonSegmentButton>
              <IonSegmentButton value="realistic">
                <span className="sr-mono" style={{ fontSize: 11 }}>
                  REALISTIC ASW
                </span>
              </IonSegmentButton>
              <IonSegmentButton value="hostile">
                <span className="sr-mono" style={{ fontSize: 11 }}>
                  FULL HOSTILE
                </span>
              </IonSegmentButton>
            </IonSegment>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: 14,
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <IonToggle
                checked={settings.infiniteAmmo}
                onIonChange={(e) => onUpdateSettings({ infiniteAmmo: e.detail.checked })}
              >
                <span className="sr-mono" style={{ fontSize: 12 }}>
                  Infinite Weapons & Instant Reload
                </span>
              </IonToggle>
              <IonToggle
                checked={settings.invulnerable}
                onIonChange={(e) => onUpdateSettings({ invulnerable: e.detail.checked })}
              >
                <span className="sr-mono" style={{ fontSize: 12 }}>
                  Invulnerable Submarine Hull
                </span>
              </IonToggle>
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
            <IonButton
              color="warning"
              onClick={() => {
                onSpawnCarrierGroup();
                onClose();
              }}
            >
              SPAWN STRIKE GROUP
            </IonButton>
          </div>

          {/* Individual Vessel Spawner Grid */}
          <div className="sr-mono" style={{ fontSize: 12, color: '#67e8f9' }}>
            SPAWN ANY CIVILIAN OR MILITARY VESSEL AHEAD OF BOW
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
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
                  <IonButton
                    size="small"
                    expand="block"
                    style={{ flex: 1 }}
                    onClick={() => {
                      onSpawnVessel(bp.id, 1);
                      onClose();
                    }}
                  >
                    SPAWN 1x
                  </IonButton>
                  <IonButton
                    size="small"
                    fill="outline"
                    onClick={() => {
                      onSpawnVessel(bp.id, 3);
                      onClose();
                    }}
                  >
                    CONVOY 3x
                  </IonButton>
                </div>
              </div>
            ))}
          </div>
        </div>
      </IonContent>
    </IonModal>
  );
};
