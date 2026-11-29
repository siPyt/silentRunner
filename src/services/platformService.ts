import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';

/**
 * Cross-platform wrapper for iOS, Android (Capacitor), and Vercel Web browsers.
 */
class PlatformService {
  private hapticsAllowed = true;

  setHapticsEnabled(enabled: boolean): void {
    this.hapticsAllowed = enabled;
  }

  isNativeMobile(): boolean {
    return Capacitor.isNativePlatform();
  }

  getPlatformLabel(): string {
    const platform = Capacitor.getPlatform();
    if (platform === 'ios') return 'Apple iOS Native';
    if (platform === 'android') return 'Google Android Native';
    return 'WebGL Cloud / PWA';
  }

  async initializeNativeChrome(): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    try {
      await StatusBar.setStyle({ style: Style.Dark });
      if (Capacitor.getPlatform() === 'android') {
        await StatusBar.setBackgroundColor({ color: '#020813' });
      }
    } catch {
      // Safe fallback when running in environments without status bar plugin
    }
  }

  async impactLight(): Promise<void> {
    if (!this.hapticsAllowed) return;
    if (Capacitor.isNativePlatform()) {
      try {
        await Haptics.impact({ style: ImpactStyle.Light });
        return;
      } catch {
        // fallback below
      }
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(12);
    }
  }

  async impactHeavy(): Promise<void> {
    if (!this.hapticsAllowed) return;
    if (Capacitor.isNativePlatform()) {
      try {
        await Haptics.impact({ style: ImpactStyle.Heavy });
        return;
      } catch {
        // fallback below
      }
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([30, 20, 45]);
    }
  }

  async notifyWarning(): Promise<void> {
    if (!this.hapticsAllowed) return;
    if (Capacitor.isNativePlatform()) {
      try {
        await Haptics.notification({ type: NotificationType.Warning });
        return;
      } catch {
        // fallback below
      }
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([40, 40, 40]);
    }
  }
}

export const platformService = new PlatformService();
