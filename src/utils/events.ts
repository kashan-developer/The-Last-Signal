type Handler<T> = (payload: T) => void;

/** Minimal typed event emitter. */
export class Emitter<Events extends { [K in keyof Events]: unknown }> {
  private handlers = new Map<keyof Events, Set<Handler<never>>>();
  on<K extends keyof Events>(event: K, fn: Handler<Events[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) { set = new Set(); this.handlers.set(event, set); }
    set.add(fn as Handler<never>);
    return () => this.off(event, fn);
  }
  once<K extends keyof Events>(event: K, fn: Handler<Events[K]>): () => void {
    const off = this.on(event, (p) => { off(); fn(p); });
    return off;
  }
  off<K extends keyof Events>(event: K, fn: Handler<Events[K]>): void { this.handlers.get(event)?.delete(fn as Handler<never>); }
  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try { (fn as Handler<Events[K]>)(payload); } catch (e) { console.error(`[events] handler for ${String(event)} failed`, e); }
    }
  }
  clear(): void { this.handlers.clear(); }
}
