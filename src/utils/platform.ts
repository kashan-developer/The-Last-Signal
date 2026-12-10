import { Capacitor } from '@capacitor/core';

export const isNative = () => Capacitor.isNativePlatform();
export const platform = () => Capacitor.getPlatform(); // 'android' | 'ios' | 'web'
export const isDev = import.meta.env.DEV;
export const isE2E: boolean = typeof __E2E__ !== 'undefined' && __E2E__;
export const isMobileUA = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
