# ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS)
## Hệ thống Học tiếng Nhật Toàn diện — Nihongo 問 (`nihongo-mon` / `Quizz_App_NiHon`)

| Thông tin tài liệu | Chi tiết |
| :--- | :--- |
| **Tên dự án** | **Nihongo 問** (`nihongo-mon` / `Quizz_App_NiHon`) |
| **Phiên bản tài liệu** | `v2.5` (Đồng bộ bản phát hành `v2.1.0` trên `main`: gia sư `T68`–`T69`, JLPT N2 đợt 1, đợt sửa lỗi & tối ưu `30/12`; đo lại số liệu học liệu từ code) |
| **Ngày cập nhật** | `30/12/2026` |
| **Chuẩn áp dụng** | ISO/IEC/IEEE 29148 & IEEE 830 |
| **Mô hình thực hiện** | Dự án cá nhân — **tôi chịu trách nhiệm toàn bộ**: ý tưởng, đặc tả, thiết kế, duyệt code, CSDL/RLS, kiểm thử, deploy và vận hành. Code và nội dung được viết với sự hỗ trợ của công cụ AI (Claude Code, Gemini) — xem mục 9.1 |
| **Lộ trình phát triển tiếp theo** | **14 tuần: 14/12/2026 – 21/03/2027** (Đợt 0 → `v1.1` → `v1.2` → `v2.0` → nợ kỹ thuật; nghỉ Tết 01–14/02/2027) |
| **Bản triển khai trực tuyến** | https://duy18nd.github.io/QuizApp_Japan/ |
| **Kiến trúc cốt lõi** | React 19 + TypeScript 6 + Vite 8 + Tailwind CSS v4 + Redux Toolkit + Supabase (PostgreSQL 20 bảng, 23 hàm SQL/RPC/Trigger, 100% RLS, Auth, 2 Deno Edge Functions) + PWA Offline & Web Push |
| **Tài liệu đi kèm** | [SRS_Nihongo_App.docx](./SRS_Nihongo_App.docx) · [Nihongo_Project_Management.xlsx](./Nihongo_Project_Management.xlsx) · [DESIGN.md](../DESIGN.md) · [schema.sql](../supabase/schema.sql) |

---

## LỊCH SỬ PHIÊN BẢN TÀI LIỆU

| Phiên bản | Ngày | Người thực hiện | Nội dung thay đổi chính |
| :---: | :---: | :--- | :--- |
| `v1.0` | `01/12/2026` | Chủ dự án | Khởi tạo tài liệu SRS chuẩn IEEE 29148 cho 13 phân hệ học tập, Admin CMS, PWA Web Push và 14 bảng Supabase. |
| `v2.0` | `10/12/2026` | Chủ dự án (Tôi) | **Đồng bộ hoàn chỉnh bản phát hành `v1.0.0`** (Chế độ Dùng thử Demo Mode, hệ sinh thái Gia sư & Chia sẻ lộ trình `shared_roadmaps` / `shared_roadmap_members`, xuất `.xlsx` không thư viện, 57 test tự động Vitest/PGlite + Playwright E2E + CI/CD) và **đặc tả trọn bộ kế hoạch 2 tháng `v2.0.0`**: Hệ thống Lặp lại Ngắt quãng **SRS/FSRS-5** (`srs_cards`, `srs_review_logs`, `/review`), tái cấu trúc `StageRoadmapPage.tsx`, và mở rộng kiểm thử tự động lên 90+ test. |
| `v2.1` | `10/12/2026` | Chủ dự án | Soát lại với git và code: sửa số trang (28 trang tải lười), số tệp/dòng, gỡ FR-38 (đã bỏ ngày 26/11), sửa mô tả CI và việc dùng AI. Chốt định vị (người đi làm bận 10–20 phút/ngày + gia sư tự do, mục 1.2). Thay kế hoạch 8 tuần bằng kế hoạch 14 tuần (`FR-59` – `FR-81`); đổi thiết kế đồng bộ SRS sang "lịch sử ôn là dữ liệu gốc". |
| `v2.2` | `15/12/2026` | Chủ dự án | Thêm mục 9.4: tiến độ `FR-59` – `FR-67` kèm liên kết commit GitHub; Đợt 0 và `v1.1` đã làm xong phần code (T39–T57), còn T47 và T58. |
| `v2.3` | `17/12/2026` | Chủ dự án | Đồng bộ đầy đủ mốc phát hành `v1.2.0` (`main`) và toàn bộ `v2.0` + nợ kỹ thuật (`FR-68`–`FR-81`, `T59`–`T75`) trên `develop`: cập nhật số liệu thật (`322` tệp nguồn, `29` trang tải lười, `19` bảng DB, `21` hàm SQL, `2` Edge Functions, `39` tệp Vitest / `645` passed, `20` lượt E2E + E2E gia sư + Lighthouse CI) và trạng thái DoD `v2.0`. |
| `v2.4` | `17/12/2026` | Chủ dự án | Hoàn thiện và review chéo 2 tính năng gia sư mở rộng **`T68` (`FR-75`)** & **`T69` (`FR-76`)**, áp dụng `add_tutor_nudges.sql` và deploy `send-study-reminders` v11 lên Supabase production: cập nhật `20` bảng PostgreSQL (+`tutor_nudges`), `23` hàm SQL/RPC (+`send_tutor_nudge`, `set_tutor_nudges`), `326` tệp nguồn và `41` tệp Vitest (`663` passed). |
| `v2.5` | `30/12/2026` | Chủ dự án | Đồng bộ bản phát hành **`v2.1.0`** (`main` `6220a63`): thêm **`FR-82`** (nội dung JLPT N2 đợt 1 tự biên soạn, chấm điểm N2/N1 theo khung 3 phần × 60, khung N1 "đang cập nhật"), cập nhật `FR-21`, `FR-23`, `FR-27`. Đo lại học liệu trực tiếp từ code (cột `v2.1.0` mục 2.1): `72` học phần, `2.074` từ, `323` mẫu ngữ pháp, `551` Kanji, `1.315` câu luyện JLPT; `331` tệp nguồn, `43` tệp Vitest (`680` passed). Cập nhật trạng thái `T68`–`T70` đã kiểm thử thật trên production. |

---

## MỤC LỤC

1. [Giới thiệu chung & Phạm vi Sản phẩm (Introduction & Scope)](#1-giới-thiệu-chung--phạm-vi-sản-phẩm-introduction--scope)
2. [Mô tả Tổng quan Hệ thống & Số liệu Kiểm chứng (Overall Description)](#2-mô-tả-tổng-quan-hệ-thống--số-liệu-kiểm-chứng-overall-description)
3. [Kiến trúc Hệ thống & Ngăn xếp Công nghệ (System Architecture)](#3-kiến-trúc-hệ-thống--ngăn-xếp-công-nghệ-system-architecture)
4. [Phân hệ Tác nhân & Phân quyền (Actors & RBAC)](#4-phân-hệ-tác-nhân--phân-quyền-actors--rbac)
5. [Đặc tả Yêu cầu Chức năng — FR-01 đến FR-82 (Functional Requirements)](#5-đặc-tả-yêu-cầu-chức-năng--fr-01-đến-fr-82-functional-requirements)
6. [Đặc tả Dữ liệu & Cơ sở dữ liệu — 16 bảng v1.0 → 20 bảng v2.0 (Database Specification)](#6-đặc-tả-dữ-liệu--cơ-sở-dữ-liệu--16-bảng-v10--20-bảng-v20-database-specification)
7. [Yêu cầu Giao diện, Hệ thống Thiết kế & Luồng Tương tác (UI/UX & Flows)](#7-yêu-cầu-giao-diện-hệ-thống-thiết-kế--luồng-tương-tác-uiux--flows)
8. [Đặc tả Yêu cầu Phi chức năng — NFR-01 đến NFR-17 (Non-Functional Requirements)](#8-đặc-tả-yêu-cầu-phi-chức-năng--nfr-01-đến-nfr-17-non-functional-requirements)
9. [Quy trình Phát triển & Kế hoạch 14 Tuần](#9-quy-trình-phát-triển--kế-hoạch-14-tuần)
10. [Quản trị Rủi ro, Triển khai CI/CD & Tiêu chí Nghiệm thu (Risks, CI/CD & DoD)](#10-quản-trị-rủi-ro-triển-khai-cicd--tiêu-chí-nghiệm-thu-risks-cicd--dod)

---

## 1. Giới thiệu chung & Phạm vi Sản phẩm (Introduction & Scope)

### 1.1 Mục đích tài liệu
Tài liệu Đặc tả Yêu cầu Phần mềm (SRS) phiên bản `v2.1` định nghĩa thống nhất toàn bộ yêu cầu chức năng (`FR-01` – `FR-81`), yêu cầu phi chức năng (`NFR-01` – `NFR-17`), thiết kế cơ sở dữ liệu PostgreSQL/RLS, kiến trúc hệ thống, tiêu chuẩn UI/UX và lộ trình thực thi cho hệ thống **Nihongo 問** (`nihongo-mon`) — ứng dụng web học tiếng Nhật luyện thi JLPT (trọng tâm **N5 – N2**) dành cho người Việt và gia sư của họ.

Tài liệu đồng thời đóng vai trò:
- **Bản hồ sơ kiểm chứng hoàn chỉnh của phiên bản `v1.0.0`** (đã phát hành ngày `10/12/2026`).
- **Bản kế hoạch 14 tuần tiếp theo (`14/12/2026 – 21/03/2027`)** gồm 3 bản phát hành `v1.1`, `v1.2`, `v2.0`, bám theo định vị sản phẩm ở mục 1.2.

### 1.2 Định vị Sản phẩm & Điểm khác biệt

**Câu định vị:** Nihongo 問 là công cụ miễn phí giúp gia sư tiếng Nhật giao lộ trình theo giáo trình cho học viên bận rộn, học 10–20 phút mỗi ngày, và thấy được ai đang học đều.

*Bản tiếng Nhật (portfolio):* 忙しい社会人と個人講師のための、教科書順・1日10分の日本語学習PWA。学習者の同意のもと、講師が継続状況を確認できます。

**Người dùng mục tiêu:**

| Nhóm | Nhu cầu | App phải làm được |
| :--- | :--- | :--- |
| **Người đi làm bận** | Học đều 10–20 phút/ngày; ngày rảnh học 60–120 phút; hay bỏ dở sau vài tuần. | Một nút "Phiên hôm nay"; thông báo nói rõ việc cần làm; lỡ 1 ngày không mất chuỗi. |
| **Gia sư tự do** | Dạy theo giáo trình, giao bài qua Zalo, không biết học viên có tự học ở nhà không *(giả định — kiểm chứng ở G1)*. | Gửi lộ trình kèm bài tự soạn bằng mã; xem ai học đều khi học viên đồng ý; nhắc học viên. |

**Vòng lặp chính:** gia sư gửi mã lộ trình → học viên nhập mã và đồng ý chia sẻ tiến độ → mỗi ngày 1 thông báo *"Hôm nay 10 phút: 8 thẻ ôn + 1 bài mới"* → học viên học 1 phiên → gia sư xem bảng học đều và nhắc người chậm → buổi dạy tập trung vào câu học viên hay sai.

**So với các app khác (khảo sát ngày `10/12/2026`):**

| Tính năng đã phổ biến | App đã có |
| :--- | :--- |
| Ôn tập SRS / FSRS | Anki, Bunpro, WaniKani, LingoDeer |
| Streak, nhắc học | Duolingo, Migii |
| Thi thử JLPT | Migii |
| Chấm phát âm bằng AI | Mazii (gói trả phí) |
| Giáo viên xem tiến độ | Bunpro (giao diện tiếng Anh), Quizlet (gói trả phí) |

**Điểm khác biệt của Nihongo 問** — không app nào trong khảo sát có đủ cả 3:
1. Gia sư gửi lộ trình **kèm bài tự soạn** bằng mã 8 ký tự; học viên cập nhật bản mới mà không mất tiến độ — tiếng Việt, miễn phí.
2. Lộ trình bám **thứ tự giáo trình** người Việt đang học, chia thành phần học 10–20 phút/ngày, có "Phiên hôm nay" và thông báo thông minh.
3. Gia sư thấy học viên **có học đều không**, chỉ khi học viên đồng ý.

Mini-game, xuất PDF, thi thử và tra từ được giữ nhưng không phải điểm chính của sản phẩm.

**Chỉ số thành công (đến `21/03/2027`):** ≥ 3 gia sư và ≥ 10 học viên thật dùng ≥ 2 tuần; ≥ 40% học viên học ≥ 4 ngày/tuần; ≥ 60% học viên được mời bấm đồng ý chia sẻ tiến độ.

**Kiểm chứng trước khi làm tính năng gia sư mới (tuần 14–17):**
- **G1:** phỏng vấn 10–15 gia sư tiếng Nhật tự do, cho xem bản demo hiện có. Đạt nếu ≥ 4 người đồng ý thử với học viên thật. `FR-75`, `FR-76` chỉ làm khi G1 đạt.
- **G2:** mời 10–20 người đi làm dùng 14 ngày; đo số ngày học mỗi tuần và tỷ lệ tắt thông báo.

### 1.3 Phạm vi Sản phẩm (Product Scope)

#### A. Nền tảng đã hoàn thành (`[v1.0 — Hoàn thành]`)
- **Chế độ Dùng thử tức thì (Demo Mode):** Người truy cập có thể bấm *"Dùng thử, không cần tài khoản"* tại màn hình đăng nhập để trải nghiệm toàn bộ bài học ngay lập tức; dữ liệu cô lập hoàn toàn trong tab trình duyệt, không ghi lên máy chủ.
- **Lộ trình học thông minh (`/roadmap`):** Chia theo chặng (Stage) và phiên học tập trung (Mokumoku Session), tự co giãn khối lượng từ vựng, Kanji, ngữ pháp, câu quiz theo quỹ thời gian học mỗi ngày (`10–30 phút/ngày`).
- **6 kỹ năng học liệu cốt lõi:** Từ vựng (4 tầng theo mục lục 4 bộ giáo trình), Ngữ pháp (`GrammarEngine` sinh câu hỏi động + kho câu sai), Kanji (`hanzi-writer` 3 chế độ xem/tô/kiểm tra nét), Flashcard, Đọc hiểu và Nghe hiểu (Web Speech API).
- **Luyện đề JLPT 9 Modules:** Chữ Hán, Từ vựng, Ngữ pháp, Hái sao (`★`), Đọc Đoản văn, Đọc Trung văn, Đọc Trường văn, Nghe hiểu (Mondai 1–4) và Thi thử Toàn bộ (Full Test bấm giờ, chấm thang 180 điểm kèm điểm liệt).
- **6 Mini-games Arcade & Custom Studio:** 6 trò chơi luyện phản xạ (XP, đai võ đạo, thử thách hằng ngày) và Mini-CMS cá nhân cho phép học viên/gia sư tự soạn bài học Từ vựng, Ngữ pháp, Kanji, Quiz.
- **Hệ sinh thái Gia sư miễn phí (`TUTOR`):** Chia sẻ lộ trình kèm bài tự soạn bằng mã ngắn 8 ký tự hoặc link; học viên cập nhật bản mới 1 chạm mà không mất tiến độ; theo dõi tiến độ học viên theo cơ chế đồng ý (opt-in consent); ghi nhận điểm Mini-game; xuất bảng điểm `.xlsx` không thư viện; gia sư viết nhận xét cho từng học viên.
- **Tiện ích, PWA & Admin CMS:** Tra từ Nhật–Việt trực tiếp bằng `Intl.Segmenter('ja')`, xuất tài liệu PDF, đồng bộ đa thiết bị, nhắc học nền Web Push (VAPID + iOS PWA), cộng đồng đánh giá bất biến và Admin CMS phân quyền 3 cấp (`USER`, `ADMIN`, `SUPER_ADMIN`).

#### B. Kế hoạch 14 tuần (`v1.1` → `v2.0`)
1. **Đợt 0 (tuần 14–15):** sửa tài liệu cho khớp git; sửa lỗi ghi Supabase bị bỏ qua và lỗ hổng `CRON_SECRET`; test cho phần lõi; số liệu cộng đồng ở đầu trang và đếm chính xác (`FR-59`, `FR-60`, `FR-77`, `FR-79`, `FR-81`).
2. **`v1.1` (~17/01/2027):** học thử ngay từ Trang chủ, giữ tiến độ dùng thử khi tạo tài khoản, mời đăng nhập đúng lúc; ôn tập SRS `/review` và "Phiên hôm nay" (`FR-61` – `FR-67`).
3. **`v1.2` (~31/01/2027):** lưu SRS lên cloud và đồng bộ offline, học offline, thông báo thông minh, chuỗi linh hoạt, ghi nhận lỗi (`FR-68` – `FR-71`, `FR-77`).
4. **Tết (01–14/02/2027):** không giao task, chỉ sửa lỗi, tổng hợp kết quả G1, G2.
5. **`v2.0` (~28/02/2027):** lộ trình tính ngược từ ngày thi, thời lượng 45–120 phút chia phiên, tổng kết tuần, bảng học đều và nhắc học viên cho gia sư (nếu G1 đạt), xóa tài khoản, Lighthouse CI (`FR-72` – `FR-76`, `FR-78`, `FR-81`).
6. **Nợ kỹ thuật (tuần 25–27, đến 21/03/2027):** viết test rồi tách `StageRoadmapPage.tsx`; E2E luồng gia sư (`FR-80`, `FR-81`).

#### C. Ngoài phạm vi 14 tuần (Explicit Out-of-Scope)
> **Ràng buộc chống phình phạm vi (Scope Guard):** chỉ làm các mục đã duyệt ở trên; ý tưởng mới ghi vào sheet `Tính năng` với ưu tiên *Để sau*. Các mục sau **không** làm trong 14 tuần tới:
- Shadowing, luyện nói, chấm phát âm (Mazii đã có AI chấm phát âm) và video bài học kèm lời thoại do gia sư soạn.
- Dịch video trực tiếp (vướng điều khoản YouTube, tốn phí dịch máy, chất lượng dịch Nhật → Việt thấp).
- Lớp học, giao bài có hạn nộp, câu sai chung của cả lớp — xét lại sau kiểm chứng G1.
- Bài kiểm tra trình độ đầu vào; giao diện tiếng Nhật/Anh (i18n); nội dung N2 đầy đủ (đợt 1 đã làm ở `v2.1.0`, `FR-82`) và nội dung N1; audio người thật thu sẵn.
- Chat AI / chấm bài bằng LLM trả phí; học cùng bạn; ôn nhanh 2 phút ngay trên thông báo; chế độ nghe rảnh tay.
- Trang thống kê trí nhớ `/review/stats` đầy đủ (chỉ làm nếu còn thời gian ở tuần 25–27).
- Ứng dụng native Android/iOS, thanh toán, quản lý nhiều trung tâm.

### 1.4 Bản quyền Học liệu & Đạo đức Dữ liệu
- Mục lục bài học Từ vựng và Ngữ pháp được sắp xếp theo cấu trúc tham khảo của các giáo trình phổ biến (*Minna no Nihongo, Shin Kanzen Master, Mimi kara Oboeru, Sou Matome*). Toàn bộ câu ví dụ, lời giải thích và câu hỏi trắc nghiệm đều do dự án tự biên soạn, không sao chép nội dung sách bản quyền.
- Toàn bộ đề thi thử (20 đề đầy đủ, 24 đề mini, 16 đề dạng NAT-TEST) và nội dung N2 (`FR-82`) là đề luyện tập tự biên soạn mô phỏng cấu trúc đề thi, không phải đề thi thật các năm.

### 1.5 Thuật ngữ & Từ viết tắt (Definitions & Acronyms)

| Thuật ngữ | Giải nghĩa |
| :--- | :--- |
| **JLPT** | Japanese-Language Proficiency Test — Kỳ thi năng lực tiếng Nhật (N5 đến N1). |
| **SRS / FSRS** | Spaced Repetition System / Free Spaced Repetition Scheduler — thuật toán lặp lại ngắt quãng mã nguồn mở, tính lịch ôn theo `Stability` (độ bền nhớ), `Difficulty` (độ khó) và `Retrievability` (xác suất nhớ lại). Dự án dùng thư viện `ts-fsrs` (MIT). |
| **Phiên hôm nay** | Một phiên học bấm 1 lần là bắt đầu: ôn thẻ đến hạn trước, rồi học bài mới của lộ trình, cuối phiên có tổng kết. |
| **Ngày học** | Ngày tính theo múi giờ của người học, đổi ngày lúc 4 giờ sáng; dùng chung cho màn hình, SQL và thông báo. |
| **PWA** | Progressive Web App — Ứng dụng web cài đặt được trên iOS/Android/Desktop, chạy Service Worker và nhận Web Push. |
| **RLS / RPC** | Row-Level Security & Remote Procedure Call (`SECURITY DEFINER`) trên PostgreSQL/Supabase. |
| **RBAC** | Role-Based Access Control — Phân quyền theo vai trò (`Guest/Demo`, `USER`, `Tutor`, `ADMIN`, `SUPER_ADMIN`). |
| **VAPID** | Voluntary Application Server Identification — Giao thức xác thực máy chủ gửi thông báo đẩy Web Push. |
| **PGlite** | PostgreSQL chạy trực tiếp trong bộ nhớ (WASM) dùng để kiểm thử tự động schema, RLS và RPC mà không đụng CSDL thật. |
| **Opt-in Consent** | Cơ chế học viên phải chủ động xác nhận đồng ý trước khi hệ thống gửi báo cáo tiến độ về cho gia sư. |
| **Furigana** | Chữ Hiragana chú âm hiển thị trên đầu chữ Kanji (`<ruby>`). |
| **Mondai ★** | Dạng bài sắp xếp 4 mảnh ghép câu và chọn vị trí có dấu sao (`★`) trong đề thi JLPT. |

---

## 2. Mô tả Tổng quan Hệ thống & Số liệu Kiểm chứng (Overall Description)

### 2.1 Quy mô Mã nguồn, Học liệu & Kiểm thử thực tế (`v1.0.0` → `v2.1.0` Verified Metrics)
Số liệu đo trực tiếp trên kho mã nguồn `client/src`, `supabase/`, và bộ test tự động (`10/12/2026` cho `v1.0.0`, `17/12/2026` trên `develop` cho `v2.0`, `30/12/2026` trên `main` cho `v2.1.0`). Cột `v2.1.0` đếm học liệu trực tiếp từ dữ liệu ứng dụng đang hiển thị (`allVocabularyData`, `grammarBooks`, `kanjiDataset.json`, `jlptDataset`); hai cột cũ đếm theo cách khác nên các dòng học liệu không so sánh trực tiếp được:

| Chỉ số | Thực tế `v1.0.0` (10/12) | Thực tế `v2.0` (17/12) | Thực tế `v2.1.0` (30/12) | Ghi chú kiểm chứng |
| :--- | ---: | ---: | ---: | :--- |
| **Tệp mã nguồn (`client/src`)** | **265 tệp** | **326 tệp** | **331 tệp** | Đếm `.ts/.tsx` trong `client/src` (tách `StageRoadmapPage.tsx` `2.958` → `448` dòng; thêm `regularity.ts`, `TutorRegularityTable.tsx`, `TutorNudgeButton.tsx`, `TutorNudgeBanner.tsx`); `v2.1.0`: thêm `jlptReadingKey.ts`, `SrsSettingsCard.tsx`, dữ liệu `n2/`, gỡ 5 tệp mã chết |
| **Trang tải lười (lazy pages)** | **28 trang** | **29 trang** | **29 trang** | Đếm `lazy(` trong `client/src/App.tsx` (thêm `/review` ở `v1.1`, tách `HomePage` khách & `AuthenticatedHomePage`) |
| **Học phần (`units`)** | **97 học phần** | **97 học phần** | **72 học phần** | `v2.1.0`: N5 25 · N4 25 · N3 13 · N2 8 · N1 1 (cột cũ: N5 43 · N4 28 · N3 24 · N2 1 · N1 1) |
| **Từ vựng (`vocabularies`)** | **2.034 từ** | **2.034 từ** | **2.074 từ** | `v2.1.0`: N5 524 · N4 500 · N3 850 · N2 200 (N2 xếp theo chủ đề JLPT, `FR-82`) |
| **Chữ Hán (`kanjis`)** | **513 chữ** | **513 chữ** | **551 chữ** | N5 112 · N4 177 · N3 177 · N2 61 (+38 ở `v2.1.0`) · N1 24 |
| **Mẫu ngữ pháp (`grammar_rules`)** | **185 mẫu** | **185 mẫu** | **323 mẫu** | `v2.1.0`: N5 80 · N4 63 · N3 138 · N2 42 (6 bài × 7 mẫu) |
| **Ngân hàng câu hỏi JLPT** | **470 câu** | **470 câu** | **1.315 câu** | `v2.1.0`: N5 332 · N4 271 · N3 617 · N2 95 (trắc nghiệm + ★ + câu hỏi đọc hiểu + nghe hiểu); ghép 20 Full Test, 24 Mini Test, 16 NAT-TEST; nạp lười `data-jlpt` |
| **Bảng PostgreSQL (Supabase)** | **16 bảng** | **20 bảng** | **20 bảng** | `16` trong `schema.sql` + `srs_review_logs`, `srs_cards`, `client_errors`, `tutor_nudges` (100% bật RLS trên Supabase thật) |
| **Hàm SQL / Trigger / RPC** | **14 hàm** | **23 hàm** | **23 hàm** | Đếm trực tiếp hàm `public.*` trên Supabase production (`schema.sql` + `migrations_manual/*.sql`) |
| **Edge Function (Deno)** | **1 hàm** | **2 hàm** | **2 hàm** | `send-study-reminders` (v11, `CRON_SECRET`, đếm thẻ đến hạn + Push nhắc từ gia sư) · `delete-account` (v1, xóa sạch tài khoản) |
| **Kiểm thử tự động (Automated)** | **57 Vitest + 3 E2E (× 2)** | **663 Vitest (`41` tệp) + 20 E2E + Tutor E2E** | **680 Vitest (`43` tệp) + 20 E2E + Tutor E2E** | `33` tệp unit + `10` tệp PGlite DB (hết expected fail sau khi sửa `conjugator.ts`); `10` kịch bản E2E × 2 thiết bị + `1` luồng gia sư 2 trình duyệt + Lighthouse CI |

### 2.2 Bối cảnh Hệ thống & Phụ thuộc Ngoài
- **Static Frontend Hosting:** Triển khai hoàn toàn tĩnh trên **GitHub Pages** (`HashRouter`), không có máy chủ Node/Java riêng nên toàn bộ kiểm soát quyền phải đặt ở tầng **PostgreSQL RLS & RPC `SECURITY DEFINER`**.
- **Backend-as-a-Service (BaaS):** **Supabase** (Free Tier) cung cấp PostgreSQL 15+, GoTrue Auth (Email/Password + Google OAuth), PostgREST API, RPC Functions và Deno Edge Functions.
- **Thư viện lõi:** `hanzi-writer` (3.7.3), `lucide-react` (1.45.0), `@fontsource/noto-sans-jp` (5.3.0), `@reduxjs/toolkit` (2.12.0), `@supabase/supabase-js` (2.119.0), `web-push`. Không dùng thư viện nặng để xuất Excel (`xlsxWriter.ts` tự sinh ZIP + CRC32 + SpreadsheetML).
- **Trình duyệt & Web APIs:** Web Speech API (`speechSynthesis`), `Intl.Segmenter('ja')`, `localStorage` / `sessionStorage`, Service Worker API, Push API, Notification API, `window.print()`.

### 2.3 Giả định & Ràng buộc (Assumptions & Constraints)
1. **Chi phí vận hành `$0/tháng`:** Toàn bộ hạ tầng chạy trong hạn mức miễn phí của GitHub Pages, GitHub Actions và Supabase Free Tier (500MB DB, 50K MAU, 500K Edge invocations/tháng) kèm workflow `supabase-keepalive.yml`.
2. **An toàn khóa bí mật phía Client:** Bundle frontend chỉ chứa khóa công khai (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`). Tuyệt đối không đưa `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY` hay `CRON_SECRET` vào client.
3. **Google OAuth trên HashRouter & In-App WebView:** Callback `#access_token=...` xung đột với `HashRouter` nên phải trích xuất token trước khi router khởi chạy; Google chặn OAuth trong WebView của Zalo/Messenger/TikTok nên app phải phát hiện và hướng dẫn mở trình duyệt ngoài.
4. **Web Push trên iOS:** Chỉ hoạt động từ iOS 16.4+ khi cài PWA vào Màn hình chính (*Add to Home Screen*); iOS ngắt kết nối ngay khi vuốt đóng app nên Edge Function bắt buộc dùng `EdgeRuntime.waitUntil()`.
5. **Chế độ không có cấu hình Supabase:** Ứng dụng vẫn mở và học bình thường ở chế độ Dùng thử (Demo Mode) và fallback dữ liệu tĩnh (`curriculumStore`), không gây crash runtime.

---

## 3. Kiến trúc Hệ thống & Ngăn xếp Công nghệ (System Architecture)

### 3.1 Sơ đồ Kiến trúc Tổng thể (`v1.0` + Mở rộng `v2.0` SRS/FSRS)

```mermaid
flowchart TB
    subgraph Client["Client SPA + PWA (GitHub Pages — React 19 + TS 6 + Vite 8)"]
        UI["Presentation Layer\n28 trang tải lười · 78 components · DESIGN.md Semantic Tokens"]
        State["State Layer\nRedux Toolkit (6 slices) + AuthContext (Demo/User/Admin)"]
        Engines["Domain Engines\nGrammarEngine · QuizGenerator · StageBriefingBuilder\nJapaneseLookup · HanziWriter · XlsxWriter · RoadmapCodec\n[v1.1] srsEngine.ts (bọc ts-fsrs)"]
        Sync["Local Isolation & Sync Layer\nsessionScope · deviceSyncService · deviceSyncMerge\ncurriculumStore · [v2.0] srsSyncService"]
        SW["Service Worker (sw.js)\nPWA Standalone + VAPID Web Push + Click Routing"]
    end

    subgraph Cloud["Supabase Cloud (PostgreSQL 15+ · Free Tier)"]
        Auth["Supabase Auth (GoTrue)\nEmail PBKDF2-SHA256 + Google OAuth"]
        DB["PostgreSQL (16 bảng v1.0 → 20 bảng v2.0)\n100% RLS · Triggers RBAC & Review Verify\n+ shared_roadmaps / shared_roadmap_members / tutor_nudges\n+ [v1.2] srs_review_logs / srs_cards / client_errors"]
        RPC["Security Definer RPCs (14 → ~19 hàm)\npublish/get_shared_roadmap · save_roadmap_report\nset_roadmap_member_note · [v1.2] submit_srs_reviews (theo lô)"]
        Edge["Deno Edge Function\nsend-study-reminders\n(Self-test waitUntil + Cron + [v1.2] đếm thẻ đến hạn)"]
    end

    Cron["External Cron + GitHub Keep-Alive\n(x-cron-secret)"] -->|POST định kỳ| Edge
    UI --> State --> Engines
    State --> Sync
    Sync <-->|HTTPS / PostgREST + JWT| DB
    State <-->|OAuth / Auth API| Auth
    UI -->|RPC Calls| RPC --> DB
    UI -->|Heartbeat & Self-test| Edge
    Edge -->|VAPID Web Push| SW -->|System Notification| UI
```

### 3.2 Ngăn xếp Công nghệ (Technology Stack)

| Tầng | Công nghệ | Phiên bản | Vai trò kỹ thuật |
| :--- | :--- | :--- | :--- |
| **UI Framework** | React + React DOM | `19.2.8` | Giao diện SPA, lazy-loading toàn bộ trang |
| **Ngôn ngữ** | TypeScript | `~6.0.2` | Strict type checking toàn dự án & test (`tsc -b`) |
| **Build & Bundler** | Vite + `@vitejs/plugin-react` | `8.3.0` | Code splitting (`data-vocab`, `data-grammar`, `data-jlpt`), lọc giữ `.woff2` |
| **Styling** | Tailwind CSS v4 + `@tailwindcss/vite` | `4.3.3` | Semantic tokens (`--color-*`), tắt bảng màu thô, Light/Dark không dùng `dark:` |
| **Routing** | React Router DOM (`HashRouter`) | `7.18.3` | Điều hướng `#/` tương thích GitHub Pages; 28 trang tải lười |
| **State Management** | Redux Toolkit + React Redux | `2.12.0` / `9.3.0` | 6 slices: `auth`, `grammar`, `practice`, `grammarProgress`, `mistake`, `kanji` |
| **Backend / BaaS** | `@supabase/supabase-js` | `2.119.0` | Auth, PostgreSQL CRUD, RLS, RPC, Edge Functions |
| **Chuyên biệt** | `hanzi-writer` · `lucide-react` · `@fontsource/noto-sans-jp` | `3.7.3` / `1.45.0` / `5.3.0` | Tập viết nét Kanji, icon đồng bộ, font đa ngôn ngữ Nhật–Việt–Latin |
| **Kiểm thử tự động** | Vitest · `@electric-sql/pglite` · Playwright | `5.1.2` / `0.6.3` / `1.65.2` | Unit test, DB RLS/RPC test trên PostgreSQL bộ nhớ, E2E Desktop & Mobile |
| **Linting & CI/CD** | Oxlint + GitHub Actions | `1.81.0` | `ci.yml`: lint, `tsc -b`, Vitest, Playwright · `deploy.yml`: lint, Vitest, build |
| **Lặp lại ngắt quãng** | `ts-fsrs` (MIT) | thêm ở `v1.1` | Tính lịch ôn FSRS, bọc sau `srsEngine.ts` |

---

## 4. Phân hệ Tác nhân & Phân quyền (Actors & RBAC)

Hệ thống phân định **5 vai trò nghiệp vụ** (trong đó `Tutor` là năng lực mở rộng tự nhiên của mọi tài khoản `USER` đã đăng nhập khi tạo và chia sẻ lộ trình, còn 3 cấp RBAC trong `public.profiles.role` là `USER`, `ADMIN`, `SUPER_ADMIN`):

| Vai trò | Định danh hệ thống | Quyền hạn cốt lõi & Giới hạn bảo mật |
| :--- | :--- | :--- |
| **Guest / Demo Mode** | Chưa đăng nhập / Bấm *"Dùng thử"* | **Guest chưa bấm Dùng thử:** Xem Trang chủ (`/`), thống kê cộng đồng, đánh giá, Chính sách/Điều khoản; bị `ProtectedRoute` chuyển tới `/login` khi vào trang học.<br>**Demo Mode (`v1.0.0`):** Truy cập ngay các màn hình học tập, luyện đề, Mini-games, `/review` (`v1.1`) mà không cần đăng ký; từ `v1.1` học thử được 1 phiên ngay từ Trang chủ và giữ tiến độ khi tạo tài khoản (FR-61, FR-62); dữ liệu chỉ sống trong tab trình duyệt, không đồng bộ server, không dùng chia sẻ mã ngắn cloud. |
| **USER (Học viên)** | `profiles.role = 'USER'` | Toàn bộ tính năng học tập + Lộ trình cá nhân + Đồng bộ đa thiết bị + Web Push & `.ics` + Custom Studio + Hàng đợi ôn tập **SRS (`v1.1`)** + Nhập mã chia sẻ của gia sư, bật/tắt đồng ý gửi tiến độ và đọc nhận xét từ gia sư + Gửi **1 đánh giá bất biến** và bình chọn hữu ích. Chỉ đọc/ghi dòng dữ liệu của chính mình (`auth.uid() = user_id`). |
| **Tutor (Gia sư / Giáo viên)** | `USER` sở hữu mã trong `shared_roadmaps` | Toàn bộ quyền `USER` + Đóng gói lộ trình & bài Custom Studio thành **mã ngắn 8 ký tự** (tối đa 50 mã, 1MB/mã) + Cập nhật nội dung giữ nguyên mã + Xem bảng báo cáo tiến độ, điểm Mini-game, câu sai của **các học viên đã đồng ý** (tối đa 200 học viên/mã) + Xuất bảng điểm `.xlsx` + Viết nhận xét tối đa 500 ký tự cho từng học viên + Xóa học viên hoặc thu hồi mã. |
| **ADMIN (Quản trị học liệu)** | `profiles.role = 'ADMIN'` | Toàn bộ quyền `USER` + Truy cập `/admin` + CRUD 5 bảng học liệu (`units`, `vocabularies`, `kanjis`, `grammar_rules`, `jlpt_questions`) + Import/Export JSON/CSV + Migration hai chiều & Auto-Test CRUD + Xem thống kê tài khoản & `audit_logs` + Kiểm duyệt `app_reviews`. **Không** được sửa `role` người dùng khác và **không** được đọc bảng `shared_roadmap_members` (bảo vệ riêng tư học viên–gia sư). |
| **SUPER_ADMIN (Quản trị tối cao)** | `profiles.role = 'SUPER_ADMIN'` | Toàn bộ quyền `ADMIN` + Bổ nhiệm/hạ cấp vai trò (`USER` ↔ `ADMIN` ↔ `SUPER_ADMIN`). Trigger `protect_profiles_rbac` **cấm tự hạ cấp hoặc xóa `SUPER_ADMIN` cuối cùng** của hệ thống. |

```mermaid
flowchart LR
    G["Guest / Demo Mode\n(Cô lập theo Tab)"]
    U["USER (Học viên)\n(RLS chính chủ)"]
    T["Tutor (Gia sư)\n(Chủ mã shared_roadmaps)"]
    A["ADMIN\n(Quản trị học liệu CMS)"]
    S["SUPER_ADMIN\n(Quản trị tối cao)"]

    G -->|Đăng ký / Google OAuth| U
    U -->|Chia sẻ lộ trình| T
    U -->|SUPER_ADMIN bổ nhiệm| A
    A -->|SUPER_ADMIN nâng cấp| S

    G -.-> P1["Học thử ngay trong tab\n(Không ghi CSDL Cloud)"]
    U -.-> P2["Lộ trình, SRS (v1.1),\nCloud Sync, Push, Opt-in Gia sư"]
    T -.-> P3["Mã 8 ký tự, Xem học viên đồng ý,\nXuất .xlsx, Nhận xét 500 ký tự"]
    A -.-> P4["CMS 5 bảng, Migration, Audit\n(KHÔNG xem tiến độ học viên gia sư)"]
    S -.-> P5["Phân quyền RBAC\n(Bảo vệ Last SUPER_ADMIN)"]
```

---

## 5. Đặc tả Yêu cầu Chức năng — FR-01 đến FR-82 (Functional Requirements)

Toàn bộ yêu cầu chức năng gồm **17 phân hệ** (mục 5.1 – 5.17) với **82 mã yêu cầu (`FR-01` – `FR-82`)**:
- **57 yêu cầu `[v1.0 — Hoàn thành]`** (`FR-01` – `FR-58`, trừ `FR-38` đã gỡ): đã triển khai trong phiên bản `1.0.0`. Một số mã (`FR-53` – `FR-58`) nằm trong phân hệ liên quan nên không theo thứ tự số.
- **23 yêu cầu kế hoạch** (`FR-59` – `FR-81`): chia theo Đợt 0, `v1.1`, `v1.2`, `v2.0` và giai đoạn nợ kỹ thuật (mục 9.3). Mỗi yêu cầu có tiêu chí nghiệm thu.

### 5.1 Phân hệ Xác thực, Tài khoản & Dùng thử (`AUTH` — `v1.0`)
- **FR-01 `[v1.0]` — Đăng ký tài khoản Email:** Đăng ký với email, tên hiển thị (≤ 80 ký tự) và mật khẩu. Mật khẩu băm phía client bằng **PBKDF2-SHA256** (`10.000` vòng + domain pepper `nihonmaster_auth_v1`) trước khi gửi lên Supabase Auth; trigger `on_auth_user_created` tự tạo `profiles` với `role = 'USER'`.
- **FR-02 `[v1.0]` — Đăng nhập Email & Chống Brute-force:** Xác thực mật khẩu băm PBKDF2-SHA256, tự nâng cấp minh bạch cho tài khoản legacy. Khóa tạm **30 giây** sau **5 lần nhập sai** liên tiếp.
- **FR-03 `[v1.0]` — Đăng nhập Google OAuth trên HashRouter & Chặn WebView:** Đăng nhập Google (`prompt: 'select_account'`), tách `#access_token` trước khi `HashRouter` định tuyến để quay đúng trang đang mở; phát hiện In-App Browser (Zalo, Messenger, TikTok) và hướng dẫn mở trình duyệt ngoài; tự đưa `ADMIN`/`SUPER_ADMIN` tới `/admin`.
- **FR-04 `[v1.0]` — Chọn cấp độ JLPT & Giáo trình mục tiêu:** Học viên chọn cấp độ (`N5`–`N1`) và giáo trình ưu tiên; đồng bộ lên `profiles.study_level` và `user_metadata`.
- **FR-05 `[v1.0]` — Đăng xuất & Cô lập phiên học (`sessionScope`):** Xóa sạch toàn bộ cache cục bộ và trạng thái bộ nhớ (`Redux`, `cloudProgressWriter`, `lastPractice`, `miniGameProfile`, `jlptProgress`, `srsCache` v2.0) khi đăng xuất hoặc đổi tài khoản.
- **FR-06 `[v1.0]` — Lịch sử học tập & Trang Hồ sơ (`/profile`, `/history`):** Hiển thị lịch sử `quiz_attempts`, điểm số, thời lượng, danh sách lỗi sai theo lần thi và nút luyện lại trực tiếp câu sai.
- **FR-53 `[v1.0]` — Chế độ Dùng thử không cần tài khoản (Demo Mode):** Cho phép người mới bấm *"Dùng thử, không cần tài khoản"* tại `/login` để vào học ngay không tạo dữ liệu trên server; toàn bộ tiến độ chỉ lưu trong phạm vi tab trình duyệt hiện tại và hiển thị thông báo mời đăng nhập khi muốn đồng bộ hoặc dùng tính năng gia sư cloud.

### 5.2 Phân hệ Trang chủ & Thống kê Học tập (`HOME` — `v1.0`)
- **FR-07 `[v1.0]` — Bảng điều khiển Tiến độ (`HomePage`):** Hiển thị thời gian học hôm nay, chuỗi Streak, mục tiêu Stage hôm nay, tiến độ Kanji, Ngữ pháp, Câu sai cần ôn, số liệu cộng đồng ẩn danh (`get_public_community_stats`) và lối tắt tiếp tục bài gần nhất.
- **FR-08 `[v1.0]` — Điều hướng Học liệu & Luyện đề:** Bố cục theo `DESIGN.md` gồm 2 cụm chính: **Bắt đầu học** (Từ vựng, Ngữ pháp, Kanji, Quiz, Flashcard, Xuất PDF, Mini-games, Custom Studio) và **Luyện đề JLPT (9 modules)** + Lịch nhắc học + Đánh giá cộng đồng.

### 5.3 Phân hệ Lộ trình học Thông minh (`ROADMAP` — `v1.0`)
- **FR-09 `[v1.0]` — Bản đồ chặng học chuẩn (`/roadmap`, `/roadmap/stages`):** Tự sinh bản đồ Stage theo cấp độ & giáo trình; tự co giãn số từ vựng, Kanji, ngữ pháp, câu quiz và thời lượng theo nhịp học (`10–30 phút/ngày`); dự báo ngày hoàn thành (`calculateRoadmapForecast`).
- **FR-10 `[v1.0]` — Phiên học tập trung Mokumoku (`/roadmap/stage/:stageId/:mode`):** Hỗ trợ 6 chế độ (`briefing`, `vocab`, `kanji`, `reading`, `listening`, `mastery`), luôn đọc `roadmapState` mới nhất.
- **FR-11 `[v1.0]` — Mở khóa chặng & Bỏ qua có kiểm soát:** Qua màn mở màn tiếp theo, hỗ trợ skip gate có kiểm soát và đồng bộ trạng thái qua `deviceSyncService`.
- **FR-12 `[v1.0]` — Tạo lộ trình cá nhân (Wizard, Template & Community Gallery):** `CreateRoadmapWizardModal`, nhân bản từ giáo trình chuẩn, chọn mẫu nhanh (`ROADMAP_QUICK_TEMPLATES`) hoặc từ thư viện cộng đồng.
- **FR-13 `[v1.0]` — Nhập/Xuất Lộ trình JSON AI & Mã dài (`NIHON-...`):** Sinh/nhập lộ trình từ JSON AI (`AiRoadmapJsonModal`), mã hóa/giải mã mã dài đóng gói kèm bài Custom Studio (`roadmapShareCodec.ts`).

### 5.4 Phân hệ Gia sư, Chia sẻ Lộ trình & Theo dõi Học viên (`TUTOR` — `v1.0`)
- **FR-54 `[v1.0]` — Chia sẻ Lộ trình bằng Mã ngắn 8 ký tự & Link:** Gọi RPC `publish_shared_roadmap` sinh mã 8 ký tự ngẫu nhiên (32 ký tự loại bỏ `0, O, 1, I`; ~1,1 nghìn tỷ tổ hợp), giới hạn `≤ 1MB`/lộ trình, tối đa `50` mã/gia sư; tự bỏ qua cập nhật nếu nội dung không đổi so với bản đã phát hành; hỗ trợ dán link mở thẳng hộp nhập mã trên tab đang mở.
- **FR-55 `[v1.0]` — Cập nhật Lộ trình một chạm & Xác thực Mã không tin cậy:** Học viên bấm *"Cập nhật"* để tải bản mới từ mã ngắn hoặc nhập lại mã dài cùng `source_id`; tiến độ chặng đã hoàn thành và cài đặt riêng (giờ nhắc học) được giữ nguyên; từ chối ghi đè bởi bản cũ hơn; xác thực nghiêm ngặt kích thước và chỉ chấp nhận đường dẫn nội bộ trong app.
- **FR-56 `[v1.0]` — Theo dõi Tiến độ Học viên theo Cơ chế Đồng ý (Opt-in Consent):** Học viên chỉ gửi báo cáo khi chủ động bấm đồng ý (`save_roadmap_report(..., p_join = true)`); báo cáo gồm màn đã qua, điểm Quiz, điểm Mini-game và câu hay sai (giới hạn `≤ 64KB`, tối đa `200` học viên/mã, `50` lộ trình/học viên, chặn gia sư tự tham gia mã của mình). Học viên có thể ngừng gửi và gia sư có thể xóa học viên bất cứ lúc nào.
- **FR-57 `[v1.0]` — Xuất Bảng điểm Học viên `.xlsx` không cần thư viện:** Sử dụng `xlsxWriter.ts` (ZIP không nén + CRC32 + SpreadsheetML) tạo tệp `.xlsx` mở chuẩn trên Excel Windows tiếng Việt; mọi ô chỉ ghi giá trị văn bản hoặc số thuần, vô hiệu hóa hoàn toàn nguy cơ Excel Formula Injection.
- **FR-58 `[v1.0]` — Nhận xét của Gia sư cho từng Học viên:** Gia sư gửi hoặc chỉnh sửa nhận xét tối đa `500` ký tự cho từng học viên qua RPC `set_roadmap_member_note`; học viên thấy ngay nhận xét kèm thời điểm cập nhật trong trang lộ trình của mình.

### 5.5 Phân hệ Từ vựng, Quiz & Flashcard (`VOCAB` — `v1.0`)
- **FR-14 `[v1.0]` — Duyệt Từ vựng 4 tầng (`/vocabulary`):** Cấp độ JLPT → Giáo trình → Học phần (`Unit`) → Danh sách từ (Kanji, Hiragana, Hán Việt, nghĩa, từ loại, ví dụ, TTS).
- **FR-15 `[v1.0]` — Đánh dấu sao & Kho từ chưa thuộc (`/vocabulary/unmastered`):** Gắn sao từ cần chú ý, tự động tổng hợp từ trả lời sai để ôn tập tập trung.
- **FR-16 `[v1.0]` — Luyện Quiz Từ vựng tùy chỉnh (`/vocabulary/quiz`):** Chọn cấp độ, giáo trình, nhiều bài cùng lúc, số câu (`?count=`), chiều hỏi, xáo trộn đáp án và giải thích tức thì.
- **FR-17 `[v1.0]` — Học Flashcard tương tác (`/flashcard`):** Lật thẻ 2 mặt, phát âm TTS tự động/thủ công, đánh dấu *Đã nhớ / Cần ôn* và phím tắt bàn phím.

### 5.6 Phân hệ Chữ Hán — Kanji (`KANJI` — `v1.0`)
- **FR-18 `[v1.0]` — Thư viện 513+ chữ Kanji (`/kanji`, `/kanji/:kanjiId`):** Tra cứu theo cấp độ N5–N1, âm Hán Việt, Onyomi, Kunyomi, số nét, từ ghép ví dụ và bookmark.
- **FR-19 `[v1.0]` — Luyện viết nét Kanji tương tác (`/kanji/:kanjiId/practice`):** Tích hợp `hanzi-writer` với 3 chế độ **Xem nét (`show`)**, **Tập tô (`trace`)** và **Kiểm tra (`test`)**, chuẩn hóa màu tương thích Light/Dark theme (`normalizeColorForHanzi`).

### 5.7 Phân hệ Ngữ pháp & Động cơ Sinh bài tập (`GRAMMAR` — `v1.0`)
- **FR-20 `[v1.0]` — Giáo trình & Bài học Ngữ pháp (`/grammar`):** Duyệt theo sách và chương, xem cấu trúc, ý nghĩa, sắc thái, lưu ý và câu ví dụ song ngữ.
- **FR-21 `[v1.0]` — Động cơ Sinh bài tập Ngữ pháp (`GrammarEngine`):** Sinh câu hỏi động dạng Trắc nghiệm, Sắp xếp từ, Điền chỗ trống, Bài sao (`★`) nhờ bộ chia động từ (`conjugator.ts`), tách từ (`tokenizer.ts`) và bộ chấm linh hoạt (`answerValidator.ts`). `conjugator.ts` chia đúng `行く`/`来る` viết Kanji và động từ ghép (`持って来る`) từ `v2.1.0`; tệp `grammarConfig.ts` cũ không còn dùng nên đã gỡ.
- **FR-22 `[v1.0]` — Ôn tập lỗi sai Ngữ pháp (`/grammar/mistakes`):** Ghi nhận tự động mọi câu sai vào `mistakeSlice` (Redux + Cloud), phân nhóm theo bài và xóa khỏi danh sách khi trả lời đúng.

### 5.8 Phân hệ Luyện đề JLPT 9 Modules (`JLPT` — `v1.0`)
- **FR-23 `[v1.0]` — Luyện Chữ Hán, Từ vựng, Ngữ pháp (`/jlpt/kanji|vocab|grammar`):** Lọc cấp độ (`ALL/N5/N4/N3/N2`), chủ đề tình huống, số câu; chấm tức thì và đẩy câu sai vào kho ôn.
- **FR-24 `[v1.0]` — Luyện Hái sao — Mondai ★ (`/jlpt/star`):** 4 ô trống tương tác (`___ ___ _★_ ___`) ghép mảnh tạo câu hoàn chỉnh trước khi chốt vị trí sao.
- **FR-25 `[v1.0]` — Đọc hiểu 3 độ dài (`/jlpt/reading-short|medium|long`):** Bố cục desktop 2 cột (7 cột văn bản + bật/tắt Furigana; 5 cột câu hỏi dính và giải thích).
- **FR-26 `[v1.0]` — Luyện Nghe hiểu Mondai 1–4 (`/jlpt/listening`):** `AudioSpeechPlayer` + `dialogueAudioEngine` mô phỏng hội thoại đa giọng đọc, chỉnh tốc độ, mở khóa Transcript và bản dịch sau khi trả lời.
- **FR-27 `[v1.0]` — Thi thử Toàn bộ (`/jlpt/full-test`):** 20 đề đầy đủ, 24 đề mini, 16 đề dạng NAT-TEST (N5–N2); bấm giờ, điều hướng câu, tự nộp khi hết giờ, chấm thang 180 điểm kèm điểm liệt từng phần và lưu `quiz_attempts`. Đáp án, câu sai và thẻ ôn của câu đọc hiểu dùng khóa `<bài đọc>_<câu>` (`jlptReadingKey.ts`) để không trùng giữa các bài.
- **FR-82 `[v2.1]` — Nội dung JLPT N2 đợt 1 & khung N1:** Nội dung tự biên soạn theo chủ đề JLPT (không chép sách): `200` từ vựng (8 bài), `42` mẫu ngữ pháp (6 bài × 7 mẫu, mỗi mẫu 3 ví dụ), `+38` Kanji N2, `95` câu luyện (`60` trắc nghiệm Kanji/từ vựng/ngữ pháp, `8` câu ★, `7` bài đọc với `15` câu, `12` bài nghe), `2` đề luyện N2 (60 phút) và đề mini/NAT-TEST N2. Chấm N2/N1 theo khung 3 phần × 60 điểm, điểm liệt 19/phần, đậu N2 ≥ 90 và N1 ≥ 100. N1 hiển thị "đang cập nhật", chưa có đề. **Nghiệm thu:** `jlptN2Pack.test.ts` (đáp án phân bố đều, câu ★ ghép lại đúng câu gốc, đủ câu cho đề NAT lớn nhất, mã không trùng); câu N2 hiển thị nhãn N2 và liên kết JLPT của lộ trình N2 mở đúng cấp N2.

### 5.9 Phân hệ Mini-Games Gamification & Custom Studio (`MINIGAME` & `STUDIO` — `v1.0`)
- **FR-28 `[v1.0]` — 6 Mini-games phản xạ (`/games`):** Ninja chém từ (`shooter`), Chém hoa quả (`slash`), Nối cặp (`match`), Lật thẻ trí nhớ (`memory`), Đúng/Sai tốc độ (`truefalse`), Luyện nghe Dojo (`listening`).
- **FR-29 `[v1.0]` — Hệ thống XP, Đai võ đạo & Kỷ lục:** Tính XP, nâng đai, Thử thách hằng ngày (+Bonus XP), đồng bộ điểm cao đa thiết bị, ghi điểm vào báo cáo gửi gia sư và hỗ trợ chơi bằng bộ từ Custom Studio.
- **FR-30 `[v1.0]` — Mini-CMS cá nhân (`/studio`):** Tạo, sửa, xóa 4 loại bài học cá nhân (`vocab`, `grammar`, `kanji`, `quiz`).
- **FR-31 `[v1.0]` — Nhập hàng loạt & Phát bài tức thì:** Dán văn bản hàng loạt (`parseBulkVocabText`), học ngay trong `CustomLessonPlayerModal` (hỗ trợ `?lesson=<id>`), gắn vào lộ trình cá nhân/chia sẻ cho học viên.

### 5.10 Phân hệ Xuất PDF & Công cụ Hỗ trợ (`PDF_TOOLS` — `v1.0`)
- **FR-32 `[v1.0]` — Xuất tài liệu PDF chuẩn A4 (`/pdf`):** 3 không gian (`Từ vựng`, `Ngữ pháp`, `Kanji`), kéo-thả chọn cột (`DraggableColumnList`), mẫu giấy tập viết ô ly Kanji, xuất qua `@media print` / `window.print()`.
- **FR-33 `[v1.0]` — Tra từ Nhật–Việt tại chỗ (`JapaneseLookupPopover`):** Bôi đen/chạm bất kỳ đoạn tiếng Nhật nào → tách từ bằng `Intl.Segmenter('ja')`, hiện Furigana, Hán Việt, nghĩa và nút nghe TTS.
- **FR-34 `[v1.0]` — Chủ đề Sáng/Tối & Bối cảnh Văn hóa Nhật:** Chuyển Light/Dark mượt qua `<ThemeToggle />`, nền SVG tĩnh `<JapaneseLandscapeBg />` độ mờ thấp.

### 5.11 Phân hệ Đồng bộ Đa thiết bị, Nhắc học PWA & Cộng đồng (`SYNC_PWA` & `COMMUNITY` — `v1.0`)
- **FR-35 `[v1.0]` — Đồng bộ tiến độ hai chiều (`progressSyncService`, `deviceSyncService`):** Gộp xung đột xác định (`deviceSyncMerge`) khi đăng nhập, quay lại tab hoặc sau thay đổi (debounce 1,5s + flush khi ẩn app).
- **FR-36 `[v1.0]` — Lịch nhắc học, Streak & Xuất `.ics` (`/settings`):** Cấu hình giờ nhắc định kỳ/một lần, lặp sau `1/5/10/15` phút, ngày thi mục tiêu, chuỗi Streak và xuất lịch `.ics`.
- **FR-37 `[v1.0]` — Web Push nền (VAPID + Edge Function `send-study-reminders`):** Hỗ trợ chế độ `self-test` (trễ tối đa 25s bằng `EdgeRuntime.waitUntil`) và `cron` quét theo múi giờ, dừng nhắc theo heartbeat `last_app_open_at`, tự dọn subscription hết hạn (`404/410`).
- **FR-38 `[Đã gỡ]` — ~~Sao lưu & Khôi phục JSON~~:** Đã gỡ ngày `26/11/2026` (commit `02fe6e0`) khi hợp nhất Lịch nhắc học; tiến độ được đồng bộ qua tài khoản (FR-35). Giữ mã để không đổi số thứ tự.
- **FR-39 `[v1.0]` — Thống kê cộng đồng & Lượt truy cập (`CommunityReviewsSection`):** Hiển thị tổng người dùng, tổng lượt vào web (`record_site_visit` tối đa 1 lần/phiên), tổng lượt luyện bài và điểm đánh giá trung bình (0 PII). Cách đếm và vị trí hiển thị được sửa ở `FR-59`, `FR-60`.
- **FR-40 `[v1.0]` — Đánh giá bất biến & Bình chọn hữu ích:** Mỗi tài khoản gửi tối đa **1 đánh giá** (1–5 sao, 1–500 ký tự), trigger tự gắn `verified_attempts`, không cho tự sửa/xóa; hỗ trợ bình chọn "Hữu ích".

### 5.12 Phân hệ Quản trị Admin CMS & Nền tảng (`ADMIN_CMS` & `CORE` — `v1.0`)
- **FR-41 `[v1.0]` — Bảng điều khiển KPI 6 bảng (`/admin`):** So sánh trực tiếp số bản ghi Cloud vs Local CMS.
- **FR-42 → FR-46 `[v1.0]` — Quản lý CRUD 5 bảng học liệu:** `AdminUnitsManager` (FR-42), `AdminVocabManager` (FR-43), `AdminKanjiManager` (FR-44), `AdminGrammarManager` (FR-45), `AdminJlptManager` (FR-46) kèm tìm kiếm, lọc, phân trang và Import/Export JSON/CSV.
- **FR-47 `[v1.0]` — Đồng bộ Migration hai chiều & Auto-Test CRUD (`AdminMigrationTester`):** Đối chiếu, đẩy seed lên Cloud, đồng bộ ngược và chạy bộ tự kiểm tra CRUD/RLS.
- **FR-48 `[v1.0]` — Quản trị Phân quyền & Nhật ký Kiểm toán:** Xem thống kê tài khoản (`get_admin_account_summary`) và `audit_logs`; riêng `SUPER_ADMIN` bổ nhiệm/hạ cấp vai trò có bảo vệ Last `SUPER_ADMIN`.
- **FR-49 `[v1.0]` — Kiểm duyệt Đánh giá Cộng đồng:** Ghim nổi bật (`is_featured`), ẩn (`is_hidden`) hoặc xóa đánh giá spam.
- **FR-50 `[v1.0]` — Xử lý lỗi & Redirect tương thích:** `ErrorBoundary` toàn cục, trang 404 thân thiện, giữ nguyên query string cho URL cũ (`/vocabulary/writing` → `/games`, `/vocabulary/review` → `/vocabulary/unmastered`).
- **FR-51 `[v1.0]` — Trang Chính sách Bảo mật & Điều khoản (`/privacy`, `/terms`):** Minh bạch dữ liệu lưu trữ và quyền riêng tư.
- **FR-52 `[v1.0]` — Nạp dữ liệu lai (`curriculumStore`):** Zero-latency từ static chunks, âm thầm cập nhật dữ liệu mới từ Supabase Cloud.

### 5.13 Phân hệ Học thử & Số liệu Cộng đồng (`ONBOARD` — `[Đợt 0, v1.1]`)
- **FR-59 `[Đợt 0]` — Đếm số liệu cộng đồng chính xác:** App chỉ giữ 10 lượt thi gần nhất mỗi người (`MAX_HISTORY_ITEMS`) và xóa bản cũ trên server, nên "lượt luyện bài" đang đếm thiếu và có thể giảm. Thêm bộ đếm cộng dồn trong `site_metrics`, tăng bằng trigger khi chèn `quiz_attempts`; thêm số người đã luyện bài và số lượt bắt đầu dùng thử (RPC `record_demo_start()`). `get_public_community_stats()` trả thêm các trường này, vẫn 0 PII.
  - *Nghiệm thu:* test PGlite chèn 15 lượt, xóa 5 → tổng vẫn là 15; chạy migration 2 lần không lỗi; anon chỉ gọi được RPC, không đọc bảng.
- **FR-60 `[Đợt 0]` — Thanh số liệu cộng đồng ở đầu trang:** Đưa 4 số (người học, lượt luyện bài, đánh giá trung bình kèm số lượt, lượt truy cập) lên đầu Trang chủ và trang Đăng nhập, xem được khi chưa đăng nhập. Số lớn làm tròn (`1,2k`); lỗi mạng hoặc chưa cấu hình Supabase thì ẩn thanh.
  - *Nghiệm thu:* E2E không có Supabase → không hiện thanh, không lỗi console; mobile `390px` không tràn ngang.
- **FR-61 `[v1.1]` — Học thử ngay từ Trang chủ:** Nút *"Học thử 5 phút"* cho khách mở một phiên ôn 12 thẻ N5 mẫu, không cần tài khoản.
  - *Nghiệm thu:* từ Trang chủ đến thẻ đầu tiên ≤ 2 lần bấm.
- **FR-62 `[v1.1]` — Giữ tiến độ dùng thử khi tạo tài khoản:** Hiện nút *"Tạo tài khoản"* ở `DemoBanner` gọi `signOut()` nên mất dữ liệu dùng thử. Trước khi đăng xuất, lưu tạm tiến độ demo (từ đã thuộc, thẻ SRS, lịch sử ôn) vào `localStorage`; lần đăng nhập đầu của tài khoản mới hỏi *"Giữ tiến độ dùng thử?"* rồi gộp vào tài khoản. Gộp nhiều lần không tạo bản trùng; bản tạm tự xóa sau khi gộp hoặc sau 7 ngày.
  - *Nghiệm thu:* unit test hàm gộp; E2E học 3 thẻ demo → tạo tài khoản (mock) → vẫn còn 3 thẻ.
- **FR-63 `[v1.1]` — Mời đăng nhập đúng lúc:** Sau phiên học đầu tiên của khách, hiện một thẻ *"Lưu tiến độ và nhận nhắc học"* với 2 nút *Tạo tài khoản* / *Để sau*. Không chặn màn hình; chọn *Để sau* thì 3 ngày không hiện lại.

### 5.14 Phân hệ Ôn tập SRS & Phiên hôm nay (`SRS` — `[v1.1, v1.2]`)
- **FR-64 `[v1.1]` — Lõi lịch ôn (`srsEngine.ts`):** Bọc thư viện `ts-fsrs` (MIT) sau một hợp đồng kiểu riêng (`SrsCardState`, `SrsReviewLog`, đánh giá `1 Quên · 2 Khó · 3 Tốt · 4 Dễ`), `desiredRetention = 0.90`. Trả trạng thái mới, `stability`, `difficulty`, `due` và khoảng thời gian dự kiến hiện trên 4 nút (VD `10p`, `1 ngày`, `4 ngày`).
  - *Nghiệm thu:* 1.000 chuỗi ôn sinh ngẫu nhiên có seed, tắt fuzz, so với `ts-fsrs`: `stability`/`difficulty` lệch < `1e-6`, `scheduled_days` khớp tuyệt đối; dựng lại thẻ từ lịch sử ôn ra đúng trạng thái đang lưu.
- **FR-65 `[v1.1]` — Ngày học theo múi giờ người dùng:** Lưu múi giờ IANA của người dùng (lấy từ trình duyệt, sửa được trong cài đặt) thay cho `Asia/Ho_Chi_Minh` đang viết cứng trong `notificationService.ts` và `pwaReminderService.ts`. Ngày học đổi lúc 4:00 sáng. Một hàm `isDue` dùng chung cho màn hình, SQL và Edge Function.
  - *Nghiệm thu:* test các mốc `03:59`/`04:00`, múi giờ Tokyo, Hà Nội và một múi có giờ mùa hè.
- **FR-66 `[v1.1]` — Kho thẻ & tự nạp thẻ:** Thẻ có khóa `(card_type, item_id)`, `card_type ∈ vocab | kanji | grammar | jlpt`. Nguồn nạp (bài đã học trong lộ trình, từ gắn sao, câu làm sai) là thuộc tính của thẻ, không phải loại thẻ. `reconcileEnrollment()` thêm thẻ còn thiếu, chạy lại nhiều lần không tạo trùng, nạp bù cho người dùng cũ. Giới hạn **thẻ mới/ngày** `10 / 20 / 30` (mặc định `10`) và **trần thẻ ôn/ngày** `50 / 100 / 150` (mặc định `100`); tự dừng nạp thẻ mới khi số thẻ quá hạn vượt trần. Demo Mode chỉ lưu trong bộ nhớ tab.
- **FR-67 `[v1.1]` — Màn hình `/review` và "Phiên hôm nay":** `/review` là hàng đợi ôn duy nhất, thứ tự: thẻ học lại → quá hạn lâu nhất → đến hạn hôm nay → thẻ mới. 3 dạng thẻ: từ vựng (mặt trước Kanji/kana + TTS), Kanji (âm On/Kun, nút mở `hanzi-writer`), ngữ pháp/câu JLPT làm sai. Phím `Space` lật thẻ, `1–4` chấm. Trang chủ có widget số thẻ đến hạn và nút *"Phiên hôm nay"*: ôn thẻ đến hạn → bài mới của lộ trình → tổng kết (số thẻ, phút học, chuỗi).
  - *Nghiệm thu:* E2E hoàn thành phiên 10 thẻ demo chỉ bằng bàn phím; mobile nút chấm cao ≥ `48px`.
- **FR-68 `[v1.2]` — Lưu lịch sử ôn lên cloud & đồng bộ offline:** `srs_review_logs` là dữ liệu gốc: `id` là UUID tạo ở client, chỉ thêm, không sửa. `srs_cards` là bản tóm tắt dựng lại được, khóa `(user_id, card_type, item_id)`. Client giữ hàng đợi offline và gửi theo lô qua RPC `submit_srs_reviews` (≤ 500 bản ghi/lần, ≤ 2.000 bản ghi/ngày); gửi lại không tạo trùng; thiết bị khác tải log mới rồi dựng lại thẻ. Không dùng `deviceSyncService` (cơ chế đó ghi đè cả hàng `jsonb`).
  - *Nghiệm thu:* PGlite: gửi cùng một lô 2 lần → không trùng; RLS chỉ chính chủ; test 2 thiết bị ôn xen kẽ khi offline → cùng kết quả.

### 5.15 Phân hệ Thói quen, Offline & Thông báo (`HABIT` — `[v1.2, v2.0]`)
- **FR-69 `[v1.2]` — Học offline:** Service worker lưu vỏ ứng dụng và các chunk dữ liệu học (hiện `sw.js` chỉ xử lý push, chưa có cache). Mất mạng vẫn mở app và ôn thẻ; có mạng lại thì tự gửi hàng đợi.
  - *Nghiệm thu:* Playwright `setOffline(true)`, tải lại trang vẫn vào được `/review`.
- **FR-70 `[v1.2]` — Thông báo thông minh:** `send-study-reminders` gửi nội dung theo việc cần làm (*"Hôm nay 10 phút: 8 thẻ ôn + 1 bài mới"*), theo múi giờ người dùng; không gửi nếu hôm nay đã học; tối đa 1 thông báo/ngày (thêm 1 nhắc buổi tối nếu người dùng bật). Bấm thông báo mở *Phiên hôm nay*.
  - *Nghiệm thu:* unit test hàm chọn nội dung; gửi thử bằng chế độ `self-test`.
- **FR-71 `[v1.2]` — Chuỗi linh hoạt:** Làm rõ chế độ `custom_weekly` đã có trong cài đặt; chế độ hằng ngày cho 1 ngày nghỉ/tuần không mất chuỗi; ngày nghỉ hiện rõ *"Hôm nay nghỉ"*.
  - *Nghiệm thu:* unit test tính chuỗi qua tuần có ngày nghỉ và ngày bỏ lỡ.
- **FR-72 `[v2.0]` — Lộ trình tính ngược từ ngày thi:** Dùng `targetExamDate` đã có để chia phần học còn lại theo số ngày học còn lại; nếu không kịp với số phút hiện tại thì báo và gợi ý số phút cần mỗi ngày.
- **FR-73 `[v2.0]` — Thời lượng 10–120 phút/ngày:** Thêm lựa chọn `45 / 60 / 90 / 120` phút (hiện có `10–30`). Trên 30 phút thì chia thành nhiều phiên 15–25 phút. Viết test cho bộ sinh lộ trình trước khi sửa.
- **FR-74 `[v2.0]` — Tổng kết tuần:** Chủ nhật hiện thẻ tổng kết (ngày học, phút học, thẻ đã ôn, từ mới, chuỗi) trên Trang chủ, kèm 1 thông báo nếu người dùng bật.

### 5.16 Phân hệ Gia sư mở rộng (`TUTOR_V2` — `[v2.0, chỉ làm khi kiểm chứng G1 đạt]`)
- **FR-75 `[v2.0]` — Bảng "học đều" cho gia sư:** Trong trang theo dõi học viên của mã chia sẻ, mỗi học viên hiện số ngày học trong 7 và 14 ngày, ngày học gần nhất, số phút học và % hoàn thành; lọc *"chưa học ≥ 3 ngày"*. Chỉ dùng báo cáo học viên đã đồng ý gửi (`save_roadmap_report`); Admin vẫn không xem được.
- **FR-76 `[v2.0]` — Nút nhắc học viên:** Gia sư bấm *"Nhắc"* → học viên nhận Web Push (nếu bật) hoặc thấy lời nhắc trong app. Tối đa 1 lần/học viên/ngày; học viên tắt được nhắc từ gia sư.
  - *Nghiệm thu chung FR-75, FR-76:* PGlite: gia sư không đọc được học viên của mã khác; vượt giới hạn nhắc bị từ chối.

### 5.17 Phân hệ Chất lượng, Bảo mật & Nợ kỹ thuật (`QUALITY` — `[Đợt 0 → tuần 27]`)
- **FR-77 `[Đợt 0, v1.2]` — Không bỏ qua lỗi ghi dữ liệu & ghi nhận lỗi:** (a) Đợt 0: mọi lệnh ghi Supabase phải kiểm tra `{ error }` trả về — `supabase-js` không ném lỗi nên khối `try/catch` hiện tại (`cloudProgressWriter.ts`, `quizHistoryService.ts`) bỏ qua lỗi; báo người dùng và thử lại. (b) `v1.2`: lỗi chưa xử lý ở client được gửi vào bảng `client_errors` (không PII, giới hạn tần suất), Admin xem được.
- **FR-78 `[v2.0]` — Xóa tài khoản:** Người dùng tự xóa tài khoản và toàn bộ dữ liệu (tiến độ, lịch sử ôn, nhắc học, mã chia sẻ, báo cáo học viên) qua Edge Function dùng service role, có bước xác nhận. Các bảng dữ liệu cá nhân đã có `ON DELETE CASCADE` theo `auth.users` nên bị xóa theo, kể cả đánh giá công khai (`app_reviews`).
  - *Nghiệm thu:* PGlite kiểm tra không còn dòng nào của người dùng đã xóa.
- **FR-79 `[Đợt 0]` — Bảo vệ chế độ cron của Edge Function:** `send-study-reminders` hiện bỏ qua kiểm tra khi `CRON_SECRET` trống (`if (cronSecret) {...}`). Sửa thành từ chối mọi lời gọi cron khi chưa cấu hình secret; so sánh secret không lộ thời gian.
- **FR-80 `[Nợ KT]` — Tách `StageRoadmapPage.tsx` (2.933 dòng):** Viết test hành vi trước, sau đó tách thành hook và component, mỗi tệp < 450 dòng, không đổi hành vi.
- **FR-81 `[Đợt 0 → Nợ KT]` — Mở rộng kiểm thử tự động:** Đợt 0: test `deviceSyncMerge`, chấm điểm JLPT thang 180, bộ sinh bài ngữ pháp. `v1.1`–`v1.2`: test lịch ôn và PGlite cho bảng SRS. `v2.0`: Lighthouse CI (hiệu năng, trợ năng) và badge trong README. Nợ KT: E2E luồng gia sư với Supabase giả lập. Mục tiêu ≥ 90 test Vitest.

---

## 6. Đặc tả Dữ liệu & Cơ sở dữ liệu — 16 bảng v1.0 → 20 bảng v2.0 (Database Specification)

### 6.1 Sơ đồ Thực thể Liên kết (ERD — 20 Bảng PostgreSQL)

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 auto-provision"
    AUTH_USERS ||--o{ USER_PROGRESS : "1:N owner"
    AUTH_USERS ||--o{ QUIZ_ATTEMPTS : "1:N owner"
    AUTH_USERS ||--o| USER_REMINDERS : "1:1 owner"
    AUTH_USERS ||--o{ USER_PUSH_SUBSCRIPTIONS : "1:N multi-device"
    AUTH_USERS ||--o| APP_REVIEWS : "1:1 immutable"
    AUTH_USERS ||--o{ APP_REVIEW_VOTES : "1:N voter"
    AUTH_USERS ||--o{ AUDIT_LOGS : "1:N actor"
    AUTH_USERS ||--o{ SHARED_ROADMAPS : "1:N tutor owner"
    AUTH_USERS ||--o{ SHARED_ROADMAP_MEMBERS : "1:N learner opt-in"
    AUTH_USERS ||--o{ SRS_CARDS : "1:N [v1.2] owner"
    AUTH_USERS ||--o{ SRS_REVIEW_LOGS : "1:N [v1.2] owner"
    AUTH_USERS ||--o{ CLIENT_ERRORS : "1:N [v1.2] optional"
    SHARED_ROADMAPS ||--o{ SHARED_ROADMAP_MEMBERS : "1:N cascade"
    SHARED_ROADMAP_MEMBERS ||--o{ TUTOR_NUDGES : "1:N [v2.0] cascade"
    APP_REVIEWS ||--o{ APP_REVIEW_VOTES : "1:N cascade"
    UNITS ||--o{ VOCABULARIES : "1:N cascade"

    PROFILES {
        uuid id PK
        text email UK
        text display_name
        text role "SUPER_ADMIN|ADMIN|USER"
        text study_level "N5..N1"
        text auth_provider
        boolean has_client_hash
    }
    SHARED_ROADMAPS {
        text code PK "8-char Base32"
        uuid owner_id FK
        text source_id
        jsonb payload "<=1MB"
        timestamptz updated_at
    }
    SHARED_ROADMAP_MEMBERS {
        text code PK,FK
        uuid user_id PK,FK
        text display_name
        jsonb report "<=64KB"
        text tutor_note "<=500 chars"
        timestamptz tutor_note_at
        boolean allow_tutor_nudges "default true"
        timestamptz updated_at
    }
    TUTOR_NUDGES {
        bigint id PK
        text code FK
        uuid learner_id FK
        uuid tutor_id FK
        date study_day "UK(code,learner_id,study_day)"
        timestamptz created_at
        timestamptz pushed_at
    }
    SRS_REVIEW_LOGS {
        uuid id PK "UUID tạo ở client"
        uuid user_id FK
        text card_type "vocab|kanji|grammar|jlpt"
        text item_id
        smallint rating "1..4"
        int review_duration_ms
        timestamptz reviewed_at
        timestamptz created_at
    }
    SRS_CARDS {
        uuid user_id PK,FK
        text card_type PK
        text item_id PK
        text state "new|learning|review|relearning"
        double stability
        double difficulty
        int reps
        int lapses
        timestamptz due_at
        timestamptz last_review_at
    }
    CLIENT_ERRORS {
        bigint id PK
        uuid user_id FK "có thể rỗng"
        text message
        text route
        text app_version
        timestamptz created_at
    }
    UNITS {
        text id PK
        text level
        int unit_number
        text textbook_id
        text title
        boolean is_published
    }
    VOCABULARIES {
        bigint id PK
        text unit_id FK
        text kanji
        text hiragana
        text meaning
        text level
    }
    KANJIS {
        text id PK
        text character UK
        text han_viet
        int stroke_count
        text jlpt_level
    }
    GRAMMAR_RULES {
        text id PK
        text book_id
        text chapter_id
        text level
        text title
    }
    JLPT_QUESTIONS {
        text id PK
        text module_id
        text level
        text prompt
        int correct_index
    }
    USER_PROGRESS {
        uuid id PK
        uuid user_id FK
        text item_type
        text item_id
        text status
        int wrong_count
        jsonb metadata_json
    }
    QUIZ_ATTEMPTS {
        uuid id PK
        uuid user_id FK
        text quiz_type
        text level
        int score
        int total_questions
    }
    USER_REMINDERS {
        uuid user_id PK
        boolean enabled
        jsonb time_slots
        jsonb completed_dates
        text timezone
    }
    USER_PUSH_SUBSCRIPTIONS {
        uuid id PK
        uuid user_id FK
        text endpoint
        boolean notifications_enabled
        timestamptz last_app_open_at
    }
    APP_REVIEWS {
        uuid id PK
        uuid user_id UK
        smallint rating
        text comment
        int verified_attempts
        int helpful_count
    }
    APP_REVIEW_VOTES {
        uuid review_id PK
        uuid user_id PK
    }
    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        text action
        text entity_type
    }
    SITE_METRICS {
        text metric_key PK
        bigint metric_value
    }
```

### 6.2 Danh mục 20 Bảng PostgreSQL & Chính sách Bảo mật RLS

| STT | Bảng PostgreSQL | Phiên bản | Nhóm | Chính sách RLS (Row-Level Security) & Ràng buộc chính |
| :-: | :--- | :---: | :--- | :--- |
| 1 | `public.profiles` | `v1.0` | Tài khoản & RBAC | `SELECT`: chính chủ / Admin; `UPDATE`: chính chủ (không đổi `role`) / SuperAdmin; `INSERT`: chỉ qua trigger `handle_new_user`. |
| 2 | `public.units` | `v1.0` | Học liệu CMS | `SELECT`: công khai; `INSERT/UPDATE/DELETE`: chỉ `ADMIN` / `SUPER_ADMIN`. |
| 3 | `public.vocabularies` | `v1.0` | Học liệu CMS | `SELECT`: công khai; ghi: chỉ Admin. FK `unit_id` ON DELETE CASCADE. |
| 4 | `public.kanjis` | `v1.0` | Học liệu CMS | `SELECT`: công khai; ghi: chỉ Admin. `character` UNIQUE. |
| 5 | `public.grammar_rules` | `v1.0` | Học liệu CMS | `SELECT`: công khai; ghi: chỉ Admin. `examples` JSONB. |
| 6 | `public.jlpt_questions` | `v1.0` | Học liệu CMS | `SELECT`: công khai; ghi: chỉ Admin. `options` JSONB. |
| 7 | `public.user_progress` | `v1.0` | Tiến độ học viên | `ALL`: chỉ chính chủ (`auth.uid() = user_id`). `UNIQUE(user_id, item_type, item_id)`. |
| 8 | `public.quiz_attempts` | `v1.0` | Lịch sử thi | `SELECT/INSERT/DELETE`: chỉ chính chủ (`auth.uid() = user_id`). |
| 9 | `public.audit_logs` | `v1.0` | Kiểm toán CMS | `SELECT/INSERT`: chỉ Admin (`actor_id = auth.uid()`). Bất biến (cấm sửa/xóa). |
| 10 | `public.user_reminders` | `v1.0` | Nhắc học & Streak | `ALL`: chỉ chính chủ (`auth.uid() = user_id`). |
| 11 | `public.user_push_subscriptions` | `v1.0` | Đa thiết bị Push | `ALL`: chỉ chính chủ. `UNIQUE(user_id, endpoint)`. |
| 12 | `public.app_reviews` | `v1.0` | Cộng đồng | `SELECT`: công khai (`is_hidden = false`); `INSERT`: 1 lần/user (`UNIQUE(user_id)`); sửa/xóa: chỉ Admin. |
| 13 | `public.app_review_votes` | `v1.0` | Cộng đồng | `SELECT`: công khai; `INSERT/DELETE`: chỉ chính chủ. |
| 14 | `public.site_metrics` | `v1.0` | Thống kê web | `SELECT`: công khai; cấm ghi trực tiếp từ client (chỉ tăng qua RPC `record_site_visit()`). |
| 15 | `public.shared_roadmaps` | `v1.0` | Gia sư / Chia sẻ | `SELECT/DELETE`: chính chủ hoặc Admin; cấm `INSERT/UPDATE` trực tiếp (chỉ ghi qua RPC `publish_shared_roadmap`, đọc theo mã qua `get_shared_roadmap`). `UNIQUE(owner_id, source_id)`. |
| 16 | `public.shared_roadmap_members` | `v1.0` → **`v2.0`** | Gia sư / Học viên | `SELECT/DELETE`: **chỉ chính học viên hoặc chủ mã `shared_roadmaps`** (**Admin KHÔNG xem được**); cấm `INSERT/UPDATE` trực tiếp (chỉ qua `save_roadmap_report`, `set_roadmap_member_note` & `set_tutor_nudges`). Cột `allow_tutor_nudges` (mặc định `true`). |
| 17 | `public.srs_review_logs` | **`v1.2`** | **SRS — dữ liệu gốc** | `SELECT/INSERT`: chỉ chính chủ; cấm `UPDATE`/`DELETE` từ client. `id` UUID tạo ở client làm khóa chống trùng. Chỉ ghi qua `submit_srs_reviews`. Index `(user_id, reviewed_at)`. Ước tính ~0,2 KB/bản ghi. |
| 18 | `public.srs_cards` | **`v1.2`** | **SRS — bản tóm tắt** | `SELECT`: chỉ chính chủ; ghi chỉ qua RPC. Khóa chính `(user_id, card_type, item_id)`, dựng lại được từ `srs_review_logs`. Index `(user_id, due_at)`. |
| 19 | `public.client_errors` | **`v1.2`** | **Ghi nhận lỗi** | `INSERT`: chỉ qua RPC `log_client_error` (giới hạn tần suất, cắt độ dài); `SELECT`: chỉ Admin. Không lưu email/tên. |
| 20 | `public.tutor_nudges` | **`v2.0`** | **Gia sư — nhắc học** | `SELECT`: chỉ chính học viên (`learner_id = auth.uid()`) khi vẫn bật `allow_tutor_nudges = true`; cấm `INSERT/UPDATE/DELETE` trực tiếp từ client (chỉ ghi qua `send_tutor_nudge` hoặc `service_role`). `UNIQUE(code, learner_id, study_day)`; `ON DELETE CASCADE` theo `auth.users` và `shared_roadmap_members`. |

### 6.3 Hàm PostgreSQL, Trigger, RPC & Edge Function (14 hiện tại → 23 ở `v2.0`)

| STT | Tên đối tượng | Phiên bản | Loại | Chức năng & Quy tắc bảo mật |
| :-: | :--- | :---: | :--- | :--- |
| 1–3 | `get_my_role()`, `is_admin_or_super()`, `is_super_admin()` | `v1.0` | SQL `SECURITY DEFINER` | Kiểm tra vai trò trong RLS không gây đệ quy bảng `profiles`. |
| 4 | `handle_new_user()` | `v1.0` | Trigger `auth.users` | Tự động tạo/cập nhật `profiles` kèm `auth_provider` và `has_client_hash`. |
| 5 | `protect_profiles_rbac()` | `v1.0` | Trigger `profiles` | Chặn leo thang đặc quyền, cấm xóa/hạ cấp `SUPER_ADMIN` cuối cùng. |
| 6 | `get_admin_account_summary()` | `v1.0` | RPC `SECURITY DEFINER` | Thống kê tài khoản (Total, Google, Email, PBKDF2) chỉ cho Admin/SuperAdmin. |
| 7–8 | `sync_app_review_verified_stats()`, `sync_app_review_helpful_count()` | `v1.0` | Trigger Reviews | Gắn số lượt luyện tập thật (`verified_attempts`) và đồng bộ `helpful_count`. |
| 9–10 | `record_site_visit()`, `get_public_community_stats()` | `v1.0` | RPC `SECURITY DEFINER` | Tăng nguyên tử lượt vào web và trả thống kê ẩn danh công khai (0 PII). |
| 11–12 | `publish_shared_roadmap(p_payload)`, `get_shared_roadmap(p_code)` | `v1.0` | RPC `SECURITY DEFINER` | Tạo/cập nhật mã 8 ký tự (≤ 1MB, ≤ 50 mã/chủ), đọc nội dung theo đúng mã không cho duyệt bảng. |
| 13–14 | `save_roadmap_report(p_code, p_report, p_join)`, `set_roadmap_member_note(p_code, p_user_id, p_note)` | `v1.0` | RPC `SECURITY DEFINER` | Lưu báo cáo học viên (opt-in, ≤ 64KB, ≤ 200 học viên/mã) & ghi nhận xét gia sư (≤ 500 ký tự). |
| 15 | `bump_practice_counters()` | **Đợt 0** | Trigger `quiz_attempts` | Tăng bộ đếm cộng dồn lượt luyện bài trong `site_metrics` (FR-59); không giảm khi xóa lịch sử cũ. |
| 16 | `record_demo_start()` | **Đợt 0** | RPC `SECURITY DEFINER` | Tăng nguyên tử số lượt bắt đầu dùng thử (FR-59). |
| 17 | `submit_srs_reviews(p_logs jsonb)` | **`v1.2`** | RPC `SECURITY DEFINER` | Ghi theo lô (≤ 500 bản ghi, ≤ 2.000/ngày), `ON CONFLICT (id) DO NOTHING`, cập nhật `srs_cards` trong cùng transaction (FR-68). |
| 18 | `get_srs_due_summary()` | **`v1.2`** | RPC `SECURITY DEFINER` | Trả `{ dueToday, overdue, newAvailable }` theo ngày học của người dùng, dùng cho Trang chủ và Edge Function. |
| 19 | `log_client_error(...)` | **`v1.2`** | RPC `SECURITY DEFINER` | Ghi lỗi client vào `client_errors`, có giới hạn tần suất (FR-77). |
| 20 | `get_reminder_activity(p_user, p_tz, p_now)` | **`v1.2`** | SQL `service_role` | Đếm thẻ đến hạn/quá hạn và kiểm tra đã học hôm nay cho Edge Function `send-study-reminders` (FR-70). |
| 21 | `scrub_client_text(p_text, p_max)` | **`v1.2`** | SQL helper | Lọc email/JWT/URL nhạy cảm và cắt độ dài trước khi lưu `client_errors` (FR-77). |
| 22 | `send_tutor_nudge(p_code, p_user_id)` | **`v2.0`** | RPC `SECURITY DEFINER` | Chủ mã nhắc 1 học viên đang gửi tiến độ và bật `allow_tutor_nudges`; tối đa 1 lần/học viên/mã/ngày học theo múi giờ học viên (`search_path = ''`, FR-76). |
| 23 | `set_tutor_nudges(p_code, p_allow)` | **`v2.0`** | RPC `SECURITY DEFINER` | Học viên bật/tắt `allow_tutor_nudges` cho lộ trình đã tham gia (`search_path = ''`, FR-76). |
| Edge | `send-study-reminders` | `v1.0` → **`v2.0`** | Deno Edge Function | Gửi VAPID Web Push (`self-test` với `EdgeRuntime.waitUntil`, `cron` với `x-cron-secret`, v11). Đợt 0: bắt buộc `CRON_SECRET` (FR-79). `v1.2`: nội dung theo thẻ đến hạn và múi giờ (FR-70). `v2.0`: gửi Push nhắc từ gia sư (`tutor_nudges`, tối đa 1 thông báo/học viên, kiểm tra `allow_tutor_nudges`, FR-76). |
| Edge | `delete-account` | **`v2.0`** | Deno Edge Function | Xóa tài khoản và dữ liệu bằng service role sau khi xác thực JWT của chính người dùng (FR-78). |

---

## 7. Yêu cầu Giao diện, Hệ thống Thiết kế & Luồng Tương tác (UI/UX & Flows)

### 7.1 Hợp đồng Thiết kế (`DESIGN.md`)
- **Phong cách:** **Modern Japanese Minimalist — Ocean Blue & White** (*Operate + Read + Subtle Japanese Cultural Ambient*).
- **Hệ thống Token ngữ nghĩa:** 100% thành phần dùng token (`bg-bg` `#F2F9FF` / `#071B2F`, `bg-surface` `#FFFFFF` / `#0D2844`, `text-fg` `#0C2340` / `#F0F9FF`, `bg-primary` `#0284C7` / `#38BDF8`, `bg-success-soft`, `bg-danger-soft`). Vô hiệu hóa hoàn toàn bảng màu Tailwind thô (`--color-*: initial`) và **không dùng `dark:`**.
- **Kiểu chữ:** Duy nhất **Noto Sans JP** (hỗ trợ mượt Kanji, Kana, Tiếng Việt, Latin), gắn `lang="ja"` cho chuỗi tiếng Nhật, dùng `tabular-nums` cho điểm số/đồng hồ/số thẻ SRS.
- **Trợ năng & Chuyển động:** Không truyền đạt Đúng/Sai chỉ bằng màu sắc (luôn kèm `✓` / `✕` và nhãn); nút trắc nghiệm & nút chấm SRS cao tối thiểu `48–56px`; chuyển động ≤ `200ms` chỉ dùng `transform`/`opacity`, tôn trọng `prefers-reduced-motion`, không làm trễ phím tắt bàn phím tốc độ cao (`Space`, `1–4`).

### 7.2 Giao diện Ôn tập & Phiên hôm nay (`v1.1` — `/review`)
- **Bố cục tập trung:** thanh tiến trình mảnh phía trên (`12 / 24 thẻ`), thẻ ở giữa rộng `max-w-2xl`, 4 nút chấm dính đáy màn hình trên mobile:
  - `[1] Quên` (`danger-soft` + thời gian dự kiến, VD `10p`)
  - `[2] Khó` (`warning-soft` + VD `1 ngày`)
  - `[3] Tốt` (`primary-soft` + VD `4 ngày`)
  - `[4] Dễ` (`success-soft` + VD `7 ngày`)
- **Phiên hôm nay:** 1 nút trên Trang chủ; hết thẻ ôn thì chuyển sang bài mới của lộ trình; cuối phiên có tổng kết ngắn (số thẻ, phút học, chuỗi).
- **Đa thiết bị:** desktop hiện gợi ý phím tắt (`Kbd`) ở góc nút; mobile ẩn gợi ý, vùng chạm `≥ 48px`.

### 7.3 Luồng Phiên hôm nay, Đồng bộ & Web Push (`v1.2` Sequence Diagram)

```mermaid
sequenceDiagram
    actor Learner as Học viên (PWA / Desktop)
    participant UI as Phiên hôm nay (/review)
    participant Engine as srsEngine.ts (ts-fsrs)
    participant Queue as Hàng đợi offline (IndexedDB)
    participant SB as Supabase (srs_review_logs → srs_cards)
    participant Edge as Edge Function (send-study-reminders)

    Note over Learner,Edge: Buổi sáng theo múi giờ người học
    Edge->>SB: Cron: người bật nhắc, hôm nay chưa học, đếm thẻ đến hạn
    SB-->>Edge: Học viên A: 8 thẻ ôn + 1 bài mới
    Edge->>Learner: Web Push "Hôm nay 10 phút: 8 thẻ ôn + 1 bài mới"
    Learner->>UI: Chạm thông báo → mở Phiên hôm nay

    Note over Learner,SB: Ôn thẻ (chạy cục bộ, kể cả khi offline)
    Learner->>UI: Lật thẻ, chọn [3] Tốt
    UI->>Engine: schedule(card, rating=3, now)
    Engine-->>UI: Trạng thái mới, hạn ôn +4 ngày
    UI->>Queue: Lưu log (UUID) + cập nhật thẻ cục bộ
    Queue->>SB: RPC submit_srs_reviews(lô ≤ 500 log) khi có mạng
    SB-->>Queue: Đã lưu (log trùng id bị bỏ qua)
    Note over SB: Thiết bị khác tải log mới và dựng lại thẻ
```

---

## 8. Đặc tả Yêu cầu Phi chức năng — NFR-01 đến NFR-17 (Non-Functional Requirements)

| Mã | Nhóm | Phiên bản | Yêu cầu cụ thể | Mục tiêu / Cơ chế kiểm chứng |
| :--- | :--- | :---: | :--- | :--- |
| **NFR-01** | Hiệu năng tải trang | `v1.0` | Tải lười 28 trang; tách chunk `data-vocab`, `data-grammar`, `data-jlpt`; plugin Vite chỉ giữ font `.woff2`. | FCP < 1.5s trên 4G; học viên không tải mã Admin CMS. |
| **NFR-02** | Phản hồi thao tác | `v1.0` | Tra từ, lật Flashcard, chuyển câu Quiz phản hồi tức thì từ dữ liệu nội bộ (`curriculumStore`). | Độ trễ cục bộ < 50ms; hoạt ảnh ≤ 200ms (60fps). |
| **NFR-03** | Bảo mật xác thực | `v1.0` | Băm mật khẩu client PBKDF2-SHA256 (10.000 vòng); khóa 30s sau 5 lần sai; tách OAuth token trước `HashRouter`. | Xác minh trong `AuthContext.tsx` và `supabaseClient.ts`. |
| **NFR-04** | Bảo mật dữ liệu (RLS) | `v1.0` → `v2.0` | 100% bảng PostgreSQL (`16` hiện tại → `19` ở v2.0) bật RLS; bảo vệ `SUPER_ADMIN` cuối cùng bằng trigger; RPC công khai 0 PII. | Kiểm chứng tự động bằng bộ PGlite DB tests trong `client/tests/db/`. |
| **NFR-05** | Bảo mật khóa bí mật | `v1.0` | Tuyệt đối không đưa `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET` vào client bundle. | Kiểm tra tĩnh trong `.env.example`, `deploy.yml` và `dist/`. |
| **NFR-06** | Khả năng PWA & Demo | `v1.0` | Cài đặt PWA (`display: standalone`); chạy được Demo Mode không cần Supabase hay tạo tài khoản. | Đạt tiêu chuẩn Manifest + SW; E2E `demo.spec.ts` xanh. |
| **NFR-07** | Độ tin cậy đồng bộ | `v1.0` → `v1.2` | Tiến độ: gộp xác định (`deviceSyncMerge`: hợp tập từ thuộc, lấy `max` điểm). SRS: lịch sử ôn là dữ liệu gốc, log có UUID, gửi lại không trùng. | `deviceSyncMerge` **chưa có test** — bổ sung ở Đợt 0 (FR-81); test 2 thiết bị offline cho SRS ở `v1.2`. |
| **NFR-08** | Độ tin cậy Web Push | `v1.0` → `v1.2` | Xóa subscription `404/410`; dùng `EdgeRuntime.waitUntil()` cho iOS; dừng nhắc theo `last_app_open_at`. | Tỷ lệ gửi Push thành công > 98% với thiết bị hợp lệ. |
| **NFR-09** | Đa thiết bị & Responsive | `v1.0` → `v2.0` | Hiển thị chuẩn Mobile (`390px`), Tablet (`768px`) và Desktop (`1280px+`); không tràn ngang; tên user dài không đè header. | Kiểm tra Playwright trên cả viewport Desktop & Mobile. |
| **NFR-10** | Trợ năng (A11y) | `v1.0` → `v2.0` | Đầy đủ ARIA (`tablist`, `radiogroup`, `aria-label`), tương phản WCAG AA Light/Dark, không chỉ dùng màu sắc. | Tuân thủ 100% `DESIGN.md` mục 1 & 4. |
| **NFR-11** | Bảo trì & Modularity | `v1.0` → `v2.0` | TypeScript strict (`tsc -b`), `oxlint` 0 cảnh báo lỗi; tách `StageRoadmapPage.tsx` từ ~2.900 dòng xuống các mô-đun < 450 dòng. | `npm run lint` & `npm run build` đạt exit code `0`. |
| **NFR-12** | Tương thích trình duyệt | `v1.0` | Hỗ trợ Chrome, Edge, Safari (iOS 16.4+), Firefox hiện hành; fallback an toàn khi thiếu `Intl.Segmenter` / `speechSynthesis`. | Không crash runtime trên mọi trình duyệt mục tiêu. |
| **NFR-13** | **Độ chuẩn lịch ôn** | **`v1.1`** | Dùng `ts-fsrs` (MIT) sau hợp đồng `srsEngine.ts`; xếp lịch 5.000 thẻ < 20ms trên mobile; kết quả tất định khi tắt fuzz. | 1.000 chuỗi có seed so với `ts-fsrs`: lệch < `1e-6`, `scheduled_days` khớp tuyệt đối. |
| **NFR-14** | **Quyền riêng tư Gia sư & An toàn Đầu vào** | **`v1.0`–`v2.0`** | Admin không đọc được `shared_roadmap_members`; giới hạn payload `≤ 1MB` / báo cáo `≤ 64KB`; lọc URL nội bộ; `.xlsx` chống Formula Injection. | Bộ test PGlite (`sharedRoadmaps.test.ts`, `roadmapMembers.test.ts`) + Unit (`roadmapShare.test.ts`, `xlsx.test.ts`). |
| **NFR-15** | **Kỷ luật Hạ tầng Free Tier** | **`v1.2`** | Chi phí `$0/tháng`; DB < `250MB` (50% trần 500MB); log ôn ~0,2 KB/bản ghi ≈ 2,5–8 MB/người/năm; giới hạn ≤ 2.000 log/người/ngày. | Theo dõi dung lượng trong Supabase Dashboard mỗi bản phát hành. |
| **NFR-16** | **Cổng Chất lượng CI/CD** | **`v1.0`–`v2.0`** | `ci.yml` (push `develop`, PR vào `main`): `oxlint`, `tsc -b`, `vitest run`, `playwright test`. `deploy.yml` (push `main`): `oxlint`, `vitest run`, build rồi deploy — **không chạy E2E**. `v2.0` thêm Lighthouse CI. | Không merge vào `main` khi `ci.yml` chưa xanh. |
| **NFR-17** | **Quyền riêng tư & Xóa dữ liệu** | **`v2.0`** | Người dùng tự xóa tài khoản và toàn bộ dữ liệu (FR-78); gia sư chỉ thấy học viên đã đồng ý; bảng lỗi `client_errors` không lưu PII. | Test PGlite sau khi xóa không còn dòng nào của người dùng. |

---

## 9. Quy trình Phát triển & Kế hoạch 14 Tuần

### 9.1 Vai trò của tôi và việc dùng công cụ AI
Đây là dự án cá nhân. Tôi chịu trách nhiệm toàn bộ: chọn bài toán, viết đặc tả, thiết kế, duyệt và sửa code, thiết kế CSDL/RLS, kiểm thử, deploy và vận hành. Phần lớn code và một phần nội dung học được viết cùng công cụ AI (Claude Code, Gemini); mọi thay đổi đều qua tôi đọc, chạy thử và kiểm tra bằng lint, kiểu và test trước khi merge.

| Khâu | Tôi làm | AI hỗ trợ | Cách kiểm soát |
| :--- | :--- | :--- | :--- |
| **Sản phẩm & Đặc tả** | Chọn người dùng mục tiêu, quyết định phạm vi, viết tiêu chí nghiệm thu. | Phân tích đối thủ, góp ý đặc tả. | Mỗi task gắn mã `F` và tiêu chí trong file Excel. |
| **Thiết kế (UI/UX)** | Viết `DESIGN.md`, duyệt từng màn hình trên mobile/desktop. | Đề xuất bố cục, rà trợ năng. | Chỉ dùng token, không màu Tailwind thô, không `dark:`. |
| **Code & CSDL** | Chia task, duyệt diff, sửa lỗi, tự chạy SQL lên Supabase. | Viết code và migration theo prompt có tiêu chí rõ. | `oxlint`, `tsc -b`, Vitest, PGlite, Playwright. |
| **Kiểm thử & Vận hành** | Test tay trên iOS/Android, theo dõi CI, phát hành. | Viết test, rà bảo mật. | Không merge khi CI chưa xanh; chi phí `$0/tháng`. |

> Kế hoạch ban đầu (tuần 1–13) được ghi lại theo lịch sử git: code từ `15/09` đến `20/09/2026`, tạm dừng đến `17/11/2026`, phát hành `v1.0.0` ngày `10/12/2026`. Giờ thực tế của giai đoạn này không được đo.

### 9.2 Cách chia việc cho 2 công cụ AI
1. **1 task = 1 model = 1 nhánh git.** Chạy song song bằng `git worktree`, tối đa 2 task cùng lúc.
2. **Hợp đồng trước:** kiểu dữ liệu và API (VD `srsEngine.ts`) được viết và duyệt trước khi giao phần giao diện.
3. **Người viết không tự duyệt:** code do model A viết thì model B hoặc tôi duyệt.
4. **Diff nhỏ:** ≤ 400 dòng mỗi lần; model phải chạy `lint`, `tsc -b`, `test` và dán kết quả.
5. **Số liệu lấy từ lệnh**, không lấy từ trí nhớ của model.
6. **SQL do tôi chạy** lên Supabase thật, sau khi test PGlite xanh.

Prompt cho từng task nằm trong tệp `docs/Nihongo_AI_Prompts_v2.md` (lưu cục bộ, không đưa lên git).

### 9.3 Lịch 14 tuần (`14/12/2026 – 21/03/2027`)

| Giai đoạn | Thời gian | Mục tiêu | Task | Giờ |
| :--- | :---: | :--- | :---: | :---: |
| **Đợt 0** (tuần 14–15) | `14/12 – 27/12/2026` | Sửa tài liệu, sửa lỗi ghi dữ liệu và `CRON_SECRET`, test lõi, số liệu cộng đồng; bắt đầu kiểm chứng G1, G2. | `T39`–`T47` | 32 |
| **`v1.1`** (tuần 16–18) | `28/12/2026 – 17/01/2027` | Lõi lịch ôn, `/review`, Phiên hôm nay, học thử và giữ tiến độ dùng thử. Phát hành ~`17/01`. | `T48`–`T58` | 52 |
| **`v1.2`** (tuần 19–20) | `18/01 – 31/01/2027` | Lưu lịch sử ôn lên cloud, offline, thông báo thông minh, chuỗi linh hoạt, ghi nhận lỗi. Phát hành ~`31/01`. | `T59`–`T65` | 36 |
| **Tết** (tuần 21–22) | `01/02 – 14/02/2027` | Không giao task mới; chỉ sửa lỗi; tổng hợp G1, G2 để quyết định FR-75, FR-76. | — | — |
| **`v2.0`** (tuần 23–24) | `15/02 – 28/02/2027` | Lộ trình theo ngày thi, 45–120 phút, tổng kết tuần, gia sư (nếu G1 đạt), xóa tài khoản, Lighthouse CI. Phát hành ~`28/02`. | `T66`–`T73` | 37 |
| **Nợ kỹ thuật** (tuần 25–27) | `01/03 – 21/03/2027` | Tách `StageRoadmapPage.tsx`, E2E luồng gia sư. | `T74`–`T75` | 34 |

> Tổng: **37 task (`T39` – `T75`) · 191 giờ** (~16 giờ/tuần trong 12 tuần làm việc, không tính Tết). Chi tiết từng task, model AI phụ trách và trạng thái theo dõi trong [Nihongo_Project_Management.xlsx](./Nihongo_Project_Management.xlsx) (sheet `Tính năng`, `Task theo tuần`, `Kế hoạch tuần`).

### 9.4 Tiến độ thực hiện (cập nhật 30/12/2026)

Đối chiếu từng yêu cầu với commit trên nhánh `develop` / `main` của https://github.com/Duy18ND/QuizApp_Japan (bấm số commit để xem thay đổi). Mỗi dòng ứng với một mục trong 5.13–5.17.

| Yêu cầu | Nội dung | Task | Trạng thái | Commit |
| :--- | :--- | :---: | :--- | :--- |
| **FR-59** | Đếm số liệu cộng đồng chính xác | T44 | Hoàn thành; SQL đã chạy Supabase thật 15/12, phát hành `v1.2.0` | [`be1a119`](https://github.com/Duy18ND/QuizApp_Japan/commit/be1a1196156511ca9f93232929d2aacd09758f6b) |
| **FR-60** | Thanh số liệu cộng đồng ở đầu trang | T45 | Hoàn thành (`v1.2.0`) | [`f7fd49f`](https://github.com/Duy18ND/QuizApp_Japan/commit/f7fd49f5c8062f00b0d49cc37ded3cc852cb58af) |
| **FR-77** | Báo lỗi khi ghi Supabase thất bại + bảng `client_errors` & tab Admin | T41, T63 | Hoàn thành; SQL & RLS chạy thật 17/12 (`v1.2.0`) | [`6ed6667`](https://github.com/Duy18ND/QuizApp_Japan/commit/6ed66673672ddcacdbe16534f60e8fb0e348b9b0), [`16923ac`](https://github.com/Duy18ND/QuizApp_Japan/commit/16923ac62ad698bfb54b19d7310f95a2e1f781e4), [`1638719`](https://github.com/Duy18ND/QuizApp_Japan/commit/1638719c8f85e0532d991f63b7c9ce5f590bb77c) |
| **FR-79** | `CRON_SECRET` bắt buộc cho lịch nhắc học | T42 | Hoàn thành; đã deploy Edge Function v10, smoke-test `401` | [`c58f875`](https://github.com/Duy18ND/QuizApp_Japan/commit/c58f8752c4c58153fb0c355c6eca88000d22fbe3) |
| **FR-64** | Lõi lịch ôn FSRS (`srsEngine`) | T48, T49 | Hoàn thành (`v1.2.0`) | [`e89e590`](https://github.com/Duy18ND/QuizApp_Japan/commit/e89e590652f6199a968fc26cc1fff414217f4551) |
| **FR-65** | Ngày học đổi lúc 4:00 theo múi giờ người dùng | T50 | Hoàn thành (`v1.2.0`) | [`68e66ce`](https://github.com/Duy18ND/QuizApp_Japan/commit/68e66ce0a75349b936add330edca1c656c8fc1e6) |
| **FR-66** | Kho thẻ cục bộ, tự nạp thẻ, hàng đợi mỗi ngày | T51 | Hoàn thành (`v1.2.0`) | [`49881ac`](https://github.com/Duy18ND/QuizApp_Japan/commit/49881ac60bfee9248ba7834d4ee77afd40e53b8a) |
| **FR-67** | Màn `/review` và "Phiên hôm nay" | T52, T53 | Hoàn thành (`v1.2.0`) | [`d0cd6c4`](https://github.com/Duy18ND/QuizApp_Japan/commit/d0cd6c41129ad935514406266eeb856d8668569a), [`f5cec0b`](https://github.com/Duy18ND/QuizApp_Japan/commit/f5cec0bf27deb23c6b811837505ab2b254b46c67), [`1a58c51`](https://github.com/Duy18ND/QuizApp_Japan/commit/1a58c51124d7f469559fdc26d91372b3ee37724d) |
| **FR-61** | Nút "Học thử 5 phút" vào 12 thẻ N5 mẫu | T54 | Hoàn thành (`v1.2.0`) | [`ba62f6c`](https://github.com/Duy18ND/QuizApp_Japan/commit/ba62f6c1060950351cf03a785f05cf90f9a5b099) |
| **FR-62** | Giữ tiến độ dùng thử khi tạo tài khoản | T55 | Hoàn thành (`v1.2.0`, đã kiểm thử bản preview) | [`ea865d0`](https://github.com/Duy18ND/QuizApp_Japan/commit/ea865d067c66fce70bbe6a7b6ec45a3f8c4384f5) |
| **FR-63** | Thẻ mời đăng nhập ở màn tổng kết + E2E học thử/ôn tập | T56, T57 | Hoàn thành (`v1.2.0`) | [`894662b`](https://github.com/Duy18ND/QuizApp_Japan/commit/894662bee2617dacb8e3b08eb1356d96d27f7037) |
| **FR-68** | Lưu lịch sử ôn lên cloud (`srs_review_logs`, `srs_cards`), đồng bộ đa thiết bị & offline queue | T59, T60 | Hoàn thành; SQL & RLS chạy thật 17/12 (`v1.2.0`) | [`f9be71d`](https://github.com/Duy18ND/QuizApp_Japan/commit/f9be71d23315071a5f8498f19dbda33cb2d708b6), [`0126392`](https://github.com/Duy18ND/QuizApp_Japan/commit/012639281b89aa13508d68df719b6754fc885b34) |
| **FR-69** | Học offline bằng Service Worker (`asset-manifest.json`) + E2E `offline.spec.ts` | T61 | Hoàn thành (`v1.2.0`) | [`768f6f2`](https://github.com/Duy18ND/QuizApp_Japan/commit/768f6f26e6c85d9fb733f9dbf593862d8b095ed9) |
| **FR-70** | Thông báo thông minh theo thẻ đến hạn & múi giờ (`add_smart_reminder_columns.sql`) | T62 | Hoàn thành; SQL + Edge Function v10 đang chạy thật (`v1.2.0`) | [`79b7f5f`](https://github.com/Duy18ND/QuizApp_Japan/commit/79b7f5f67baf0043c396c12495494b9bb23942fb) |
| **FR-71** | Chuỗi học linh hoạt: nghỉ 1 ngày/tuần, `custom_weekly`, sửa lỗi 0:00–4:00 | T64 | Hoàn thành (`v1.2.0`) | [`3062d64`](https://github.com/Duy18ND/QuizApp_Japan/commit/3062d6451685fd2f95c21cbccff0fe7f45004805), [`69f591b`](https://github.com/Duy18ND/QuizApp_Japan/commit/69f591b8f28fbd1a8c31a352427369e528878fe0) |
| **FR-72** | Lộ trình tính ngược từ ngày thi (`examPlanner.ts`), gợi ý phút/ngày + E2E | T66 | Hoàn thành (`main`) | [`8db3342`](https://github.com/Duy18ND/QuizApp_Japan/commit/8db334258081f1e2872d8d8f36ffd9fd0d54752a) |
| **FR-73** | Thời lượng 45–120 phút/ngày chia nhiều phiên ngắn + khóa test 10/20/30p | T67 | Hoàn thành (`main`) | [`f386bde`](https://github.com/Duy18ND/QuizApp_Japan/commit/f386bdec2496d1ae1132186b56a90b29c965475f), [`65eecd3`](https://github.com/Duy18ND/QuizApp_Japan/commit/65eecd38e85b8e910eea0f02766ef0d8b3b4a5c2), [`612326a`](https://github.com/Duy18ND/QuizApp_Japan/commit/612326a4c66015d9d038e66891d0d284bf28fa0f) |
| **FR-74** | Thẻ tổng kết tuần vào Chủ nhật (`WeeklyRecapCard`) | T71 | Hoàn thành (`main`) (nhắc push Chủ nhật để sau) | [`1a8a456`](https://github.com/Duy18ND/QuizApp_Japan/commit/1a8a45679f18dd85a907385a3442639413d55a93) |
| **FR-75, FR-76** | Bảng "học đều" (`TutorRegularityTable`) & nút nhắc học viên (`tutor_nudges`, RLS, RPC, Push) | T68, T69 | Hoàn thành, phát hành `v2.1.0`; SQL & Edge Function v11 đã áp dụng và thử thật 2 tài khoản trên Supabase production | [`57092a5`](https://github.com/Duy18ND/QuizApp_Japan/commit/57092a5), [`8110ae8`](https://github.com/Duy18ND/QuizApp_Japan/commit/8110ae8) |
| **FR-78, NFR-17** | Người dùng tự xóa tài khoản và toàn bộ dữ liệu (`delete-account` Edge Function + PGlite) | T70 | Hoàn thành; đã xóa thử 2 tài khoản phụ trên production, không còn dòng dữ liệu sót | [`3b0fb96`](https://github.com/Duy18ND/QuizApp_Japan/commit/3b0fb9674596261a62b7f90f7111d42fccf229d8), [`7f1aeca`](https://github.com/Duy18ND/QuizApp_Japan/commit/7f1aeca6533316bb08783bd308d98f7c7e3e8dce), [`ddcca55`](https://github.com/Duy18ND/QuizApp_Japan/commit/ddcca55eac8c027cdd3e4f4a54969caa4df96061) |
| **FR-80** | Viết E2E hành vi rồi tách `StageRoadmapPage.tsx` (`2.958` → `448` dòng, cả 19 tệp `< 450` dòng) | T74 | Hoàn thành (`main`) (review chéo `Gemini 4 Carbon High`) | [`9a7953f`](https://github.com/Duy18ND/QuizApp_Japan/commit/9a7953f2a17cb406bcd6e5208de16e8e9905b0d0), [`5c87e56`](https://github.com/Duy18ND/QuizApp_Japan/commit/5c87e56106e6752f98699e79559492943994d38c) |
| **FR-81** | Test lõi (`deviceSyncMerge`, JLPT 180, ngữ pháp), `npm audit`, Lighthouse CI + badge, E2E gia sư 2 trình duyệt | T43, T46, T72, T75 | Hoàn thành (`main`) (`CI #50007261080` xanh 3/3) | [`0dfd26e`](https://github.com/Duy18ND/QuizApp_Japan/commit/0dfd26eacdc8d783e5e5ea3815632d6207e82372), [`8536b74`](https://github.com/Duy18ND/QuizApp_Japan/commit/8536b74d6e8611b60b839df9b3d91c3069ac5da4), [`f6c9b2a`](https://github.com/Duy18ND/QuizApp_Japan/commit/f6c9b2aa3089c5b8e7a4c0c364adc966f29716ae), [`f8d172d`](https://github.com/Duy18ND/QuizApp_Japan/commit/f8d172d4bc6810710628638058ca934436bf5c42), [`5465aee`](https://github.com/Duy18ND/QuizApp_Japan/commit/5465aeea348856a206cf99f7d6592bcaf9dcf78d), [`fc5c396`](https://github.com/Duy18ND/QuizApp_Japan/commit/fc5c396b3f8772028823bd1c331a6f1e4b67e59b) |
| **FR-82** | Nội dung JLPT N2 đợt 1, chấm điểm N2/N1, khung N1 (ngoài kế hoạch 14 tuần) | — | Hoàn thành, phát hành `v2.1.0` | [`cf7a4d5`](https://github.com/Duy18ND/QuizApp_Japan/commit/cf7a4d5) |
| Sửa lỗi & tối ưu `30/12` | `conjugator.ts` (`行く`/`来る`), khóa câu đọc hiểu JLPT, font Noto Sans JP variable, ảnh OG, gỡ mã chết, thẻ "Ôn tập mỗi ngày" | — | Hoàn thành, phát hành `v2.1.0` | [`e92f773`](https://github.com/Duy18ND/QuizApp_Japan/commit/e92f773), [`e05b4df`](https://github.com/Duy18ND/QuizApp_Japan/commit/e05b4df) |

Kiểm thử tại 30/12/2026 (`main` `v2.1.0`): **`680` Vitest passed** (`43` tệp: `33` unit + `10` PGlite DB), **`10` kịch bản E2E × 2 thiết bị (`20` lượt)**, **`1` luồng E2E gia sư 2 trình duyệt** (`playwright.tutor.config.ts`), **Lighthouse CI**, `npm run lint` (`0` lỗi) và `npx tsc -b` sạch; CI `develop` `#52676595737` và Deploy `#52676994611` xanh.

Còn lại ngoài code: kiểm thử thêm PWA/Push trên điện thoại thật HTTPS, hoàn thiện video demo (`T58`) và khảo sát người dùng `T47` (`G1`/`G2`).

---

## 10. Quản trị Rủi ro, Triển khai CI/CD & Tiêu chí Nghiệm thu (Risks, CI/CD & DoD)

### 10.1 Quy trình CI/CD & Kiểm thử Tự động (`.github/workflows/ci.yml` & `deploy.yml`)
1. **Nhánh `develop` & Pull Request vào `main` (`ci.yml`):** Chạy 3 job song song/chuỗi trên Node 22:
   - `check`: `npm run lint` (`oxlint`), `npx tsc -b` (gồm cả test), `npm test` (`vitest run`: Unit + PGlite PostgreSQL).
   - `e2e`: `npm run test:e2e` (Playwright Desktop + Mobile không kết nối CSDL thật) và `npx playwright test -c playwright.tutor.config.ts` (luồng gia sư ↔ học viên 2 trình duyệt với Supabase giả lập).
   - `lighthouse`: `npm run build` rồi đo hiệu năng & trợ năng bằng `@lhci/cli@0.15.1`.
2. **Triển khai chính thức (`deploy.yml` khi push lên `main`):** Chạy `npm run lint` và `npm test` (không chạy E2E — E2E đã chạy ở `ci.yml` trước khi merge) rồi build production với 3 secrets (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`) và đẩy `./client/dist` lên GitHub Pages (có cơ chế retry sau 20 giây nếu gặp lỗi 5xx tạm thời).
3. **Giữ kết nối Supabase (`supabase-keepalive.yml`):** Tự động ping định kỳ tránh Supabase Free Tier tự tạm dừng dự án sau 7 ngày không hoạt động.

### 10.2 Tóm tắt Rủi ro Trọng yếu (chi tiết tại sheet `Rủi ro` trong file Quản lý dự án)

| Mã | Rủi ro chính | Mức độ | Biện pháp giảm thiểu |
| :-: | :--- | :---: | :--- |
| **RSK-01** | Gia sư không thấy cần thêm công cụ (kiểm chứng G1 không đạt) | Cao | Phỏng vấn trước khi làm FR-75, FR-76; nếu không đạt thì dồn giờ sang phần học viên bận (FR-70 – FR-74). |
| **RSK-02** | Lịch ôn lệch hoặc mất dữ liệu khi học trên 2 thiết bị, có lúc offline | Cao | Lịch sử ôn là dữ liệu gốc, log có UUID, gửi lại không trùng; test 2 thiết bị (FR-68). |
| **RSK-03** | Học viên nghỉ nhiều ngày, thẻ quá hạn dồn lại rồi bỏ app | Cao | Trần thẻ ôn/ngày, tự dừng thẻ mới, 1 ngày nghỉ/tuần không mất chuỗi (FR-66, FR-71). |
| **RSK-04** | Mất tiến độ dùng thử khi tạo tài khoản | Trung bình | Lưu tạm trước khi đăng xuất, gộp có hỏi, test E2E (FR-62). |
| **RSK-05** | Lỗi ghi Supabase bị bỏ qua làm mất tiến độ âm thầm | Cao | Kiểm tra `{ error }` ở mọi lệnh ghi ngay Đợt 0; ghi nhận lỗi ở `v1.2` (FR-77). |
| **RSK-06** | Cron gửi nhắc bị gọi trái phép khi thiếu `CRON_SECRET` | Cao | Từ chối khi chưa cấu hình secret (FR-79). |
| **RSK-07** | Hồi quy khi tách `StageRoadmapPage.tsx` (2.933 dòng) | Cao | Viết test hành vi trước, tách từng khối nhỏ, để cuối kế hoạch (FR-80). |
| **RSK-08** | Lộ tiến độ học viên của gia sư | Cao | RLS + RPC `SECURITY DEFINER`, Admin không đọc `shared_roadmap_members`, test PGlite. |
| **RSK-09** | Tết (01–14/02/2027) và việc cá nhân làm trễ lịch | Trung bình | Không giao task trong Tết; mỗi bản phát hành có phần có thể cắt. |
| **RSK-10** | Vượt 500MB Supabase Free Tier khi log ôn tăng | Thấp | ~0,2 KB/log, giới hạn 2.000 log/ngày, theo dõi mỗi bản phát hành. |
| **RSK-11** | Google OAuth bị chặn trong WebView Zalo/Messenger; iOS ngắt Web Push | Trung bình | Hướng dẫn mở trình duyệt ngoài; `EdgeRuntime.waitUntil()`. |
### 10.3 Tiêu chí Nghiệm thu mỗi Bản phát hành (Definition of Done)
**Áp dụng cho mọi bản (`v1.1`, `v1.2`, `v2.0`, `v2.1`):**
- [x] Các FR trong phạm vi bản (`v1.1`–`v2.0` trên `main` `v2.0.0`; `FR-75`, `FR-76`, `FR-82` ở `v2.1.0`) đạt tiêu chí nghiệm thu; không hồi quy `FR-01` – `FR-58`.
- [x] `npm run lint`, `npx tsc -b`, `npm test` (`43` tệp / `680` passed), `npm run test:e2e` (`20/20`) + `playwright.tutor.config.ts` (`1/1`) + Lighthouse CI xanh.
- [x] Migration mới chạy 2 lần liên tiếp trên PGlite không lỗi; đã chạy và kiểm RLS lên Supabase thật (`15/12` & `17/12`, gồm cả `add_tutor_nudges.sql`).
- [x] Tôi tự dùng bản `v2.0` trên điện thoại và máy tính (đã thử 2 tài khoản nhắc học `T69` và xóa 2 tài khoản phụ `T70` trên production).
- [x] Cập nhật `CHANGELOG.md`, README 3 ngôn ngữ, `SRS_Nihongo_App.md`/`.docx` (`v2.5`), file Excel, hướng dẫn sử dụng có ảnh (`docs/huong-dan-su-dung.md`); đã phát hành tag `v2.0.0` và `v2.1.0` trên `main` (còn quay video demo).

**Riêng từng bản:**
- [x] `v1.1`: phiên 12 thẻ demo hoàn thành bằng bàn phím; học thử → tạo tài khoản không mất tiến độ; test 1.000 chuỗi lịch ôn xanh (`v1.2.0` đã phát hành).
- [x] `v1.2`: tắt mạng vẫn ôn được và đồng bộ lại khi có mạng (`offline.spec.ts`); Web Push hiển thị đúng số thẻ qua Edge Function v10 *(còn kiểm thêm trên điện thoại thật HTTPS)*.
- [x] `v2.0`: xóa tài khoản không để lại dữ liệu *(PGlite + deploy `delete-account` + xóa thử 2 tài khoản phụ thật)*; Lighthouse CI chạy trong `ci.yml`; ≥ 90 test Vitest *(đạt `680` passed)*.
- [x] `v2.1`: nội dung N2 đợt 1 qua `jlptN2Pack.test.ts`; câu N2 hiện đúng nhãn N2; đề N2 chấm đậu ≥ 90/180 với điểm liệt 19/phần.
