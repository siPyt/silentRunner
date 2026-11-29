import { IonApp, setupIonicReact } from '@ionic/react';
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { CommandCenterPage } from '@/components/CommandCenterPage';
import type { EngineStartConfig } from '@/game/GameWorldEngine';
import { careerStore } from '@/services/careerStore';
import { platformService } from '@/services/platformService';
import { soundEngine } from '@/services/soundEngine';

const CombatArenaPage = lazy(() =>
  import('@/components/CombatArenaPage').then((m) => ({ default: m.CombatArenaPage })),
);

/* Core Ionic CSS required for Ionic components to work properly */
import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import '@ionic/react/css/padding.css';
import '@ionic/react/css/flex-utils.css';
import '@ionic/react/css/display.css';

/* Silent Running Tactical Naval Theme */
import '@/styles/theme.css';

setupIonicReact({
  mode: 'md',
});

export const App: React.FC = () => {
  const [activeSortie, setActiveSortie] = useState<EngineStartConfig | null>(null);

  useEffect(() => {
    void platformService.initializeNativeChrome();
    const prof = careerStore.getProfile();
    soundEngine.setEnabled(prof.soundEnabled);
    platformService.setHapticsEnabled(prof.hapticsEnabled);
  }, []);

  return (
    <IonApp>
      {activeSortie ? (
        <Suspense
          fallback={
            <div
              className="sr-mono"
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: '#020813',
                color: '#00e5ff',
              }}
            >
              INITIALIZING 3D SONAR & REACTOR SYSTEMS...
            </div>
          }
        >
          <CombatArenaPage
            startConfig={activeSortie}
            onExitToCommandCenter={() => setActiveSortie(null)}
          />
        </Suspense>
      ) : (
        <CommandCenterPage onLaunchSortie={(cfg) => setActiveSortie(cfg)} />
      )}
    </IonApp>
  );
};

export default App;
