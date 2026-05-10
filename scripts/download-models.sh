#!/usr/bin/env bash
set -e
DEST=/d/models
mkdir -p "$DEST"

echo "[1/4] Gemma 4 26B-A4B Opus v2 Q5_K_M (~19GB) — DEFAULT"
echo "  NOTE: Update this URL when the GGUF is published on HuggingFace"
# hf download <repo> gemma-4-26B-A4B-it-Claude-Opus-Distill-v2-Q5_K_M.gguf \
#   --local-dir "$DEST"

echo "[2/4] Qwen3.5-9B Q4_K_M (~6GB)"
hf download unsloth/Qwen3.5-9B-GGUF Qwen3.5-9B-Q4_K_M.gguf \
  --local-dir "$DEST/Qwen3.5-9B"

echo "[3/4] Qwen3-VL-8B-Instruct Q4_K_M + mmproj F16 (~5GB)"
hf download unsloth/Qwen3-VL-8B-Instruct-GGUF Qwen3-VL-8B-Instruct-Q4_K_M.gguf \
  --local-dir "$DEST/Qwen3-VL-8B-Instruct"
hf download unsloth/Qwen3-VL-8B-Instruct-GGUF mmproj-F16.gguf \
  --local-dir "$DEST/Qwen3-VL-8B-Instruct"

echo "[4/4] Qwen3.6-35B Claude-Distilled IQ4_XS (~18.9GB)"
hf download lordx64/Qwen3.6-35B-A3B-Claude-4.7-Opus-Reasoning-Distilled-IQ4_XS-GGUF \
  Qwen3.6-35B-A3B-Claude-4.7-Opus-Reasoning-Distilled.IQ4_XS.gguf \
  --local-dir "$DEST/Qwen3.6-35B-Distilled"

echo "ALL DONE"
ls -lh "$DEST"/*/*.gguf
