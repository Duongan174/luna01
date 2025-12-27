# Script khoi tao Git va chuan bi push len GitHub
# Chay: .\setup-git.ps1

Write-Host "Khoi tao Git repository..." -ForegroundColor Green

# Kiem tra Git
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "Git chua duoc cai dat. Vui long cai Git truoc." -ForegroundColor Red
    exit 1
}

# Kiem tra xem da co .git chua
if (Test-Path .git) {
    Write-Host "Repository Git da ton tai." -ForegroundColor Yellow
    $continue = Read-Host "Ban co muon tiep tuc? (y/n)"
    if ($continue -ne "y") {
        exit 0
    }
} else {
    git init
    Write-Host "Da khoi tao Git repository" -ForegroundColor Green
}

# Add files
Write-Host "Dang them files..." -ForegroundColor Green
git add .

# Commit
Write-Host "Dang commit..." -ForegroundColor Green
git commit -m "Initial commit: Neo Tet Piggy 3D"

Write-Host ""
Write-Host "Hoan tat!" -ForegroundColor Green
Write-Host ""
Write-Host "Buoc tiep theo:" -ForegroundColor Cyan
Write-Host "1. Tao repository moi tren GitHub: https://github.com/new" -ForegroundColor White
Write-Host "2. Chay lenh sau (thay YOUR_USERNAME va REPO_NAME):" -ForegroundColor White
Write-Host "   git remote add origin https://github.com/YOUR_USERNAME/REPO_NAME.git" -ForegroundColor Yellow
Write-Host "   git branch -M main" -ForegroundColor Yellow
Write-Host "   git push -u origin main" -ForegroundColor Yellow
Write-Host ""
Write-Host "Xem file DEPLOY.md de biet chi tiet!" -ForegroundColor Cyan
