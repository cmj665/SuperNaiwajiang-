@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title 无敌奶蛙酱 - 本地启动

rem 使用项目内缓存，避免部分电脑的全局 npm 缓存权限问题。
set "npm_config_cache=%CD%\.npm-cache"

where node >nul 2>nul
if errorlevel 1 goto :node_missing
where npm >nul 2>nul
if errorlevel 1 goto :node_missing

if not exist "node_modules" (
    echo 首次运行，正在安装依赖，请稍候……
    if exist "package-lock.json" (
        call npm ci
    ) else (
        call npm install
    )
    if errorlevel 1 goto :failed
)

echo.
echo 正在启动无敌奶蛙酱，浏览器将自动打开游戏。
echo 默认地址：http://localhost:5173/
echo 如需停止服务，请在此窗口按 Ctrl+C。
echo.
call npm run dev -- --open
if errorlevel 1 goto :failed
exit /b 0

:node_missing
echo.
echo [错误] 未检测到 Node.js 或 npm。
echo 请先安装 Node.js 22 LTS，并勾选加入 PATH：https://nodejs.org/
echo 安装完成后重新双击 start.bat。
pause
exit /b 1

:failed
echo.
echo [错误] 启动失败，请查看上方错误信息。
echo 也可以手动执行 npm ci 后再运行 npm run dev。
pause
exit /b 1
