"""
Phase 5 Automated Verification Suite — Multimodal VLM Grounded Reasoning (BLIP-VQA).
Verifies:
1. VLM initialization & device resolution (CPU / CUDA)
2. Direct raster-to-PIL conversion with percentile stretching
3. SatQueryVQA answer generation and token confidence scoring
4. Scene captioning & grounded reasoning conditioned on upstream tool outputs
5. FastAPI endpoints: GET /vlm/status, POST /vlm/answer, POST /vlm/caption, POST /vlm/respond
6. End-to-end natural language query execution with VLM integration
"""
import os
import sys
import glob
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("test_phase5")


def main():
    print("=" * 60)
    print("       SATQUERY AI — PHASE 5 VERIFICATION SUITE       ")
    print("       Multimodal Remote Sensing VLM (BLIP-VQA)       ")
    print("=" * 60)

    # 1. Test VLM Module Direct Loading
    print("\n[1] Testing SatQueryVQA model initialization...")
    try:
        from app.modules.vlm.model import get_vlm_model, raster_to_pil
        vlm = get_vlm_model()
        print(f"    [+] Active Device: {vlm.device}")
        print(f"    [+] Model Path: {vlm.resolved_path}")
        print(f"    [+] VRSBench Fine-Tuned: {vlm.is_finetuned()}")
        print("    [PASS] SatQueryVQA loaded successfully!")
    except Exception as e:
        print(f"    [FAIL] Could not initialize SatQueryVQA: {e}")
        sys.exit(1)

    # 2. Find a test GeoTIFF in data/
    print("\n[2] Testing raster preprocessing (GeoTIFF to normalized RGB PIL)...")
    data_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
    tifs = glob.glob(os.path.join(data_dir, "*.tif")) + glob.glob(os.path.join(data_dir, "*.tiff"))
    if not tifs:
        print("    [FAIL] No sample GeoTIFF files found in data/")
        sys.exit(1)

    sample_tif = tifs[0]
    print(f"    [+] Testing with raster: {os.path.basename(sample_tif)}")
    try:
        pil_img = raster_to_pil(sample_tif)
        print(f"    [+] PIL Image Mode: {pil_img.mode}, Size: {pil_img.size}")
        print("    [PASS] Multi-band GeoTIFF conversion verified!")
    except Exception as e:
        print(f"    [FAIL] GeoTIFF conversion failed: {e}")
        sys.exit(1)

    # 3. Direct VQA Inference
    print("\n[3] Testing VLM Visual Question Answering (VQA)...")
    test_question = "What is visible in this satellite view?"
    try:
        ans_res = vlm.answer(sample_tif, test_question)
        print(f"    Question: \"{ans_res['question']}\"")
        print(f"    Answer:   \"{ans_res['answer']}\"")
        print(f"    Confidence: {ans_res['confidence']} ({int(ans_res['confidence']*100)}%)")
        print(f"    Model:    {ans_res['model_source']}")
        assert len(ans_res["answer"]) > 0, "Empty answer returned"
        assert 0.0 <= ans_res["confidence"] <= 1.0, "Confidence out of bounds"
        print("    [PASS] Direct VQA generation verified!")
    except Exception as e:
        print(f"    [FAIL] VQA generation failed: {e}")
        sys.exit(1)

    # 4. Direct Captioning & Grounded Reasoning
    print("\n[4] Testing Scene Captioning & Grounded Multimodal Reasoning...")
    try:
        cap_res = vlm.caption(sample_tif)
        print(f"    Caption: \"{cap_res['caption']}\" (Conf: {cap_res['confidence']})")

        mock_tool_outputs = {
            "detections": {"total_detections": 3, "class_summary": {"small vehicle": 3}},
            "classification": {"dominant_class": "Residential", "confidence": 0.82},
            "gis": {"area_ha": 42.5, "gsd_m": 0.5}
        }
        grounded_res = vlm.grounded_respond(sample_tif, "Assess this scene", mock_tool_outputs)
        print(f"    Grounded Narrative:\n    --> {grounded_res['grounded_answer']}")
        assert "Residential" in grounded_res["grounded_answer"], "Missing land-use context in grounded answer"
        print("    [PASS] Grounded reasoning synthesis verified!")
    except Exception as e:
        print(f"    [FAIL] Grounded reasoning failed: {e}")
        sys.exit(1)

    # 5. FastAPI Endpoints Testing with TestClient
    print("\n[5] Testing FastAPI /vlm/ endpoints via TestClient...")
    try:
        from fastapi.testclient import TestClient
        from app.main import app

        client = TestClient(app)

        # GET /vlm/status
        st_resp = client.get("/vlm/status")
        assert st_resp.status_code == 200, f"Status failed: {st_resp.text}"
        print(f"    [+] GET /vlm/status -> {st_resp.json()}")

        # POST /vlm/answer with direct raster_path
        ans_payload = {"raster_path": sample_tif, "question": "What type of land is shown?"}
        ans_resp = client.post("/vlm/answer", json=ans_payload)
        assert ans_resp.status_code == 200, f"Answer failed: {ans_resp.text}"
        ans_json = ans_resp.json()
        print(f"    [+] POST /vlm/answer -> \"{ans_json.get('answer')}\" ({ans_json.get('confidence')})")

        # POST /vlm/caption
        cap_payload = {"raster_path": sample_tif}
        cap_resp = client.post("/vlm/caption", json=cap_payload)
        assert cap_resp.status_code == 200, f"Caption failed: {cap_resp.text}"
        cap_json = cap_resp.json()
        print(f"    [+] POST /vlm/caption -> \"{cap_json.get('caption')}\"")

        # POST /vlm/respond
        resp_payload = {
            "query": "Evaluate environmental layout",
            "raster_path": sample_tif,
            "tool_outputs": mock_tool_outputs
        }
        resp_res = client.post("/vlm/respond", json=resp_payload)
        assert resp_res.status_code == 200, f"Respond failed: {resp_res.text}"
        resp_json = resp_res.json()
        print(f"    [+] POST /vlm/respond -> Grounded response generated successfully.")

        print("    [PASS] All /vlm/ API endpoints verified!")
    except Exception as e:
        print(f"    [FAIL] API endpoint verification failed: {e}")
        sys.exit(1)

    # 6. End-to-End Query Execution Flow
    print("\n[6] Testing End-to-End Natural Language Query Dispatch with VLM...")
    try:
        query_payload = {
            "query": "Describe what is visible in this satellite view and summarize terrain"
        }
        query_resp = client.post("/query/execute", json=query_payload)
        assert query_resp.status_code == 200, f"Query execute failed: {query_resp.text}"
        q_data = query_resp.json()
        print(f"    [+] Intent: {q_data.get('intent')}")
        print(f"    [+] Conversational Answer:\n        {q_data.get('answer')}")
        print(f"    [+] Key Findings: {q_data.get('key_findings')}")

        exec_res = q_data.get("execution_result", {})
        data_res = exec_res.get("data", {})
        assert "vlm_answer" in data_res, "vlm_answer missing from execution_result.data"
        print(f"    [+] VLM Answer in Telemetry: \"{data_res.get('vlm_answer')}\" ({data_res.get('vlm_source')})")

        print("    [PASS] End-to-end VLM query execution verified!")
    except Exception as e:
        print(f"    [FAIL] End-to-end query execution failed: {e}")
        sys.exit(1)

    print("\n" + "=" * 60)
    print(" [ALL TESTS PASSED] Phase 5 Multimodal VLM is 100% OPERATIONAL! ")
    print("=" * 60)


if __name__ == "__main__":
    main()
