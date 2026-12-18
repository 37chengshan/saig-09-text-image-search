@echo off
chcp 65001 >nul
cd /d "%~dp0"
if "%PORT%"=="" set PORT=3146
if not exist .venv\Scripts\python.exe (
  echo [1/3] 正在创建 Python 虚拟环境并安装依赖...
  python -m venv .venv
  .venv\Scripts\python.exe -m pip install --upgrade pip
  .venv\Scripts\python.exe -m pip install -r requirements.txt
)
echo [2/3] 正在校验本地 13.64MB 离线模型...
if not exist models\tiny_siglip_student.pt (
  echo [ERROR] 缺少 models\tiny_siglip_student.pt
  exit /b 1
)
echo [3/3] 启动服务：http://127.0.0.1:%PORT%/
.venv\Scripts\python.exe app.py
