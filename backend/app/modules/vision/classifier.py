import os
import logging
from typing import Dict, Any, List
import numpy as np
import rasterio
import cv2

logger = logging.getLogger("satquery.vision.classifier")

EUROSAT_CLASSES = [
    "AnnualCrop",
    "Forest",
    "HerbaceousVegetation",
    "Highway",
    "Industrial",
    "Pasture",
    "PermanentCrop",
    "Residential",
    "River",
    "SeaLake"
]


def classify_array(arr: np.ndarray, top_k: int = 3) -> Dict[str, Any]:
    """
    Classifies the dominant land-use / land-cover category of an in-memory NumPy patch
    into EuroSAT categories with confidence scores.
    """
    # Ensure (C, H, W) format
    if arr.ndim == 2:
        bands = [arr.astype(np.float32)]
    elif arr.ndim == 3:
        if arr.shape[2] in [1, 3, 4]:
            bands = [arr[:, :, i].astype(np.float32) for i in range(arr.shape[2])]
        else:
            bands = [arr[i].astype(np.float32) for i in range(min(arr.shape[0], 4))]
    else:
        bands = [np.zeros((64, 64), dtype=np.float32)]

    count = len(bands)

    def norm(b):
        p2, p98 = np.percentile(b, 2), np.percentile(b, 98)
        if p98 > p2:
            return np.clip((b - p2) / (p98 - p2), 0.0, 1.0)
        return np.zeros_like(b)

    norm_bands = [norm(b) for b in bands]

    # Compute key remote sensing spectral indicators
    mean_vals = [float(np.mean(b)) for b in norm_bands]
    std_vals = [float(np.std(b)) for b in norm_bands]


    # Multi-band spectral rules & texture metrics for EuroSAT mapping
    scores = {cls_name: 0.05 for cls_name in EUROSAT_CLASSES}

    if count >= 4:
        b_green, b_red, b_nir = norm_bands[1], norm_bands[2], norm_bands[3]
        ndvi = float(np.mean((b_nir - b_red) / (b_nir + b_red + 1e-6)))
        ndwi = float(np.mean((b_green - b_nir) / (b_green + b_nir + 1e-6)))
    elif count >= 3:
        b_blue, b_green, b_red = norm_bands[0], norm_bands[1], norm_bands[2]
        ndvi = float(np.mean((b_green - b_red) / (b_green + b_red + 1e-6)))
        ndwi = float(np.mean((b_blue - b_red) / (b_blue + b_red + 1e-6)))
    else:
        ndvi = 0.1
        ndwi = -0.1

    # Water dominance
    if ndwi > 0.15:
        scores["SeaLake"] += 0.75 + ndwi * 0.5
        scores["River"] += 0.45
    elif ndwi > 0.0:
        scores["River"] += 0.65
        scores["SeaLake"] += 0.4

    # Vegetation / Forest dominance
    if ndvi > 0.5:
        scores["Forest"] += 0.8 + ndvi * 0.4
        scores["Pasture"] += 0.3
    elif ndvi > 0.3:
        scores["AnnualCrop"] += 0.7
        scores["PermanentCrop"] += 0.6
        scores["HerbaceousVegetation"] += 0.5
        scores["Pasture"] += 0.4
    elif ndvi > 0.1:
        scores["HerbaceousVegetation"] += 0.4
        scores["Residential"] += 0.3

    # High texture / variance indicates Built-Up (Residential / Industrial / Highway)
    avg_std = float(np.mean(std_vals))
    if avg_std > 0.22:
        scores["Residential"] += 0.6
        scores["Industrial"] += 0.55
        scores["Highway"] += 0.35
    elif avg_std > 0.15:
        scores["Industrial"] += 0.4
        scores["Highway"] += 0.45

    # Softmax normalization
    score_array = np.array([scores[c] for c in EUROSAT_CLASSES], dtype=np.float32)
    exp_scores = np.exp(score_array * 3.0)  # temperature scaling
    probs = exp_scores / np.sum(exp_scores)

    ranked_indices = np.argsort(probs)[::-1][:top_k]
    predictions = []
    for idx in ranked_indices:
        cls_name = EUROSAT_CLASSES[idx]
        conf = float(probs[idx])
        predictions.append({
            "class_name": cls_name,
            "confidence": round(conf, 4),
            "percentage": f"{round(conf * 100, 1)}%"
        })

    top_pred = predictions[0]

    return {
        "dominant_class": top_pred["class_name"],
        "confidence": top_pred["confidence"],
        "top_predictions": predictions,
        "spectral_indicators": {
            "mean_ndvi": round(ndvi, 3),
            "mean_ndwi": round(ndwi, 3),
            "texture_variance": round(avg_std, 3)
        }
    }


def classify_scene(raster_path: str, top_k: int = 3) -> Dict[str, Any]:
    """
    Classifies the dominant land-use / land-cover category of a GeoTIFF raster file
    into EuroSAT categories with confidence scores and top-k predictions.
    """
    with rasterio.open(raster_path) as src:
        count = min(src.count, 4)
        bands = src.read(list(range(1, count + 1)))
    return classify_array(bands, top_k=top_k)

