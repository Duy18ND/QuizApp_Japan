/**
 * JLPT N2 — nghe hiểu (đợt 1): 3 hiểu nhiệm vụ, 3 hiểu điểm chính, 2 hiểu khái quát, 4 phản hồi nhanh.
 * Hội thoại viết riêng cho app; app đọc bằng giọng máy hai vai.
 */
import type { JLPTListeningItem } from '../jlptDataset';
import { situationListening } from '../situationPackUtils';

const TASK = 'Mondai 1 · Hiểu nhiệm vụ';
const POINT = 'Mondai 2 · Hiểu điểm chính';
const GIST = 'Mondai 3 · Hiểu khái quát';
const QUICK = 'Mondai 4 · Phản hồi nhanh';

export const N2_LISTENING_ITEMS: JLPTListeningItem[] = [
  ...situationListening({
    id: 'n2-l01',
    level: 'N2',
    mondai: TASK,
    situationTag: 'Làm thêm & Công ty',
    situation: 'Trưởng phòng nữ và nhân viên nam nói chuyện về tài liệu cho cuộc họp ngày mai.',
    questionPrompt: '{男|おとこ}の{人|ひと}はこのあとまず{何|なに}をしますか。',
    lines: [
      ['女', '{明日|あした}の{会議|かいぎ}の{資料|しりょう}、できた？'],
      ['男', 'はい、{一応|いちおう}できました。これから{人数分|にんずうぶん}コピーしようと{思|おも}っているんですが。'],
      ['女', 'ちょっと{待|ま}って。{売上|うりあげ}のグラフ、{先月|せんげつ}の{数字|すうじ}のままじゃない？{経理|けいり}から{最新|さいしん}のデータが{届|とど}いているはずだから、{先|さき}にそれに{差|さ}し{替|か}えて。'],
      ['男', 'あ、{分|わ}かりました。コピーはそのあとでいいですか。'],
      ['女', 'ええ。{会議室|かいぎしつ}の{予約|よやく}はもう{済|す}んでいるから、{大丈夫|だいじょうぶ}よ。'],
    ],
    options: ['資料をコピーする', 'グラフのデータを新しくする', '経理に電話する', '会議室を予約する'],
    correct: 1,
    translation:
      'Nữ: Tài liệu họp ngày mai xong chưa?\nNam: Vâng, tạm xong rồi ạ. Giờ tôi định photo đủ số người.\nNữ: Khoan đã. Biểu đồ doanh thu vẫn là số tháng trước đúng không? Dữ liệu mới nhất từ phòng Kế toán chắc đã gửi đến rồi, thay vào trước đi.\nNam: À, tôi hiểu rồi. Photo để sau được không ạ?\nNữ: Ừ. Phòng họp đã đặt xong rồi nên không sao.',
    explanation: '「先にそれに差し替えて」→ việc đầu tiên là thay dữ liệu biểu đồ. Photo làm sau, phòng họp đã đặt.',
  }),
  ...situationListening({
    id: 'n2-l02',
    level: 'N2',
    mondai: TASK,
    situationTag: 'Trường học',
    situation: 'Sinh viên nữ hỏi giáo viên về cách nộp báo cáo.',
    questionPrompt: '{女|おんな}の{学生|がくせい}はレポートをどうしなければなりませんか。',
    lines: [
      ['女', '{先生|せんせい}、{来週|らいしゅう}のレポートなんですが、メールで{送|おく}ってもいいですか。'],
      ['男', 'いや、{今回|こんかい}は{大学|だいがく}のシステムにアップロードしてください。メールだと{見落|みお}とすことがあるので。'],
      ['女', '{分|わ}かりました。{印刷|いんさつ}したものも{必要|ひつよう}ですか。'],
      ['男', '{紙|かみ}はいりません。ただ、ファイル{名|めい}に{学籍番号|がくせきばんごう}を{入|い}れるのを{忘|わす}れないでくださいね。'],
    ],
    options: [
      'メールで送る',
      '印刷して先生に渡す',
      '学籍番号を名前に入れてシステムに上げる',
      '印刷したものとファイルの両方を出す',
    ],
    correct: 2,
    translation:
      'Nữ: Thưa thầy, bài báo cáo tuần sau em gửi qua email được không ạ?\nNam: Không, lần này hãy tải lên hệ thống của trường. Gửi email có khi tôi bỏ sót.\nNữ: Em hiểu rồi. Có cần bản in không ạ?\nNam: Không cần giấy. Nhưng đừng quên ghi mã số sinh viên vào tên tệp nhé.',
    explanation: 'Tải lên hệ thống (không email), không cần bản in, tên tệp phải có mã số sinh viên.',
  }),
  ...situationListening({
    id: 'n2-l03',
    level: 'N2',
    mondai: TASK,
    situationTag: 'Nhà ở & Hàng xóm',
    situation: 'Người đàn ông mới chuyển đến hỏi nhân viên quận về việc đổ rác.',
    questionPrompt: '{男|おとこ}の{人|ひと}は{古|ふる}い{本棚|ほんだな}をどうしますか。',
    lines: [
      ['男', 'すみません、{古|ふる}い{本棚|ほんだな}を{捨|す}てたいんですが、{普通|ふつう}のごみの{日|ひ}に{出|だ}せますか。'],
      ['女', '{本棚|ほんだな}は{粗大|そだい}ごみになりますので、まずお{電話|でんわ}かインターネットで{申し込|もうしこ}んでください。'],
      ['男', '{申し込|もうしこ}んだら、すぐ{出|だ}していいんですか。'],
      ['女', 'いいえ、{申し込|もうしこ}みのあと、コンビニで{処理券|しょりけん}を{買|か}って{貼|は}ってから、{指定|してい}された{日|ひ}に{出|だ}してください。'],
    ],
    options: [
      '普通のごみの日に出す',
      '申し込んでから処理券を貼って指定日に出す',
      'コンビニに持っていく',
      '区役所まで持っていく',
    ],
    correct: 1,
    translation:
      'Nam: Xin lỗi, tôi muốn vứt cái giá sách cũ, có thể bỏ vào ngày rác thường không?\nNữ: Giá sách là rác cỡ lớn nên trước tiên hãy đăng ký qua điện thoại hoặc Internet.\nNam: Đăng ký xong là bỏ ra được luôn ạ?\nNữ: Không, sau khi đăng ký hãy mua phiếu xử lý ở cửa hàng tiện lợi, dán vào rồi bỏ ra vào ngày được chỉ định.',
    explanation: 'Trình tự: đăng ký → mua và dán phiếu xử lý → bỏ ra vào ngày chỉ định.',
  }),
  ...situationListening({
    id: 'n2-l04',
    level: 'N2',
    mondai: POINT,
    situationTag: 'Làm thêm & Công ty',
    situation: 'Hai đồng nghiệp nói về việc người nam đổi chỗ làm.',
    questionPrompt: '{男|おとこ}の{人|ひと}が{会社|かいしゃ}を{変|か}えたいちばんの{理由|りゆう}は{何|なん}ですか。',
    lines: [
      ['女', '{来月|らいげつ}で{辞|や}めるって{聞|き}いたけど、{本当|ほんとう}？{給料|きゅうりょう}に{不満|ふまん}があったの？'],
      ['男', 'いや、{給料|きゅうりょう}はむしろ{下|さ}がるんだ。{通勤|つうきん}も{今|いま}より{遠|とお}くなるし。'],
      ['女', 'じゃあ、どうして？'],
      ['男', '{前|まえ}から{海外|かいがい}の{仕事|しごと}に{関|かか}わりたかったんだ。{今度|こんど}の{会社|かいしゃ}なら、{入社|にゅうしゃ}{一年目|いちねんめ}から{海外|かいがい}の{取引先|とりひきさき}を{担当|たんとう}できるって{言|い}われてね。'],
    ],
    options: ['給料が上がるから', '通勤が楽になるから', '海外の仕事ができるから', '今の上司と合わないから'],
    correct: 2,
    translation:
      'Nữ: Nghe nói anh nghỉ việc vào tháng sau, thật à? Không hài lòng về lương à?\nNam: Không, lương còn giảm đi ấy chứ. Đi làm cũng xa hơn bây giờ.\nNữ: Vậy sao lại đổi?\nNam: Từ lâu tôi đã muốn làm việc liên quan đến nước ngoài. Công ty mới bảo ngay năm đầu tôi có thể phụ trách đối tác nước ngoài.',
    explanation: 'Lương giảm, đi làm xa hơn → không phải lý do. Lý do chính: muốn làm việc với nước ngoài.',
  }),
  ...situationListening({
    id: 'n2-l05',
    level: 'N2',
    mondai: POINT,
    situationTag: 'Mua sắm',
    situation: 'Khách hàng nữ gọi điện cho cửa hàng về sản phẩm đã mua.',
    questionPrompt: '{女|おんな}の{人|ひと}は{何|なに}が{問題|もんだい}だと{言|い}っていますか。',
    lines: [
      ['女', 'もしもし、{先週|せんしゅう}そちらで{電気|でんき}ポットを{買|か}ったんですが。'],
      ['男', 'はい、{何|なに}か{不具合|ふぐあい}がございましたか。'],
      ['女', 'お{湯|ゆ}はちゃんと{沸|わ}くんです。{見|み}た{目|め}も{気|き}に{入|い}っているんですが、ふたがきちんと{閉|し}まらなくて、{傾|かたむ}けるとお{湯|ゆ}がこぼれそうになるんです。'],
      ['男', '{大変|たいへん}{申|もう}し{訳|わけ}ございません。すぐに{新|あたら}しいものとお{取|と}り{替|か}えいたします。'],
    ],
    options: ['お湯が沸かない', 'ふたがしっかり閉まらない', 'デザインが気に入らない', '値段が高すぎた'],
    correct: 1,
    translation:
      'Nữ: A lô, tuần trước tôi đã mua ấm điện ở cửa hàng.\nNam: Vâng, có trục trặc gì không ạ?\nNữ: Nước vẫn sôi bình thường. Kiểu dáng tôi cũng thích, nhưng nắp không đóng chặt được, nghiêng là nước như sắp đổ ra.\nNam: Thành thật xin lỗi quý khách. Chúng tôi sẽ đổi ngay cái mới.',
    explanation: 'Nước sôi được, thích kiểu dáng → vấn đề là nắp không đóng chặt.',
  }),
  ...situationListening({
    id: 'n2-l06',
    level: 'N2',
    mondai: POINT,
    situationTag: 'Sự kiện & Sở thích',
    situation: 'Hai người bạn nói về một buổi hòa nhạc.',
    questionPrompt: '{男|おとこ}の{人|ひと}はコンサートの{何|なに}がよかったと{言|い}っていますか。',
    lines: [
      ['女', '{昨日|きのう}のコンサート、どうだった？{席|せき}が{遠|とお}かったんでしょう？'],
      ['男', 'うん、ステージはほとんど{見|み}えなかった。でも、{会場|かいじょう}{全体|ぜんたい}で{一緒|いっしょ}に{歌|うた}ったときは{本当|ほんとう}に{感動|かんどう}したよ。'],
      ['女', '{曲|きょく}は？{新曲|しんきょく}が{多|おお}かったって{聞|き}いたけど。'],
      ['男', '{正直|しょうじき}、{新|あたら}しい{曲|きょく}はまだよく{知|し}らなくて。でも、あの{一体感|いったいかん}だけでも{行|い}った{価値|かち}はあったな。'],
    ],
    options: ['席がステージに近かったこと', '新曲がたくさん聞けたこと', '会場のみんなで一緒に歌えたこと', 'チケットが安かったこと'],
    correct: 2,
    translation:
      'Nữ: Buổi hòa nhạc hôm qua thế nào? Chỗ ngồi xa đúng không?\nNam: Ừ, hầu như không thấy sân khấu. Nhưng lúc cả hội trường cùng hát thì thật sự xúc động.\nNữ: Còn bài hát? Nghe nói nhiều bài mới lắm.\nNam: Thú thật là tôi chưa thuộc bài mới. Nhưng chỉ riêng cảm giác hòa làm một đó thôi cũng đáng để đi.',
    explanation: 'Chỗ ngồi xa, chưa thuộc bài mới → điểm hay là cả hội trường cùng hát (一体感).',
  }),
  ...situationListening({
    id: 'n2-l07',
    level: 'N2',
    mondai: GIST,
    situationTag: 'Trường học',
    situation: 'Giáo sư nói trong giờ học.',
    questionPrompt: '{先生|せんせい}は{何|なに}について{話|はな}していますか。',
    lines: [
      ['男', '{皆|みな}さん、メモを{取|と}るとき、{先生|せんせい}の{言|い}ったことを{全部|ぜんぶ}{書|か}こうとしていませんか。{全部|ぜんぶ}{書|か}こうとすると、{書|か}くことに{必死|ひっし}で、{内容|ないよう}を{考|かんが}える{余裕|よゆう}がなくなります。'],
      ['女', 'じゃあ、どうすればいいんですか。'],
      ['男', '{大事|だいじ}だと{思|おも}った{言葉|ことば}だけを{短|みじか}く{書|か}いて、{授業|じゅぎょう}のあとで{自分|じぶん}の{言葉|ことば}でまとめ{直|なお}すんです。そのほうがずっと{記憶|きおく}に{残|のこ}りますよ。'],
    ],
    options: ['効果的なメモの取り方', '授業に遅れない方法', '試験の日程', '先生の研究の内容'],
    correct: 0,
    translation:
      'Nam: Các em, khi ghi chép có phải các em cố ghi hết những gì thầy nói không? Cố ghi hết thì các em mải viết, không còn thời gian để suy nghĩ về nội dung.\nNữ: Vậy phải làm thế nào ạ?\nNam: Chỉ ghi ngắn những từ mình thấy quan trọng, sau giờ học thì tóm tắt lại bằng lời của mình. Như vậy nhớ lâu hơn nhiều.',
    explanation: 'Toàn bài nói về cách ghi chép hiệu quả: không ghi hết, ghi từ khóa rồi tóm tắt lại.',
  }),
  ...situationListening({
    id: 'n2-l08',
    level: 'N2',
    mondai: GIST,
    situationTag: 'Nhà ở & Hàng xóm',
    situation: 'Người phụ nữ phát biểu trong buổi họp tổ dân phố.',
    questionPrompt: '{女|おんな}の{人|ひと}が{伝|つた}えたいことは{何|なん}ですか。',
    lines: [
      ['女', '{最近|さいきん}、{夜|よる}{遅|おそ}くに{公園|こうえん}で{大|おお}きな{声|こえ}を{出|だ}す{人|ひと}がいて、{眠|ねむ}れないという{声|こえ}が{届|とど}いています。'],
      ['男', '{警察|けいさつ}に{連絡|れんらく}したほうがいいでしょうか。'],
      ['女', 'まずは{町内会|ちょうないかい}で{夜|よる}の{見回|みまわ}りを{始|はじ}めたいと{思|おも}います。{週|しゅう}に{一回|いっかい}、{二人|ふたり}{一組|ひとくみ}で{回|まわ}る{予定|よてい}ですので、{協力|きょうりょく}していただける{方|かた}は{名前|なまえ}を{書|か}いてください。'],
    ],
    options: ['公園を夜は閉めること', '夜の見回りへの協力をお願いすること', 'すぐに警察に通報すること', '公園で騒がないよう注意すること'],
    correct: 1,
    translation:
      'Nữ: Gần đây có người la hét to ở công viên lúc đêm khuya, và chúng tôi nhận được phản ánh là không ngủ được.\nNam: Có nên báo cảnh sát không?\nNữ: Trước hết tổ dân phố muốn bắt đầu đi tuần ban đêm. Dự kiến mỗi tuần một lần, hai người một nhóm, ai có thể hợp tác xin hãy ghi tên.',
    explanation: 'Mục đích: kêu gọi mọi người đăng ký tham gia đi tuần đêm (協力していただける方は名前を書いてください).',
  }),
  ...situationListening({
    id: 'n2-l09',
    level: 'N2',
    mondai: QUICK,
    situationTag: 'Làm thêm & Công ty',
    situation: 'Cấp trên nói với nhân viên.',
    questionPrompt: 'この{人|ひと}に{何|なん}と{答|こた}えますか。',
    lines: [
      ['男', '{悪|わる}いけど、この{書類|しょるい}、{今日中|きょうじゅう}に{目|め}を{通|とお}しておいてくれる？'],
    ],
    options: ['いいえ、目は悪くありません。', 'はい、書類を捨てておきます。', 'それは悪かったですね。', 'はい、帰るまでに確認しておきます。'],
    correct: 3,
    translation: 'Nam: Phiền cậu, hôm nay xem qua giúp tôi tập giấy tờ này được không?',
    explanation: '目を通す = xem qua, đọc lướt. Trả lời: vâng, tôi sẽ xem trước khi về.',
  }),
  ...situationListening({
    id: 'n2-l10',
    level: 'N2',
    mondai: QUICK,
    situationTag: 'Nhà hàng',
    situation: 'Bạn bè nói chuyện sau bữa ăn.',
    questionPrompt: 'この{人|ひと}に{何|なん}と{答|こた}えますか。',
    lines: [
      ['女', 'ここは{私|わたし}に{払|はら}わせて。この{間|あいだ}ごちそうになったから。'],
    ],
    options: ['ごちそうさまでした、また作ります。', 'いや、まだおなかがすいてないよ。', 'じゃあ、払ってもらえる？この前のお金。', 'じゃあ、お言葉に甘えて。'],
    correct: 3,
    translation: 'Nữ: Lần này để tớ trả nhé. Hôm trước cậu đã mời tớ rồi.',
    explanation: 'お言葉に甘えて = "vậy tôi xin nhận lời". Câu trả lời tự nhiên khi được mời trả tiền.',
  }),
  ...situationListening({
    id: 'n2-l11',
    level: 'N2',
    mondai: QUICK,
    situationTag: 'Làm thêm & Công ty',
    situation: 'Đồng nghiệp nói về một dự án.',
    questionPrompt: 'この{人|ひと}に{何|なん}と{答|こた}えますか。',
    lines: [
      ['男', '{例|れい}の{企画|きかく}、{部長|ぶちょう}がなかなか{首|くび}を{縦|たて}に{振|ふ}ってくれなくて。'],
    ],
    options: ['よかったね、許可がもらえて。', 'そう、まだ賛成してもらえないんだ。', '部長、首を痛めたの？', 'じゃあ、すぐ始められるね。'],
    correct: 1,
    translation: 'Nam: Cái dự án ấy, trưởng phòng mãi vẫn chưa chịu gật đầu.',
    explanation: '首を縦に振る = gật đầu đồng ý. Ở đây là phủ định → trưởng phòng chưa đồng ý.',
  }),
  ...situationListening({
    id: 'n2-l12',
    level: 'N2',
    mondai: QUICK,
    situationTag: 'Sự kiện & Sở thích',
    situation: 'Hai người bạn nói về kỳ thi.',
    questionPrompt: 'この{人|ひと}に{何|なん}と{答|こた}えますか。',
    lines: [
      ['女', 'あんなに{勉強|べんきょう}したんだから、{合格|ごうかく}して{当然|とうぜん}だよ。'],
    ],
    options: ['そうだね、もっと勉強すればよかった。', 'え、落ちちゃったの？', 'ありがとう。でも、運もよかったんだと思う。', 'じゃあ、来年また受けるよ。'],
    correct: 2,
    translation: 'Nữ: Học nhiều như thế thì đỗ là đương nhiên rồi.',
    explanation: 'Người kia đã đỗ và được khen → đáp lại bằng lời cảm ơn khiêm tốn.',
  }),
];
