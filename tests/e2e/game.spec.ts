import { expect, test } from '@playwright/test';
import { bootToMenu, pageErrors, startChapter } from './helpers';

test('boots to the main menu with the expected entries', async ({ page }) => {
  await bootToMenu(page);
  for (const label of ['New Game', 'Settings', 'Credits']) await expect(page.getByText(label, { exact: false }).first()).toBeVisible();
  expect(pageErrors(page)).toEqual([]);
});

test('new game via the UI loads chapter 1 and shows the first objective', async ({ page }) => {
  await bootToMenu(page);
  await page.getByText('New Game', { exact: false }).first().click();
  await page.getByTestId('start-game').click();
  await page.waitForFunction(() => (window as any).__TLS__.mode === 'playing', null, { timeout: 300_000, polling: 1000 });
  await page.evaluate(() => (window as any).__TLS__.world.cine.skip());
  await expect(page.locator('.objective')).toContainText('Exit the broken vehicle', { timeout: 120_000 });
  expect(pageErrors(page)).toEqual([]);
});

test('player can leave the car, open the trunk and take the flashlight (interaction + inventory + missions)', async ({ page }) => {
  await bootToMenu(page);
  await startChapter(page, 1);
  // interact through the real interaction system by registered id
  const use = (id: string) => page.evaluate(async (id) => { const w = (window as any).__TLS__.world; await w.interactions.get(id).onInteract(); }, id);
  await use('car_door');
  expect(await page.evaluate(() => (window as any).__TLS__.state.is('car_exited'))).toBe(true);
  await use('car_trunk');
  await use('c1_flashlight');
  await page.evaluate(() => { const g = (window as any).__TLS__; if (g.dialogue.active) g.dialogue.next(); g.missions.evaluate(); g.refreshObjective(); });
  expect(await page.evaluate(() => (window as any).__TLS__.state.has('flashlight'))).toBe(true);
  await expect(page.locator('.objective')).toContainText(/batteries/i, { timeout: 60_000 });
});

test('movement input moves the player', async ({ page }) => {
  await bootToMenu(page);
  await startChapter(page, 1, { car_exited: true });
  const before = await page.evaluate(() => (window as any).__TLS__.world.player.position.z);
  expect(await page.evaluate(() => (window as any).__TLS__.ui.isOpen('consent'))).toBe(false);
  await page.keyboard.down('KeyW');
  // software GL can run below 1 fps in CI: wait for movement instead of a fixed time
  await page.waitForFunction((z0) => Math.abs((window as any).__TLS__.world.player.position.z - z0) > 0.3, before, { timeout: 90_000, polling: 500 });
  await page.keyboard.up('KeyW');
});

test('pause menu opens and save survives a reload', async ({ page }) => {
  await bootToMenu(page);
  await startChapter(page, 2);
  await page.evaluate(() => { const g = (window as any).__TLS__; g.state.setFlag('power_on'); g.state.save('test'); g.pause(); });
  await expect(page.getByText('Resume', { exact: false }).first()).toBeVisible();
  await page.reload();
  await page.waitForFunction(() => (window as any).__TLS__?.mode === 'menu', null, { timeout: 120_000 });
  const run = await page.evaluate(() => { const r = (window as any).__TLS__.state.run; return { chapter: r.chapter, power: !!r.flags.power_on }; });
  expect(run).toEqual({ chapter: 2, power: true });
});

test('rewarded ad (simulator) grants only after completion', async ({ page }) => {
  await bootToMenu(page);
  await page.evaluate(async () => { const g = (window as any).__TLS__; await g.ads.init(); });
  await page.waitForFunction(() => (window as any).__TLS__.ads.canOfferReward(), null, { timeout: 30_000 });
  const p = page.evaluate(() => (window as any).__TLS__.ads.showRewarded('puzzleHint'));
  await expect(page.getByTestId('sim-ad')).toBeVisible();
  await page.waitForTimeout(3000);
  await page.getByTestId('sim-ad-close').click();
  expect(await p).toBe(true);
});
