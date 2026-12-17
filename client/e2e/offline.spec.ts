import { expect, test } from '@playwright/test';

/**
 * The service worker is built into the production bundle and needs `asset-manifest.json` (vite `build.manifest`).
 * After the first load the app must open and study cards with the network cut.
 */
test('the app reloads and studies cards with the network cut', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('#/login');
  await expect(page.getByRole('button', { name: 'Học thử 5 phút' })).toBeVisible();
  // `ready` resolves once the worker is active; its install step has then cached the offline files
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }),
      );
    }
  });
  const cached = await page.evaluate(async () => {
    const names = (await caches.keys()).filter((name) => name.startsWith('nihongo-static-'));
    return names.length === 0 ? [] : (await (await caches.open(names[0])).keys()).map((request) => request.url);
  });
  expect(cached.some((url) => url.endsWith('/index.html'))).toBe(true);
  expect(cached.some((url) => /\/assets\/ReviewPage-.*\.js$/.test(url))).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Học thử 5 phút' })).toBeVisible();
  await page.getByRole('button', { name: 'Học thử 5 phút' }).click();
  await expect(page).toHaveURL(/#\/review/);
  await expect(page.getByRole('button', { name: 'Hiện đáp án' })).toBeVisible();
  await page.getByRole('button', { name: 'Hiện đáp án' }).click();
  await expect(page.getByRole('button', { name: /^Dễ,/ })).toBeVisible();
  await page.getByRole('button', { name: /^Dễ,/ }).click();
  await expect(page.getByText(/^1 \/ \d+$/)).toBeVisible();

  // a full reload straight onto the review page, still offline: the page and its lazy chunks come from the cache
  await page.reload();
  await expect(page).toHaveURL(/#\/review/);
  await expect(page.getByRole('heading', { name: 'Hết thẻ hôm nay' })).toBeVisible();
  expect(errors).toEqual([]);
});
