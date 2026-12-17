import type { CardKey } from '../types/srs';

const vocab = (id: number): CardKey => ({ cardType: 'vocab', itemId: String(id) });
const kanji = (id: string): CardKey => ({ cardType: 'kanji', itemId: id });
const grammar = (id: string): CardKey => ({ cardType: 'grammar', itemId: id });

/**
 * 12 thẻ N5 cho "Học thử 5 phút": 8 từ vựng, 2 Kanji, 2 ngữ pháp, xen kẽ cho đỡ đơn điệu.
 * Mọi mã đều lấy từ dữ liệu có sẵn của app (Minna no Nihongo bài 1–5), không có nội dung viết riêng.
 */
export const DEMO_SRS_CARD_KEYS: readonly CardKey[] = [
  vocab(5001), // 私 わたし · tôi
  vocab(5005), // 先生 せんせい · thầy/cô giáo
  kanji('人'), // NHÂN · người
  vocab(5007), // 学生 がくせい · học sinh, sinh viên
  vocab(5054), // 本 ほん · sách
  grammar('N5-MNN-L01-WA-DESU'), // N1 は N2 です
  vocab(5115), // 会社 かいしゃ · công ty
  vocab(5161), // 今 いま · bây giờ
  kanji('水'), // THỦY · nước
  vocab(5170), // 今日 きょう · hôm nay
  vocab(5209), // 電車 でんしゃ · tàu điện
  grammar('N5-MNN-L01-NO'), // N1 の N2
];
