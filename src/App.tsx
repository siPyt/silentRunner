import { IonApp, setupIonicReact } from '@ionic/react';
import React, { useEffect, useState } from 'react';
import { CombatArenaPage } from '@/components/CombatArenaPage';
import { CommandCenterPage } from '@/components/CommandCenterPage';
import type { EngineStartConfig } from '@/game/GameWorldEngine';
import { careerStore } from '@/services/careerStore';
import { platformService } from '@/services/platformService';
import { soundEngine } from '@/services/soundEngine';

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
        <CombatArenaPage
          startConfig={activeSortie}
          onExitToCommandCenter={() => setActiveSortie(null)}
        />
      ) : (
        <CommandCenterPage onLaunchSortie={(cfg) => setActiveSortie(cfg)} />
      )}
    </IonApp>
  );
};

export default App;
