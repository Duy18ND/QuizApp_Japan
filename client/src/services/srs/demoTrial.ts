/**
 * "Học thử 5 phút" (FR-61): vào chế độ dùng thử với sẵn 12 thẻ N5 và mở thẳng màn ôn tập.
 * Không gọi Supabase; kho thẻ dùng thử chỉ nằm trong bộ nhớ của tab.
 */
import { DEMO_SRS_CARD_KEYS } from '../../data/demoSrsCards';
import { DEMO_USER_ID } from '../sessionScope';
import { savePostLoginRedirect } from '../supabaseClient';
import { markLevelModalDismissed } from '../userLevelService';
import { mergeEnrollment } from './srsEnrollment';
import { loadSrsSettings, openSrsStore, saveSrsSettings } from './srsLocalStore';

/** 12 thẻ mới, không cần giữ thứ tự nạp vì danh sách đã xen kẽ sẵn. Nạp lại không tạo trùng. */
export async function seedDemoSrsCards(now = new Date()): Promise<number> {
  const store = await openSrsStore(DEMO_USER_ID);
  const cards = mergeEnrollment(
    await store.listCards(),
    DEMO_SRS_CARD_KEYS.map((key) => ({ key, source: 'demo' as const })),
    now,
  );
  await store.putCards(cards);
  return cards.length;
}

/**
 * Nạp thẻ trước rồi mới vào dùng thử: nhờ vậy màn ôn tập mở ra là có thẻ ngay.
 * `startDemo` xóa mọi khóa localStorage của tài khoản dùng thử, nên cài đặt phải ghi SAU nó.
 */
export async function startQuickTrial(startDemo: () => void): Promise<void> {
  await seedDemoSrsCards();
  savePostLoginRedirect('/review');
  startDemo();
  // Hộp chọn trình độ sẽ che thẻ đầu tiên, và 12 thẻ vượt mức 10 thẻ mới mặc định
  markLevelModalDismissed(DEMO_USER_ID);
  const { newPerDay } = loadSrsSettings(DEMO_USER_ID);
  if (newPerDay < 20) saveSrsSettings(DEMO_USER_ID, { newPerDay: 20 });
}
