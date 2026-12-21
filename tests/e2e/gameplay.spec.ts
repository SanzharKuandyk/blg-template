import { expect, test } from "@playwright/test";

test("full classroom loop: host, projector, late-join, reload reconnect, stress wave, reset", async ({
  browser,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "chromium-desktop",
    "Multi-context flow runs once on desktop",
  );

  const hostCtx = await browser.newContext();
  const hostPage = await hostCtx.newPage();
  await hostPage.goto("/host");
  await expect(hostPage.getByRole("button", { name: "Start match" })).toBeVisible();

  const projCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const projPage = await projCtx.newPage();
  await projPage.goto("/projector");
  await expect(projPage.locator("canvas.game-canvas")).toBeVisible();

  // Student 1 joins in lobby.
  const p1Ctx = await browser.newContext();
  const p1Page = await p1Ctx.newPage();
  await p1Page.goto("/");
  await p1Page.locator('input[name="displayName"]').fill("Alice");
  await p1Page.getByRole("button", { name: "Join game" }).click();
  await expect(p1Page.getByText("Joined as")).toBeVisible();

  // Host starts the match.
  await hostPage.getByRole("button", { name: "Start match" }).click();
  await expect(p1Page.locator("canvas.game-canvas")).toBeVisible();

  // Student 2 arrives LATE (mid-match) and joins seamlessly with no secret keys.
  const p2Ctx = await browser.newContext();
  const p2Page = await p2Ctx.newPage();
  await p2Page.goto("/");
  await p2Page.locator('input[name="displayName"]').fill("LateBob");
  await p2Page.getByRole("button", { name: "Join game" }).click();
  await expect(p2Page.locator("canvas.game-canvas")).toBeVisible();

  // Move and pulse.
  await p1Page.keyboard.down("KeyD");
  await p1Page.waitForTimeout(350);
  await p1Page.keyboard.press("Space");
  await p1Page.keyboard.up("KeyD");

  // Reload reconnects Student 1 straight back into active match.
  await p1Page.reload();
  await expect(p1Page.locator("canvas.game-canvas")).toBeVisible();

  // Duplicate tab takes over cleanly; first tab displays "Play here".
  const p1Dup = await p1Ctx.newPage();
  await p1Dup.goto("/");
  await expect(p1Dup.locator("canvas.game-canvas")).toBeVisible();
  await expect(p1Page.getByText("This game is open in another tab.")).toBeVisible();
  await expect(p1Page.getByRole("button", { name: "Play here" })).toBeVisible();

  // Host spawns +50 stress wave and resets match.
  await hostPage.getByRole("button", { name: "Spawn +50 wave" }).click();
  await hostPage.getByRole("button", { name: "New match" }).click();
  await expect(p2Page.getByRole("button", { name: "Join game" })).toBeVisible();

  await hostCtx.close();
  await projCtx.close();
  await p1Ctx.close();
  await p2Ctx.close();
});
