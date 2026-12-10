import { expect, test, type Page } from '@playwright/test';

/** Collects uncaught errors in the page; each test expects none. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

/** Starts the try-out from the login page and answers the first-run level question. */
async function startDemo(page: Page) {
  await page.goto('#/login');
  await page.getByRole('button', { name: 'Dùng thử, không cần tài khoản' }).click();
  const levels = page.getByRole('radiogroup', { name: 'Chọn trình độ JLPT' });
  await levels.getByRole('radio', { name: /JLPT N5/ }).click();
  await page.getByRole('button', { name: /^Xác nhận N5/ }).click();
  await expect(levels).toBeHidden();
  await expect(page.getByText('Đang dùng thử')).toBeVisible();
}

test('a visitor is sent to the login page for study pages', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('#/vocabulary');
  await expect(page).toHaveURL(/#\/login$/);
  await expect(page.getByRole('button', { name: 'Dùng thử, không cần tài khoản' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the try-out opens every section without an account', async ({ page }) => {
  const errors = watchErrors(page);
  await startDemo(page);
  await expect(page.getByRole('heading', { name: 'Chào Khách dùng thử!' })).toBeVisible();

  for (const path of ['#/vocabulary', '#/kanji', '#/grammar', '#/games', '#/roadmap']) {
    await page.goto(path);
    // a section may open its default sub-page; what matters is that no login is asked
    await expect(page).toHaveURL(new RegExp(path.replace('/', '\\/')));
    await expect(page.locator('main h1').first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('the try-out survives a reload and ends with "Tạo tài khoản"', async ({ page }) => {
  const errors = watchErrors(page);
  await startDemo(page);
  await page.reload();
  await expect(page.getByText('Đang dùng thử')).toBeVisible();
  // the level chosen before the reload is kept, so no question blocks the page
  await expect(page.getByRole('radiogroup', { name: 'Chọn trình độ JLPT' })).toBeHidden();

  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page).toHaveURL(/#\/register$/);
  await expect(page.getByText('Đang dùng thử')).toBeHidden();

  await page.goto('#/kanji');
  await expect(page).toHaveURL(/#\/login$/);
  expect(errors).toEqual([]);
});
