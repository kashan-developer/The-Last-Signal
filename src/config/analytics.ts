/** Analytics & crash reporting are OFF unless VITE_ANALYTICS_ENABLED=true AND the player consents. */
export const ANALYTICS_CONFIG = {
  enabled: import.meta.env.VITE_ANALYTICS_ENABLED === 'true',
  provider: (import.meta.env.VITE_ANALYTICS_PROVIDER ?? 'none') as 'none' | 'firebase' | 'console',
  /** Never send: names, emails, precise location, free text. Only event names + small numeric/enum params. */
  allowedParams: ['chapter', 'mission', 'puzzle', 'ending', 'difficulty', 'placement', 'product', 'seconds', 'reason', 'result'],
};
