import { describe, expect, it, beforeEach } from 'vitest';
import { SettingsStore, defaultSettings } from '../../src/storage/Settings';

describe('SettingsStore', () => {
  beforeEach(() => localStorage.clear());
  it('persists updates and merges new defaults', () => {
    const s = new SettingsStore();
    s.update((v) => { v.audio.music = 0.2; v.accessibility.subtitleSize = 'xl'; });
    const again = new SettingsStore();
    expect(again.value.audio.music).toBe(0.2);
    expect(again.value.accessibility.subtitleSize).toBe('xl');
    expect(again.value.graphics).toBeTruthy();
  });
  it('defaults keep analytics off and ad consent unknown', () => {
    const d = defaultSettings();
    expect(d.privacy.analyticsConsent).toBe(false);
    expect(d.privacy.adConsent).toBe('unknown');
  });
});
