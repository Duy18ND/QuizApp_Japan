import { expect, test, type Page } from '@playwright/test';

const CARRY_OVER_KEY = 'nihongo_demo_carryover_v1';
const SAMPLE_CARDS = 12;

/** Collects uncaught errors and console errors; each test expects none. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

const flipButton = (page: Page) => page.getByRole('button', { name: 'Hiện đáp án' });
const easyButton = (page: Page) => page.getByRole('button', { name: /^Dễ,/ });
const summary = (page: Page) => page.getByRole('heading', { name: /Xong hôm nay/ });

/**
 * Studies every sample card, rating each one "Dễ" so none comes back in the same session.
 * Desktop uses only the keyboard (Space, then 4); other devices tap the buttons.
 */
async function studyAllCards(page: Page, keyboardOnly: boolean) {
  for (let studied = 0; studied < SAMPLE_CARDS; studied += 1) {
    await expect(page.getByText(`${studied} / ${SAMPLE_CARDS}`)).toBeVisible();
    if (keyboardOnly) {
      await page.keyboard.press('Space');
      await expect(easyButton(page)).toBeVisible();
      await page.keyboard.press('4');
    } else {
      await flipButton(page).click();
      await easyButton(page).click();
    }
  }
  await expect(summary(page)).toBeVisible();
}

async function openQuickTrial(page: Page) {
  await page.goto('#/login');
  await page.getByRole('button', { name: 'Học thử 5 phút' }).click();
  await expect(page).toHaveURL(/#\/review/);
  await expect(flipButton(page)).toBeVisible();
}

test('quick trial: first card within 2 taps, study all 12 cards, invite appears and "Để sau" hides it', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await openQuickTrial(page);
  await expect(page.getByText(`0 / ${SAMPLE_CARDS}`)).toBeVisible();

  await studyAllCards(page, testInfo.project.name === 'desktop');

  // first session: the invite card is part of the summary, not a modal
  const invite = page.getByRole('region', { name: 'Lưu tiến độ và nhận nhắc học' });
  await expect(invite).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await invite.getByRole('button', { name: 'Để sau' }).click();
  await expect(invite).toBeHidden();

  // snoozed for 3 days: leave the demo and start a second session, the invite stays hidden
  await page.goto('#/');
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page).toHaveURL(/#\/register$/);
  await openQuickTrial(page);
  await studyAllCards(page, testInfo.project.name === 'desktop');
  await expect(page.getByRole('heading', { name: 'Lưu tiến độ và nhận nhắc học' })).toBeHidden();
  expect(errors).toEqual([]);
});

test('"Tạo tài khoản" from the demo keeps the studied cards in a snapshot and opens the register page', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await openQuickTrial(page);

  const studied = 3;
  for (let i = 0; i < studied; i += 1) {
    if (testInfo.project.name === 'desktop') {
      await page.keyboard.press('Space');
      await page.keyboard.press('4');
    } else {
      await flipButton(page).click();
      await easyButton(page).click();
    }
    await expect(page.getByText(`${i + 1} / ${SAMPLE_CARDS}`)).toBeVisible();
  }

  await page.goto('#/');
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page).toHaveURL(/#\/register$/);

  const snapshot = await page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as { srsLogs: Array<{ rating: number }>; srsCards: unknown[]; createdAt: string }) : null;
  }, CARRY_OVER_KEY);
  expect(snapshot).not.toBeNull();
  expect(snapshot?.srsLogs).toHaveLength(studied);
  expect(snapshot?.srsLogs.every((log) => log.rating === 4)).toBe(true);
  expect(snapshot?.srsCards).toHaveLength(studied);
  expect(Date.now() - Date.parse(snapshot?.createdAt ?? '')).toBeLessThan(60_000);
  expect(errors).toEqual([]);
});

test('the invite card "Tạo tài khoản" also saves the snapshot before leaving the demo', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await openQuickTrial(page);
  await studyAllCards(page, testInfo.project.name === 'desktop');

  await page.getByRole('region', { name: 'Lưu tiến độ và nhận nhắc học' }).getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page).toHaveURL(/#\/register$/);
  const logs = await page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as { srsLogs: unknown[] }).srsLogs.length : 0;
  }, CARRY_OVER_KEY);
  expect(logs).toBe(SAMPLE_CARDS);
  expect(errors).toEqual([]);
});
