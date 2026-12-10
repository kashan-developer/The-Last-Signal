/// <reference types="vite/client" />
declare const __E2E__: boolean;

interface ImportMetaEnv {
  readonly VITE_ADS_ENABLED?: string;
  readonly VITE_ADS_TEST_MODE?: string;
  readonly VITE_ADMOB_APP_ID?: string;
  readonly VITE_ADMOB_REWARDED_ID?: string;
  readonly VITE_ADMOB_INTERSTITIAL_ID?: string;
  readonly VITE_ADMOB_BANNER_ID?: string;
  readonly VITE_IAP_ENABLED?: string;
  readonly VITE_IAP_VALIDATOR_URL?: string;
  readonly VITE_ANALYTICS_ENABLED?: string;
  readonly VITE_ANALYTICS_PROVIDER?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv; }
