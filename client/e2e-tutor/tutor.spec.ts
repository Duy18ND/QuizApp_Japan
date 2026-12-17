import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  attachMockSupabase,
  createMockSupabaseServer,
  LEARNER_USER,
  TUTOR_USER,
} from './mockSupabase';

function watchPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

function openDialog(page: Page, heading: string | RegExp) {
  return page.locator('dialog[open]').filter({ has: page.getByRole('heading', { name: heading }) });
}

test('luồng gia sư ↔ học viên: tạo lộ trình + bài tự soạn, chia sẻ mã 8 ký tự, gửi báo cáo, viết nhận xét và tải .xlsx', async ({
  browser,
}) => {
  const server = createMockSupabaseServer();

  const tutorContext = await browser.newContext({ acceptDownloads: true });
  const learnerContext = await browser.newContext();

  await attachMockSupabase(tutorContext, server, TUTOR_USER);
  await attachMockSupabase(learnerContext, server, LEARNER_USER);

  const tutorPage = await tutorContext.newPage();
  const learnerPage = await learnerContext.newPage();

  const tutorErrors = watchPageErrors(tutorPage);
  const learnerErrors = watchPageErrors(learnerPage);

  try {
    // 1. Gia sư mở trang Lộ trình → tạo lộ trình mới kèm bài Quiz tự soạn
    await tutorPage.goto('#/roadmap');
    await expect(tutorPage.getByRole('button', { name: 'Tạo lộ trình' }).first()).toBeVisible();

    await tutorPage.getByRole('button', { name: 'Tạo lộ trình' }).first().click();
    await tutorPage.getByRole('button', { name: /Tự ghép bài/ }).click();

    // Tạo bài tự soạn (Quiz 1 câu) ngay trong Wizard
    await tutorPage.getByRole('button', { name: 'Tạo quiz mới' }).click();
    const quizModal = openDialog(tutorPage, 'Tạo quiz');
    await expect(quizModal).toBeVisible();

    await quizModal.getByLabel('Tên quiz').fill('Quiz Chào hỏi N5');
    await quizModal.getByPlaceholder('Nhập nội dung câu hỏi...').fill('「ありがとう」 nghĩa là gì?');
    await quizModal.getByPlaceholder('Đáp án A *').fill('Cảm ơn');
    await quizModal.getByPlaceholder('Đáp án B *').fill('Xin lỗi');
    await quizModal.getByRole('button', { name: /Lưu \(1 câu\)/ }).click();
    await expect(quizModal).toBeHidden();

    // Thêm bài vừa tạo vào Buổi 1 → đặt tên lộ trình → Tạo lộ trình
    const wizardModal = tutorPage.locator('dialog[open]').first();
    await expect(wizardModal.getByText('Quiz Chào hỏi N5 (1 câu)')).toBeVisible();
    await wizardModal.getByRole('button', { name: 'Thêm', exact: true }).click();
    await wizardModal.getByRole('button', { name: /Tiếp tục \(1 bài\)/ }).click();

    await wizardModal.getByLabel('Tên lộ trình').fill('Lớp N5 Gia sư');
    await wizardModal.getByRole('button', { name: 'Tạo lộ trình' }).click();
    await expect(wizardModal).toBeHidden();

    // Gia sư chia sẻ lộ trình để lấy mã 8 ký tự
    await tutorPage.getByRole('button', { name: 'Thêm tùy chọn lộ trình' }).click();
    await tutorPage.getByRole('menuitem', { name: 'Chia sẻ lộ trình' }).click();

    const shareModal = openDialog(tutorPage, /Chia sẻ lộ trình: Lớp N5 Gia sư/);
    await expect(shareModal).toBeVisible();
    const shareCodeInput = shareModal.getByLabel('Mã chia sẻ');
    await expect(shareCodeInput).toHaveValue(/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
    const formattedCode = await shareCodeInput.inputValue();
    const rawCode = formattedCode.replace(/-/g, '');

    await shareModal.getByRole('button', { name: 'Xong' }).click();
    await expect(shareModal).toBeHidden();

    // 2. Học viên (context thứ 2) nhập mã 8 ký tự, đồng ý gửi tiến độ và làm bài tự soạn
    await learnerPage.goto('#/roadmap');
    await expect(learnerPage.getByRole('button', { name: 'Thêm tùy chọn lộ trình' })).toBeVisible();

    await learnerPage.getByRole('button', { name: 'Thêm tùy chọn lộ trình' }).click();
    await learnerPage.getByRole('menuitem', { name: 'Nhập mã lộ trình' }).click();

    const importModal = openDialog(learnerPage, 'Nhập mã lộ trình');
    await expect(importModal).toBeVisible();
    await importModal.getByLabel('Mã hoặc link chia sẻ').fill(formattedCode);
    await expect(importModal.getByText('✓ Tìm thấy lộ trình: Lớp N5 Gia sư')).toBeVisible();
    await importModal.getByRole('button', { name: 'Nhập', exact: true }).click();
    await expect(importModal).toBeHidden();

    // Đồng ý chia sẻ tiến độ cho gia sư
    await learnerPage.getByRole('button', { name: 'Gửi tiến độ cho gia sư' }).click();
    const consentModal = openDialog(learnerPage, 'Gửi tiến độ cho gia sư?');
    await expect(consentModal).toBeVisible();
    await consentModal.getByRole('button', { name: 'Đồng ý' }).click();
    await expect(consentModal).toBeHidden();
    await expect(learnerPage.getByText('Đang gửi tiến độ')).toBeVisible();

    // Học viên mở Màn 1 và làm bài Quiz tự soạn
    await learnerPage.getByRole('button', { name: 'Học Màn 1' }).click();
    await learnerPage.getByRole('button', { name: 'Làm Quiz' }).click();

    const playerModal = openDialog(learnerPage, 'Quiz Chào hỏi N5');
    await expect(playerModal).toBeVisible();
    await playerModal.getByRole('button', { name: /Cảm ơn/ }).click();
    await playerModal.getByRole('button', { name: 'Xem kết quả' }).click();
    await expect(playerModal.getByText(/1\/1 câu đúng/)).toBeVisible();
    await playerModal.getByRole('button', { name: 'Hoàn thành & Lưu tiến độ' }).click();
    await expect(playerModal).toBeHidden();

    // Chờ luồng đồng bộ báo cáo tự gửi kết quả bài học lên Supabase giả lập (debounce 4s)
    await expect
      .poll(
        () => {
          const row = server.members.get(`${rawCode}:${LEARNER_USER.id}`);
          const lessons = (row?.report as { lessons?: Record<string, unknown> } | undefined)?.lessons;
          return lessons ? Object.keys(lessons).length : 0;
        },
        { timeout: 15_000 },
      )
      .toBe(1);

    // 3. Gia sư mở danh sách Học viên → thấy báo cáo bài vừa học → viết nhận xét
    await tutorPage.getByRole('button', { name: 'Thêm tùy chọn lộ trình' }).click();
    await tutorPage.getByRole('menuitem', { name: 'Học viên' }).click();

    const membersModal = openDialog(tutorPage, 'Học viên: Lớp N5 Gia sư');
    await expect(membersModal).toBeVisible();
    await expect(membersModal.getByText('1 học viên')).toBeVisible();
    await expect(membersModal.getByRole('heading', { name: 'Mức độ học đều' })).toBeVisible();
    await expect(membersModal.getByRole('button', { name: /Chưa học ≥ 3 ngày/ })).toBeVisible();

    const learnerSummary = membersModal.locator('summary', { hasText: LEARNER_USER.displayName });
    await expect(learnerSummary).toBeVisible();
    await learnerSummary.click();

    await expect(membersModal.getByText('Quiz Chào hỏi N5')).toBeVisible();
    await expect(membersModal.getByText(/1\/1 · cao nhất 1 · 1 lượt/)).toBeVisible();

    const noteText = 'Làm rất tốt, giữ phong độ đều đặn nhé!';
    await membersModal.getByLabel('Nhận xét cho học viên').fill(noteText);
    await membersModal.getByRole('button', { name: 'Lưu nhận xét' }).click();
    await expect(tutorPage.getByText('Đã lưu nhận xét')).toBeVisible();

    // Gia sư bấm Nhắc (FR-76): tối đa 1 lần/ngày nên nút chuyển sang "Đã nhắc"
    await membersModal.getByRole('button', { name: `Nhắc ${LEARNER_USER.displayName}` }).click();
    await expect(membersModal.getByRole('button', { name: `Đã nhắc ${LEARNER_USER.displayName}` })).toBeDisabled();
    expect(server.nudges).toHaveLength(1);

    // 4. Học viên tải lại trang Lộ trình → thấy nhận xét của gia sư
    await learnerPage.reload();
    await expect(learnerPage.getByText('Nhận xét của gia sư')).toBeVisible();
    await expect(learnerPage.getByText(noteText)).toBeVisible();
    const nudgeSwitch = learnerPage.getByRole('switch', { name: 'Nhận nhắc từ gia sư' });
    await expect(nudgeSwitch).toHaveAttribute('aria-checked', 'true');

    // Học viên mở Trang chủ → thấy lời nhắc của gia sư, đóng được
    await learnerPage.goto('#/');
    const nudgeBanner = learnerPage.getByRole('region', { name: 'Nhắc học từ gia sư' });
    await expect(nudgeBanner.getByText('Gia sư nhắc: hôm nay học 10 phút nhé')).toBeVisible();
    await expect(nudgeBanner.getByText('Lớp N5 Gia sư')).toBeVisible();
    await nudgeBanner.getByRole('button', { name: 'Đóng lời nhắc của gia sư' }).click();
    await expect(nudgeBanner).toBeHidden();

    // Học viên tắt nhắc → gia sư tải lại thấy "Đã tắt nhắc"
    await learnerPage.goto('#/roadmap');
    await nudgeSwitch.click();
    await expect(nudgeSwitch).toHaveAttribute('aria-checked', 'false');
    expect(server.members.get(`${rawCode}:${LEARNER_USER.id}`)?.allow_tutor_nudges).toBe(false);
    await membersModal.getByRole('button', { name: 'Tải lại' }).click();
    await expect(membersModal.getByText('Đã tắt nhắc')).toBeVisible();

    // 5. Gia sư tải file .xlsx và xác nhận header ZIP ("PK")
    const [download] = await Promise.all([
      tutorPage.waitForEvent('download'),
      membersModal.getByRole('button', { name: 'Tải Excel' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    const bytes = await readFile(downloadedPath!);
    expect(bytes.subarray(0, 2).toString('ascii')).toBe('PK');

    // 6. Không có lỗi trang và không request nào thoát ra ngoài mạng thật
    expect(tutorErrors).toEqual([]);
    expect(learnerErrors).toEqual([]);
    expect(server.blockedExternalUrls).toEqual([]);
  } finally {
    await tutorContext.close();
    await learnerContext.close();
  }
});
