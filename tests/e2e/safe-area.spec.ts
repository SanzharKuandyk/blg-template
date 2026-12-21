import { expect, test } from "@playwright/test";

function rectsOverlap(a: DOMRect, b: DOMRect): boolean {
  return !(
    a.right <= b.left + 1 ||
    a.left >= b.right - 1 ||
    a.bottom <= b.top + 1 ||
    a.top >= b.bottom - 1
  );
}

test("join and active gameplay stay strictly inside safe-area bounds", async ({
  page,
  browser,
}, testInfo) => {
  const hostCtx = await browser.newContext();
  const hostPage = await hostCtx.newPage();
  await hostPage.goto("/host");
  // Ensure clean lobby state regardless of previous test projects.
  await hostPage.getByRole("button", { name: "New match" }).click();
  await expect(hostPage.getByRole("button", { name: "Start match" })).toBeVisible();

  await page.goto("/");

  // Simulate iPhone landscape Dynamic Island safe-area insets on the notch project.
  const isNotchLandscape = testInfo.project.name === "webkit-iphone-landscape-notch";
  const insets = isNotchLandscape
    ? { top: 0, right: 59, bottom: 21, left: 59 }
    : { top: 0, right: 0, bottom: 0, left: 0 };

  // Verify join input is >=16px (prevents iOS auto-zoom) and button is >=48px tall.
  const nameInput = page.locator('input[name="displayName"]');
  await expect(nameInput).toBeVisible();
  const inputFontSize = await nameInput.evaluate((el) =>
    Number.parseFloat(getComputedStyle(el).fontSize),
  );
  expect(inputFontSize).toBeGreaterThanOrEqual(16);

  const joinBtn = page.getByRole("button", { name: "Join game" });
  const joinBox = await joinBtn.boundingBox();
  expect(joinBox?.height ?? 0).toBeGreaterThanOrEqual(48);

  // Join and start via host page.
  await nameInput.fill("SafeTest");
  await joinBtn.click();
  await expect(page.getByText("Joined as")).toBeVisible();

  await hostPage.getByRole("button", { name: "Start match" }).click();

  // Wait for active canvas play view.
  await expect(page.locator("canvas.game-canvas")).toBeVisible();
  if (isNotchLandscape) {
    await page.addStyleTag({
      content: `:root { --safe-top: ${insets.top}px !important; --safe-right: ${insets.right}px !important; --safe-bottom: ${insets.bottom}px !important; --safe-left: ${insets.left}px !important; }`,
    });
  }
  await page.waitForTimeout(300);

  // Verify zero document overflow.
  const overflow = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    sh: document.documentElement.scrollHeight,
    ch: document.documentElement.clientHeight,
  }));
  expect(overflow.sw).toBeLessThanOrEqual(overflow.cw + 1);
  expect(overflow.sh).toBeLessThanOrEqual(overflow.ch + 1);

  // Verify every [data-hud] block lies inside the safe rectangle and critical controls don't overlap.
  const layoutCheck = await page.evaluate((safe) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const hudEls = [...document.querySelectorAll<HTMLElement>("[data-hud]")];
    const outside: string[] = [];
    const rects: Array<{ name: string; rect: DOMRect }> = [];
    for (const el of hudEls) {
      const name = el.dataset["hud"] ?? "unknown";
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (
        r.left < safe.left - 1 ||
        r.top < safe.top - 1 ||
        r.right > vw - safe.right + 1 ||
        r.bottom > vh - safe.bottom + 1
      ) {
        outside.push(
          `${name}(${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)})`,
        );
      }
      if (name === "joystick" || name === "actions" || name === "top") {
        rects.push({ name, rect: r });
      }
    }
    return { outside, rects };
  }, insets);

  expect(layoutCheck.outside).toEqual([]);
  for (let i = 0; i < layoutCheck.rects.length; i++) {
    for (let j = i + 1; j < layoutCheck.rects.length; j++) {
      const a = layoutCheck.rects[i];
      const b = layoutCheck.rects[j];
      if (!a || !b) continue;
      expect(rectsOverlap(a.rect, b.rect), `${a.name} overlaps ${b.name}`).toBe(false);
    }
  }

  await page.screenshot({ path: `artifacts/safe-area-${testInfo.project.name}.png` });
  await hostPage.getByRole("button", { name: "New match" }).click();
  await hostCtx.close();
});
