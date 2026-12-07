# Báo cáo test: tính năng gia sư (đợt 1–4)

Ngày test: 07/12/2026. Người test: Claude, chạy tự động thay cho Gemini.

## Cách test

- **Giao diện:** bản build production chạy trên máy, mở bằng trình duyệt Chromium (Playwright). 3 tài khoản A (gia sư), B (học viên), C (người lạ). Mỗi bước được bấm như người dùng thật.
- **Máy chủ:** máy chủ Supabase giả, mô phỏng đúng các RPC và quyền của file SQL. Không đụng vào Supabase thật.
- **Database và quyền:** chạy 2 file SQL thật trên Postgres tạm (PGlite), 48 ca.
- **Logic:** lọc dữ liệu, gộp báo cáo, cắt báo cáo lớn.

Chưa test trên Supabase thật, vì cần chạy 2 file SQL trước (xem README).

## Tóm tắt

| | Số ca |
|---|---|
| Giao diện (theo kịch bản) | 28 PASS / 0 FAIL |
| Database và quyền | 57 PASS / 0 FAIL |
| Logic | 63 PASS / 0 FAIL |
| Lỗi tìm thấy và đã sửa | 2 |

## Kết quả theo ca

| Mã | Kết quả | Thực tế |
|---|---|---|
| 1.1 | PASS | Trang /roadmap không có chữ PRO, trả phí, nâng cấp |
| 1.2 | PASS | "abc", ký tự lạ, chuỗi 300.000 ký tự đều báo "Mã chưa đúng định dạng", trang không treo |
| 1.3 | PASS | Nhập lại cùng mã: vẫn 1 lộ trình, báo "Lộ trình đã là bản mới nhất" |
| 1.4 | PASS | Sau khi cập nhật, màn 1 vẫn hoàn thành (2 sao), không sinh lộ trình mới |
| 2.1 | PASS | Mã dạng `K7QM-3XP2`, link `#/roadmap?code=K7QM3XP2` |
| 2.2 | PASS | Mở link thấy bản xem trước, nhập được; gõ chữ thường, có khoảng trắng, không gạch ngang đều tìm thấy |
| 2.3 | PASS | Mở lại hộp chia sẻ không sửa gì: mã và phiên bản giữ nguyên, học viên không thấy nút cập nhật |
| 2.4 | PASS | Sửa rồi chia sẻ lại: mã giữ nguyên, học viên thấy "Cập nhật lộ trình", bấm thì đổi tên và số màn |
| 2.5 | PASS | `ZZZZZZZZ` báo "Không tìm thấy mã" |
| 2.6 | PASS | Bấm lần 1 chỉ hỏi lại; xác nhận xong mã không nhập được, học viên vẫn giữ lộ trình. Chia sẻ lại ra mã mới, học viên nhập mã mới vẫn chỉ có 1 lộ trình |
| 3.1 | PASS | Gia sư không có nút gửi; mục Học viên báo "Chưa có học viên." |
| 3.2 | PASS | Chờ 10 giây: không có request gửi tiến độ nào |
| 3.3 | PASS | Bấm Hủy: không gửi gì |
| 3.4 | PASS | Bấm Đồng ý: hiện "Đang gửi tiến độ" |
| 3.5 | PASS | Gia sư thấy tên, điểm 2/3, 1 lượt, câu sai "Cau 2", mục "Câu sai nhiều" |
| 3.6 | PASS | Chỉ gửi màn của lộ trình này; không có email, không có màn của giáo trình chuẩn hay lộ trình khác |
| 3.7 | PASS | Học viên bấm Ngừng gửi: gia sư tải lại không còn thấy |
| 3.8 | PASS | Gia sư xóa học viên (bấm 2 lần); học viên làm thêm quiz vẫn không tự vào lại |
| 3.9 | PASS | Người lạ C tham gia được nhưng không thấy dữ liệu của B. Test trên Postgres: C chỉ đọc được dòng của mình, admin không đọc được tiến độ |
| 3.10 | PASS | Hộp xóa có câu "Mã chia sẻ của lộ trình sẽ ngừng hoạt động."; xóa xong mã và báo cáo đều mất |
| 3.11 | PASS | Trang Quyền riêng tư có mục gửi tiến độ cho gia sư |
| 4.1 | PASS | Chơi Mini-game Đúng/Sai trên bài từ vựng của gia sư: gia sư thấy "Tu vung lop · Mini-game" 2/4, điểm quiz giữ riêng |
| 4.2 | PASS | Tải Excel: file `hoc-vien-<tên lộ trình>-<ngày>.xlsx` có điểm quiz, Mini-game, câu sai. Mở bằng Excel thật trên máy: đúng tiếng Việt, tiếng Nhật; chữ dạng `=...` không chạy thành công thức |
| 4.3 | PASS | Gia sư lưu nhận xét; học viên mở trang Lộ trình thấy "Nhận xét của gia sư" |
| 4.4 | PASS | Database chưa có cột nhận xét: gia sư vẫn xem được học viên (ẩn ô nhận xét), học viên vẫn gửi tiến độ |
| Console | PASS | Không có lỗi JavaScript |

## Lỗi tìm thấy (đã sửa)

### 1. Dán link mã vào tab đang mở trang Lộ trình thì không có gì xảy ra (Vừa)

- **Các bước:** đang mở `#/roadmap`, dán link `.../#/roadmap?code=XXXXXXXX` vào thanh địa chỉ của cùng tab đó.
- **Kỳ vọng:** hiện hộp nhập mã.
- **Thực tế:** trang không tải lại, mã bị xóa khỏi địa chỉ, không có thông báo gì. Lỗi này có từ trước, link `?import=` cũng bị.
- **Đã sửa:** `StageRoadmapPage.tsx` mở hộp nhập mã mỗi khi địa chỉ có mã mới.

### 2. Không tải được file JS thì báo lỗi trong Console (Nhẹ)

- **Khi nào xảy ra:** mất mạng, hoặc web vừa deploy bản mới trong lúc người dùng đang mở tab cũ.
- **Thực tế:** báo "Failed to fetch dynamically imported module" trong Console. Trang vẫn chạy.
- **Đã sửa:** `AppLayout.tsx` bỏ qua lỗi này; lần mở app sau sẽ gửi tiến độ lại.

Ghi chú: ca 3.9 (tài khoản C mở link) có 2 lần quá giờ chờ khi máy chạy nhiều test cùng lúc. Chạy lại 3 lần liên tiếp đều đạt; script đã ghi log để bắt lại nếu còn xảy ra.

## Góp ý giao diện (chưa sửa)

- Hộp xóa lộ trình ghi "4 buổi", nơi khác ghi "4 màn". Nên dùng một từ.
- Học viên vẫn thấy mục "Học viên" trong menu của lộ trình đã nhập, bấm vào thì báo "Lộ trình này chưa có mã chia sẻ." Giữ lại được, vì học viên cũng có thể chia sẻ tiếp lộ trình đó.
- Ô link trong hộp chia sẻ trên điện thoại bị cắt bớt. Không sao, vì đã có nút "Sao chép Link".

Ảnh chụp (390px và 1280px) nằm trong `docs/reports/img/` trên máy, không đưa lên git.

## Việc còn lại

1. Chạy `supabase/migrations_manual/add_shared_roadmaps.sql` rồi `add_roadmap_members.sql` trong Supabase SQL Editor.
2. Thử nhanh trên web thật với 2 tài khoản: chia sẻ, nhập mã, đồng ý gửi, làm quiz, gia sư mở mục Học viên.
