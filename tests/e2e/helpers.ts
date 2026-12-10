import type { Page } from '@playwright/test';

export type TLS = { mode: string; [k: string]: any };

export async function bootToMenu(page: Page): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  (page as unknown as { __errors: string[] }).__errors = errors;
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__TLS__?.mode === 'menu', null, { timeout: 120_000 });
  // low preset for software rendering; mark the privacy notice as answered so it doesn't cover the test
  await page.evaluate(() => { const g = (window as any).__TLS__; g.settings.applyPreset('low'); g.settings.update((v: any) => { v.privacy.consentAskedAt = 1; }); g.ui.close('consent'); });
}

export const pageErrors = (page: Page): string[] => (page as unknown as { __errors: string[] }).__errors ?? [];

export async function startChapter(page: Page, n: number, flags: Record<string, unknown> = {}): Promise<void> {
  await page.evaluate(([n, flags]) => {
    const g = (window as any).__TLS__; g.ui.closeAll(); g.state.startRun('normal', n);
    Object.assign(g.state.run.flags, flags, { [`chapter_started:${n}`]: true });
    void g.loadChapter(n, false);
  }, [n, flags] as const);
  await page.waitForFunction(() => (window as any).__TLS__.mode === 'playing', null, { timeout: 300_000, polling: 1000 });
}
