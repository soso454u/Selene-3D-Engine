// A cache entry is kept only while at least one live scope owns a reference.
export class AssetStore {
  #entries = new Map();
  async acquire(key, load, dispose) {
    let entry = this.#entries.get(key);
    if (!entry) {
      entry = {refs:0, value:undefined, settled:false, released:false};
      entry.promise = Promise.resolve().then(load).then(value => {
        entry.value = value; entry.settled = true;
        if (entry.refs === 0) this.#releaseValue(entry);
        return value;
      }, error => {
        entry.settled = true; entry.released = true;
        if (this.#entries.get(key) === entry) this.#entries.delete(key);
        throw error;
      });
      entry.dispose = dispose;
      this.#entries.set(key, entry);
    }
    entry.refs++;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      if (--entry.refs === 0) {
        if (this.#entries.get(key) === entry) this.#entries.delete(key);
        if (entry.settled) this.#releaseValue(entry);
      }
    };
    try { return {value:await entry.promise, release}; }
    catch (error) { release(); throw error; }
  }
  #releaseValue(entry) {
    if (!entry.released) { entry.released = true; entry.dispose(entry.value); }
  }
  get size() { return this.#entries.size; }
}
export class ResourceScope {
  #store; #owned = new Set(); #refs = new Map(); #closed = false;
  constructor(store) { this.#store = store; }
  get closed() { return this.#closed; }
  own(value) {
    if (!value || typeof value.dispose !== 'function') throw new TypeError('own() requires an explicitly disposable resource');
    if (this.#closed) { value.dispose(); throw new Error('Scope closed'); }
    this.#owned.add(value); return value;
  }
  async asset(key, load, dispose = value => value.dispose()) {
    if (this.#closed) throw new Error('Scope closed');
    // Deduplicate concurrent requests from the same scope.
    if (!this.#refs.has(key)) {
      this.#refs.set(key, this.#store.acquire(key, load, dispose).then(ref => {
        if (this.#closed) { ref.release(); throw new Error('Scope closed'); }
        return ref;
      }).catch(error => { this.#refs.delete(key); throw error; }));
    }
    return (await this.#refs.get(key)).value;
  }
  dispose() {
    if (this.#closed) return;
    this.#closed = true;
    // Cleanup all owned resources even if one custom disposer fails.
    for (const value of [...this.#owned].reverse()) { try { value.dispose(); } catch(e) { console.warn('Selene resource disposal failed',e); } }
    this.#owned.clear();
    for (const ref of this.#refs.values()) ref.then(({release}) => release()).catch(e => { if (e.message !== 'Scope closed') console.warn('Selene asset disposal failed',e); });
    this.#refs.clear();
  }
}
