import { IAP_CONFIG, PRODUCTS, type ProductDef } from '../config/purchases';
import { Emitter } from '../utils/events';
import { isNative } from '../utils/platform';

export type PurchaseState = 'unavailable' | 'ready' | 'pending' | 'owned' | 'error';
type Events = { entitlements: string[]; state: { productId: string; state: PurchaseState; message?: string } };

/** Minimal surface of cordova-plugin-purchase (CdvPurchase) used here. */
interface CdvStore {
  register(p: { id: string; type: string; platform: string }[]): void;
  when(): { approved(cb: (t: any) => void): any; verified(cb: (r: any) => void): any; finished(cb: (t: any) => void): any; pending?(cb: (t: any) => void): any };
  initialize(platforms: string[]): Promise<unknown>;
  get(id: string, platform?: string): any;
  validator: unknown;
  restorePurchases(): Promise<unknown>;
  owned(id: string): boolean;
  error(cb: (e: { message: string }) => void): void;
}

/**
 * Google Play Billing via cordova-plugin-purchase, gated behind IAP_CONFIG.enabled.
 * Flow: order → approved → server verification (IAP_CONFIG.validatorUrl) → finish (acknowledge) →
 * entitlement. Pending purchases are shown as pending and only granted after Play confirms.
 * No purchase is ever simulated as successful. When not configured, the store screen explains that.
 */
export class PurchaseManager extends Emitter<Events> {
  entitlements = new Set<string>();
  private store: CdvStore | null = null;
  states = new Map<string, PurchaseState>();
  reason = '';

  constructor(initial: string[]) { super(); initial.forEach((e) => this.entitlements.add(e)); }

  get available(): boolean { return !!this.store; }
  products(): ProductDef[] { return PRODUCTS.filter((p) => !IAP_CONFIG.unreleased.includes(p.id)); }

  async init(): Promise<void> {
    if (!IAP_CONFIG.enabled) { this.reason = 'In-app purchases are not enabled in this build.'; return; }
    if (!isNative()) { this.reason = 'Purchases are only available in the Google Play version.'; return; }
    if (!IAP_CONFIG.validatorUrl) { this.reason = 'Purchase verification server is not configured.'; return; }
    const w = window as unknown as { CdvPurchase?: { store: CdvStore; ProductType: Record<string, string>; Platform: Record<string, string> } };
    if (!w.CdvPurchase) { this.reason = 'Billing plugin not installed (see docs/IN_APP_PURCHASES.md).'; return; }
    const { store, ProductType, Platform } = w.CdvPurchase;
    store.register(PRODUCTS.map((p) => ({ id: p.id, type: p.type === 'consumable' ? ProductType.CONSUMABLE : ProductType.NON_CONSUMABLE, platform: Platform.GOOGLE_PLAY })));
    store.validator = IAP_CONFIG.validatorUrl; // server-side receipt validation endpoint
    store.when()
      .approved((t: any) => t.verify())
      .verified((r: any) => r.finish())
      .finished((t: any) => { for (const p of t.products ?? []) this.grant(p.id); });
    store.when().pending?.((t: any) => { for (const p of t.products ?? []) this.setState(p.id, 'pending'); });
    store.error((e) => this.emit('state', { productId: '', state: 'error', message: e.message }));
    await store.initialize([Platform.GOOGLE_PLAY]);
    this.store = store;
    for (const p of PRODUCTS) if (store.owned(p.id)) this.grant(p.id);
  }

  private setState(id: string, s: PurchaseState) { this.states.set(id, s); this.emit('state', { productId: id, state: s }); }

  private grant(productId: string): void {
    const p = PRODUCTS.find((x) => x.id === productId); if (!p) return;
    this.entitlements.add(p.entitlement);
    this.setState(productId, 'owned');
    this.emit('entitlements', [...this.entitlements]);
  }

  async buy(productId: string): Promise<void> {
    if (!this.store) throw new Error(this.reason || 'Store unavailable');
    const offer = this.store.get(productId)?.getOffer?.();
    if (!offer) throw new Error('Product not found in Google Play Console');
    this.setState(productId, 'pending');
    const err = await offer.order();
    if (err) this.setState(productId, 'error');
  }

  async restore(): Promise<void> { if (this.store) await this.store.restorePurchases(); }
  has(entitlement: string) { return this.entitlements.has(entitlement); }
}
