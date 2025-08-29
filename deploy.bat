@echo off

REM Firebase deploy script for unified-inbox (Windows)

echo 🚀 Starting Firebase deployment...

REM Check if Firebase CLI is installed
firebase --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Firebase CLI is not installed. Please install with: npm install -g firebase-tools
    exit /b 1
)

REM Check if logged in to Firebase
echo 🔐 Checking Firebase authentication...
firebase projects:list >nul 2>&1
if %errorlevel% neq 0 (
    echo 🔓 Please login to Firebase first:
    firebase login
)

REM Build frontend if needed (optional step since we're serving static files)
echo 📦 Preparing frontend files...

REM Deploy to Firebase Hosting
echo 🌐 Deploying to Firebase Hosting...
firebase deploy --only hosting

if %errorlevel% equ 0 (
    echo ✅ Deployment completed!
    echo 🔗 Your app is available at: https://personal-2685e.web.app/
) else (
    echo ❌ Deployment failed!
)