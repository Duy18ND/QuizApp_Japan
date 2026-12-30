/** JLPT N2 — câu sắp xếp ★ (đợt 1). `parts` viết theo đúng thứ tự, app sẽ tự xáo khi hiển thị. */
import type { JLPTStarItem } from '../jlptDataset';

function star(
  n: number,
  prefix: string,
  parts: [string, string, string, string],
  suffix: string,
  starIndex: number,
  meaning: string,
  explanation: string,
): JLPTStarItem {
  return {
    id: `jlpt-n2-star-${n}`,
    level: 'N2',
    mondaiLabel: 'Mondai 8 · Sắp xếp câu ★',
    prefix,
    suffix,
    chunks: parts.map((text, i) => ({ id: `c${i}`, text, originalIndex: i })),
    starIndex,
    correctAnswer: parts[starIndex],
    fullSentence: `${prefix}${parts.join('')}${suffix}`,
    meaning,
    explanation,
  };
}

export const N2_STAR_ITEMS: JLPTStarItem[] = [
  star(1, '新しい仕事を', ['引き受けた', 'からには', '最後まで', '責任を持って'], 'やりたい。', 2,
    'Một khi đã nhận công việc mới thì tôi muốn làm có trách nhiệm đến cùng.',
    'Vた + からには ＋ 最後まで(★) ＋ 責任を持って ＋ やりたい.'),
  star(2, '駅前の店は', ['有名な', '店だけに', '平日でも', 'いつも'], '混んでいる。', 2,
    'Quán trước ga chính vì nổi tiếng nên ngày thường cũng lúc nào cũng đông.',
    '有名な店だけに (chính vì là quán nổi tiếng) ＋ 平日でも(★) ＋ いつも ＋ 混んでいる.'),
  star(3, 'この問題は', ['専門家に', '相談しない', 'ことには', '解決'], 'できないだろう。', 1,
    'Vấn đề này nếu không hỏi chuyên gia thì có lẽ không giải quyết được.',
    '専門家に ＋ 相談しない(★) ＋ ことには ＋ 解決できない.'),
  star(4, '彼は', ['仕事が', '忙しい', 'にもかかわらず', '毎日'], 'ジムに通っている。', 2,
    'Mặc dù công việc bận rộn nhưng ngày nào anh ấy cũng đi tập gym.',
    '仕事が忙しい ＋ にもかかわらず(★) ＋ 毎日 ＋ ジムに通っている.'),
  star(5, '何度も', ['話し合った', '末に', 'ようやく', '新しい'], '計画が決まった。', 1,
    'Sau nhiều lần bàn bạc, cuối cùng kế hoạch mới đã được quyết định.',
    'Vた + 末に(★) ＋ ようやく ＋ 新しい計画.'),
  star(6, 'この町の歴史は', ['港の', '存在を', '抜きにしては', '語る'], 'ことができない。', 2,
    'Lịch sử thị trấn này không thể kể nếu bỏ qua sự tồn tại của bến cảng.',
    '港の存在を ＋ 抜きにしては(★) ＋ 語ることができない.'),
  star(7, '彼女は', ['料理の', '腕に', 'かけては', 'だれにも'], '負けない。', 2,
    'Về tay nghề nấu ăn thì cô ấy không thua ai.',
    '料理の腕 ＋ にかけては(★) ＋ だれにも負けない.'),
  star(8, '大切な書類なので', ['内容を', 'よく', '確認した', '上で'], 'サインしてください。', 3,
    'Vì là giấy tờ quan trọng nên hãy xem kỹ nội dung rồi mới ký.',
    '内容をよく確認した ＋ 上で(★) ＋ サインしてください. Vた + 上で: sau khi ~ rồi mới.'),
];
