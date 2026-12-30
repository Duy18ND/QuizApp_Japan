/**
 * Mã câu đọc hiểu duy nhất toàn app. Câu trong bài đọc chỉ đánh q1, q2... nên phải kèm mã bài đọc,
 * giống mã trong kho câu hỏi (migrationService), để đáp án và thẻ ôn không lẫn giữa các bài.
 * Để riêng tệp này để màn thi không phải nạp cả bộ dữ liệu JLPT chỉ vì một hàm.
 */
export const readingAnswerKey = (passageId: string, questionId: string): string => `${passageId}_${questionId}`;
