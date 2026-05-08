#!/usr/bin/env bash
set -e
DEST=/d/models
mkdir -p "$DEST"

echo "[1/3] Qwen3.5-9B Q4_K_M (~6GB)"
hf download unsloth/Qwen3.5-9B-GGUF Qwen3.5-9B-Q4_K_M.gguf \
  --local-dir "$DEST/Qwen3.5-9B"

echo "[2/3] Qwen3-VL-8B-Instruct Q4_K_M + mmproj F16 (~5GB)"
hf download unsloth/Qwen3-VL-8B-Instruct-GGUF Qwen3-VL-8B-Instruct-Q4_K_M.gguf \
  --local-dir "$DEST/Qwen3-VL-8B-Instruct"
hf download unsloth/Qwen3-VL-8B-Instruct-GGUF mmproj-F16.gguf \
  --local-dir "$DEST/Qwen3-VL-8B-Instruct"

echo "[3/3] Qwen3.6-35B Claude-Distilled IQ4_XS (~18.9GB)"
hf download lordx64/Qwen3.6-35B-A3B-Claude-4.7-Opus-Reasoning-Distilled-IQ4_XS-GGUF \
  Qwen3.6-35B-A3B-Claude-4.7-Opus-Reasoning-Distilled.IQ4_XS.gguf \
  --local-dir "$DEST/Qwen3.6-35B-Distilled"

echo "ALL DONE"
ls -lh "$DEST"/*/*.gguf
