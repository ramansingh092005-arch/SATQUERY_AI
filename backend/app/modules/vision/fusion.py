import os
import logging
import numpy as np
import rasterio
from rasterio.warp import reproject, Resampling
import cv2

logger = logging.getLogger("satquery.vision.fusion")


def normalize_band(arr: np.ndarray) -> np.ndarray:
    """Normalize band values to 0.0 - 1.0 range safely."""
    arr = arr.astype(np.float32)
    min_val = np.percentile(arr, 2)
    max_val = np.percentile(arr, 98)
    if max_val - min_val > 1e-5:
        norm = np.clip((arr - min_val) / (max_val - min_val), 0.0, 1.0)
    else:
        norm = np.zeros_like(arr, dtype=np.float32)
    return norm


def fuse_optical_sar_ihs(optical_path: str, sar_path: str, output_path: str, sar_weight: float = 0.5) -> dict:
    """
    Algorithmic Transform Fusion (Option 1):
    Fuses multi-spectral optical imagery (RGB) with Synthetic Aperture Radar (SAR)
    using Intensity-Hue-Saturation (IHS) transform.
    
    1. Reprojects SAR to align pixel-for-pixel with the Optical grid.
    2. Converts Optical RGB to HSV/IHS color space (Hue, Saturation, Intensity).
    3. Fuses Optical Intensity with SAR backscatter magnitude.
    4. Converts fused IHS back to RGB.
    5. Saves as a georeferenced GeoTIFF preserving CRS and Affine transform.
    """
    logger.info(f"Starting IHS Optical-SAR fusion: Optical={optical_path}, SAR={sar_path}")

    with rasterio.open(optical_path) as opt_src:
        opt_meta = opt_src.meta.copy()
        opt_count = opt_src.count
        opt_crs = opt_src.crs
        opt_transform = opt_src.transform
        width = opt_src.width
        height = opt_src.height

        # Read 3 channels (RGB) from optical
        if opt_count >= 3:
            r = opt_src.read(1)
            g = opt_src.read(2)
            b = opt_src.read(3)
        elif opt_count == 1:
            r = g = b = opt_src.read(1)
        else:
            r = opt_src.read(1)
            g = opt_src.read(2)
            b = opt_src.read(1)

    # Read and co-register SAR to Optical pixel grid
    sar_aligned = np.zeros((height, width), dtype=np.float32)
    with rasterio.open(sar_path) as sar_src:
        sar_band = sar_src.read(1).astype(np.float32)
        reproject(
            source=sar_band,
            destination=sar_aligned,
            src_transform=sar_src.transform,
            src_crs=sar_src.crs,
            dst_transform=opt_transform,
            dst_crs=opt_crs,
            resampling=Resampling.bilinear
        )

    # Normalize Optical RGB to uint8 [0, 255]
    r_norm = (normalize_band(r) * 255).astype(np.uint8)
    g_norm = (normalize_band(g) * 255).astype(np.uint8)
    b_norm = (normalize_band(b) * 255).astype(np.uint8)
    rgb = cv2.merge([b_norm, g_norm, r_norm])  # BGR for OpenCV

    # Convert RGB to HSV
    hsv = cv2.cvtColor(rgb, cv2.COLOR_BGR2HSV).astype(np.float32)
    h_chan, s_chan, v_chan = cv2.split(hsv)

    # Normalize SAR to [0, 255]
    sar_norm = (normalize_band(sar_aligned) * 255).astype(np.float32)

    # Blend Intensity (V) with SAR radar structural backscatter
    sar_weight = max(0.0, min(1.0, sar_weight))
    fused_v = (1.0 - sar_weight) * v_chan + sar_weight * sar_norm
    fused_v = np.clip(fused_v, 0, 255)

    # Reconstruct HSV and convert back to RGB
    fused_hsv = cv2.merge([h_chan, s_chan, fused_v]).astype(np.uint8)
    fused_bgr = cv2.cvtColor(fused_hsv, cv2.COLOR_HSV2BGR)
    fused_b, fused_g, fused_r = cv2.split(fused_bgr)

    # Write georeferenced output GeoTIFF
    opt_meta.update({
        "driver": "GTiff",
        "count": 3,
        "dtype": "uint8",
        "nodata": None
    })

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with rasterio.open(output_path, "w", **opt_meta) as dst:
        dst.write(fused_r, 1)
        dst.write(fused_g, 2)
        dst.write(fused_b, 3)

    logger.info(f"FUSED GeoTIFF created at {output_path}")
    return {
        "output_path": output_path,
        "method": "IHS (Intensity-Hue-Saturation)",
        "width": width,
        "height": height,
        "channels": 3,
        "sar_weight": sar_weight
    }


def fuse_optical_sar_pca(optical_path: str, sar_path: str, output_path: str) -> dict:
    """
    PCA-based SAR-Optical Fusion:
    Calculates principal components of optical RGB, replaces the 1st principal
    component (capturing spatial intensity) with histogram-matched SAR, and performs inverse PCA.
    """
    with rasterio.open(optical_path) as opt_src:
        opt_meta = opt_src.meta.copy()
        opt_crs = opt_src.crs
        opt_transform = opt_src.transform
        width = opt_src.width
        height = opt_src.height
        
        bands = [opt_src.read(i) for i in range(1, min(opt_src.count + 1, 4))]
        while len(bands) < 3:
            bands.append(bands[0])

    sar_aligned = np.zeros((height, width), dtype=np.float32)
    with rasterio.open(sar_path) as sar_src:
        reproject(
            source=sar_src.read(1).astype(np.float32),
            destination=sar_aligned,
            src_transform=sar_src.transform,
            src_crs=sar_src.crs,
            dst_transform=opt_transform,
            dst_crs=opt_crs,
            resampling=Resampling.bilinear
        )

    # Stack normalized bands [N, 3]
    flat_bands = np.stack([normalize_band(b).flatten() for b in bands[:3]], axis=1)
    
    # Compute mean and covariance
    mean = np.mean(flat_bands, axis=0)
    centered = flat_bands - mean
    cov = np.cov(centered, rowvar=False)
    
    eigenvalues, eigenvectors = np.linalg.eigh(cov)
    idx = np.argsort(eigenvalues)[::-1]
    eigenvectors = eigenvectors[:, idx]
    
    # Transform to PC space
    pcs = np.dot(centered, eigenvectors)
    
    # Replace PC1 with normalized SAR
    sar_flat = normalize_band(sar_aligned).flatten()
    pc1_mean = np.mean(pcs[:, 0])
    pc1_std = np.std(pcs[:, 0]) + 1e-6
    sar_matched = (sar_flat - np.mean(sar_flat)) / (np.std(sar_flat) + 1e-6) * pc1_std + pc1_mean
    pcs[:, 0] = sar_matched
    
    # Inverse PCA
    fused_flat = np.dot(pcs, eigenvectors.T) + mean
    fused_flat = np.clip(fused_flat * 255.0, 0, 255).astype(np.uint8)
    
    fused_r = fused_flat[:, 0].reshape((height, width))
    fused_g = fused_flat[:, 1].reshape((height, width))
    fused_b = fused_flat[:, 2].reshape((height, width))
    
    opt_meta.update({
        "driver": "GTiff",
        "count": 3,
        "dtype": "uint8"
    })
    
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with rasterio.open(output_path, "w", **opt_meta) as dst:
        dst.write(fused_r, 1)
        dst.write(fused_g, 2)
        dst.write(fused_b, 3)
        
    return {
        "output_path": output_path,
        "method": "PCA (Principal Component Analysis)",
        "width": width,
        "height": height,
        "channels": 3
    }
