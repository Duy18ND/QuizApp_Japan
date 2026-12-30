/**
 * Chấm điểm đề JLPT theo thang 180.
 * N3/N2/N1: ba phần 60 điểm (Kiến thức ngôn ngữ, Đọc, Nghe). N5/N4: Ngôn ngữ + Đọc gộp 120, Nghe 60.
 * Điểm đậu: N5 80 · N4 90 · N3 95 · N2 90 · N1 100. Mỗi phần phải ≥ 19 (N5/N4: Ngôn ngữ + Đọc ≥ 38).
 */

export interface SectionScore {
  correct: number;
  total: number;
}

export interface JlptScoreInput {
  /** Chữ Hán & từ vựng */
  s1: SectionScore;
  /** Ngữ pháp & sắp xếp câu */
  s2: SectionScore;
  /** Đọc hiểu */
  s3: SectionScore;
  /** Nghe hiểu */
  s4: SectionScore;
  level: string;
  /** Điểm đậu riêng của đề, nếu có */
  passScore?: number;
  /** Đề đủ 4 phần mới xét theo thang 180 */
  isFull4Sections: boolean;
  /** % câu đúng, dùng khi luyện lẻ từng phần */
  accuracyPct: number;
}

const DEFAULT_PASS_SCORE: Record<string, number> = { N5: 80, N4: 90, N3: 95, N2: 90, N1: 100 };

export function scoreJlpt({ s1, s2, s3, s4, level, passScore, isFull4Sections, accuracyPct }: JlptScoreInput) {
  const langTotal = Math.max(1, s1.total + s2.total);
  const langCorrect = s1.correct + s2.correct;
  const langScore = Math.round((langCorrect / langTotal) * 60);
  const readScore = s3.total > 0 ? Math.round((s3.correct / s3.total) * 60) : 0;
  const listenScore = s4.total > 0 ? Math.round((s4.correct / s4.total) * 60) : 0;

  // Official N5 & N4 combine Language Knowledge + Reading into 1 section out of 120 (cutoff 38/120)
  const combinedLangReadTotal = Math.max(1, s1.total + s2.total + s3.total);
  const combinedLangReadCorrect = s1.correct + s2.correct + s3.correct;
  const combinedLangReadScore = Math.round((combinedLangReadCorrect / combinedLangReadTotal) * 120);

  // Tên giữ nguyên cho giao diện cũ: true = thể thức 3 phần (N3, N2, N1)
  const isN3Format = level === 'N3' || level === 'N2' || level === 'N1';
  const total180 = isN3Format
    ? langScore + readScore + listenScore
    : combinedLangReadScore + listenScore;

  const passThreshold = passScore ?? DEFAULT_PASS_SCORE[level] ?? 95;

  const langCutoffOk = !isN3Format || langScore >= 19;
  const readCutoffOk = !isN3Format || readScore >= 19;
  const combinedCutoffOk = isN3Format || combinedLangReadScore >= 38;
  const listenCutoffOk = listenScore >= 19;
  const passedCutoffs = isN3Format
    ? langCutoffOk && readCutoffOk && listenCutoffOk
    : combinedCutoffOk && listenCutoffOk;

  const isPassed = isFull4Sections ? total180 >= passThreshold && passedCutoffs : accuracyPct >= 65;

  const failReasons: string[] = [];
  if (isFull4Sections && !isPassed) {
    if (total180 < passThreshold) {
      failReasons.push(
        `Tổng điểm ${total180}/180 chưa đạt chuẩn tối thiểu ${passThreshold}/180 (thiếu ${passThreshold - total180} điểm).`,
      );
    }
    if (isN3Format) {
      if (!langCutoffOk) failReasons.push(`Dính điểm liệt Kiến thức ngôn ngữ (${langScore}/60 < 19đ).`);
      if (!readCutoffOk) failReasons.push(`Dính điểm liệt Đọc hiểu (${readScore}/60 < 19đ).`);
      if (!listenCutoffOk) failReasons.push(`Dính điểm liệt Nghe hiểu (${listenScore}/60 < 19đ).`);
    } else {
      if (!combinedCutoffOk) {
        failReasons.push(`Dính điểm liệt Ngôn ngữ + Đọc hiểu (${combinedLangReadScore}/120 < 38đ).`);
      }
      if (!listenCutoffOk) failReasons.push(`Dính điểm liệt Nghe hiểu (${listenScore}/60 < 19đ).`);
    }
  }

  return {
    isN3Format,
    langScore,
    readScore,
    combinedLangReadScore,
    listenScore,
    total180,
    passThreshold,
    langCutoffOk,
    readCutoffOk,
    combinedCutoffOk,
    listenCutoffOk,
    passedCutoffs,
    isPassed,
    failReasons,
  };
}
