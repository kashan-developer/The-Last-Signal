import { ANALYTICS_CONFIG } from '../config/analytics';

type Params = Record<string, string | number | boolean>;

/**
 * Privacy-first analytics facade. Disabled unless VITE_ANALYTICS_ENABLED=true AND the player opted in
 * (Settings → Privacy). Params are whitelisted (ANALYTICS_CONFIG.allowedParams); no personal data.
 * Provider 'firebase' expects @capacitor-firebase/analytics to be installed (docs/PRIVACY_AND_DATA_SAFETY.md).
 */
export class Analytics {
  consent = false;
  private sessionStart = Date.now();
  private queue: { name: string; params: Params }[] = [];

  get active() { return ANALYTICS_CONFIG.enabled && this.consent && ANALYTICS_CONFIG.provider !== 'none'; }

  setConsent(v: boolean) { this.consent = v; if (v) this.flush(); else this.queue = []; }

  track(name: string, params: Params = {}): void {
    const clean: Params = {};
    for (const [k, v] of Object.entries(params)) if (ANALYTICS_CONFIG.allowedParams.includes(k)) clean[k] = v;
    if (!this.active) return;
    this.queue.push({ name, params: clean });
    if (this.queue.length > 50) this.queue.shift();
    this.flush();
  }

  private flush(): void {
    if (!this.active) return;
    const items = this.queue.splice(0);
    for (const e of items) {
      if (ANALYTICS_CONFIG.provider === 'console') console.info('[analytics]', e.name, e.params);
      else if (ANALYTICS_CONFIG.provider === 'firebase') {
        const fb = (window as unknown as { FirebaseAnalytics?: { logEvent(o: { name: string; params: Params }): Promise<void> } }).FirebaseAnalytics;
        void fb?.logEvent({ name: e.name, params: e.params }).catch(() => {});
      }
    }
  }

  sessionSeconds() { return Math.round((Date.now() - this.sessionStart) / 1000); }

  /** Crash/error hook. Only reports error type + message (no stack paths with user data). */
  installErrorHandlers(): void {
    window.addEventListener('error', (e) => this.track('app_error', { reason: String(e.message).slice(0, 90) }));
    window.addEventListener('unhandledrejection', (e) => this.track('app_error', { reason: String((e as PromiseRejectionEvent).reason).slice(0, 90) }));
  }
}
