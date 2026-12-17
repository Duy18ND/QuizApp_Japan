import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

function openDialog(page: Page, heading: string | RegExp) {
  return page.locator('dialog[open]').filter({ has: page.getByRole('heading', { name: heading }) });
}

async function startDemoN5(page: Page) {
  await page.goto('#/login');
  await page.getByRole('button', { name: 'Dùng thử, không cần tài khoản' }).click();
  const levels = page.getByRole('radiogroup', { name: 'Chọn trình độ JLPT' });
  await levels.getByRole('radio', { name: /JLPT N5/ }).click();
  await page.getByRole('button', { name: /^Xác nhận N5/ }).click();
  await expect(levels).toBeHidden();
}

test('lộ trình chuẩn: mở Màn 1, xem các chặng và bắt đầu phiên học', async ({ page }) => {
  const errors = watchErrors(page);
  await startDemoN5(page);

  await page.goto('#/roadmap');
  await expect(page.getByRole('button', { name: 'Học Màn 1' })).toBeVisible();

  await page.getByRole('button', { name: 'Học Màn 1' }).click();
  const stageModal = openDialog(page, /^Màn 1 ·/);
  await expect(stageModal).toBeVisible();
  await expect(stageModal.getByText(/Online hôm nay/)).toBeVisible();

  // Mở phiên học từ nút CTA "Lật thẻ" trong Chặng 1 rồi quay lại Lộ trình
  await stageModal.getByRole('button', { name: 'Lật thẻ', exact: true }).first().click();
  await expect(page).toHaveURL(/#\/roadmap\/stage\//);
  const backLink = page.getByRole('link', { name: /Quay lại Lộ trình \(Màn 1\)/ });
  await expect(backLink).toBeVisible({ timeout: 15_000 });
  await backLink.click();
  await expect(page).toHaveURL(/#\/roadmap/);

  expect(errors).toEqual([]);
});

test('lộ trình riêng: tạo bài tự soạn, làm xong đánh dấu hoàn thành, chia sẻ mã dài và nhập lại mã', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startDemoN5(page);
  await page.goto('#/roadmap');

  // 1. Tạo lộ trình riêng gồm 1 buổi + 1 bài Quiz tự tạo
  await page.getByRole('button', { name: 'Tạo lộ trình' }).first().click();
  await page.getByRole('button', { name: /Tự ghép bài/ }).click();

  await page.getByRole('button', { name: 'Tạo quiz mới' }).click();
  const quizModal = openDialog(page, 'Tạo quiz');
  await expect(quizModal).toBeVisible();
  await quizModal.getByLabel('Tên quiz').fill('Quiz Lộ trình N5');
  await quizModal.getByPlaceholder('Nhập nội dung câu hỏi...').fill('「おはよう」 nghĩa là gì?');
  await quizModal.getByPlaceholder('Đáp án A *').fill('Chào buổi sáng');
  await quizModal.getByPlaceholder('Đáp án B *').fill('Chúc ngủ ngon');
  await quizModal.getByRole('button', { name: /Lưu \(1 câu\)/ }).click();
  await expect(quizModal).toBeHidden();

  const wizardModal = page.locator('dialog[open]').first();
  await expect(wizardModal.getByText('Quiz Lộ trình N5 (1 câu)')).toBeVisible();
  await wizardModal.getByRole('button', { name: 'Thêm', exact: true }).click();
  await wizardModal.getByRole('button', { name: /Tiếp tục \(1 bài\)/ }).click();
  await wizardModal.getByLabel('Tên lộ trình').fill('Lộ trình Demo N5');
  await wizardModal.getByRole('button', { name: 'Tạo lộ trình' }).click();
  await expect(wizardModal).toBeHidden();

  // 2. Mở Màn 1, làm xong bài Quiz và chốt hoàn thành Màn
  await page.getByRole('button', { name: 'Học Màn 1' }).click();
  const stageModal = openDialog(page, /^Màn 1 ·/);
  await expect(stageModal).toBeVisible();
  await stageModal.getByRole('button', { name: 'Làm Quiz' }).click();

  const playerModal = openDialog(page, 'Quiz Lộ trình N5');
  await expect(playerModal).toBeVisible();
  await playerModal.getByRole('button', { name: /Chào buổi sáng/ }).click();
  await playerModal.getByRole('button', { name: 'Xem kết quả' }).click();
  await expect(playerModal.getByText(/1\/1 câu đúng/)).toBeVisible();
  await playerModal.getByRole('button', { name: 'Hoàn thành & Lưu tiến độ' }).click();
  await expect(playerModal).toBeHidden();

  const completeBtn = stageModal.getByRole('button', { name: /Hoàn thành Màn cuối cùng/ });
  await expect(completeBtn).toBeEnabled();
  await completeBtn.click();
  await expect(stageModal).toBeHidden();
  await expect(page.getByText('1/1 màn').first()).toBeVisible();

  // 3. Chia sẻ lộ trình (Demo Mode tạo mã dài NIHON-...) → xuất JSON → nhập lại mã
  await page.getByRole('button', { name: 'Thêm tùy chọn lộ trình' }).click();
  await page.getByRole('menuitem', { name: 'Chia sẻ lộ trình' }).click();

  const shareModal = openDialog(page, /Chia sẻ lộ trình: Lộ trình Demo N5/);
  await expect(shareModal).toBeVisible();
  const shareCodeInput = shareModal.getByLabel('Mã chia sẻ');
  await expect(shareCodeInput).toHaveValue(/^NIHON-/);
  const longCode = await shareCodeInput.inputValue();
  await shareModal.getByRole('button', { name: 'Xong' }).click();
  await expect(shareModal).toBeHidden();

  await page.getByRole('button', { name: 'Thêm tùy chọn lộ trình' }).click();
  await page.getByRole('menuitem', { name: 'Xuất file JSON' }).click();
  const jsonModal = page.locator('dialog[open]').first();
  await expect(jsonModal).toBeVisible();
  await jsonModal.getByRole('button', { name: 'Đóng' }).first().click();
  await expect(jsonModal).toBeHidden();

  await page.getByRole('button', { name: 'Thêm tùy chọn lộ trình' }).click();
  await page.getByRole('menuitem', { name: 'Nhập mã lộ trình' }).click();
  const importModal = openDialog(page, 'Nhập mã lộ trình');
  await expect(importModal).toBeVisible();
  await importModal.getByLabel('Mã hoặc link chia sẻ').fill(longCode);
  await expect(importModal.getByText('✓ Tìm thấy lộ trình: Lộ trình Demo N5')).toBeVisible();
  await importModal.getByRole('button', { name: /Nhập|Cập nhật/, exact: true }).click();
  await expect(importModal).toBeHidden();

  expect(errors).toEqual([]);
});
