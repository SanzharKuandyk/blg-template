/** Zero-GC reusable object pool for particles, rings, projectiles, and popups. */
export class ObjectPool<T> {
  readonly active: T[] = [];
  private readonly free: T[] = [];
  private readonly factory: () => T;
  private readonly resetFn: (item: T) => void;
  private readonly maxActive: number;

  constructor(options: {
    factory: () => T;
    reset: (item: T) => void;
    initialCapacity?: number;
    maxActive?: number;
  }) {
    this.factory = options.factory;
    this.resetFn = options.reset;
    this.maxActive = options.maxActive ?? Number.POSITIVE_INFINITY;

    const initial = options.initialCapacity ?? 0;
    for (let i = 0; i < initial; i++) {
      this.free.push(this.factory());
    }
  }

  acquire(): T | null {
    if (this.active.length >= this.maxActive) {
      return null;
    }
    const item = this.free.pop() ?? this.factory();
    this.resetFn(item);
    this.active.push(item);
    return item;
  }

  /** Removes the item at `index` in O(1) via swap-pop while iterating backwards. */
  releaseAt(index: number): void {
    const lastIndex = this.active.length - 1;
    const item = this.active[index];
    if (item === undefined) return;
    if (index !== lastIndex) {
      const last = this.active[lastIndex];
      if (last !== undefined) {
        this.active[index] = last;
      }
    }
    this.active.pop();
    this.free.push(item);
  }

  clear(): void {
    while (this.active.length > 0) {
      const item = this.active.pop();
      if (item !== undefined) {
        this.free.push(item);
      }
    }
  }

  get freeCount(): number {
    return this.free.length;
  }
}
