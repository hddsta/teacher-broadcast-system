@echo off
chcp 65001 >nul
echo =========================================
echo   教室一体机 - Windows 安装包打包工具
echo =========================================
echo.

:: 检查 Node.js
node --version >nul 2>&1
if errorlevel 1 (
    echo [错误] 未检测到 Node.js，请先安装 Node.js 18+。
    echo 下载地址: https://nodejs.org/
    pause
    exit /b 1
)

echo [1/4] 检查 Node.js 版本...
for /f "tokens=*" %%a in ('node --version') do set NODE_VER=%%a
echo        当前版本: %NODE_VER%

echo.
echo [2/4] 安装项目依赖（首次运行较慢）...
call npm install
if errorlevel 1 (
    echo [错误] npm install 失败。
    pause
    exit /b 1
)

echo.
echo [3/4] 开始打包 Windows 安装包...
npx electron-builder --win --x64
if errorlevel 1 (
    echo [错误] 打包失败。
    pause
    exit /b 1
)

echo.
echo [4/4] 打包完成！
echo.
echo =========================================
echo   安装包位置:
echo   %CD%\dist\教室一体机 Setup 1.0.0.exe
echo =========================================
echo.
pause
