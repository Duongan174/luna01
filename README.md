# Neo Tết Piggy (Glass) — Static Netlify Site

🎉 **Dự án Tết 2026**: Heo thủy tinh 3D với lì xì may mắn

## Ý tưởng
- Nhập **mật mã** → vào cảnh **heo thủy tinh 3D**.
- Chạm vào heo: **coin rơi bằng 3D physics** và chất đống trong "bụng heo" (có thể nhìn thấy qua lớp kính).
- Heo có sẵn **40 coin**, bạn cần thả thêm **20 coin** để đầy.
- Khi đầy: hiện **túi tiền** và 4 **bao lì xì** (nhặt đủ 4 bao mới mở được quà).

## 🚀 Deploy lên GitHub

### Bước 1: Khởi tạo Git repository
```bash
git init
git add .
git commit -m "Initial commit: Neo Tết Piggy 3D"
```

### Bước 2: Tạo repository mới trên GitHub
1. Vào [GitHub](https://github.com/new)
2. Tạo repository mới (ví dụ: `neo-tet-piggy-3d`)
3. **KHÔNG** tích "Initialize with README" (vì đã có sẵn)

### Bước 3: Push code lên GitHub
```bash
git remote add origin https://github.com/YOUR_USERNAME/neo-tet-piggy-3d.git
git branch -M main
git push -u origin main
```

### Bước 4: Deploy lên Netlify từ GitHub
1. Vào [Netlify](https://app.netlify.com)
2. Chọn "Add new site" → "Import an existing project"
3. Kết nối GitHub và chọn repository
4. Build settings:
   - **Build command**: (để trống)
   - **Publish directory**: `.`
5. Deploy!

## 💻 Chạy local
Vì dự án dùng ES Modules từ CDN, bạn chỉ cần một HTTP server static:

**Option A (Python):**
```bash
python -m http.server 5173
```
Mở: `http://localhost:5173`

**Option B (VSCode Live Server)**

## 📦 Cấu trúc dự án
```
neo-tet-piggy-3d/
├── assets/          # Model 3D, nhạc nền
├── js/              # Logic chính
│   ├── config.js    # Cấu hình (mật mã, số coin...)
│   ├── main.js      # Entry point
│   ├── threePiggy.js # 3D scene & physics
│   └── ...
├── photos/          # Ảnh trong lì xì
├── styles/          # CSS
├── index.html       # Trang chính
└── netlify.toml     # Netlify config
```

## 🎨 Tính năng
- ✅ Heo thủy tinh 3D với physics mượt mà
- ✅ 40 coin sẵn + thả thêm 20 coin để đầy
- ✅ Coin nằm ngang, không giật, không tràn
- ✅ 4 bao lì xì với animation đẹp
- ✅ Responsive, mobile-friendly
- ✅ WebAudio SFX (không cần file audio)

## Tuỳ chỉnh nhanh
### 1) Đổi mật mã
Sửa `js/config.js`:
```js
PASSWORD: 'tet2026',
```

### 2) Thay 5 ảnh
Thay các file trong `photos/` thành ảnh của bạn, hoặc sửa danh sách:
```js
PHOTOS: ['./photos/p1.jpg', ...]
```

### 3) Thay nhạc
Đặt file nhạc tại `assets/bgm.mp3`.
> Lưu ý: Browser mobile thường chặn autoplay, nên người nhận cần chạm nút “Nhạc” để phát.

### 4) Tinh chỉnh cảm giác "đầy heo"
Sửa `TARGET_COINS` trong `js/config.js`.

### 5) Tinh chỉnh vị trí bụng heo (nếu model khác)
Trong `js/threePiggy.js`, chỉnh:
- `this.belly.center`
- `this.belly.half`
- `this.spawnPos`

## 🛠️ Ghi chú kỹ thuật
- **Render**: Three.js + RoomEnvironment (phản chiếu)
- **Physics**: cannon-es với damping cao, restitution thấp
- **Performance**: Instanced mesh cho coins, sleep body sau 2-3 va chạm
- **Container**: Sphere collider + cage (sàn + 4 tường) để coin không tràn
- **Rotation lock**: Coin luôn nằm ngang (khóa X, Z rotation)

## 📝 License
MIT License - Tự do sử dụng cho mục đích cá nhân và thương mại.
