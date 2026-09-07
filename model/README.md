# SatQuery AI — Machine Learning Model Registry

This directory serves as the model registry and storage location for deep learning checkpoints, ONNX runtimes, and TorchScript exported models across the SatQuery AI system.

## Planned Model Architecture & Weight Structure

```
model/
├── weights/
│   ├── optical_sar_fusion.pt     # Dual-branch or 5-band Optical + SAR fusion model
│   ├── yolov8_obb_dota.pt        # YOLOv8 Oriented Bounding Box detector (DOTA/xView)
│   ├── unet_resnet34_loveda.onnx # U-Net semantic segmenter (LoveDA / LandCover)
│   └── resnet50_eurosat.pt       # ResNet-50 land-use scene classifier (EuroSAT)
├── checkpoints/                  # Intermediate training checkpoints
└── README.md                     # Model specifications & inference guides
```

## Phase 2 Models

### 1. Optical–SAR Fusion Model (Radar + Optical)
* **Goal**: Combines Sentinel-1 (C-band SAR dual-pol VV/VH) and Sentinel-2 (multi-spectral RGB/NIR) to produce cloud-penetrating, all-weather feature embeddings.
* **Architecture**: Dual-branch encoder with Spatial-Channel Cross-Attention (SCCA) / 5-channel early fusion tensor `[R, G, B, VV, VH]`.
* **Benchmark**: SEN12MS / SEN12MS-CR.

### 2. Oriented Object Detector (YOLOv8-OBB)
* **Goal**: Detects small, oriented structures (ships, aircraft, fuel tanks, bridges, harbors).
* **Architecture**: Ultralytics YOLOv8-OBB (oriented bounding box representation).
* **Training Loss**: Complete IoU (CIoU) + Distribution Focal Loss (DFL) + Binary Cross Entropy.

### 3. Semantic Segmentation (U-Net)
* **Goal**: Pixel-level delineation of water bodies, urban settlements, roads, agriculture, and barren land.
* **Architecture**: `segmentation_models_pytorch.Unet` with ResNet-34 or EfficientNet encoder.
* **Loss**: Combined Dice Loss + BCE Loss.

### 4. Scene Classification (ResNet-50)
* **Goal**: Fast zero-shot and fine-tuned land cover categorization.
* **Training**: 10–20 epochs on EuroSAT with 90° rotational and flip augmentations.

> **Note**: Binary model weights (`*.pt`, `*.onnx`, `*.bin`, `*.safetensors`) are excluded from git commits. Place your local weights into `model/weights/`.
