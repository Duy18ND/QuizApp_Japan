# Nihongo 問 — Web học tiếng Nhật JLPT N5–N3 cho người Việt

[![CI](https://github.com/Duy18ND/QuizApp_Japan/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/Duy18ND/QuizApp_Japan/actions/workflows/ci.yml)

[日本語](README.md) | [English](README.en.md)

Ứng dụng học tiếng Nhật gồm lộ trình học hằng ngày, luyện viết Kanji, bài tập ngữ pháp, đề thi thử dạng JLPT và mini-game. Tiến độ đồng bộ giữa máy tính và điện thoại. Gia sư có thể gửi bài tự soạn cho học viên và, khi học viên đồng ý, theo dõi tiến độ của từng người.

**Demo:** https://duy18nd.github.io/QuizApp_Japan/

Ở màn hình đăng nhập, bấm "**Dùng thử, không cần tài khoản**" để học ngay. Tiến độ khi dùng thử không lưu lên máy chủ.

## Ảnh màn hình

| Trang chủ | Lộ trình học |
| :---: | :---: |
| ![Trang chủ](docs/images/home.jpg) | ![Lộ trình học](docs/images/roadmap.jpg) |
| **Thi thử dạng JLPT** | **Luyện viết Kanji** |
| ![Thi thử dạng JLPT](docs/images/jlpt-test.jpg) | ![Luyện viết Kanji](docs/images/kanji-practice.jpg) |
| **Mini-game** | **Cho gia sư: tiến độ học viên** |
| ![Mini-game](docs/images/mini-games.jpg) | ![Tiến độ học viên](docs/images/tutor-learner-report.jpg) |

<p align="center"><img src="docs/images/mobile-home.jpg" width="260" alt="Giao diện điện thoại"></p>

## Tổng quan

| Mục | Nội dung |
| :--- | :--- |
| Hình thức | Dự án cá nhân (09–12/2026, khoảng 120 commit) |
| Vai trò | Lên ý tưởng, viết đặc tả (SRS), thiết kế giao diện, frontend, thiết kế CSDL, kiểm thử, deploy, vận hành |
| Người dùng | Người Việt học tiếng Nhật (N5–N3) và gia sư của họ |
| Kiến trúc | React SPA (GitHub Pages) + Supabase (PostgreSQL, Auth, Edge Function) |

## Tính năng chính

- **Lộ trình học**: tự chỉnh số từ vựng, Kanji, ngữ pháp và câu quiz theo thời gian học mỗi ngày (10–30 phút). Học theo màn, qua màn thì mở màn tiếp theo.
- **Luyện theo từng phần**: từ vựng (flashcard, quiz), ngữ pháp (sinh câu hỏi theo luật, ôn câu sai), Kanji (3 chế độ viết nét), đọc hiểu và nghe hiểu (đọc bằng Web Speech API).
- **Thi thử dạng JLPT (N5–N3)**: 18 đề đầy đủ, 18 đề mini, 12 đề dạng NAT-TEST. Có bấm giờ, chấm trên thang 180 điểm kèm điểm liệt từng phần.
- **6 mini-game**: tính XP và xếp hạng đai để giữ thói quen học.
- **Cho gia sư (miễn phí)**:
  - Chia sẻ lộ trình kèm bài tự soạn bằng mã ngắn 8 ký tự hoặc link.
  - Học viên bấm cập nhật để nhận bản mới, tiến độ của học viên vẫn giữ nguyên.
  - Chỉ khi học viên đồng ý, gia sư mới xem được màn đã qua, điểm quiz, điểm mini-game và câu sai; tải bảng điểm Excel và viết nhận xét cho từng học viên.
- **Khác**: bôi đen chữ Nhật để tra từ tại chỗ, xuất tài liệu PDF, nhắc học qua Web Push (PWA), trang quản trị phân quyền 3 cấp.

## Điểm kỹ thuật đáng chú ý

1. **Chia sẻ dữ liệu an toàn khi không có máy chủ riêng**
   - Vấn đề: GitHub Pages không có máy chủ, nên không thể để trình duyệt tự kiểm tra quyền.
   - Cách làm: bật Row Level Security (RLS) của PostgreSQL cho mọi bảng. Mã chia sẻ và tiến độ học viên chỉ ghi được qua các hàm RPC `SECURITY DEFINER` có kiểm tra dữ liệu vào. Gia sư chỉ đọc được dòng của học viên trong lộ trình của mình, học viên chỉ đọc được dòng của chính mình. Admin cũng không đọc được tiến độ học viên.
   - Kiểm chứng: các quyền này có test tự động chạy trên PostgreSQL dùng một lần (PGlite).
   - File: `supabase/migrations_manual/add_shared_roadmaps.sql`, `add_roadmap_members.sql`, `client/tests/db/`
2. **Coi mã chia sẻ là dữ liệu không tin cậy**
   - Vấn đề: mã dài (`NIHON-…`) ai cũng tạo được, nên có thể chứa link xấu hoặc dữ liệu rất lớn.
   - Cách làm: giới hạn kích thước, link chỉ được trỏ tới trang trong app, mục sai thì bỏ và báo số lượng. Nhập lại cùng một lộ trình thì cập nhật đè, vẫn giữ tiến độ và cài đặt riêng như giờ nhắc học. Mã cũ hơn bản đang có thì không ghi đè.
   - File: `client/src/services/roadmapShareCodec.ts`, `client/tests/unit/roadmapShare.test.ts`
3. **Đồng bộ nhiều thiết bị và tách dữ liệu từng tài khoản**
   - Vấn đề: máy tính và điện thoại dễ ghi đè tiến độ của nhau; đổi tài khoản có thể còn sót dữ liệu của người trước.
   - Cách làm: gộp dữ liệu theo từng mục (từ và Kanji đã thuộc thì hợp lại, điểm cao lấy giá trị lớn nhất, cài đặt lấy lần đổi mới nhất). Xóa dữ liệu học trên máy khi đăng xuất hoặc đổi tài khoản.
   - File: `client/src/services/sessionScope.ts`, `deviceSyncService.ts`, `deviceSyncMerge.ts`
4. **Xuất Excel không cần thư viện**
   - Vấn đề: Excel trên Windows tiếng Việt đọc CSV theo dấu ";" nên lệch cột.
   - Cách làm: tự viết bộ ghi .xlsx nhỏ (ZIP không nén, CRC32, SpreadsheetML). Ô chỉ chứa chữ hoặc số, không bao giờ là công thức.
   - File: `client/src/utils/xlsxWriter.ts`, `client/tests/unit/xlsx.test.ts`
5. **Đăng nhập Google trên HashRouter và trình duyệt trong app**
   - Vấn đề: GitHub Pages phải dùng route `#/`, nên callback OAuth (`#access_token=…`) đụng với router. Google còn chặn đăng nhập trong trình duyệt của Zalo, Messenger.
   - Cách làm: lấy token ra trước khi router chạy và đưa người dùng về đúng trang đang mở. Phát hiện trình duyệt trong app để hướng dẫn mở bằng trình duyệt ngoài.
   - File: `client/src/services/supabaseClient.ts`, `client/src/components/auth/ProtectedRoute.tsx`
6. **Thông báo đẩy trên PWA iOS và dung lượng build**
   - Vấn đề: iOS cắt kết nối ngay khi tắt app nên thông báo thử có thể mất. Gói font tiếng Nhật kèm cả định dạng `.woff` cũ làm build nặng.
   - Cách làm: Edge Function gửi nền bằng `EdgeRuntime.waitUntil()` và dừng nhắc dựa vào lần mở app gần nhất. Plugin Vite chỉ giữ `.woff2`.
   - File: `supabase/functions/send-study-reminders/index.ts`, `client/vite.config.ts`
7. **Chế độ dùng thử không cần đăng ký**
   - Không tạo gì trên máy chủ, dữ liệu chỉ nằm trong tab trình duyệt đó. Thêm vào để người xem dự án dùng được ngay.
   - File: `client/src/context/AuthContext.tsx`

## Công nghệ

| Nhóm | Công nghệ |
| :--- | :--- |
| Frontend | React 19, TypeScript 6, Vite 8, Tailwind CSS v4, Redux Toolkit (6 slice), React Router v7 (HashRouter, 28 trang tải lười) |
| Backend | Supabase (PostgreSQL 16 bảng, RLS, RPC, Auth: email / Google, Deno Edge Function) |
| API trình duyệt | hanzi-writer (viết nét), Web Speech API (đọc), Intl.Segmenter (tách từ), Service Worker và Web Push |
| Kiểm thử | Vitest, PGlite, Playwright |
| CI/CD | GitHub Actions → GitHub Pages |

## Kiến trúc

```mermaid
flowchart LR
    Client["React SPA + PWA<br/>(GitHub Pages)"] -->|"Email / Google OAuth"| Auth["Supabase Auth"]
    Client -->|"REST + JWT (RLS)"| DB["PostgreSQL<br/>16 bảng"]
    Client -->|"RPC: mã chia sẻ, tiến độ học viên, nhận xét"| DB
    Cron["Cron ngoài<br/>(x-cron-secret)"] -->|"gọi định kỳ"| Edge["Edge Function<br/>send-study-reminders"]
    Edge -->|"Web Push (VAPID)"| Client
```

## Kiểm thử và CI

| Loại | Công cụ | Nội dung |
| :--- | :--- | :--- |
| Unit | Vitest | Mã hóa và nhập mã chia sẻ, từ chối mã sai, tổng hợp tiến độ học viên và giới hạn kích thước, nội dung file Excel |
| CSDL | Vitest + PGlite | Quyền RLS và RPC, giới hạn mã chia sẻ, nhận xét của gia sư, migration chạy 2 lần không lỗi |
| E2E | Playwright | Mở các trang chính ở chế độ dùng thử (máy tính và điện thoại). Bản build không có backend nên không đụng CSDL thật |
| CI | GitHub Actions | Push lên `develop` và PR vào `main`: lint, kiểm tra kiểu, toàn bộ test. Push lên `main`: chạy test rồi mới deploy |

```bash
cd client
npm run lint        # oxlint
npx tsc -b          # kiểm tra kiểu, gồm cả test
npm test            # Vitest: unit + CSDL (57 test)
npm run test:e2e    # Playwright (lần đầu: npx playwright install chromium)
```

## Cách làm và việc dùng AI

- Đặc tả ([SRS](docs/SRS_Nihongo_App.md)) → chia task ([WBS](docs/Nihongo_Project_Management.xlsx)) → làm → kiểm thử → deploy. Ghi chú thiết kế từng tính năng nằm trong [docs/design/](docs/design/).
- Dùng công cụ AI (Claude Code, Gemini) để viết code và soạn nội dung học. Ví dụ prompt dùng để sinh dữ liệu nằm trong [docs/prompts/](docs/prompts/).
- Tôi tự quyết định tính năng và đặc tả, đọc lại code AI viết và yêu cầu sửa, thử trên máy tính và điện thoại, kiểm tra nội dung học, và tự chạy SQL trên CSDL thật.
- Code AI viết không gộp thẳng: phải qua lint, kiểm tra kiểu và test tự động trước.

## Nội dung học và bản quyền

- Bài từ vựng và ngữ pháp xếp theo mục lục các giáo trình (Minna no Nihongo, Shin Kanzen Master…). Câu ví dụ, giải thích và câu hỏi do dự án tự soạn, không chép nội dung hay câu hỏi trong sách.
- Đề thi thử dạng JLPT là đề luyện tập tự soạn theo cấu trúc đề thi, không phải đề thi thật các năm.

## Chạy trên máy

Cần Node.js 22 trở lên.

```bash
cd client
npm install
npm run dev   # http://localhost:5173/QuizApp_Japan/
```

- Không cấu hình Supabase vẫn học được ở chế độ dùng thử.
- Muốn đăng nhập và đồng bộ: chép `client/.env.example` thành `client/.env`, điền `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`. Chỉ dùng khóa public; không đưa `SUPABASE_SERVICE_ROLE_KEY` hay `VAPID_PRIVATE_KEY` vào frontend.
- Dự án Supabase mới: chạy `supabase/schema.sql`. Dự án đã có: chạy `supabase/migrations_manual/add_shared_roadmaps.sql` rồi `add_roadmap_members.sql`. Chưa chạy hai file này thì app vẫn chia sẻ bằng mã dài và ẩn phần gửi tiến độ cho gia sư.
- Deploy: `.github/workflows/deploy.yml` cần các secret `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`. Nhắc học định kỳ cần một dịch vụ cron ngoài gọi Edge Function `send-study-reminders` kèm header `x-cron-secret`.

## Hạn chế và việc tiếp theo

- Nội dung N2, N1 mới có khung.
- Nghe hiểu dùng Web Speech API nên giọng đọc phụ thuộc thiết bị.
- Chưa có E2E test cho tính năng gia sư (cần giả lập backend) trong repo.
- `StageRoadmapPage.tsx` (khoảng 2.900 dòng) cần tách tiếp.

## Giấy phép

Giữ mọi quyền. Được đọc code như một portfolio và chạy trên máy để đánh giá. Xem [LICENSE](LICENSE).
