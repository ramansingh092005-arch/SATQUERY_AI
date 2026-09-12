"""
SatQuery AI — Phase 8: Reliability & Factuality Layer.
Provides Natural Language Inference (NLI) verification, numerical fact-checking,
and automated hallucination suppression for remote-sensing VLM and conversational outputs.
"""
import re
import math
import time
import logging
from typing import Dict, Any, List, Optional, Tuple

logger = logging.getLogger("satquery.reliability.verifier")

_NLI_PIPELINE = None
_NLI_LOAD_ATTEMPTED = False


class ReliabilityVerifier:
    """
    Validates that model-generated answers are mathematically and semantically entailed
    by the upstream computer vision, GIS, and change detection evidence bundles.
    """

    def __init__(self, use_ml_nli: bool = False):
        # Only enable ML transformer if explicitly opted in or local checkpoint configured
        import os
        env_opt_in = os.getenv("USE_TRANSFORMERS_NLI", "false").lower() in ("true", "1")
        self.use_ml_nli = use_ml_nli or env_opt_in
        self.nli_model = None
        if self.use_ml_nli:
            self._init_nli_model()

    def _init_nli_model(self):
        """Attempts to load a lightweight cross-encoder or NLI pipeline for zero-shot inference."""
        global _NLI_PIPELINE, _NLI_LOAD_ATTEMPTED
        if _NLI_LOAD_ATTEMPTED:
            self.nli_model = _NLI_PIPELINE
            return

        _NLI_LOAD_ATTEMPTED = True
        try:
            import os
            from transformers import pipeline
            model_name = os.getenv("NLI_MODEL_PATH", "cross-encoder/nli-deberta-v3-small")
            logger.info(f"Initializing zero-shot NLI pipeline ({model_name}) for Phase 8 Reliability...")
            _NLI_PIPELINE = pipeline(
                "text-classification",
                model=model_name,
                top_k=None,
                device="cpu"
            )
            self.nli_model = _NLI_PIPELINE
            logger.info("Phase 8 NLI pipeline successfully loaded.")
        except Exception as e:
            logger.info(
                f"Transformer NLI bypassed ({e}). Using deterministic semantic and numerical fact-checking engine."
            )
            _NLI_PIPELINE = None
            self.nli_model = None


    def extract_claims(self, text: str) -> Dict[str, Any]:
        """
        Extracts factual, numerical, and categorical claims from a candidate answer.
        """
        claims = {
            "counts": {},          # class -> count
            "areas_ha": [],        # list of detected hectare numbers
            "areas_sq_km": [],     # list of square km numbers
            "dominant_classes": [],# claimed LULC classes
            "raw_numbers": []      # all standalone numeric mentions
        }

        if not text:
            return claims

        # Extract counts (e.g. "Detected 14 ships", "3 airplanes", "0 changes")
        count_matches = re.findall(
            r"\b(\d+)\s+([a-zA-Z_\-]+(?:\s+[a-zA-Z_\-]+)?)\b",
            text,
            flags=re.IGNORECASE
        )
        for num_str, label in count_matches:
            try:
                n = int(num_str)
                lbl = label.lower().strip()
                # Exclude units and time indicators
                if lbl not in [
                    "hectares", "ha", "km", "km2", "m", "meters", "degrees",
                    "channels", "bands", "percent", "%", "years", "seconds", "ms"
                ]:
                    claims["counts"][lbl] = n
            except ValueError:
                pass

        # Extract area in hectares
        ha_matches = re.findall(
            r"([\d,]+(?:\.\d+)?)\s*(?:hectares|ha)\b",
            text,
            flags=re.IGNORECASE
        )
        for m in ha_matches:
            val = float(m.replace(",", ""))
            claims["areas_ha"].append(val)

        # Extract area in sq km
        km_matches = re.findall(
            r"([\d,]+(?:\.\d+)?)\s*(?:km²|sq\s*km|square\s*kilometers?)\b",
            text,
            flags=re.IGNORECASE
        )
        for m in km_matches:
            val = float(m.replace(",", ""))
            claims["areas_sq_km"].append(val)

        # Extract dominant class mentions (EuroSAT classes)
        eurosat_candidates = [
            "AnnualCrop", "Forest", "HerbaceousVegetation", "Highway",
            "Industrial", "Pasture", "PermanentCrop", "Residential", "River", "SeaLake"
        ]
        for c in eurosat_candidates:
            if re.search(rf"\b{c}\b", text, flags=re.IGNORECASE):
                claims["dominant_classes"].append(c)

        # All standalone numbers
        nums = re.findall(r"\b\d+(?:\.\d+)?\b", text)
        claims["raw_numbers"] = [float(n) for n in nums]

        return claims

    def construct_evidence_premise(
        self,
        intent: str,
        execution_data: Dict[str, Any],
        image_metadata: Optional[Any] = None
    ) -> str:
        """
        Synthesizes an unambiguous ground-truth factual premise text from the execution data.
        """
        premises = []

        if intent == "detect":
            total = execution_data.get("total_detections", 0)
            class_sum = execution_data.get("class_summary", {})
            suppressed = execution_data.get("suppressed_summary", {})
            if total == 0:
                premises.append("Computer vision detected 0 target objects.")
            else:
                items = [f"{v} {k}" for k, v in class_sum.items()]
                premises.append(f"Oriented object detector confirmed {total} detections: {', '.join(items)}.")
            if sum(suppressed.values()) > 0:
                sup_items = [f"{v} {k}" for k, v in suppressed.items()]
                premises.append(f"Physical size guards suppressed {sum(suppressed.values())} unphysical false positives ({', '.join(sup_items)}).")

        elif intent == "gis_measure":
            ha = execution_data.get("area_hectares")
            sq_km = execution_data.get("area_sq_km")
            gsd = execution_data.get("gsd_m")
            utm = execution_data.get("utm_crs")
            if ha is not None:
                premises.append(f"Deterministic UTM geometry calculation reports surface area of {ha:.2f} hectares ({sq_km:.3f} square kilometers).")
            if gsd:
                premises.append(f"Sensor ground sample distance is {gsd:.2f} meters per pixel.")
            if utm:
                premises.append(f"Projected coordinate reference system is {utm}.")

        elif intent == "classify":
            dom = execution_data.get("dominant_class", "Unknown")
            conf = execution_data.get("confidence", 0.0)
            premises.append(f"EuroSAT scene classification identified dominant land cover as {dom} with {conf * 100:.1f}% probability.")

        elif intent == "change":
            total_feat = execution_data.get("total_features", 0)
            ch_ha = execution_data.get("hectares_changed", 0.0)
            if total_feat == 0:
                premises.append("Bi-temporal Siamese U-Net detected zero significant land-cover changes.")
            else:
                premises.append(f"Bi-temporal Siamese U-Net detected {total_feat} change clusters covering {ch_ha:.2f} hectares.")

        elif intent == "vqa_caption":
            # Include VLM raw observation and any attached telemetry
            if "dominant_class" in execution_data:
                dom = execution_data.get("dominant_class")
                premises.append(f"Satellite terrain classification identifies {dom}.")
            if "area_hectares" in execution_data:
                ha = execution_data.get("area_hectares")
                premises.append(f"Scene spans {ha:.1f} hectares.")

        # Fallback if empty
        if not premises:
            premises.append("Satellite imagery telemetry loaded and verified.")

        return " ".join(premises)

    def verify(
        self,
        query: str,
        answer: str,
        intent: str,
        execution_result: Optional[Dict[str, Any]] = None,
        image_metadata: Optional[Any] = None
    ) -> Dict[str, Any]:
        """
        Conducts full factuality and NLI entailment verification on a candidate answer.
        Returns:
            Dict containing:
                - verdict: "ENTAILED" | "PARTIALLY_SUPPORTED" | "CONTRADICTION" | "HALLUCINATION_DETECTED"
                - entailment_score: float in [0.0, 1.0]
                - hallucination_detected: bool
                - claims_verified: List of verified claim items
                - verified_answer: str (sanitized answer with corrections if hallucination detected)
                - premise: str (constructed evidence premise)
                - latency_ms: float
        """
        start_time = time.perf_counter()
        exec_payload = execution_result or {}
        exec_data = exec_payload.get("data", exec_payload)

        # 1. Construct Ground-Truth Evidence Premise
        premise = self.construct_evidence_premise(intent, exec_data, image_metadata)

        # 2. Extract explicit claims from candidate answer
        claims = self.extract_claims(answer)

        # 3. Deterministic Numerical & Categorical Consistency Audit
        audit_items = []
        contradictions = []

        # (a) Check Detection Counts
        if intent == "detect":
            gt_total = exec_data.get("total_detections", 0)
            gt_classes = {k.lower(): v for k, v in exec_data.get("class_summary", {}).items()}

            # If user text claims specific counts
            if claims["counts"]:
                for claimed_cls, claimed_cnt in claims["counts"].items():
                    # Match against target classes
                    matched_gt = None
                    for gt_c, gt_v in gt_classes.items():
                        if gt_c in claimed_cls or claimed_cls in gt_c:
                            matched_gt = (gt_c, gt_v)
                            break

                    if matched_gt:
                        gt_c, gt_v = matched_gt
                        if claimed_cnt == gt_v:
                            audit_items.append({
                                "claim": f"{claimed_cnt} {claimed_cls}",
                                "ground_truth": f"{gt_v} {gt_c}",
                                "status": "VERIFIED"
                            })
                        else:
                            contradictions.append(
                                f"Count mismatch for '{claimed_cls}': candidate answer claimed {claimed_cnt}, but detector verified {gt_v}."
                            )
                            audit_items.append({
                                "claim": f"{claimed_cnt} {claimed_cls}",
                                "ground_truth": f"{gt_v} {gt_c}",
                                "status": "CONTRADICTION"
                            })
                    else:
                        # Claimed an object class that doesn't exist in detections (ground truth count is 0)
                        if claimed_cnt > 0:
                            contradictions.append(
                                f"Detection hallucination: answer claimed {claimed_cnt} {claimed_cls}, but zero were verified in ground truth."
                            )
                            audit_items.append({
                                "claim": f"{claimed_cnt} {claimed_cls}",
                                "ground_truth": f"0 {claimed_cls}",
                                "status": "HALLUCINATED_OBJECT"
                            })


            # Check if answer claims detections when gt_total == 0
            if gt_total == 0 and re.search(r"\b(detected|found|identified)\s+(\d+)\b", answer, flags=re.IGNORECASE):
                m = re.search(r"\b(detected|found|identified)\s+(\d+)\b", answer, flags=re.IGNORECASE)
                cnt = int(m.group(2))
                if cnt > 0:
                    contradictions.append(f"Answer asserted {cnt} detections, but ground-truth detector found 0.")

        # (b) Check GIS Surface Area Claims
        if intent == "gis_measure":
            gt_ha = exec_data.get("area_hectares")
            if gt_ha is not None and claims["areas_ha"]:
                for claimed_ha in claims["areas_ha"]:
                    rel_err = abs(claimed_ha - gt_ha) / max(gt_ha, 1e-4)
                    if rel_err <= 0.05:  # Within 5% tolerance
                        audit_items.append({
                            "claim": f"{claimed_ha:.2f} ha",
                            "ground_truth": f"{gt_ha:.2f} ha",
                            "status": "VERIFIED"
                        })
                    else:
                        contradictions.append(
                            f"Area calculation conflict: claimed {claimed_ha:.2f} ha differs from UTM verified {gt_ha:.2f} ha by {rel_err * 100:.1f}%."
                        )
                        audit_items.append({
                            "claim": f"{claimed_ha:.2f} ha",
                            "ground_truth": f"{gt_ha:.2f} ha",
                            "status": "CONTRADICTION"
                        })

        # (c) Check Change Detection Claims
        if intent == "change":
            gt_feat = exec_data.get("total_features", 0)
            gt_ch_ha = exec_data.get("hectares_changed", 0.0)
            if gt_feat == 0 and re.search(r"\b(\d+)\s+(?:changes?|clusters?|buildings?)\b", answer, flags=re.IGNORECASE):
                m = re.search(r"\b(\d+)\s+(?:changes?|clusters?|buildings?)\b", answer, flags=re.IGNORECASE)
                cnt = int(m.group(1))
                if cnt > 0:
                    contradictions.append(f"Change detection asserted {cnt} changes, but Siamese U-Net verified 0 changes.")

        # 4. Semantic / NLI Entailment Scoring
        entailment_score, nli_label = self._compute_nli(premise=premise, hypothesis=answer)

        # 5. Verdict Resolution
        hallucination_detected = len(contradictions) > 0
        if hallucination_detected:
            verdict = "HALLUCINATION_DETECTED"
            entailment_score = min(entailment_score, 0.25)
        elif audit_items and all(item["status"] == "VERIFIED" for item in audit_items):
            # All extracted numerical/GIS claims explicitly matched ground truth
            verdict = "ENTAILED"
            entailment_score = max(entailment_score, 0.95)
        elif entailment_score >= 0.70:
            verdict = "ENTAILED"
        elif entailment_score >= 0.40:
            verdict = "PARTIALLY_SUPPORTED"
        else:
            verdict = "UNSUPPORTED"

        # 6. Automated Answer Sanitizer (Hallucination suppression)
        verified_answer = answer
        if hallucination_detected:
            correction_note = " | ".join(contradictions)
            if intent == "detect":
                gt_total = exec_data.get("total_detections", 0)
                class_sum = exec_data.get("class_summary", {})
                if gt_total == 0:
                    corrected_core = "No target objects detected in this satellite raster."
                else:
                    breakdown = ", ".join([f"{k}: {v}" for k, v in class_sum.items()])
                    corrected_core = f"Detected {gt_total} oriented aerial objects ({breakdown})."
                verified_answer = (
                    f"⚠️ [Phase 8 Verified Correction]: {corrected_core} "
                    f"(Original output suppressed due to contradiction: {correction_note})"
                )
            elif intent == "gis_measure":
                gt_ha = exec_data.get("area_hectares", 0.0)
                gt_km2 = exec_data.get("area_sq_km", 0.0)
                verified_answer = (
                    f"⚠️ [Phase 8 Verified Correction]: Certified deterministic surface area is {gt_ha:,.1f} ha ({gt_km2:.2f} km²). "
                    f"(Original output corrected: {correction_note})"
                )
            elif intent == "change":
                gt_feat = exec_data.get("total_features", 0)
                gt_ch_ha = exec_data.get("hectares_changed", 0.0)
                verified_answer = (
                    f"⚠️ [Phase 8 Verified Correction]: Bi-temporal Siamese analysis confirms {gt_feat} change clusters ({gt_ch_ha:.2f} ha). "
                    f"(Original output corrected: {correction_note})"
                )

        latency_ms = (time.perf_counter() - start_time) * 1000.0

        return {
            "verdict": verdict,
            "entailment_score": round(entailment_score, 3),
            "hallucination_detected": hallucination_detected,
            "contradictions": contradictions,
            "claims_verified": audit_items,
            "verified_answer": verified_answer,
            "raw_answer": answer,
            "premise": premise,
            "latency_ms": round(latency_ms, 2)
        }

    def _compute_nli(self, premise: str, hypothesis: str) -> Tuple[float, str]:
        """
        Computes directional NLI entailment score between evidence premise and answer hypothesis.
        Uses transformer pipeline if available, otherwise pure semantic token similarity.
        """
        if self.nli_model is not None:
            try:
                res = self.nli_model(f"{premise} </s></s> {hypothesis}")
                scores = {item["label"].lower(): item["score"] for item in res}
                ent_score = scores.get("entailment", 0.5)
                contra_score = scores.get("contradiction", 0.0)
                net_score = max(0.0, ent_score - contra_score)
                label = "entailed" if ent_score > 0.6 else ("contradiction" if contra_score > 0.5 else "neutral")
                return net_score, label
            except Exception as e:
                logger.debug(f"Transformers NLI failed ({e}), falling back to deterministic semantic matcher.")

        # Deterministic Semantic Entailment Engine:
        # Analyzes overlap of salient semantic entities, numbers, and polarity.
        def stem(w: str) -> str:
            w = w.lower()
            if len(w) > 4 and w.endswith("ing"): return w[:-3]
            if len(w) > 4 and w.endswith("ed"): return w[:-2]
            if len(w) > 3 and w.endswith("es"): return w[:-2]
            if len(w) > 3 and w.endswith("s"): return w[:-1]
            return w

        p_words = set(stem(w) for w in re.findall(r"\b\w{3,}\b", premise.lower()))
        h_words = set(stem(w) for w in re.findall(r"\b\w{3,}\b", hypothesis.lower()))

        if not h_words:
            return 1.0, "entailed"

        overlap = p_words.intersection(h_words)
        jaccard = len(overlap) / float(len(h_words))

        # Check negation contradictions (e.g. "zero" vs positive count)
        p_has_zero = bool(re.search(r"\b(0|zero|none|no\s+target)\b", premise.lower()))
        h_has_positive = bool(re.search(r"\b([1-9]\d*)\b", hypothesis.lower()))

        if p_has_zero and h_has_positive:
            return 0.15, "contradiction"

        # Baseline confidence mapped from semantic agreement
        entailment = min(1.0, 0.60 + jaccard * 0.40)
        label = "entailed" if entailment >= 0.7 else "neutral"
        return entailment, label



_VERIFIER_INSTANCE: Optional[ReliabilityVerifier] = None


def get_reliability_verifier() -> ReliabilityVerifier:
    """Singleton getter for ReliabilityVerifier."""
    global _VERIFIER_INSTANCE
    if _VERIFIER_INSTANCE is None:
        _VERIFIER_INSTANCE = ReliabilityVerifier(use_ml_nli=False)
    return _VERIFIER_INSTANCE

