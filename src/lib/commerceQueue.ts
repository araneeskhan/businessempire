import type { CommerceAction } from '../data/commerce';
export class CommerceRejectedError extends Error {}
export interface CommerceRequest { action: CommerceAction; payload: Record<string, unknown>; id: string }
interface Storage { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void>; removeItem(key: string): Promise<void> }
// Persist before sending: a timeout, navigation or restart must reuse the same token.
export class CommerceQueue {
  private busy = new Set<string>();
  constructor(private storage: Storage, private send: (request: CommerceRequest) => Promise<unknown>) {}
  private key(owner: string) { return `be-commerce-pending:${owner}`; }
  async pending(owner: string): Promise<CommerceRequest | null> {
    const raw = await this.storage.getItem(this.key(owner));
    if (!raw) return null;
    const r = JSON.parse(raw) as CommerceRequest;
    if (!r.id || !r.action || !r.payload || r.payload.owner_id !== owner) throw new Error('Saved commerce request is invalid. Do not submit another purchase.');
    return r;
  }
  async execute(owner: string, request?: CommerceRequest): Promise<void> {
    if (this.busy.has(owner)) throw new Error('A commerce request is already being confirmed.');
    this.busy.add(owner);
    try {
      let queued = await this.pending(owner);
      if (queued && request) throw new Error('Confirm the pending operation before starting another.');
      if (!queued) {
        if (!request || request.payload.owner_id !== owner) throw new Error('Commerce account changed.');
        queued = request;
        await this.storage.setItem(this.key(owner), JSON.stringify(queued));
      }
      try { await this.send(queued); }
      catch (error) {
        if (error instanceof CommerceRejectedError) await this.storage.removeItem(this.key(owner));
        throw error;
      }
      await this.storage.removeItem(this.key(owner));
    } finally { this.busy.delete(owner); }
  }
}
