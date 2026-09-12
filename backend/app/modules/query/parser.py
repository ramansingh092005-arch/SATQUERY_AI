"""
SatQuery AI — Natural Language Query Parser & Intent Classifier.
Converts free-text user queries into structured geospatial & vision task execution plans.
Combines semantic embedding matching (Sentence-Transformers) with rule-based entity extraction.
"""
import re
import logging
from typing import Dict, Any, List, Optional, Tuple
import numpy as np
try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
    HAS_SKLEARN = True
except Exception as e:
    logging.getLogger("satquery.query.parser").warning(
        f"scikit-learn / scipy unavailable ({e}). Using built-in lightweight pure-Python TF-IDF."
    )
    HAS_SKLEARN = False

from app.modules.query.intents import INTENTS

logger = logging.getLogger("satquery.query.parser")

_PARSER_INSTANCE: Optional["QueryParser"] = None


class SimpleTfidfVectorizer:
    """
    Zero-dependency, pure-Python/NumPy n-gram TF-IDF vectorizer fallback.
    Prevents crash on systems where scipy C-extensions are blocked by OS security policy.
    """
    def __init__(self, ngram_range=(1, 2)):
        self.ngram_range = ngram_range
        self.vocabulary: Dict[str, int] = {}
        self.idf: np.ndarray = np.array([])
        self.doc_vectors: Optional[np.ndarray] = None

    def _tokenize(self, text: str) -> List[str]:
        words = re.findall(r"\b\w+\b", text.lower())
        tokens = []
        min_n, max_n = self.ngram_range
        for n in range(min_n, max_n + 1):
            for i in range(len(words) - n + 1):
                tokens.append(" ".join(words[i:i + n]))
        return tokens

    def fit_transform(self, raw_documents: List[str]) -> np.ndarray:
        from collections import Counter
        doc_tokens = [self._tokenize(doc) for doc in raw_documents]
        vocab_set = set()
        for tokens in doc_tokens:
            vocab_set.update(tokens)
        self.vocabulary = {term: idx for idx, term in enumerate(sorted(vocab_set))}

        num_docs = len(raw_documents)
        df = np.zeros(len(self.vocabulary), dtype=np.float32)
        for tokens in doc_tokens:
            unique_terms = set(tokens)
            for t in unique_terms:
                df[self.vocabulary[t]] += 1.0

        # Smooth IDF: log((1 + N) / (1 + df)) + 1
        self.idf = np.log((1.0 + num_docs) / (1.0 + df)) + 1.0

        # Transform docs
        vectors = np.zeros((num_docs, len(self.vocabulary)), dtype=np.float32)
        for i, tokens in enumerate(doc_tokens):
            counts = Counter(tokens)
            for t, count in counts.items():
                col = self.vocabulary[t]
                vectors[i, col] = count * self.idf[col]
            norm = np.linalg.norm(vectors[i])
            if norm > 0:
                vectors[i] /= norm

        self.doc_vectors = vectors
        return vectors

    def transform(self, raw_documents: List[str]) -> np.ndarray:
        from collections import Counter
        num_docs = len(raw_documents)
        vectors = np.zeros((num_docs, len(self.vocabulary)), dtype=np.float32)
        for i, doc in enumerate(raw_documents):
            tokens = self._tokenize(doc)
            counts = Counter(tokens)
            for t, count in counts.items():
                if t in self.vocabulary:
                    col = self.vocabulary[t]
                    vectors[i, col] = count * self.idf[col]
            norm = np.linalg.norm(vectors[i])
            if norm > 0:
                vectors[i] /= norm
        return vectors

    def similarity(self, query: str, matrix: np.ndarray) -> np.ndarray:
        q_vec = self.transform([query])[0]
        q_norm = np.linalg.norm(q_vec)
        if q_norm == 0 or matrix.size == 0:
            return np.zeros(matrix.shape[0], dtype=np.float32)
        return np.dot(matrix, q_vec)


class QueryParser:
    def __init__(self):
        logger.info("Initializing SatQuery AI Natural Language Query Parser...")
        self.intents = INTENTS
        self.intent_keys = list(INTENTS.keys())

        # Compile flat corpus of intent examples for semantic retrieval
        self.corpus_texts: List[str] = []
        self.corpus_labels: List[str] = []

        for intent_name, intent_data in self.intents.items():
            for ex in intent_data.get("examples", []):
                self.corpus_texts.append(ex.lower())
                self.corpus_labels.append(intent_name)
            # Add description keywords
            for kw in intent_data.get("keywords", []):
                self.corpus_texts.append(f"{kw} {intent_name}".lower())
                self.corpus_labels.append(intent_name)

        # Fallback fast TF-IDF vectorizer (guaranteed instant & offline)
        if HAS_SKLEARN:
            self.tfidf_vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
            self.tfidf_matrix = self.tfidf_vectorizer.fit_transform(self.corpus_texts)
        else:
            self.tfidf_vectorizer = SimpleTfidfVectorizer(ngram_range=(1, 2))
            self.tfidf_matrix = self.tfidf_vectorizer.fit_transform(self.corpus_texts)

        # Lazy-loaded transformer model
        self.st_model = None
        self.st_embeddings = None
        self._init_transformer()

    def _init_transformer(self):
        """Attempts to load SentenceTransformer for neural embedding similarity."""
        try:
            from sentence_transformers import SentenceTransformer
            # Use ultra-compact, fast all-MiniLM-L6-v2
            logger.info("Loading sentence-transformers/all-MiniLM-L6-v2 for semantic query parsing...")
            self.st_model = SentenceTransformer("all-MiniLM-L6-v2")
            self.st_embeddings = self.st_model.encode(self.corpus_texts, convert_to_numpy=True, normalize_embeddings=True)
            logger.info("SentenceTransformer initialized successfully!")
        except Exception as e:
            logger.warning(f"Could not load SentenceTransformer ({e}). Falling back to high-speed TF-IDF semantic router.")
            self.st_model = None
            self.st_embeddings = None

    def extract_entities(self, text: str) -> Dict[str, Any]:
        """
        Extracts structured remote-sensing entities from text using regex & patterns:
        - target_class: e.g. 'ship', 'plane', 'water', 'vegetation', 'building'
        - dates: e.g. ['2023', '2024']
        - threshold: e.g. 0.35 from 'confidence 0.35' or 'threshold 40%'
        - top_k: e.g. 5 from 'top 5'
        - unit: e.g. 'hectares', 'm2'
        """
        text_lower = text.lower()
        entities: Dict[str, Any] = {
            "target_classes": [],
            "dates": [],
            "confidence_threshold": None,
            "top_k": None,
            "metric_units": []
        }

        # 1. Target Classes with synonym mapping
        SYNONYMS = {
            "airplane": "plane",
            "airplanes": "plane",
            "aircraft": "plane",
            "aircrafts": "plane",
            "aeroplane": "plane",
            "boat": "ship",
            "boats": "ship",
            "vessel": "ship",
            "vessels": "ship",
            "car": "small vehicle",
            "cars": "small vehicle",
            "truck": "large vehicle",
            "trucks": "large vehicle",
            "lake": "water",
            "lakes": "water",
            "river": "water",
            "rivers": "water",
            "ocean": "water",
            "sea": "water",
            "reservoir": "water",
            "canopy": "vegetation",
            "greenery": "vegetation"
        }

        all_classes = set()
        for i_data in self.intents.values():
            all_classes.update(i_data.get("classes", []))

        matched_classes = set()
        for c in sorted(all_classes, key=lambda x: -len(x)):
            if len(c) < 3 or c in ["all", "scene", "general", "area"]:
                continue
            pattern = rf"\b{re.escape(c)}s?\b"
            if re.search(pattern, text_lower):
                canonical = SYNONYMS.get(c, c)
                matched_classes.add(canonical)

        # Check explicit synonyms in text
        for syn, canonical in SYNONYMS.items():
            if re.search(rf"\b{re.escape(syn)}\b", text_lower):
                matched_classes.add(canonical)

        entities["target_classes"] = sorted(list(matched_classes))

        # 2. Dates / Years (e.g., 1990 to 2030)
        years = re.findall(r"\b(19\d\d|20\d\d)\b", text_lower)
        if years:
            entities["dates"] = sorted(list(set(years)))

        # 3. Confidence Threshold (e.g., "0.35", "confidence 0.4", "threshold 40%", "conf 30%")
        th_match = re.search(r"(?:confidence|threshold|conf)\s*(?:of|>=|>|=)?\s*([0-1]?\.\d+|\d{1,2}%)", text_lower)
        if th_match:
            raw_val = th_match.group(1)
            if "%" in raw_val:
                entities["confidence_threshold"] = float(raw_val.replace("%", "")) / 100.0
            else:
                entities["confidence_threshold"] = float(raw_val)

        # 4. Top K (e.g., "top 3", "top 5")
        top_match = re.search(r"\btop\s*(\d+)\b", text_lower)
        if top_match:
            entities["top_k"] = int(top_match.group(1))

        # 5. Units (hectares, square meters, acres)
        if re.search(r"\b(hectare|hectares|ha)\b", text_lower):
            entities["metric_units"].append("hectares")
        if re.search(r"\b(m2|sq\s*m|square\s*meters?)\b", text_lower):
            entities["metric_units"].append("square_meters")

        return entities

    def classify_intent(self, text: str) -> Tuple[str, float, str]:
        """
        Classifies query intent using an ensemble of:
        1. Neural embedding cosine similarity (SentenceTransformer)
        2. TF-IDF n-gram cosine similarity
        3. Keyword / lexical rule-boosters
        Returns (intent_key, confidence, router_engine).
        """
        query_clean = text.strip().lower()
        scores = {k: 0.0 for k in self.intent_keys}
        engine = "rule_keyword"

        # 1. Neural Transformer matching (if loaded)
        if self.st_model is not None and self.st_embeddings is not None:
            try:
                q_emb = self.st_model.encode([query_clean], convert_to_numpy=True, normalize_embeddings=True)[0]
                cos_sims = np.dot(self.st_embeddings, q_emb)
                # Max score per intent
                for label, sim in zip(self.corpus_labels, cos_sims):
                    if sim > scores[label]:
                        scores[label] = float(sim)
                engine = "sentence_transformers_minilm"
            except Exception as e:
                logger.warning(f"Error during transformer inference: {e}")

        # 2. TF-IDF matching (as primary or ensemble booster)
        if HAS_SKLEARN:
            q_vec = self.tfidf_vectorizer.transform([query_clean])
            tfidf_sims = cosine_similarity(q_vec, self.tfidf_matrix)[0]
        else:
            tfidf_sims = self.tfidf_vectorizer.similarity(query_clean, self.tfidf_matrix)
        for label, sim in zip(self.corpus_labels, tfidf_sims):
            scores[label] = max(scores[label], float(sim))
            if engine != "sentence_transformers_minilm":
                engine = "tfidf_cosine"

        # 3. Rule-based / Keyword boosts
        for intent_name, intent_data in self.intents.items():
            kws = intent_data.get("keywords", [])
            for kw in kws:
                pattern = rf"\b{re.escape(kw)}\b"
                if re.search(pattern, query_clean):
                    scores[intent_name] += 0.22

        # Special remote sensing disambiguations:
        # If "change" / "compare" is in query, strongly prioritize change detection
        if re.search(r"\b(change|changes|compare|before\s+and\s+after|bitemporal)\b", query_clean):
            scores["change"] += 0.45

        # If water/vegetation/ndwi/ndvi without change, boost segment
        if re.search(r"\b(ndwi|ndvi|water\s*body|vegetation|canopy|greenery)\b", query_clean):
            scores["segment"] += 0.35

        # If ship, plane, aircraft, vehicle, boost detect
        if re.search(r"\b(ship|boat|vessel|plane|aircraft|airplane|vehicle|truck|car|tank|dock)\b", query_clean):
            scores["detect"] += 0.35

        # If classify, land use, residential, industrial, boost classify
        if re.search(r"\b(classify|land\s*use|land\s*cover|residential|industrial|farmland|crop)\b", query_clean):
            scores["classify"] += 0.35

        # If gis_measure keywords (area, hectares, perimeter, dimensions, GSD, how big) without water/vegetation segmentation
        is_measure_req = bool(re.search(r"\b(area|surface\s*area|hectare|hectares|perimeter|dimension|dimensions|how\s*big|how\s*large|gsd|sq\s*km|sq\s*m|square\s*meters?)\b", query_clean))
        if is_measure_req:
            if not re.search(r"\b(ndwi|ndvi|water\s*body|vegetation|canopy|greenery)\b", query_clean):
                scores["gis_measure"] += 0.65

        # Detect questions and summary requests
        is_question = (
            query_clean.endswith("?") or
            bool(re.match(r"^(what|where|why|how|who|is|are|can|could|does|do|did|will|would|tell|explain|give|summarize|describe|detail)\b", query_clean))
        )
        is_summary_req = bool(re.search(
            r"\b(summarize|summary|overview|brief|breakdown|recap|digest|report|describe|description|caption|tell\s*me\s*about|what\s+is\s+in\s+this|what\s+does\s+this|what\s+is\s+this)\b",
            query_clean
        ))

        if is_summary_req or is_question:
            # If specifically asking for measurement, do not let generic VQA override it
            if is_measure_req:
                scores["vqa_caption"] += 0.10
            elif not re.search(r"\b(run\s+change|compare\s+before|segment\s+all|detect\s+all)\b", query_clean):
                scores["vqa_caption"] += 0.55
            else:
                scores["vqa_caption"] += 0.25

        # Pick top intent
        best_intent = max(scores, key=scores.get)
        raw_score = scores[best_intent]

        # For explicit questions / summaries, ensure high confidence
        if (is_question or is_summary_req) and best_intent == "vqa_caption":
            confidence = max(0.88, float(np.clip(raw_score / 1.15, 0.85, 0.99)))
        else:
            confidence = float(np.clip(raw_score / 1.25, 0.45, 0.99))

        return best_intent, round(confidence, 4), engine

    def parse(self, text: str, image_id: Optional[str] = None, image_id_2: Optional[str] = None) -> Dict[str, Any]:
        """
        Main query parse entry point.
        Returns complete structured query execution plan.
        """
        intent, confidence, engine = self.classify_intent(text)
        entities = self.extract_entities(text)
        intent_info = self.intents[intent]

        # Construct specific parameters based on intent and extracted entities
        parameters: Dict[str, Any] = {}
        if intent == "detect":
            parameters["conf_threshold"] = entities.get("confidence_threshold") or 0.25
            parameters["iou_threshold"] = 0.45
            parameters["target_classes"] = entities.get("target_classes") or []
        elif intent == "classify":
            parameters["top_k"] = entities.get("top_k") or 3
        elif intent == "segment":
            # Determine whether user specifically asked for water or vegetation
            t_classes = entities.get("target_classes", [])
            if any(w in t_classes for w in ["water", "river", "lake", "ocean", "sea"]):
                parameters["target_class"] = "water"
            elif any(v in t_classes for v in ["vegetation", "forest", "canopy"]):
                parameters["target_class"] = "vegetation"
            else:
                parameters["target_class"] = "all"
            parameters["min_polygon_area_pixels"] = 50
        elif intent == "change":
            parameters["threshold"] = entities.get("confidence_threshold") or 0.40
            parameters["min_area_pixels"] = 15
            parameters["comparison_dates"] = entities.get("dates", [])
        elif intent == "vqa_caption":
            parameters["mode"] = "caption" if "caption" in text.lower() else "vqa"
            parameters["query"] = text
        elif intent == "gis_measure":
            parameters["units"] = entities.get("metric_units") or ["hectares"]

        return {
            "query": text,
            "intent": intent,
            "intent_label": intent_info["label"],
            "description": intent_info["description"],
            "confidence": confidence,
            "router_engine": engine,
            "entities": entities,
            "routing_plan": {
                "module": intent_info["module"],
                "target_endpoint": intent_info["target_endpoint"],
                "image_id": image_id,
                "image_id_2": image_id_2,
                "parameters": parameters
            }
        }


def get_query_parser() -> QueryParser:
    """Singleton getter for QueryParser."""
    global _PARSER_INSTANCE
    if _PARSER_INSTANCE is None:
        _PARSER_INSTANCE = QueryParser()
    return _PARSER_INSTANCE
