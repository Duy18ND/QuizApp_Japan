/**
 * JLPT N2 — đọc hiểu (đợt 1): 3 bài ngắn, 2 bài trung bình, 2 bài dài.
 * Bài viết riêng cho app. Furigana viết dạng `{漢字|かんじ}` (xem situationPackUtils.ts), chỉ gắn cho chữ khó.
 */
import type { JLPTReadingPassage } from '../jlptDataset';
import { plainText, ruby } from '../situationPackUtils';

type Four = [string, string, string, string];

interface N2ReadingSpec {
  id: string;
  moduleId: JLPTReadingPassage['moduleId'];
  genre: string;
  title: string;
  paragraphs: string[];
  translation: string;
  vocab: Array<[word: string, reading: string, meaning: string]>;
  questions: Array<{ prompt: string; options: Four; correct: number; explanation: string }>;
}

function n2Reading(spec: N2ReadingSpec): JLPTReadingPassage {
  return {
    id: spec.id,
    moduleId: spec.moduleId,
    level: 'N2',
    title: spec.title,
    genre: spec.genre,
    paragraphs: spec.paragraphs.map((p) => ({ segments: ruby(p) })),
    translation: spec.translation,
    vocabNotes: spec.vocab.map(([word, reading, meaning]) => ({ word, reading, meaning })),
    questions: spec.questions.map((q, idx) => {
      // Xoay lựa chọn để đáp án đúng không luôn ở cùng một vị trí
      const shift = (idx * 3 + spec.id.length) % 4;
      const options = q.options.map((_, i) => plainText(q.options[(i + shift) % 4])) as Four;
      return {
        id: `q${idx + 1}`,
        prompt: plainText(q.prompt),
        options,
        correctIndex: (q.correct - shift + 4) % 4,
        explanation: q.explanation,
      };
    }),
  };
}

export const N2_READING_PASSAGES: JLPTReadingPassage[] = [
  n2Reading({
    id: 'n2-r01',
    moduleId: 'reading-short',
    genre: 'Thông báo nội bộ',
    title: 'Thay đổi cách đặt phòng họp',
    paragraphs: [
      '{社員各位|しゃいんかくい}　来月一日から、会議室の{予約方法|よやくほうほう}が変わります。これまでは{総務部|そうむぶ}に電話で{申し込|もうしこ}んでいただいていましたが、今後は{社内|しゃない}サイトから{各自|かくじ}で予約してください。なお、三十名以上が{利用|りよう}する大会議室については、{従来|じゅうらい}どおり総務部への{申請|しんせい}が必要です。',
    ],
    translation:
      'Gửi toàn thể nhân viên. Từ ngày 1 tháng sau, cách đặt phòng họp sẽ thay đổi. Trước đây quý vị gọi điện đăng ký với phòng Hành chính, từ nay xin mỗi người tự đặt qua trang web nội bộ. Ngoài ra, riêng phòng họp lớn dùng cho từ 30 người trở lên thì vẫn cần nộp đơn cho phòng Hành chính như trước.',
    vocab: [
      ['各位', 'かくい', 'toàn thể quý vị (văn bản)'],
      ['各自', 'かくじ', 'mỗi người tự'],
      ['従来どおり', 'じゅうらいどおり', 'như từ trước đến nay'],
    ],
    questions: [
      {
        prompt: '四十人で会議をする場合、どうすればいいか。',
        options: ['総務部に申請する', '社内サイトで予約する', '総務部に電話だけする', '予約はいらない'],
        correct: 0,
        explanation: 'Phòng lớn (từ 30 người) vẫn phải 「総務部への申請が必要」, giống như trước.',
      },
    ],
  }),
  n2Reading({
    id: 'n2-r02',
    moduleId: 'reading-short',
    genre: 'Ý kiến',
    title: 'Tiện lợi và công sức',
    paragraphs: [
      '{便利|べんり}な道具が増えて、{家事|かじ}にかかる時間はずいぶん{減|へ}った。しかし、{手間|てま}がかからなくなった分、何かを作り上げる{喜|よろこ}びも{薄|うす}れてしまったように思う。時間をかけてパンを{焼|や}いてみると、{完成|かんせい}したときの{満足感|まんぞくかん}は{買|か}ってきたパンとは{比|くら}べものにならない。{便利さ|べんりさ}は大切だが、ときには{不便|ふべん}を楽しむ{余裕|よゆう}も持ちたい。',
    ],
    translation:
      'Đồ dùng tiện lợi tăng lên, thời gian làm việc nhà đã giảm đi nhiều. Nhưng tôi nghĩ, khi không còn tốn công nữa thì niềm vui tự tay làm ra một thứ cũng nhạt đi. Thử dành thời gian nướng bánh mì thì thấy cảm giác thỏa mãn lúc làm xong không thể so với bánh mua về. Tiện lợi là quan trọng, nhưng thỉnh thoảng tôi cũng muốn có sự thư thả để tận hưởng cái bất tiện.',
    vocab: [
      ['手間', 'てま', 'công sức, thời gian'],
      ['薄れる', 'うすれる', 'nhạt đi, phai đi'],
      ['余裕', 'よゆう', 'sự thư thả, dư dả'],
    ],
    questions: [
      {
        prompt: '筆者の考えに合うものはどれか。',
        options: [
          '時間をかけて作ることにも価値がある',
          '便利な道具は使わないほうがいい',
          '買ってきたパンはおいしくない',
          '家事の時間はもっと減らすべきだ',
        ],
        correct: 0,
        explanation: 'Tác giả không phủ nhận sự tiện lợi (「便利さは大切だが」) nhưng muốn 「不便を楽しむ余裕」, tức là tốn công cũng có giá trị.',
      },
    ],
  }),
  n2Reading({
    id: 'n2-r03',
    moduleId: 'reading-short',
    genre: 'Thông báo',
    title: 'Thư viện tạm đóng cửa',
    paragraphs: [
      '市立図書館は、{設備|せつび}の{工事|こうじ}のため、三月一日から三十一日まで{休館|きゅうかん}いたします。{期間中|きかんちゅう}、本の{返却|へんきゃく}は{正面玄関|しょうめんげんかん}の{返却|へんきゃく}ポストをご利用ください。また、{予約|よやく}した本は、{駅前|えきまえ}の{分館|ぶんかん}で{受け取|うけと}ることができます。CDやDVDはポストに入れず、四月以降に{窓口|まどぐち}へお{持|も}ちください。',
    ],
    translation:
      'Thư viện thành phố tạm đóng cửa từ ngày 1 đến 31/3 để thi công thiết bị. Trong thời gian này, xin hãy trả sách qua hòm trả sách ở cửa chính. Ngoài ra, sách đã đặt trước có thể nhận ở chi nhánh trước ga. Đĩa CD, DVD xin đừng bỏ vào hòm mà mang đến quầy sau tháng Tư.',
    vocab: [
      ['休館', 'きゅうかん', 'đóng cửa (thư viện, bảo tàng)'],
      ['分館', 'ぶんかん', 'chi nhánh'],
      ['返却ポスト', 'へんきゃくポスト', 'hòm trả sách'],
    ],
    questions: [
      {
        prompt: '三月中にできることはどれか。',
        options: [
          '借りた本をポストで返す',
          '借りたDVDをポストで返す',
          '本館の窓口で本を借りる',
          '本館で予約した本を受け取る',
        ],
        correct: 0,
        explanation: 'Sách trả qua hòm được; DVD không bỏ hòm; nhận sách đặt trước ở chi nhánh trước ga chứ không phải thư viện chính.',
      },
    ],
  }),
  n2Reading({
    id: 'n2-r04',
    moduleId: 'reading-medium',
    genre: 'Tùy bút',
    title: 'Học từ thất bại',
    paragraphs: [
      '{若|わか}いころの私は、{失敗|しっぱい}することをひどく{恐|おそ}れていた。{間違|まちが}えるくらいなら{最初|さいしょ}から{挑戦|ちょうせん}しないほうがいいと考え、{自信|じしん}のあることばかり{選|えら}んでいた。',
      'ところが、{入社|にゅうしゃ}して三年目に、{大|おお}きな{企画|きかく}を{任|まか}された。{準備|じゅんび}は{十分|じゅうぶん}したつもりだったが、{発表|はっぴょう}の{当日|とうじつ}、{予想|よそう}もしなかった{質問|しつもん}に{答|こた}えられず、{企画|きかく}は{通|とお}らなかった。{悔|くや}しくて{眠|ねむ}れなかったが、{後|あと}で{振|ふ}り{返|かえ}ると、あの{失敗|しっぱい}がなければ{相手|あいて}の{立場|たちば}で{考|かんが}える{大切|たいせつ}さには{気|き}づかなかっただろう。',
      '{失敗|しっぱい}そのものに{価値|かち}があるわけではない。{失敗|しっぱい}から{何|なに}を{学|まな}ぶかが{大切|たいせつ}なのだ。そう{思|おも}えるようになってから、{私|わたし}は{新|あたら}しいことに{挑戦|ちょうせん}するのが{少|すこ}し{楽|たの}しくなった。',
    ],
    translation:
      'Hồi trẻ tôi rất sợ thất bại. Tôi nghĩ thà không thử ngay từ đầu còn hơn là làm sai, nên chỉ chọn những việc mình tự tin.\nThế nhưng năm thứ ba sau khi vào công ty, tôi được giao một dự án lớn. Tôi nghĩ mình đã chuẩn bị kỹ, nhưng hôm thuyết trình tôi không trả lời được câu hỏi không ngờ tới, và dự án không được thông qua. Tôi tiếc đến mất ngủ, nhưng nhìn lại sau này, nếu không có thất bại đó có lẽ tôi đã không nhận ra tầm quan trọng của việc suy nghĩ từ vị trí của người khác.\nBản thân thất bại không có giá trị. Điều quan trọng là học được gì từ thất bại. Từ khi nghĩ được như vậy, tôi thấy thử sức với điều mới vui hơn một chút.',
    vocab: [
      ['任せる', 'まかせる', 'giao phó'],
      ['振り返る', 'ふりかえる', 'nhìn lại'],
      ['立場', 'たちば', 'lập trường, vị trí'],
    ],
    questions: [
      {
        prompt: '若いころの筆者はどのような人だったか。',
        options: [
          '失敗を恐れて、得意なことしかしなかった',
          '失敗を気にせず、何にでも挑戦した',
          '仕事より勉強が好きだった',
          '人の意見をよく聞いていた',
        ],
        correct: 0,
        explanation: '「失敗することをひどく恐れていた」「自信のあることばかり選んでいた」.',
      },
      {
        prompt: '企画が通らなかったのはなぜか。',
        options: [
          '思いがけない質問に答えられなかったから',
          '準備をまったくしていなかったから',
          '発表の日に遅刻したから',
          '上司が反対したから',
        ],
        correct: 0,
        explanation: '「予想もしなかった質問に答えられず、企画は通らなかった」.',
      },
      {
        prompt: '筆者がいちばん言いたいことは何か。',
        options: [
          '失敗から学ぶことが大切だ',
          '失敗しないように準備すべきだ',
          '失敗にはそれ自体に価値がある',
          '若いうちは失敗を恐れたほうがいい',
        ],
        correct: 0,
        explanation: '「失敗そのものに価値があるわけではない。失敗から何を学ぶかが大切なのだ」. Đáp án "thất bại tự nó có giá trị" bị chính tác giả phủ định.',
      },
    ],
  }),
  n2Reading({
    id: 'n2-r05',
    moduleId: 'reading-medium',
    genre: 'Bài báo',
    title: 'Làm việc từ xa: được và mất',
    paragraphs: [
      '{在宅勤務|ざいたくきんむ}を{導入|どうにゅう}する{企業|きぎょう}が{増|ふ}えている。{通勤|つうきん}の{負担|ふたん}がなくなり、{家族|かぞく}と{過|す}ごす{時間|じかん}が{増|ふ}えたと{歓迎|かんげい}する{声|こえ}は{多|おお}い。{会社|かいしゃ}にとっても、{事務所|じむしょ}の{費用|ひよう}を{抑|おさ}えられるという{利点|りてん}がある。',
      '{一方|いっぽう}で、{新|あたら}しい{課題|かだい}も{見|み}えてきた。ある{調査|ちょうさ}によると、{在宅勤務|ざいたくきんむ}の{社員|しゃいん}の{約|やく}四{割|わり}が「{同僚|どうりょう}との{雑談|ざつだん}が{減|へ}り、{困|こま}ったときに{相談|そうだん}しにくい」と{答|こた}えている。{特|とく}に{入社|にゅうしゃ}したばかりの{社員|しゃいん}は、{仕事|しごと}の{進|すす}め{方|かた}を{見|み}て{覚|おぼ}える{機会|きかい}が{少|すく}ない。',
      'そこで、{週|しゅう}に{何日|なんにち}かは{出社|しゅっしゃ}する「{組|く}み{合|あ}わせ{型|がた}」を{選|えら}ぶ{会社|かいしゃ}も{出|で}てきた。{大切|たいせつ}なのは、どちらか{一方|いっぽう}に{決|き}めることではなく、{仕事|しごと}の{内容|ないよう}に{合|あ}わせて{働|はたら}き{方|かた}を{選|えら}べるようにすることだろう。',
    ],
    translation:
      'Ngày càng nhiều doanh nghiệp áp dụng làm việc tại nhà. Có nhiều ý kiến hoan nghênh vì không còn gánh nặng đi lại và có thêm thời gian bên gia đình. Với công ty, cũng có lợi điểm là giảm được chi phí văn phòng.\nMặt khác, vấn đề mới cũng đã lộ ra. Theo một khảo sát, khoảng 40% nhân viên làm tại nhà trả lời rằng "chuyện trò với đồng nghiệp ít đi, khi gặp khó khăn thì khó hỏi ý kiến". Đặc biệt nhân viên mới vào ít có cơ hội nhìn để học cách làm việc.\nVì vậy đã có công ty chọn "kiểu kết hợp", mỗi tuần lên công ty vài ngày. Điều quan trọng có lẽ không phải là chọn hẳn một bên, mà là có thể chọn cách làm việc phù hợp với nội dung công việc.',
    vocab: [
      ['在宅勤務', 'ざいたくきんむ', 'làm việc tại nhà'],
      ['雑談', 'ざつだん', 'chuyện phiếm, tán gẫu'],
      ['組み合わせ型', 'くみあわせがた', 'kiểu kết hợp'],
    ],
    questions: [
      {
        prompt: '在宅勤務の会社側の利点として述べられているものはどれか。',
        options: ['事務所の費用が減る', '社員の給料が上がる', '新人がすぐ育つ', '会議が短くなる'],
        correct: 0,
        explanation: '「事務所の費用を抑えられるという利点がある」.',
      },
      {
        prompt: '調査で約四割の社員が感じている問題は何か。',
        options: [
          '気軽に相談しにくくなった',
          '通勤時間が長くなった',
          '家族との時間が減った',
          '仕事の量が増えた',
        ],
        correct: 0,
        explanation: '「同僚との雑談が減り、困ったときに相談しにくい」.',
      },
      {
        prompt: '筆者の考えに最も近いものはどれか。',
        options: [
          '仕事に合わせて働き方を選べることが大切だ',
          'すべての会社が在宅勤務にすべきだ',
          '在宅勤務はやめて出社に戻すべきだ',
          '新入社員は在宅勤務をしてはいけない',
        ],
        correct: 0,
        explanation: '「どちらか一方に決めることではなく、仕事の内容に合わせて働き方を選べるようにすること」.',
      },
    ],
  }),
  n2Reading({
    id: 'n2-r06',
    moduleId: 'reading-long',
    genre: 'Nghị luận',
    title: 'Đọc sách và trí tưởng tượng',
    paragraphs: [
      '{動画|どうが}を{見|み}れば{何|なん}でも{分|わ}かる{時代|じだい}に、なぜ{本|ほん}を{読|よ}む{必要|ひつよう}があるのか。{学生|がくせい}からこう{聞|き}かれることがある。{確|たし}かに、{料理|りょうり}の{作|つく}り{方|かた}や{機械|きかい}の{使|つか}い{方|かた}なら、{動画|どうが}のほうがずっと{分|わ}かりやすい。{情報|じょうほう}を{早|はや}く{手|て}に{入|い}れるという{点|てん}では、{本|ほん}はかなわないだろう。',
      'しかし、{本|ほん}を{読|よ}むことの{価値|かち}は、{情報|じょうほう}を{得|え}ることだけにあるのではない。{文字|もじ}だけで{書|か}かれた{物語|ものがたり}を{読|よ}むとき、{私|わたし}たちは{登場人物|とうじょうじんぶつ}の{顔|かお}や{声|こえ}、{部屋|へや}の{様子|ようす}を{自分|じぶん}で{思|おも}い{浮|う}かべている。{同|おな}じ{本|ほん}でも、{読|よ}む{人|ひと}によって{頭|あたま}の{中|なか}の{景色|けしき}は{異|こと}なる。つまり、{読書|どくしょ}とは{書|か}き{手|て}と{読|よ}み{手|て}が{一緒|いっしょ}に{作|つく}り{上|あ}げる{作業|さぎょう}なのである。',
      '{映像|えいぞう}は、{答|こた}えを{目|め}の{前|まえ}に{示|しめ}してくれる。それは{便利|べんり}だが、{見|み}る{側|がわ}が{想像|そうぞう}する{余地|よち}は{少|すく}ない。{一方|いっぽう}、{本|ほん}は{多|おお}くを{語|かた}らない。{語|かた}られていない{部分|ぶぶん}を{埋|う}めようとするとき、{想像力|そうぞうりょく}が{働|はたら}く。この{力|ちから}は、{他人|たにん}の{気持|きも}ちを{理解|りかい}したり、まだ{見|み}たことのない{未来|みらい}を{考|かんが}えたりするときにも{欠|か}かせないものだ。',
      'だから{私|わたし}は、{動画|どうが}を{否定|ひてい}するつもりはないが、{本|ほん}を{読|よ}む{時間|じかん}も{大切|たいせつ}にしてほしいと{学生|がくせい}に{答|こた}えている。',
    ],
    translation:
      'Trong thời đại xem video là biết mọi thứ, tại sao cần đọc sách? Sinh viên đôi khi hỏi tôi như vậy. Quả thật, cách nấu ăn hay cách dùng máy móc thì video dễ hiểu hơn nhiều. Xét về mặt lấy thông tin nhanh thì sách khó bì kịp.\nNhưng giá trị của việc đọc sách không chỉ nằm ở chỗ thu nhận thông tin. Khi đọc một câu chuyện chỉ toàn chữ, chúng ta tự hình dung khuôn mặt, giọng nói của nhân vật, quang cảnh căn phòng. Cùng một cuốn sách, khung cảnh trong đầu mỗi người đọc lại khác nhau. Tức là, đọc sách là công việc mà người viết và người đọc cùng nhau tạo nên.\nHình ảnh bày sẵn câu trả lời trước mắt. Điều đó tiện lợi, nhưng chỗ cho người xem tưởng tượng thì ít. Ngược lại, sách không nói nhiều. Khi ta cố lấp đầy phần không được nói ra, trí tưởng tượng hoạt động. Năng lực này không thể thiếu cả khi ta thấu hiểu cảm xúc người khác hay nghĩ về tương lai chưa từng thấy.\nVì thế, tôi trả lời sinh viên rằng tôi không định phủ nhận video, nhưng mong các em cũng trân trọng thời gian đọc sách.',
    vocab: [
      ['かなわない', 'かなわない', 'không bì được, không địch nổi'],
      ['思い浮かべる', 'おもいうかべる', 'hình dung ra'],
      ['余地', 'よち', 'chỗ, khoảng trống (để làm gì)'],
      ['欠かせない', 'かかせない', 'không thể thiếu'],
    ],
    questions: [
      {
        prompt: '筆者によると、動画が本より優れている点は何か。',
        options: [
          '情報を早く分かりやすく得られる',
          '想像力を育てることができる',
          '他人の気持ちが理解できる',
          '読む人によって内容が変わる',
        ],
        correct: 0,
        explanation: 'Đoạn 1: 「動画のほうがずっと分かりやすい」「情報を早く手に入れるという点では、本はかなわない」.',
      },
      {
        prompt: '「書き手と読み手が一緒に作り上げる作業」とはどういうことか。',
        options: [
          '読者が書かれていない部分を想像で補うこと',
          '読者が作者に手紙を書くこと',
          '作者と読者が同じ景色を思い浮かべること',
          '読者が自分で物語を書くこと',
        ],
        correct: 0,
        explanation: 'Người đọc tự hình dung khuôn mặt, giọng nói… và mỗi người hình dung khác nhau → người đọc bổ sung phần không được viết.',
      },
      {
        prompt: 'この文章で筆者が最も言いたいことは何か。',
        options: [
          '想像力を育てる読書の時間も大切にしてほしい',
          '動画を見るのはやめたほうがいい',
          '本は情報を得るためにだけ読むべきだ',
          '学生はもっと料理の本を読むべきだ',
        ],
        correct: 0,
        explanation: 'Đoạn cuối: 「動画を否定するつもりはないが、本を読む時間も大切にしてほしい」.',
      },
    ],
  }),
  n2Reading({
    id: 'n2-r07',
    moduleId: 'reading-long',
    genre: 'Bài báo',
    title: 'Người trẻ chuyển về vùng quê',
    paragraphs: [
      '{人口|じんこう}の{減少|げんしょう}と{高齢化|こうれいか}が{進|すす}む{地方|ちほう}で、{都市|とし}から{移|うつ}り{住|す}む{若者|わかもの}が{少|すこ}しずつ{増|ふ}えている。インターネットがあればどこでも{働|はたら}ける{仕事|しごと}が{増|ふ}えたことや、{自然|しぜん}の{中|なか}でゆとりのある{生活|せいかつ}をしたいという{考|かんが}えが{広|ひろ}がっていることが{背景|はいけい}にある。',
      'ある{山|やま}あいの{町|まち}では、{空|あ}き{家|や}を{安|やす}く{貸|か}し{出|だ}す{制度|せいど}を{作|つく}ったところ、{五年間|ごねんかん}で{三十|さんじゅう}{世帯|せたい}が{移住|いじゅう}してきた。{町|まち}の{担当者|たんとうしゃ}は「{家|いえ}を{用意|ようい}するだけでは{人|ひと}は{定着|ていちゃく}しない。{地域|ちいき}の{人|ひと}とのつながりを{作|つく}る{手助|てだす}けが{何|なに}より{大切|たいせつ}だ」と{話|はな}す。{実際|じっさい}、{移住|いじゅう}した{人|ひと}の{中|なか}には、{地元|じもと}の{習慣|しゅうかん}になじめず、{数年|すうねん}で{都市|とし}に{戻|もど}った{人|ひと}もいるという。',
      'そこでこの{町|まち}では、{移住者|いじゅうしゃ}と{住民|じゅうみん}が{一緒|いっしょ}に{参加|さんか}する{祭|まつ}りの{準備|じゅんび}や{農作業|のうさぎょう}の{体験|たいけん}を{積極的|せっきょくてき}に{開|ひら}いている。{移住|いじゅう}して{三年|さんねん}になる{女性|じょせい}は「{最初|さいしょ}は{不安|ふあん}だったが、{近所|きんじょ}の{人|ひと}が{野菜|やさい}の{育|そだ}て{方|かた}を{教|おし}えてくれて、{今|いま}ではここが{自分|じぶん}の{町|まち}だと{思|おも}える」と{笑顔|えがお}を{見|み}せた。',
      '{移住|いじゅう}は{個人|こじん}の{選択|せんたく}だが、それを{支|ささ}えるのは{地域|ちいき}{全体|ぜんたい}の{取|と}り{組|く}みである。{住|す}む{場所|ばしょ}だけでなく、{居場所|いばしょ}をどう{作|つく}るかが、これからの{地方|ちほう}に{問|と}われている。',
    ],
    translation:
      'Ở các địa phương đang giảm dân số và già hóa, số người trẻ từ thành phố chuyển về sống đang tăng dần. Bối cảnh là công việc có thể làm ở bất cứ đâu chỉ cần có Internet đã tăng lên, và suy nghĩ muốn sống thư thả giữa thiên nhiên đang lan rộng.\nỞ một thị trấn vùng núi, sau khi lập chế độ cho thuê nhà bỏ trống với giá rẻ, trong 5 năm đã có 30 hộ chuyển đến. Người phụ trách của thị trấn nói: "Chỉ chuẩn bị nhà thôi thì người ta không ở lại lâu. Giúp tạo mối liên hệ với người địa phương mới là quan trọng nhất." Thực tế, trong số người chuyển đến có người không quen được tập quán địa phương và quay lại thành phố sau vài năm.\nVì vậy thị trấn này tích cực tổ chức chuẩn bị lễ hội, trải nghiệm làm nông để người mới đến và cư dân cùng tham gia. Một phụ nữ đã chuyển đến được 3 năm cười nói: "Lúc đầu tôi lo lắng, nhưng hàng xóm đã dạy tôi cách trồng rau, giờ tôi thấy nơi đây là thị trấn của mình."\nChuyển nhà là lựa chọn cá nhân, nhưng thứ nâng đỡ nó là nỗ lực của cả cộng đồng. Không chỉ nơi ở mà làm sao tạo ra "chốn thuộc về" là câu hỏi đặt ra cho các địa phương từ nay.',
    vocab: [
      ['山あい', 'やまあい', 'thung lũng giữa núi'],
      ['定着', 'ていちゃく', 'bén rễ, ở lại lâu dài'],
      ['なじむ', 'なじむ', 'quen thuộc, hòa nhập'],
      ['居場所', 'いばしょ', 'chốn thuộc về, nơi mình có chỗ đứng'],
    ],
    questions: [
      {
        prompt: '若者の地方への移住が増えている理由として、本文で述べられていないものはどれか。',
        options: [
          '地方の給料が都市より高くなったこと',
          'インターネットでどこでも働ける仕事が増えたこと',
          '自然の中でゆとりある生活をしたい人が増えたこと',
          '空き家を安く借りられる制度ができたこと',
        ],
        correct: 0,
        explanation: 'Bài nhắc Internet, mong muốn sống giữa thiên nhiên và chế độ cho thuê nhà rẻ; không hề nói lương ở địa phương cao hơn.',
      },
      {
        prompt: '町の担当者が最も大切だと考えていることは何か。',
        options: [
          '移住者と地域の人とのつながりを作ること',
          'できるだけ多くの空き家を用意すること',
          '移住者に仕事を紹介すること',
          '移住者を都市に戻らせないこと',
        ],
        correct: 0,
        explanation: '「地域の人とのつながりを作る手助けが何より大切だ」.',
      },
      {
        prompt: '筆者の考えに合うものはどれか。',
        options: [
          '移住者が居場所を感じられるよう地域全体で支えることが必要だ',
          '移住は個人の問題なので地域が関わる必要はない',
          '若者は都市に住み続けるべきだ',
          '地方は空き家を増やすべきだ',
        ],
        correct: 0,
        explanation: 'Đoạn cuối: 「それを支えるのは地域全体の取り組みである」「居場所をどう作るかが…問われている」.',
      },
    ],
  }),
];
