interface WakeLockSentinelLike {
  release(): Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request(type: "screen"): Promise<WakeLockSentinelLike>;
  };
}

let sentinel: WakeLockSentinelLike | null = null;
let desired = false;

async function acquire(): Promise<void> {
  if (!desired || document.hidden) return;
  const nav = navigator as NavigatorWithWakeLock;
  if (!nav.wakeLock) return;
  try {
    sentinel = await nav.wakeLock.request("screen");
  } catch {
    // Gracefully ignored on unsupported browsers or Low Power Mode.
  }
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && desired) {
    void acquire();
  }
});

export function enableWakeLock(): void {
  desired = true;
  void acquire();
}

export function disableWakeLock(): void {
  desired = false;
  if (sentinel) {
    void sentinel.release().catch(() => undefined);
    sentinel = null;
  }
}
