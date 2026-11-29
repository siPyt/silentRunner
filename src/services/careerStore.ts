import { Preferences } from '@capacitor/preferences';
import type { CareerProfile, SubmarineClassId, SubmarineUpgrades } from '@/types/game';

const STORAGE_KEY = 'silent_running_career_v1';

const createDefaultUpgrades = (): SubmarineUpgrades => ({
  hullCoatingLevel: 0,
  propulsorLevel: 0,
  sonarArrayLevel: 0,
  weaponsBayLevel: 0,
});

export const createDefaultCareerProfile = (): CareerProfile => ({
  commanderName: 'CDR. VANCE',
  credits: 2500,
  totalTonnageSunk: 0,
  totalShipsSunk: 0,
  selectedSubClass: 'virginia',
  unlockedSubs: ['virginia'],
  completedMissions: [],
  upgrades: {
    virginia: createDefaultUpgrades(),
    seawolf: createDefaultUpgrades(),
    astute: createDefaultUpgrades(),
  },
  soundEnabled: true,
  hapticsEnabled: true,
});

class CareerStore {
  private profile: CareerProfile = createDefaultCareerProfile();
  private listeners = new Set<(profile: CareerProfile) => void>();

  constructor() {
    this.hydrateSync();
  }

  private hydrateSync(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<CareerProfile>;
          this.profile = {
            ...createDefaultCareerProfile(),
            ...parsed,
            upgrades: {
              ...createDefaultCareerProfile().upgrades,
              ...(parsed.upgrades ?? {}),
            },
          };
        }
      }
    } catch {
      this.profile = createDefaultCareerProfile();
    }
  }

  async hydrateNative(): Promise<CareerProfile> {
    try {
      const { value } = await Preferences.get({ key: STORAGE_KEY });
      if (value) {
        const parsed = JSON.parse(value) as Partial<CareerProfile>;
        this.profile = {
          ...createDefaultCareerProfile(),
          ...parsed,
          upgrades: {
            ...createDefaultCareerProfile().upgrades,
            ...(parsed.upgrades ?? {}),
          },
        };
        this.emit();
      }
    } catch {
      // Uses localStorage fallback on Web/Vercel
    }
    return this.getProfile();
  }

  getProfile(): CareerProfile {
    return {
      ...this.profile,
      unlockedSubs: [...this.profile.unlockedSubs],
      completedMissions: [...this.profile.completedMissions],
      upgrades: {
        virginia: { ...this.profile.upgrades.virginia },
        seawolf: { ...this.profile.upgrades.seawolf },
        astute: { ...this.profile.upgrades.astute },
      },
    };
  }

  subscribe(listener: (profile: CareerProfile) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private persist(): void {
    const serialized = JSON.stringify(this.profile);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, serialized);
      }
    } catch {
      // ignore storage quota errors
    }
    void Preferences.set({ key: STORAGE_KEY, value: serialized }).catch(() => undefined);
    this.emit();
  }

  private emit(): void {
    const snapshot = this.getProfile();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  selectSubmarine(subId: SubmarineClassId): void {
    if (this.profile.unlockedSubs.includes(subId)) {
      this.profile.selectedSubClass = subId;
      this.persist();
    }
  }

  unlockSubmarine(subId: SubmarineClassId, cost: number): boolean {
    if (this.profile.unlockedSubs.includes(subId)) return true;
    if (this.profile.credits < cost) return false;
    this.profile.credits -= cost;
    this.profile.unlockedSubs.push(subId);
    this.profile.selectedSubClass = subId;
    this.persist();
    return true;
  }

  purchaseUpgrade(
    subId: SubmarineClassId,
    track: keyof SubmarineUpgrades,
    cost: number,
  ): boolean {
    const current = this.profile.upgrades[subId][track];
    if (current >= 3 || this.profile.credits < cost) {
      return false;
    }
    this.profile.credits -= cost;
    this.profile.upgrades[subId][track] = current + 1;
    this.persist();
    return true;
  }

  recordCombatRewards(params: {
    creditsEarned: number;
    tonnageSunk: number;
    shipsSunk: number;
    completedMissionId?: string;
  }): void {
    this.profile.credits += Math.max(0, Math.round(params.creditsEarned));
    this.profile.totalTonnageSunk += Math.max(0, Math.round(params.tonnageSunk));
    this.profile.totalShipsSunk += Math.max(0, Math.round(params.shipsSunk));
    if (
      params.completedMissionId &&
      !this.profile.completedMissions.includes(params.completedMissionId)
    ) {
      this.profile.completedMissions.push(params.completedMissionId);
    }
    this.persist();
  }

  setAudioPreferences(soundEnabled: boolean, hapticsEnabled: boolean): void {
    this.profile.soundEnabled = soundEnabled;
    this.profile.hapticsEnabled = hapticsEnabled;
    this.persist();
  }
}

export const careerStore = new CareerStore();
