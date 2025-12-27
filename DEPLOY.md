# 🚀 Hướng dẫn Upload lên GitHub

## Bước 1: Khởi tạo Git (nếu chưa có)

Mở Terminal/PowerShell trong thư mục dự án và chạy:

```bash
git init
git add .
git commit -m "Initial commit: Neo Tết Piggy 3D"
```

## Bước 2: Tạo Repository trên GitHub

1. Vào https://github.com/new
2. Đặt tên repository (ví dụ: `neo-tet-piggy-3d`)
3. Chọn **Public** hoặc **Private** tùy ý
4. **KHÔNG** tích "Initialize with README" (vì đã có sẵn)
5. Click **Create repository**

## Bước 3: Kết nối và Push code

Sau khi tạo repository, GitHub sẽ hiển thị hướng dẫn. Chạy các lệnh sau:

```bash
# Thay YOUR_USERNAME và REPO_NAME bằng thông tin của bạn
git remote add origin https://github.com/YOUR_USERNAME/REPO_NAME.git
git branch -M main
git push -u origin main
```

**Ví dụ:**
```bash
git remote add origin https://github.com/yourusername/neo-tet-piggy-3d.git
git branch -M main
git push -u origin main
```

## Bước 4: Deploy lên Netlify (Tùy chọn)

### Cách 1: Deploy từ GitHub (Khuyến nghị)
1. Vào https://app.netlify.com
2. Click **Add new site** → **Import an existing project**
3. Chọn **GitHub** và authorize
4. Chọn repository vừa tạo
5. Build settings:
   - **Build command**: (để trống)
   - **Publish directory**: `.`
6. Click **Deploy site**

### Cách 2: Deploy thủ công
1. Vào https://app.netlify.com
2. Kéo-thả toàn bộ folder lên Netlify
3. Xong!

## 🔄 Cập nhật code sau này

Khi có thay đổi, chạy:

```bash
git add .
git commit -m "Mô tả thay đổi"
git push
```

Netlify sẽ tự động deploy lại nếu đã kết nối GitHub.

## 📝 Lưu ý

- File `.gitignore` đã được tạo để loại bỏ file không cần thiết
- Mật mã mặc định: `tet2026` (sửa trong `js/config.js`)
- File `Untitled` sẽ không được commit (đã có trong .gitignore)

