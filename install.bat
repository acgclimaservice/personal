@echo off
echo ========================================
echo  Casella Unificata - AI Agents Setup
echo ========================================
echo.

echo Installing Node.js dependencies...
cd ..
npm install

echo.
echo Installing development dependencies...
npm install --save-dev nodemon

echo.
echo Setup completed! You can now run:
echo   npm run dev    - Development server with auto-restart
echo   npm start      - Production server
echo.
echo Open http://localhost:3000 in your browser
echo.
pause