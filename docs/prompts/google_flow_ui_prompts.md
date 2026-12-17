# Bộ Prompt Google Flow — Giao diện "Living Ukiyo-e Glass" (Nihongo 問)

Tài liệu này cung cấp quy trình và bộ prompt chuẩn để tạo **2 bộ ảnh + video lặp mượt (Ngày & Đêm)** trên **Google Flow** (Imagen / Whisk + Veo) sao cho khớp tuyệt đối với bảng màu `DESIGN.md` (Cool Ocean Blue & Sakura), giữ khoảng thở cho chữ đạt tương phản **WCAG AA**, và đạt dung lượng nhẹ theo **SRS NFR-01** (`FCP < 1.5s`).

---

## Quy tắc vàng để cảnh lên web đẹp và không giật

1. **Tỉ lệ khung hình:** `16:9` (Landscape). Đặt núi Phú Sĩ ở **giữa-dưới** (`lower-center`), đẩy cây tùng và chùa 5 tầng về **sát hai mép trái/phải**, giữ **40% vùng trời trên thoáng sạch** để không đè chữ tiêu đề và nút trên cả Desktop `1440px` lẫn Mobile `390px`.
2. **Khớp góc máy Ngày ↔ Đêm:** Tạo **ảnh Ban ngày trước**, sau đó dùng chính ảnh Ban ngày làm **Image Reference / Edit** trong Google Flow để chuyển sang **Ban đêm** → khi người dùng bấm `ThemeToggle`, mặt trời ↔ mặt trăng và ánh sáng ngày ↔ đêm chuyển khớp khung hình như phim!
3. **Tạo video lặp 100% không giật (Seamless Loop):** Trong Google Flow chọn **Frames to Video**, đặt **Start Frame = End Frame = cùng 1 ảnh gốc** (Day cho video Ngày, Night cho video Đêm). Cấm camera zoom/pan — chỉ để các yếu tố tự nhiên chuyển động tuần hoàn (gợn nước hồ, cánh hoa anh đào, đèn lồng, sương mây).
4. **Nén nhẹ trước khi đưa vào app:** Chạy `scripts/optimize-flow-media.ps1` để tự động nén video về `1280×720`, `24fps`, không âm thanh, dung lượng **`≤ 1.5–2.0 MB`** + xuất sẵn ảnh poster `.webp` vào `client/src/assets/flow/`.

---

## Bước 1 — Tạo Ảnh Ban Ngày (`scene-day.webp`)

**Cài đặt Google Flow:** Aspect Ratio `16:9` · Style: Modern Japanese Anime / Makoto Shinkai meets clean Ukiyo-e lineart.

```text
Wide 16:9 scenic Japanese landscape illustration in refined modern anime ukiyo-e style with crisp cel-shaded linework and painterly atmosphere. Centered in the lower-middle distance stands snow-capped Mount Fuji rising calmly behind a tranquil cerulean lake with soft shimmering water reflections. Framing the far left edge is a mossy rocky cliff with sculpted Japanese black pine branches; framing the far right edge is an elegant wooden five-tier pagoda partially surrounded by blooming pastel pink sakura cherry blossom branches. The upper 40 percent of the frame is a wide, clean, calm morning sky transitioning from soft ice-blue (#E6F4FE) near the horizon to clear sky blue (#7DD3FC) above, with minimal wispy clouds and generous empty breathing room for UI text. Cool ocean-blue, porcelain white, and delicate sakura pink palette. No people, no text, no watermark, ultra-clean composition, peaceful study atmosphere, soft morning sunlight.
```

---

## Bước 2 — Tạo Video Động Ban Ngày (`scene-day.mp4`)

**Cài đặt Google Flow:** Chọn **Frames to Video** → tải ảnh Bước 1 vào **cả Start Frame và End Frame** (bắt buộc để lặp mượt không khựng).

```text
Locked-off static tripod camera, zero camera movement, seamless ambient loop of the exact Japanese morning landscape. Gentle translucent ripples shimmer softly across the lake surface, delicate pastel sakura petals drift slowly diagonally across the breeze from the right cherry blossom branches, pine needles sway imperceptibly, and faint morning mist glides slowly near the base of Mount Fuji. Calm, meditative, ultra-smooth subtle motion suitable as a quiet web app background. No sudden flashes, no camera pan, no zoom, no birds flying across the top sky.
```

---

## Bước 3 — Tạo Ảnh Ban Đêm cùng góc máy (`scene-night.webp`)

**Cài đặt Google Flow:** Dùng **Image Edit / Image-to-Image** từ ảnh Bước 1 (giữ nguyên bố cục núi, hồ, vách đá, chùa và cành hoa anh đào) với prompt:

```text
Transform this exact Japanese landscape into a serene moonlit midnight version while keeping the exact same camera angle, Mount Fuji position, lake horizon, left pine cliff, right five-tier pagoda, and sakura branches unchanged. Deep midnight navy-indigo sky (#071B2F to #0C2342) with subtle scattered stars and a soft pale golden crescent moon in the upper-right sky, keeping the upper 40 percent clean and uncluttered. Warm amber paper lanterns softly illuminate each tier of the five-tier pagoda and cast gentle golden-cyan reflections onto the dark sapphire lake. Soft luminous pale-pink sakura blossoms catching cool moonlight, a few tiny warm golden fireflies hovering near the lower pagoda eaves and lakeside. Calm, high-contrast midnight sapphire and soft cyan palette, no people, no text, no watermark.
```

---

## Bước 4 — Tạo Video Động Ban Đêm (`scene-night.mp4`)

**Cài đặt Google Flow:** Chọn **Frames to Video** → tải ảnh Bước 3 vào **cả Start Frame và End Frame**.

```text
Locked-off static tripod camera, zero camera movement, seamless ambient loop of this moonlit Japanese midnight landscape. Warm lantern lights inside the five-tier pagoda breathe with a very gentle, cozy flicker, faint golden reflections ripple calmly across the dark sapphire lake, a handful of tiny amber fireflies drift slowly near the lower sakura branches and water surface, and delicate moonlit sakura petals float lazily in the night breeze. Stars twinkle very softly in the deep navy sky. Ultra-calm, slow meditative motion for a quiet study app background. No camera pan, no zoom, no sudden brightness shifts.
```

---

## Bước 5 *(Tùy chọn)* — Banner Màn hình Đăng nhập (`auth-banner.webp` / `.mp4`)

Nếu muốn trang `/login` có thêm khung tranh nhỏ phía trên form đăng nhập:

```text
Ultra-wide panoramic cozy Japanese study desk looking out a wooden shoji window toward Mount Fuji and falling sakura petals at sunrise. Open minimalist notebook with neat Japanese kanji notes, ceramic matcha cup with faint rising steam, cool ocean-blue and porcelain-white daylight palette with gentle sakura pink accents. Clean modern anime illustration style, calm productive mood, no text overlays, no watermarks.
```

---

## Bước 6 — Nén & Đưa tự động vào dự án (1 lệnh PowerShell)

Sau khi tải các file `.mp4` / `.png` từ Google Flow về máy (ví dụ trong `Downloads`), chạy lệnh từ thư mục gốc dự án:

```powershell
# Chuyển đổi và nén tự động cả Ban ngày và Ban đêm vào client/src/assets/flow/
.\scripts\optimize-flow-media.ps1 -DayVideo "C:\Users\duy18\Downloads\day.mp4" -NightVideo "C:\Users\duy18\Downloads\night.mp4"
```

Hoặc nếu mới chỉ có ảnh tĩnh từ Google Flow (chưa xuất video Veo):

```powershell
.\scripts\optimize-flow-media.ps1 -DayImage "C:\Users\duy18\Downloads\day.png" -NightImage "C:\Users\duy18\Downloads\night.png"
```

Ngay khi file nằm trong `client/src/assets/flow/`, Vite tự động nhận diện (`client/src/config/flowSceneMedia.ts`) — không cần chỉnh thêm dòng code nào!
