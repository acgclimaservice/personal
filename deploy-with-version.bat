@echo off

echo 🔄 Updating version and deploying...

REM Update version (default: patch increment)
node update-version.js %1

REM Deploy to Firebase
echo 🌐 Deploying to Firebase...
firebase deploy --only hosting

if %errorlevel% equ 0 (
    echo ✅ Deployment completed!
    echo 🔗 App available at: https://personal-2685e.web.app/
) else (
    echo ❌ Deployment failed!
)