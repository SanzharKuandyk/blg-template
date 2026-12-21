import { onMounted, onUnmounted, readonly, ref } from "vue";

export function useViewport() {
  const width = ref(window.innerWidth);
  const height = ref(window.innerHeight);
  const offsetTop = ref(0);
  const isKeyboardOpen = ref(false);
  const isLandscape = ref(window.innerWidth > window.innerHeight);
  const isCompact = ref(Math.min(window.innerWidth, window.innerHeight) < 520);

  let baselineHeight = window.innerHeight;

  const update = (): void => {
    const vv = window.visualViewport;
    const nextW = Math.round(vv ? vv.width : window.innerWidth);
    const nextH = Math.round(vv ? vv.height : window.innerHeight);
    const nextLandscape = nextW > nextH;
    if (nextLandscape !== isLandscape.value) {
      baselineHeight = window.innerHeight;
    } else if (window.innerHeight > baselineHeight) {
      baselineHeight = window.innerHeight;
    }
    width.value = nextW;
    height.value = nextH;
    offsetTop.value = Math.round(vv ? vv.offsetTop : 0);
    isLandscape.value = nextLandscape;
    isCompact.value = Math.min(nextW, nextH) < 520;
    isKeyboardOpen.value = vv ? baselineHeight - vv.height > 140 : false;
  };

  onMounted(() => {
    update();
    window.addEventListener("resize", update, { passive: true });
    window.visualViewport?.addEventListener("resize", update, { passive: true });
    window.visualViewport?.addEventListener("scroll", update, { passive: true });
  });

  onUnmounted(() => {
    window.removeEventListener("resize", update);
    window.visualViewport?.removeEventListener("resize", update);
    window.visualViewport?.removeEventListener("scroll", update);
  });

  return {
    width: readonly(width),
    height: readonly(height),
    offsetTop: readonly(offsetTop),
    isKeyboardOpen: readonly(isKeyboardOpen),
    isLandscape: readonly(isLandscape),
    isCompact: readonly(isCompact),
  };
}
