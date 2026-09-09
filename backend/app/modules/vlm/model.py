import os
import logging
from typing import Dict, Any, Optional, Union
import numpy as np
from PIL import Image
import torch
from transformers import BlipProcessor, BlipForQuestionAnswering

logger = logging.getLogger("satquery.vlm.model")

_VLM_INSTANCE = None


def raster_to_pil(raster_or_path: Union[str, Image.Image, np.ndarray]) -> Image.Image:
    """
    Converts a file path (GeoTIFF, PNG, JPG), NumPy array, or PIL Image into
    a normalized 3-channel RGB PIL Image suitable for VLM vision backbones.
    Applies 2%-98% cumulative percentile stretching across multi-spectral satellite channels.
    """
    if isinstance(raster_or_path, Image.Image):
        return raster_or_path.convert("RGB")

    if isinstance(raster_or_path, np.ndarray):
        arr = raster_or_path
        if arr.ndim == 2:
            arr = np.dstack([arr, arr, arr])
        elif arr.ndim == 3 and arr.shape[0] in [1, 3, 4, 8, 12]:
            # Channel-first format (C, H, W) -> transpose to (H, W, C)
            arr = np.transpose(arr[:3], (1, 2, 0))
        return Image.fromarray(arr.astype(np.uint8)).convert("RGB")

    # String path
    path = str(raster_or_path)
    if not os.path.exists(path):
        raise FileNotFoundError(f"Satellite raster not found at: {path}")

    # Check if GeoTIFF or standard image
    lower = path.lower()
    if lower.endswith((".tif", ".tiff")):
        try:
            import rasterio
            with rasterio.open(path) as src:
                count = src.count
                if count >= 3:
                    # Multi-band RGB (bands 1, 2, 3 or Sentinel-2 B4, B3, B2)
                    r = src.read(1).astype(np.float32)
                    g = src.read(2).astype(np.float32)
                    b = src.read(3).astype(np.float32)
                elif count == 1:
                    mono = src.read(1).astype(np.float32)
                    r = g = b = mono
                else:
                    r = src.read(1).astype(np.float32)
                    g = src.read(2).astype(np.float32)
                    b = g

                def norm_channel(ch):
                    p2, p98 = np.percentile(ch, 2), np.percentile(ch, 98)
                    if p98 > p2:
                        scaled = np.clip((ch - p2) / (p98 - p2), 0.0, 1.0) * 255.0
                        return scaled.astype(np.uint8)
                    return np.zeros_like(ch, dtype=np.uint8)

                rgb = np.dstack([norm_channel(r), norm_channel(g), norm_channel(b)])
                return Image.fromarray(rgb)
        except Exception as e:
            logger.warning(f"rasterio failed on {path}, falling back to PIL.Image: {e}")

    # Fallback to PIL Image.open
    return Image.open(path).convert("RGB")


def categorize_question(q: str) -> str:
    """
    Categorizes the remote sensing inquiry based on query structure:
    counting, spatial, captioning, yes_no, or general scene inquiry.
    Ported directly from VLM(VQA+Captioning).ipynb research.
    """
    import re
    q_lower = q.lower().strip()

    if "how many" in q_lower or re.search(r'\bcount\b', q_lower):
        return "counting"

    if any(w in q_lower for w in ["position", "located", "location", "corner",
                                  "situated", "left side", "right side",
                                  "top-", "bottom-", "middle-", "near", "next to"]):
        return "spatial"

    if any(w in q_lower for w in ["describe", "detail", "notice", "caption", "summarize", "overview"]):
        return "captioning"

    core = re.sub(
        r'^(the question|question:?|given the image,?|based on the image,?|'
        r'respond to this question with a short answer:?|'
        r'answer the following question.*?:|'
        r'use the provided image.*?:)',
        '', q_lower
    ).strip()

    if re.match(r'^(is|are|does|do|was|were|can|could|will|would)\b', core):
        return "yes_no"

    return "general"


class SatQueryVQA:
    """
    Multimodal Vision-Language Model for Remote Sensing Visual Question Answering (VQA)
    and Scene Captioning, based on Salesforce/blip-vqa-base fine-tuned on VRSBench.
    """

    def __init__(self, model_path: Optional[str] = None):
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.resolved_path = self._resolve_model_path(model_path)
        logger.info(f"Initializing SatQueryVQA from '{self.resolved_path}' on device '{self.device}'...")

        self.processor = BlipProcessor.from_pretrained(self.resolved_path)
        self.model = BlipForQuestionAnswering.from_pretrained(self.resolved_path).to(self.device)
        self.model.eval()
        logger.info("SatQueryVQA successfully loaded and ready.")

    def _resolve_model_path(self, model_path: Optional[str]) -> str:
        """Finds local fine-tuned weights or falls back to HuggingFace base model."""
        if model_path and os.path.exists(model_path):
            return os.path.abspath(model_path)

        env_path = os.getenv("VLM_MODEL_PATH")
        if env_path and os.path.exists(env_path):
            return os.path.abspath(env_path)

        this_dir = os.path.dirname(os.path.abspath(__file__))
        candidates = [
            # Check model/weights in repo root
            os.path.join(this_dir, "..", "..", "..", "..", "model", "weights", "blip-vqa-finetuned-best"),
            os.path.join(this_dir, "..", "..", "..", "..", "model", "weights", "blip-vqa-finetuned-spatial-best"),
            os.path.join(this_dir, "..", "..", "..", "..", "model", "weights", "blip-vqa-finetuned-last"),
            os.path.join(this_dir, "..", "..", "..", "model", "weights", "blip-vqa-finetuned-best"),
            os.path.join(this_dir, "..", "..", "model", "weights", "blip-vqa-finetuned-best"),
            os.path.join(os.getcwd(), "model", "weights", "blip-vqa-finetuned-best"),
            os.path.join(os.getcwd(), "..", "model", "weights", "blip-vqa-finetuned-best"),
        ]

        for c in candidates:
            if os.path.exists(c) and os.path.isdir(c):
                # Ensure contains config or weights
                files = os.listdir(c)
                if any(f.endswith((".bin", ".safetensors", ".pt", ".pth", ".json")) for f in files):
                    logger.info(f"Found local fine-tuned VRSBench checkpoint at: {c}")
                    return os.path.abspath(c)

        # Fallback to standard Hugging Face pretrained BLIP VQA
        return "Salesforce/blip-vqa-base"

    def is_finetuned(self) -> bool:
        """Returns True if running with custom local fine-tuned weights."""
        return "blip-vqa-finetuned" in self.resolved_path.lower()

    def answer(self, image_or_path: Union[str, Image.Image, np.ndarray], question: str) -> Dict[str, Any]:
        """
        Answers a natural language question about a satellite or remote sensing image.
        
        Args:
            image_or_path: Path to GeoTIFF/image, NumPy array, or PIL Image.
            question: User natural language question (e.g. 'What is visible in this area?')
        
        Returns:
            Dict with 'answer', 'confidence', 'question', 'question_category', and 'model_source'
        """
        pil_image = raster_to_pil(image_or_path)

        # Clean question prompt
        cleaned_q = question.strip()
        if not cleaned_q:
            cleaned_q = "What is visible in this satellite scene?"

        category = categorize_question(cleaned_q)
        inputs = self.processor(pil_image, cleaned_q, return_tensors="pt").to(self.device)

        with torch.no_grad():
            out = self.model.generate(
                **inputs,
                max_length=64,
                repetition_penalty=1.5,
                no_repeat_ngram_size=3,
                output_scores=True,
                return_dict_in_generate=True
            )

        answer_text = self.processor.decode(out.sequences[0], skip_special_tokens=True).strip()

        # Compute average token confidence
        confidence = 0.85
        if hasattr(out, "scores") and out.scores:
            try:
                scores = torch.stack(out.scores, dim=1)
                probs = torch.softmax(scores, dim=-1)
                token_confidences = probs.max(dim=-1).values
                confidence = float(token_confidences.mean().item())
            except Exception as e:
                logger.debug(f"Could not compute exact token confidence: {e}")

        # Capitalize first letter of answer for neat display
        if answer_text:
            answer_text = answer_text[0].upper() + answer_text[1:]

        return {
            "answer": answer_text,
            "confidence": round(confidence, 3),
            "question": cleaned_q,
            "question_category": category,
            "is_finetuned": self.is_finetuned(),
            "model_source": "VRSBench Fine-Tuned Checkpoint" if self.is_finetuned() else "BLIP-VQA Base"
        }

    def caption(self, image_or_path: Union[str, Image.Image, np.ndarray], prompt: Optional[str] = None) -> Dict[str, Any]:
        """
        Generates a descriptive visual caption for a remote sensing satellite scene.
        """
        q = prompt or "Describe the satellite imagery and environment in detail"
        res = self.answer(image_or_path, q)
        return {
            "caption": res["answer"],
            "confidence": res["confidence"],
            "question_category": "captioning",
            "is_finetuned": self.is_finetuned(),
            "model_source": res["model_source"]
        }

    def grounded_respond(
        self,
        image_or_path: Union[str, Image.Image, np.ndarray],
        query: str,
        tool_outputs: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        Executes grounded multimodal reasoning by conditioning BLIP-VQA visual generation
        with upstream telemetry from YOLOv8-OBB detections, EuroSAT classification,
        NDWI water masks, and deterministic GIS metrics.
        """
        tool_outputs = tool_outputs or {}

        # 1. Generate direct visual perception from BLIP
        vqa_res = self.answer(image_or_path, query)
        visual_answer = vqa_res["answer"]
        visual_conf = vqa_res["confidence"]

        # 2. Extract upstream tool telemetry for grounded reasoning
        yolo_dets = tool_outputs.get("detections", {})
        det_count = yolo_dets.get("total_detections", 0) if isinstance(yolo_dets, dict) else 0
        det_summary = yolo_dets.get("class_summary", {}) if isinstance(yolo_dets, dict) else {}

        eurosat = tool_outputs.get("classification", {})
        dom_land = eurosat.get("dominant_class", None) if isinstance(eurosat, dict) else None

        gis_info = tool_outputs.get("gis", {})
        area_ha = gis_info.get("area_ha", None) if isinstance(gis_info, dict) else None
        gsd_m = gis_info.get("gsd_m", None) if isinstance(gis_info, dict) else None

        # 3. Formulate grounded narrative combining vision + physical telemetry
        narrative_parts = [f"Visual AI Assessment: {visual_answer}."]

        if dom_land:
            narrative_parts.append(f"Land cover is predominantly {dom_land}.")

        if det_count > 0:
            breakdown = ", ".join([f"{k}: {v}" for k, v in det_summary.items()])
            narrative_parts.append(f"Detected {det_count} oriented aerial targets ({breakdown}).")

        if area_ha:
            narrative_parts.append(f"Scene encompasses {area_ha:,.1f} hectares.")

        if gsd_m:
            narrative_parts.append(f"Sensor GSD is ~{gsd_m:.2f} m/px.")

        full_grounded_answer = " ".join(narrative_parts)

        return {
            "query": query,
            "visual_perception": visual_answer,
            "grounded_answer": full_grounded_answer,
            "confidence": visual_conf,
            "question_category": vqa_res.get("question_category", "general"),
            "is_finetuned": self.is_finetuned(),
            "model_source": vqa_res["model_source"],
            "tool_telemetry": {
                "dominant_land_use": dom_land,
                "target_detections": det_summary,
                "surface_area_ha": area_ha,
                "gsd_resolution_m": gsd_m
            }
        }


def get_vlm_model(model_path: Optional[str] = None) -> SatQueryVQA:
    """Returns the cached singleton instance of SatQueryVQA."""
    global _VLM_INSTANCE
    if _VLM_INSTANCE is None:
        _VLM_INSTANCE = SatQueryVQA(model_path=model_path)
    return _VLM_INSTANCE
