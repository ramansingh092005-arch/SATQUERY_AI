import os
import logging
from typing import Optional
from pathlib import Path
import torch
import torch.nn as nn

logger = logging.getLogger("satquery.change.model")

_SIAMESE_MODEL: Optional["SiameseUNet"] = None
_MODEL_DEVICE: Optional[torch.device] = None


class SiameseUNet(nn.Module):
    """
    Bi-temporal Siamese U-Net Architecture.
    
    Trained on LEVIR-CD for building and land-use change detection.
    Features:
    - Dual weight-shared 4-stage convolutional encoders
    - Bottleneck feature fusion
    - Absolute feature difference skip connections: |F1_i - F2_i|
    - 4-stage transposed-convolution decoder
    - Single-channel sigmoid binary probability output
    """
    def __init__(self, in_channels: int = 3, out_channels: int = 1):
        super(SiameseUNet, self).__init__()

        def conv_block(in_c: int, out_c: int):
            return nn.Sequential(
                nn.Conv2d(in_c, out_c, kernel_size=3, padding=1),
                nn.BatchNorm2d(out_c),
                nn.ReLU(inplace=True),
                nn.Conv2d(out_c, out_c, kernel_size=3, padding=1),
                nn.BatchNorm2d(out_c),
                nn.ReLU(inplace=True)
            )

        self.enc1 = conv_block(in_channels, 64)
        self.enc2 = conv_block(64, 128)
        self.enc3 = conv_block(128, 256)
        self.enc4 = conv_block(256, 512)
        self.pool = nn.MaxPool2d(2)

        self.bottleneck = conv_block(512, 1024)

        self.up4 = nn.ConvTranspose2d(1024, 512, kernel_size=2, stride=2)
        self.dec4 = conv_block(1024, 512)
        self.up3 = nn.ConvTranspose2d(512, 256, kernel_size=2, stride=2)
        self.dec3 = conv_block(512, 256)
        self.up2 = nn.ConvTranspose2d(256, 128, kernel_size=2, stride=2)
        self.dec2 = conv_block(256, 128)
        self.up1 = nn.ConvTranspose2d(128, 64, kernel_size=2, stride=2)
        self.dec1 = conv_block(128, 64)

        self.final = nn.Conv2d(64, out_channels, kernel_size=1)

    def forward(self, x1: torch.Tensor, x2: torch.Tensor) -> torch.Tensor:
        def encode(x):
            s1 = self.enc1(x)
            s2 = self.enc2(self.pool(s1))
            s3 = self.enc3(self.pool(s2))
            s4 = self.enc4(self.pool(s3))
            return s1, s2, s3, s4, self.bottleneck(self.pool(s4))

        f1_1, f1_2, f1_3, f1_4, b1 = encode(x1)
        f2_1, f2_2, f2_3, f2_4, b2 = encode(x2)

        diff_b = torch.abs(b1 - b2)

        x = self.up4(diff_b)
        x = torch.cat([x, torch.abs(f1_4 - f2_4)], dim=1)
        x = self.dec4(x)

        x = self.up3(x)
        x = torch.cat([x, torch.abs(f1_3 - f2_3)], dim=1)
        x = self.dec3(x)

        x = self.up2(x)
        x = torch.cat([x, torch.abs(f1_2 - f2_2)], dim=1)
        x = self.dec2(x)

        x = self.up1(x)
        x = torch.cat([x, torch.abs(f1_1 - f2_1)], dim=1)
        x = self.dec1(x)

        return torch.sigmoid(self.final(x))


def find_weights_file() -> Optional[str]:
    """Locates the SiameseUNet weights file across standard repository locations."""
    candidate_paths = [
        Path("best_siamese_unet_augmented.pth"),
        Path("model/weights/best_siamese_unet_augmented.pth"),
        Path("../model/weights/best_siamese_unet_augmented.pth"),
        Path("../Dataset_Change_detection/best_siamese_unet_augmented.pth"),
        Path("../Dataset_Change_detection/best_siamese_unet.pth"),
        Path("best_siamese_unet.pth"),
    ]
    for p in candidate_paths:
        if p.exists() and p.is_file():
            return str(p.resolve())
    return None


def get_change_model(custom_weights_path: Optional[str] = None) -> SiameseUNet:
    """
    Returns the cached singleton SiameseUNet instance,
    loading pre-trained weights if available.
    """
    global _SIAMESE_MODEL, _MODEL_DEVICE

    if _SIAMESE_MODEL is not None:
        return _SIAMESE_MODEL

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    _MODEL_DEVICE = device
    logger.info(f"Initializing SiameseUNet Change Detection Model on {device}...")

    model = SiameseUNet(in_channels=3, out_channels=1)

    weights_file = custom_weights_path or find_weights_file()
    if weights_file and os.path.exists(weights_file):
        logger.info(f"Loading SiameseUNet weights from: {weights_file}")
        try:
            state_dict = torch.load(weights_file, map_location=device, weights_only=True)
            model.load_state_dict(state_dict)
            logger.info("Successfully loaded SiameseUNet weights into model.")
        except Exception as e:
            logger.warning(f"Could not load state_dict directly: {e}. Attempting fallback load...")
            try:
                state_dict = torch.load(weights_file, map_location=device)
                model.load_state_dict(state_dict)
            except Exception as e2:
                logger.error(f"Failed to load weights: {e2}")
    else:
        logger.warning(f"No weights file found at {weights_file}. Using initialized weights.")

    model.to(device)
    model.eval()
    _SIAMESE_MODEL = model
    return _SIAMESE_MODEL
