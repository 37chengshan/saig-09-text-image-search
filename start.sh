#!/usr/bin/env bash
# 一键安装环境、校验本地模型（默认 13.64MB 蒸馏小模型，USE_LARGE_SIGLIP=1 可切换 1.4GB 大模型）并启动服务
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"

PORT="${PORT:-3146}"
PY="${PYTHON_BIN:-python3}"

if [ -x "$DIR/.venv/bin/python" ]; then
  PY="$DIR/.venv/bin/python"
elif ! "$PY" -c "import flask, torch, torchvision, PIL, numpy" >/dev/null 2>&1; then
  echo "[1/3] 正在创建独立虚拟环境 .venv 并安装依赖..."
  "$PY" -m venv "$DIR/.venv"
  PY="$DIR/.venv/bin/python"
  "$PY" -m pip install --upgrade pip >/dev/null
  "$PY" -m pip install -r "$DIR/requirements.txt"
fi

echo "[2/3] 正在校验本地离线模型权重..."
if [ "${USE_LARGE_SIGLIP:-0}" = "1" ]; then
  if [ ! -f "$DIR/models/model.safetensors" ]; then
    echo "[ERROR] 已指定 USE_LARGE_SIGLIP=1，但缺少 models/model.safetensors（请从 GitHub Release 下载解压至 models/）" >&2
    exit 1
  fi
  echo "       当前启用：大模型 SigLIP2-Base（~1.4 GB，高精度模式）"
else
  if [ ! -f "$DIR/models/tiny_siglip_student.pt" ]; then
    echo "[ERROR] 缺少默认小模型 models/tiny_siglip_student.pt" >&2
    exit 1
  fi
  echo "       当前启用：默认蒸馏双塔小模型 models/tiny_siglip_student.pt（13.64 MB，完全离线）"
fi

echo "[3/3] 启动语义检索服务："
echo "  - 网页地址：http://127.0.0.1:${PORT}/"
echo "  - 健康检查：http://127.0.0.1:${PORT}/health"
export PORT
exec "$PY" app.py
