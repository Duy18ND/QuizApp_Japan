import { expect, test } from '@playwright/test';

test('an exam date that is too close offers more minutes, and one tap fixes the plan', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.clock.setFixedTime(new Date('2027-03-01T05:00:00Z'));

  await page.goto('#/login');
  await page.getByRole('button', { name: 'Dùng thử, không cần tài khoản' }).click();
  const levels = page.getByRole('radiogroup', { name: 'Chọn trình độ JLPT' });
  await levels.getByRole('radio', { name: /JLPT N5/ }).click();
  await page.getByRole('button', { name: /^Xác nhận N5/ }).click();
  await expect(levels).toBeHidden();

  await page.goto('#/settings');
  const examDate = page.getByLabel('Ngày thi');
  await expect(page.getByText(/^(Kịp|Không kịp)/)).toHaveCount(0);

  // 38 days left = 31 study days + 7 review days; the default 25 min/day plan has 35 sessions
  await examDate.fill('2027-04-08');
  await expect(page.getByText('Không kịp: cần ~30 phút/ngày')).toBeVisible();
  await test.info().attach('not-in-time', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Đặt 30 phút' }).click();
  await expect(page.getByText(/^Kịp: xong lộ trình khoảng 30\/03\/2027, còn 8 ngày để ôn/)).toBeVisible();

  // more than the app offers: no button
  await examDate.fill('2027-03-20');
  await expect(page.getByText(/^Không kịp: cần ~\d+ phút\/ngày$/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Đặt \d+ phút$/ })).toHaveCount(0);

  expect(errors).toEqual([]);
});
