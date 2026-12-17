# Google Flow Drop-In Assets (`client/src/assets/flow/`)

Thả trực tiếp các tệp ảnh/video xuất từ **Google Flow** (sau khi nén bằng `scripts/optimize-flow-media.ps1`) vào thư mục này. Vite sẽ tự động nhận diện mà không cần sửa code:

| Tệp | Vai trò | Dung lượng khuyên dùng |
| :--- | :--- | :--- |
| `scene-day.webp` | Ảnh nền tĩnh Ban ngày (Light mode, hiển thị tức thì & offline) | ≤ 300 KB (1920×1080) |
| `scene-day.mp4` | Video nền lặp mượt Ban ngày (Veo Frames-to-Video, Start = End) | ≤ 2.0 MB (1280×720, 24fps, không âm thanh) |
| `scene-day.webm` | *(Tùy chọn)* Bản WebM VP9 siêu nhẹ cho Chrome/Firefox/Edge | ≤ 1.5 MB |
| `scene-night.webp` | Ảnh nền tĩnh Ban đêm (Dark mode, cùng góc máy với bản Ngày) | ≤ 300 KB (1920×1080) |
| `scene-night.mp4` | Video nền lặp mượt Ban đêm (Veo Frames-to-Video, Start = End) | ≤ 2.0 MB (1280×720, 24fps, không âm thanh) |
| `scene-night.webm` | *(Tùy chọn)* Bản WebM VP9 Ban đêm | ≤ 1.5 MB |
| `auth-banner.webp` / `.mp4` | *(Tùy chọn)* Ảnh/video header riêng cho màn hình Đăng nhập `/login` | ≤ 150 KB / ≤ 1.0 MB |

Xem bộ prompt chi tiết tại `docs/prompts/google_flow_ui_prompts.md`.
