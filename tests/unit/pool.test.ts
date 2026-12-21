import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ObjectPool } from "../../src/shared/pool.ts";

describe("ObjectPool", () => {
  it("reuses released objects and respects maxActive", () => {
    let created = 0;
    const pool = new ObjectPool({
      factory: () => ({ id: ++created, life: 0 }),
      reset: (item) => {
        item.life = 1;
      },
      initialCapacity: 2,
      maxActive: 3,
    });

    assert.equal(pool.freeCount, 2);
    const a = pool.acquire();
    const b = pool.acquire();
    const c = pool.acquire();
    const d = pool.acquire();
    assert.ok(a && b && c);
    assert.equal(d, null);
    assert.equal(created, 3);
    assert.equal(pool.active.length, 3);

    pool.releaseAt(0);
    assert.equal(pool.active.length, 2);
    assert.equal(pool.freeCount, 1);

    const reused = pool.acquire();
    assert.equal(reused, a);
    assert.equal(created, 3);

    pool.clear();
    assert.equal(pool.active.length, 0);
    assert.equal(pool.freeCount, 3);
  });
});
