#!/bin/sh
set -e
# Optional: download trained weights (zip with files like best_siamese_unet_augmented.pth,
# yolov8n-obb.pt, blip-vqa-finetuned-best/) from a direct-download URL.
WEIGHTS_DIR=/app/model/weights
if [ -n "$WEIGHTS_ARCHIVE_URL" ] && [ ! -f "$WEIGHTS_DIR/.downloaded" ]; then
  echo "Downloading model weights..."
  curl -fsSL "$WEIGHTS_ARCHIVE_URL" -o /tmp/weights.zip
  unzip -oq /tmp/weights.zip -d "$WEIGHTS_DIR" && rm /tmp/weights.zip
  touch "$WEIGHTS_DIR/.downloaded"
fi
mkdir -p "${DATA_DIR:-/data}/evidence"
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --workers 1
