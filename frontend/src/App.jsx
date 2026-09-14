import React, { useState, useEffect, useRef } from 'react';
import MapViewer from './components/MapViewer';
import SideBySideMapViewer from './components/SideBySideMapViewer';
import EarthControls from './components/EarthControls';
import EarthTelemetry from './components/EarthTelemetry';
import NaturalLanguageQueryBar from './components/NaturalLanguageQueryBar';
import SatQueryIntelligenceCard from './components/SatQueryIntelligenceCard';
import MapRoiToolbar from './components/MapRoiToolbar';
import StacIngestionModal from './components/StacIngestionModal';
import DualImageUploadModal from './components/DualImageUploadModal';
import { 
  Layers, 
  Upload, 
  UploadCloud,
  Satellite,

  Globe, 
  Info, 
  Trash2, 
  Maximize2, 
  Sliders, 
  CheckCircle2, 
  AlertCircle, 
  FileCode, 
  FileText,
  Compass, 
  Cpu, 
  ChevronRight,
  Database,
  ExternalLink,
  Crosshair,
  Eye,
  Sparkles,
  Zap,
  Activity,
  Ruler,
  Brain,
  Send,
  MessageSquare,
  HelpCircle,
  Loader2,
  ArrowRightLeft,
  GitCompare,
  X
} from 'lucide-react';

const API_BASE = `http://${window.location.hostname}:8000`;

export default function App() {
  const [images, setImages] = useState([]);
  const [activeImage, setActiveImage] = useState(null);
  const [activeBasemap, setActiveBasemap] = useState('googleHybrid');
  const [opacity, setOpacity] = useState(1);
  const [is3DMode, setIs3DMode] = useState(false);
  const [telemetry, setTelemetry] = useState({});
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('catalog'); // 'catalog' | 'vision' | 'metadata' | 'phases'
  const [apiConnected, setApiConnected] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [copyStatus, setCopyStatus] = useState('');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  // Global Multi-City & Modality Filters
  const [selectedCity, setSelectedCity] = useState('All');
  const [selectedType, setSelectedType] = useState('All');
  const [cityAnalysis, setCityAnalysis] = useState(null);

  // Phase 4 Natural Language AI Assistant State
  const [queryResult, setQueryResult] = useState(null);

  // Interactive Map ROI States (Feature 2)
  const [drawingMode, setDrawingMode] = useState(null); // 'box' | 'polygon' | null
  const [activeRoi, setActiveRoi] = useState(null); // GeoJSON Feature | null

  // Live STAC Satellite Ingestion State (Feature 3)
  const [isStacModalOpen, setIsStacModalOpen] = useState(false);

  // Phase 2 Vision & Fusion States
  const [vectorOverlay, setVectorOverlay] = useState(null);
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionTask, setVisionTask] = useState('classify'); // 'classify' | 'detect' | 'segment' | 'fuse' | 'change'
  const [classificationResult, setClassificationResult] = useState(null);
  const [detectionResult, setDetectionResult] = useState(null);
  const [segmentationResult, setSegmentationResult] = useState(null);
  const [confThreshold, setConfThreshold] = useState(0.25);
  const [filterPhysicalSize, setFilterPhysicalSize] = useState(true);
  const [filterWaterContext, setFilterWaterContext] = useState(true);
  const [detectTargetClass, setDetectTargetClass] = useState('all');
  const [segmentTarget, setSegmentTarget] = useState('all');
  const [sarImageId, setSarImageId] = useState('');
  const [fusionMethod, setFusionMethod] = useState('ihs');
  const [sarWeight, setSarWeight] = useState(0.5);
  const [visionMessage, setVisionMessage] = useState(null);

  // Phase 3 Change Detection States
  const [changeImageId2, setChangeImageId2] = useState('');
  const [changeThreshold, setChangeThreshold] = useState(0.4);
  const [changeResult, setChangeResult] = useState(null);
  const [isSideBySide, setIsSideBySide] = useState(false);
  const [sideBySideImage1, setSideBySideImage1] = useState(null);
  const [sideBySideImage2, setSideBySideImage2] = useState(null);
  const [isDualUploadOpen, setIsDualUploadOpen] = useState(false);

  // Phase 5 VLM Q&A & Scene Summary States

  const [aiQuestion, setAiQuestion] = useState('');
  const [isAskingAi, setIsAskingAi] = useState(false);
  const [vqaChatHistory, setVqaChatHistory] = useState([]);
  
  const fileInputRef = useRef(null);
  const mapViewerRef = useRef(null);

  // Reset vision results when active image changes so stale results do not persist
  useEffect(() => {
    setVectorOverlay(null);
    setClassificationResult(null);
    setDetectionResult(null);
    setSegmentationResult(null);
    setChangeResult(null);
    setVisionMessage(null);
    setQueryResult(null);
    setVqaChatHistory([]);
    setAiQuestion('');
    setActiveRoi(null);
    setDrawingMode(null);
  }, [activeImage?.id]);

  // Sync fullscreen change state
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  // Check Backend Health
  const checkHealth = async () => {
    try {
      const res = await fetch(`${API_BASE}/health`);
      if (res.ok) {
        setApiConnected(true);
      } else {
        setApiConnected(false);
      }
    } catch {
      setApiConnected(false);
    }
  };

  // Fetch Image Catalog
  const fetchImages = async () => {
    try {
      const res = await fetch(`${API_BASE}/images/`);
      if (res.ok) {
        const data = await res.json();
        setImages(data);
        if (data.length > 0 && !activeImage) {
          setActiveImage(data[0]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch images:', err);
    }
  };

  useEffect(() => {
    checkHealth();
    fetchImages();
    const interval = setInterval(checkHealth, 5000);
    return () => clearInterval(interval);
  }, []);

  // Fetch City Analysis Report when active image changes
  useEffect(() => {
    if (!activeImage || !activeImage.city || activeImage.city === 'Global' || activeImage.city === 'Other') {
      setCityAnalysis(null);
      return;
    }
    const fetchAnalysis = async () => {
      try {
        const res = await fetch(`${API_BASE}/images/cities/${encodeURIComponent(activeImage.city)}/analysis`);
        if (res.ok) {
          const data = await res.json();
          setCityAnalysis(data);
        } else {
          setCityAnalysis(null);
        }
      } catch {
        setCityAnalysis(null);
      }
    };
    fetchAnalysis();
  }, [activeImage]);

  // Handle File Upload
  const handleUpload = async (file) => {
    if (!file) return;
    setUploading(true);
    setUploadError(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`${API_BASE}/images/upload`, {
        method: 'POST',
        body: formData
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || 'Upload failed');
      }

      const newImage = await res.json();
      setImages((prev) => [newImage, ...prev]);
      setActiveImage(newImage);
      setActiveTab('metadata');
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Delete Image
  const handleDelete = async (id, e) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to remove this raster?')) return;

    try {
      const res = await fetch(`${API_BASE}/images/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setImages((prev) => prev.filter((img) => img.id !== id));
        if (activeImage?.id === id) {
          const remaining = images.filter((img) => img.id !== id);
          setActiveImage(remaining.length > 0 ? remaining[0] : null);
        }
      }
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  // Copy GeoJSON to clipboard
  const copyGeoJSON = () => {
    if (!activeImage?.bounds) return;
    const [minx, miny, maxx, maxy] = activeImage.bounds;
    const geojson = {
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [[[minx, miny], [maxx, miny], [maxx, maxy], [minx, maxy], [minx, miny]]]
      },
      properties: {
        id: activeImage.id,
        filename: activeImage.filename,
        crs: activeImage.crs,
        resolution: activeImage.resolution
      }
    };
    navigator.clipboard.writeText(JSON.stringify(geojson, null, 2));
    setCopyStatus('Copied!');
    setTimeout(() => setCopyStatus(''), 2000);
  };

  // 1-Click Mission Intelligence Dossier PDF Download
  const handleDownloadImagePdf = async (image) => {
    const targetImg = image || activeImage;
    if (!targetImg) return;
    setIsDownloadingPdf(true);
    try {
      const res = await fetch(`${API_BASE}/images/${targetImg.id}/pdf`);
      if (!res.ok) throw new Error('Failed to generate PDF dossier');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const cleanName = (targetImg.filename || targetImg.id || 'mission').replace(/[^a-zA-Z0-9_\-]/g, '_');
      a.download = `SatQuery_Intelligence_Dossier_${cleanName}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('PDF export failed:', err);
      alert('Failed to download PDF dossier: ' + err.message);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // Phase 2 Vision Handlers
  const handleClassify = async () => {
    if (!activeImage) return;
    setVisionLoading(true);
    setVisionMessage(null);
    try {
      const res = await fetch(`${API_BASE}/vision/classify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_id: activeImage.id })
      });
      if (res.ok) {
        const data = await res.json();
        setClassificationResult(data);
        setVisionMessage({ type: 'success', text: `Classified as ${data.dominant_class} (${(data.confidence * 100).toFixed(1)}%)` });
      } else {
        const err = await res.json();
        setVisionMessage({ type: 'error', text: err.detail || 'Classification failed' });
      }
    } catch (e) {
      setVisionMessage({ type: 'error', text: `Request error: ${e.message}` });
    } finally {
      setVisionLoading(false);
    }
  };

  const handleDetect = async () => {
    if (!activeImage) return;
    setVisionLoading(true);
    setVisionMessage(null);
    try {
      const res = await fetch(`${API_BASE}/vision/detect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_id: activeImage.id,
          conf_threshold: confThreshold,
          filter_physical_size: filterPhysicalSize,
          filter_water_context: filterWaterContext,
          target_class: detectTargetClass !== 'all' ? detectTargetClass : null
        })
      });
      if (res.ok) {
        const data = await res.json();
        setDetectionResult(data);
        setVectorOverlay(data.geojson);
        const suppressedCount = Object.values(data.suppressed_summary || {}).reduce((a, b) => a + b, 0);
        let msg = `Detected ${data.total_detections} oriented objects`;
        if (suppressedCount > 0) {
          msg += ` (${suppressedCount} impossible objects suppressed by physical/water guard)`;
        }
        setVisionMessage({ type: 'success', text: msg });
      } else {
        const err = await res.json();
        setVisionMessage({ type: 'error', text: err.detail || 'Detection failed' });
      }
    } catch (e) {
      setVisionMessage({ type: 'error', text: `Request error: ${e.message}` });
    } finally {
      setVisionLoading(false);
    }
  };

  const handleSegment = async (targetClass = segmentTarget) => {
    if (!activeImage) return;
    setVisionLoading(true);
    setVisionMessage(null);
    try {
      const res = await fetch(`${API_BASE}/vision/segment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_id: activeImage.id, target_class: targetClass })
      });
      if (res.ok) {
        const data = await res.json();
        setSegmentationResult(data);
        setVectorOverlay(data.geojson);
        setVisionMessage({ type: 'success', text: `Delineated ${data.total_polygons} feature polygons` });
      } else {
        const err = await res.json();
        setVisionMessage({ type: 'error', text: err.detail || 'Segmentation failed' });
      }
    } catch (e) {
      setVisionMessage({ type: 'error', text: `Request error: ${e.message}` });
    } finally {
      setVisionLoading(false);
    }
  };

  const handleFuse = async () => {
    if (!activeImage || !sarImageId) {
      setVisionMessage({ type: 'error', text: 'Select a secondary SAR image first' });
      return;
    }
    setVisionLoading(true);
    setVisionMessage(null);
    try {
      const res = await fetch(`${API_BASE}/vision/fuse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          optical_id: activeImage.id,
          sar_id: sarImageId,
          method: fusionMethod,
          sar_weight: sarWeight
        })
      });
      if (res.ok) {
        const data = await res.json();
        setVisionMessage({ type: 'success', text: `Fusion created: ${data.fused_image.filename}` });
        await fetchImages();
        if (data.fused_image) {
          setActiveImage(data.fused_image);
        }
      } else {
        const err = await res.json();
        setVisionMessage({ type: 'error', text: err.detail || 'Fusion failed' });
      }
    } catch (e) {
      setVisionMessage({ type: 'error', text: `Request error: ${e.message}` });
    } finally {
      setVisionLoading(false);
    }
  };

  // Load Jammu Bi-Temporal Pair Helper
  const handleLoadJammuPair = () => {
    setSelectedCity('Jammu');
    const jammuT1 = images.find(i => (i.city || '').toLowerCase() === 'jammu' && (i.filename || '').includes('T1'));
    const jammuT2 = images.find(i => (i.city || '').toLowerCase() === 'jammu' && (i.filename || '').includes('T2'));
    if (jammuT1) {
      setActiveImage(jammuT1);
    }
    if (jammuT2) {
      setChangeImageId2(jammuT2.id);
    }
    setActiveTab('vision');
    setVisionTask('change');
    setVisionMessage({
      type: 'success',
      text: 'Loaded Jammu Bi-Temporal Pair: T1 (Baseline 2020) & T2 (Post-Change 2024).'
    });
  };

  // Handle Custom Dual GeoTIFF Upload (Image A & Image B)
  const handlePairUploaded = ({ imageA, imageB }) => {
    setImages(prev => [imageA, imageB, ...prev.filter(img => img.id !== imageA.id && img.id !== imageB.id)]);
    setActiveImage(imageA);
    setChangeImageId2(imageB.id);
    setActiveTab('vision');
    setVisionTask('change');
    setSideBySideImage1(imageA);
    setSideBySideImage2(imageB);
    setIsSideBySide(true);
    setVisionMessage({
      type: 'success',
      text: `Uploaded & Loaded Custom Pair: T1 ("${imageA.filename}") & T2 ("${imageB.filename}"). Ready for Change Detection.`
    });
  };

  // Phase 3 Change Detection Handler
  const handleChangeDetection = async () => {
    if (!activeImage || !changeImageId2) {
      setVisionMessage({ type: 'error', text: 'Select a secondary comparison image (T2) first' });
      return;
    }
    setVisionLoading(true);
    setVisionMessage(null);
    try {
      const res = await fetch(`${API_BASE}/change-detection/detect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_id_1: activeImage.id,
          image_id_2: changeImageId2,
          threshold: changeThreshold,
          min_area_pixels: 15
        })
      });
      if (res.ok) {
        const data = await res.json();
        setChangeResult(data);
        setVectorOverlay(data.geojson);

        // Setup and launch Synchronized Side-by-Side Dual View
        const img1 = activeImage;
        const img2 = images.find(i => i.id === changeImageId2);
        setSideBySideImage1(img1);
        setSideBySideImage2(img2);
        setIsSideBySide(true);

        // Populate intelligence card with VLM reasoning & metric dossier
        setQueryResult({
          query: `Bi-temporal Change Analysis: ${img1.filename} vs ${img2?.filename || 'Comparison Raster'}`,
          intent: 'change',
          intent_label: 'Siamese U-Net Change Detection',
          confidence: data.semantic_transition?.post_confidence || 0.92,
          router_engine: 'Deep Siamese U-Net + Multi-Modal VLM',
          answer: data.vlm_explanation || data.change_brief,
          key_findings: data.primary_changes || [
            `Detected ${data.total_features} change clusters`,
            `Total Area: ${data.change_area_hectares} ha (${data.change_percentage}% of scene)`
          ],
          execution: {
            task: 'change',
            image_id: img1.id,
            image_id_1: img1.id,
            image_id_2: changeImageId2,
            data: data,
            summary: data.dominant_transition || data.change_brief
          }
        });

        setVisionMessage({
          type: 'success',
          text: data.change_detected
            ? `Change detected: ${data.total_features} regions (${data.change_area_hectares} ha). Grounded VLM explanation generated.`
            : 'No significant changes detected across acquisitions.'
        });
      } else {
        const err = await res.json();
        setVisionMessage({ type: 'error', text: err.detail || 'Change detection failed' });
      }
    } catch (e) {
      setVisionMessage({ type: 'error', text: `Request error: ${e.message}` });
    } finally {
      setVisionLoading(false);
    }
  };


  // Phase 4: Handle Natural Language Query Execution Results
  const handleNaturalLanguageResult = (res) => {
    if (!res || !res.execution) return;
    setQueryResult(res);
    const { task, data } = res.execution;

    if (task === 'detect') {
      setVisionTask('detect');
      setDetectionResult(data);
      if (data.geojson) {
        setVectorOverlay(data.geojson);
        mapViewerRef.current?.fitGeoJson(data.geojson);
      }
    } else if (task === 'classify') {
      setVisionTask('classify');
      setClassificationResult(data);
    } else if (task === 'segment') {
      setVisionTask('segment');
      setSegmentationResult(data);
      if (data.geojson) {
        setVectorOverlay(data.geojson);
        mapViewerRef.current?.fitGeoJson(data.geojson);
      }
    } else if (task === 'change') {
      setVisionTask('change');
      setChangeResult(data);
      if (data.geojson) {
        setVectorOverlay(data.geojson);
        mapViewerRef.current?.fitGeoJson(data.geojson);
      }
      const img1 = images.find(i => i.id === res.execution?.image_id_1) || activeImage;
      const img2 = images.find(i => i.id === res.execution?.image_id_2) || (changeImageId2 ? images.find(i => i.id === changeImageId2) : null);
      if (img1 && img2) {
        setSideBySideImage1(img1);
        setSideBySideImage2(img2);
        setIsSideBySide(true);
      }
    } else if (task === 'vqa_caption') {
      if (data.geojson) {
        setVectorOverlay(data.geojson);
        mapViewerRef.current?.fitGeoJson(data.geojson);
      }
    } else if (task === 'gis_measure') {
      if (data.geojson) {
        setVectorOverlay(data.geojson);
        mapViewerRef.current?.fitGeoJson(data.geojson);
      }
    }

    setVisionMessage({
      type: 'success',
      text: res.execution.summary || `Executed [${res.intent_label || res.intent}]`
    });
  };

  // Phase 5: Direct AI Copilot Question Answering & Image Summary
  const handleAskAiQuestion = async (questionText) => {
    const q = (questionText || aiQuestion).trim();
    if (!q) return;
    if (!activeImage) {
      setVisionMessage({ type: 'info', text: 'Please select a satellite image from the catalog first.' });
      return;
    }
    setIsAskingAi(true);
    try {
      const res = await fetch(`${API_BASE}/query/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: q,
          image_id: activeImage.id,
          image_id_2: changeImageId2 || null,
          roi_geojson: activeRoi || null
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Failed to process AI question.' }));
        setVisionMessage({ type: 'error', text: err.detail || 'Query failed.' });
        return;
      }

      const execData = await res.json();
      handleNaturalLanguageResult(execData);
      setVqaChatHistory(prev => [
        {
          question: q,
          answer: execData.answer || execData.execution?.summary,
          intent: execData.intent,
          confidence: execData.confidence,
          vlm_answer: execData.execution?.data?.vlm_answer,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        },
        ...prev
      ]);
      setAiQuestion('');
    } catch (err) {
      console.error('Ask AI error:', err);
      setVisionMessage({ type: 'error', text: 'Network error communicating with SatQuery AI.' });
    } finally {
      setIsAskingAi(false);
    }
  };

  const clearOverlays = () => {
    setVectorOverlay(null);
    setVisionMessage(null);
    setChangeResult(null);
    setQueryResult(null);
  };

  const handleClearRoi = () => {
    setActiveRoi(null);
    setDrawingMode(null);
    setVectorOverlay(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100vw', height: '100vh', overflow: 'hidden' }}>
      
      {/* Top Navbar */}
      <header className="glass-panel" style={{
        height: '64px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 24px',
        zIndex: 1000,
        borderBottom: '1px solid var(--border-subtle)'
      }}>
        {/* Brand Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '38px',
            height: '38px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #00f0ff 0%, #3b82f6 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 16px rgba(0, 240, 255, 0.4)'
          }}>
            <Compass size={22} color="#080b11" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h1 style={{ fontSize: '18px', fontWeight: '700', letterSpacing: '-0.02em', color: '#fff' }}>
                SatQuery <span style={{ color: 'var(--cyan-core)' }}>AI</span>
              </h1>
              <span style={{
                fontSize: '11px',
                fontWeight: '700',
                padding: '2px 8px',
                borderRadius: '12px',
                background: 'rgba(0, 240, 255, 0.16)',
                color: 'var(--cyan-core)',
                border: '1px solid rgba(0, 240, 255, 0.45)',
                boxShadow: '0 0 10px rgba(0, 240, 255, 0.25)'
              }}>
                ISRO Earth Observation Copilot
              </span>
            </div>
            <p style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Multi-Modal Satellite Analytics, YOLOv8-OBB, Spectral Indices & GeoAI Copilot
            </p>
          </div>
        </div>

        {/* Right Status & Quick Upload */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {/* Health Status Indicator */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 12px',
            borderRadius: '20px',
            background: apiConnected ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
            border: `1px solid ${apiConnected ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
          }}>
            <div className={apiConnected ? 'pulse-dot' : ''} style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: apiConnected ? 'var(--emerald-live)' : '#ef4444'
            }} />
            <span style={{ fontSize: '12px', fontWeight: '500', color: apiConnected ? 'var(--emerald-live)' : '#ef4444' }}>
              {apiConnected ? 'FastAPI Online' : 'Connecting API...'}
            </span>
          </div>

          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => handleUpload(e.target.files[0])}
            accept=".tif,.tiff,.geotiff"
            style={{ display: 'none' }}
          />

          {/* Live STAC Satellite Ingestion Button */}
          <button
            id="live-stac-btn"
            onClick={() => setIsStacModalOpen(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 16px',
              borderRadius: '8px',
              border: '1px solid rgba(168, 85, 247, 0.45)',
              background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.3) 0%, rgba(99, 102, 241, 0.3) 100%)',
              color: '#f1f5f9',
              fontWeight: '600',
              fontSize: '13px',
              cursor: 'pointer',
              boxShadow: '0 0 16px rgba(168, 85, 247, 0.25)',
              transition: 'all 0.2s',
              backdropFilter: 'blur(8px)'
            }}
          >
            <Satellite size={16} color="#c084fc" />
            Live Satellite (STAC)
          </button>

          {/* 1-Click PDF Intelligence Dossier Export Button */}
          {activeImage && (
            <button
              id="header-dossier-pdf-btn"
              onClick={() => handleDownloadImagePdf(activeImage)}
              disabled={isDownloadingPdf}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1px solid rgba(239, 68, 68, 0.45)',
                background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.25) 0%, rgba(185, 28, 28, 0.25) 100%)',
                color: '#fecaca',
                fontWeight: '600',
                fontSize: '13px',
                cursor: isDownloadingPdf ? 'not-allowed' : 'pointer',
                boxShadow: '0 0 14px rgba(239, 68, 68, 0.2)',
                transition: 'all 0.2s',
                backdropFilter: 'blur(8px)'
              }}
              title={`Download full PDF mission intelligence dossier for ${activeImage.filename}`}
            >
              {isDownloadingPdf ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} color="#fca5a5" />}
              {isDownloadingPdf ? 'Exporting PDF...' : 'Dossier (PDF)'}
            </button>
          )}

          {/* Upload Button */}
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 18px',
              borderRadius: '8px',
              border: 'none',
              background: 'linear-gradient(135deg, #00f0ff 0%, #0099ff 100%)',
              color: '#080b11',
              fontWeight: '600',
              fontSize: '13px',
              cursor: uploading ? 'not-allowed' : 'pointer',
              boxShadow: '0 0 20px rgba(0, 240, 255, 0.35)',
              transition: 'all 0.2s'
            }}
          >
            <Upload size={16} />
            {uploading ? 'Ingesting...' : 'Upload GeoTIFF'}
          </button>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <div style={{ display: 'flex', flex: 1, position: 'relative', overflow: 'hidden' }}>
        
        {/* Phase 4: Global AI Command Bar & Landmark Navigator (Centered, Responsive) */}
        <NaturalLanguageQueryBar
          apiBase={API_BASE}
          activeImage={activeImage}
          changeImageId2={changeImageId2}
          activeRoi={activeRoi}
          onClearRoi={handleClearRoi}
          onQueryResult={handleNaturalLanguageResult}
          onNotify={setVisionMessage}
          onFlyTo={(lat, lng, zoom, placeInfo) => mapViewerRef.current?.flyTo(lat, lng, zoom, placeInfo)}
        />

        {/* Phase 4: SatQuery AI Intelligence Drawer / Response Card */}
        <SatQueryIntelligenceCard
          queryResult={queryResult}
          onClose={() => setQueryResult(null)}
          onFitLayer={(geojson) => mapViewerRef.current?.fitGeoJson(geojson)}
        />

        {/* Cybernetic Left Dock Rail (58px) */}
        <nav className="dock-rail" aria-label="System Dock">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', alignItems: 'center' }}>
            {[
              { id: 'catalog', label: 'Catalog', icon: Layers, count: images.length },
              { id: 'copilot', label: 'AI Copilot', icon: Brain },
              { id: 'vision', label: 'AI Vision', icon: Crosshair },
              { id: 'metadata', label: 'Metadata', icon: Info }
            ].map((item) => {
              const Icon = item.icon;
              const isActive = sidebarOpen && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  className={`dock-btn ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    if (sidebarOpen && activeTab === item.id) {
                      setSidebarOpen(false);
                    } else {
                      setActiveTab(item.id);
                      setSidebarOpen(true);
                    }
                  }}
                  title={item.label}
                  aria-label={item.label}
                >
                  <Icon size={18} />
                  <span className="dock-tooltip">{item.label}</span>
                  {item.count !== undefined && item.count > 0 && (
                    <span style={{
                      position: 'absolute',
                      top: '4px',
                      right: '4px',
                      background: 'rgba(0, 240, 255, 0.25)',
                      color: 'var(--cyan-core)',
                      borderRadius: '8px',
                      fontSize: '9px',
                      padding: '0 4px',
                      fontWeight: '700'
                    }}>
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Collapsible Slide-Out Inspection Drawer */}
        {sidebarOpen && (
          <aside className="side-drawer-panel">
            {/* Drawer Header with Title & Close Button */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              borderBottom: '1px solid var(--border-subtle)',
              background: 'rgba(0, 0, 0, 0.35)',
              flexShrink: 0
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: '800', color: 'var(--cyan-core)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  {activeTab === 'catalog' && `Imagery Catalog (${images.length})`}
                  {activeTab === 'copilot' && 'AI Geo Copilot'}
                  {activeTab === 'vision' && 'Vision & Fusion Suite'}
                  {activeTab === 'metadata' && 'Raster Telemetry'}
                </span>
              </div>
              <button
                onClick={() => setSidebarOpen(false)}
                style={{
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '6px',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  padding: '4px 6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.2s'
                }}
                title="Close drawer"
              >
                <X size={14} />
              </button>
            </div>

            {/* Sidebar Tab Content */}
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            
            {/* TAB 1: IMAGERY CATALOG */}
            {activeTab === 'catalog' && (
              <>
                {/* Drag and Drop Zone */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files?.[0]) handleUpload(e.dataTransfer.files[0]);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    border: '2px dashed rgba(0, 240, 255, 0.3)',
                    borderRadius: '12px',
                    padding: '24px 16px',
                    textAlign: 'center',
                    background: 'rgba(0, 240, 255, 0.03)',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  <Upload size={28} color="var(--cyan-core)" style={{ margin: '0 auto 8px' }} />
                  <p style={{ fontSize: '13px', fontWeight: '500', color: '#fff' }}>
                    Drop satellite raster here
                  </p>
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                    GeoTIFF (.tif, .tiff) with valid CRS
                  </p>
                </div>

                {uploadError && (
                  <div style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    background: 'rgba(239, 68, 68, 0.15)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#fca5a5',
                    fontSize: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}>
                    <AlertCircle size={16} />
                    {uploadError}
                  </div>
                )}

                {/* Imagery List with City & Modality Filtering */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
                      Global Rasters ({images.length})
                    </span>
                    <button
                      onClick={fetchImages}
                      style={{ background: 'none', border: 'none', color: 'var(--cyan-core)', fontSize: '11px', cursor: 'pointer' }}
                    >
                      Refresh
                    </button>
                  </div>

                  {/* City Selector Pills */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      City / Region
                    </span>
                    <div style={{
                      display: 'flex',
                      gap: '4px',
                      overflowX: 'auto',
                      paddingBottom: '4px',
                      scrollbarWidth: 'none'
                    }}>
                      {['All', 'Jammu', 'Nagpur', 'Delhi', 'Mumbai', 'Tokyo', 'Dubai', 'New York', 'Paris', 'Cairo', 'Sydney'].map((c) => {
                        const isCityActive = selectedCity.toLowerCase() === c.toLowerCase();
                        return (
                          <button
                            key={c}
                            onClick={() => setSelectedCity(c)}
                            style={{
                              padding: '3px 8px',
                              borderRadius: '12px',
                              fontSize: '10px',
                              fontWeight: isCityActive ? '600' : '400',
                              border: isCityActive ? '1px solid var(--cyan-core)' : '1px solid rgba(255, 255, 255, 0.08)',
                              background: isCityActive ? 'rgba(0, 240, 255, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                              color: isCityActive ? '#fff' : 'var(--text-secondary)',
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                              transition: 'all 0.15s'
                            }}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Modality Filter Pills */}
                  <div style={{ display: 'flex', gap: '3px', background: 'rgba(0, 0, 0, 0.25)', padding: '3px', borderRadius: '8px' }}>
                    {[
                      { id: 'All', label: 'All' },
                      { id: 'optical', label: 'RGB Optical' },
                      { id: 'sar', label: 'SAR Radar' },
                      { id: 'ndvi', label: 'NDVI Veg' }
                    ].map((t) => {
                      const isTypeActive = selectedType.toLowerCase() === t.id.toLowerCase();
                      return (
                        <button
                          key={t.id}
                          onClick={() => setSelectedType(t.id)}
                          style={{
                            flex: 1,
                            padding: '4px 3px',
                            borderRadius: '6px',
                            fontSize: '10px',
                            fontWeight: isTypeActive ? '600' : '500',
                            border: 'none',
                            background: isTypeActive ? 'var(--cyan-core)' : 'transparent',
                            color: isTypeActive ? '#080b11' : 'var(--text-muted)',
                            cursor: 'pointer',
                            transition: 'all 0.15s',
                            textAlign: 'center'
                          }}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>

                  {images.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)', fontSize: '12px' }}>
                      No satellite rasters uploaded yet. Upload a GeoTIFF above to begin.
                    </div>
                  ) : (
                    (() => {
                      const filtered = images.filter((img) => {
                        const matchCity = selectedCity === 'All' || (img.city || '').toLowerCase() === selectedCity.toLowerCase();
                        const matchType = selectedType === 'All' || (img.image_type || '').toLowerCase() === selectedType.toLowerCase();
                        return matchCity && matchType;
                      });

                      if (filtered.length === 0) {
                        return (
                          <div style={{ textAlign: 'center', padding: '24px 16px', color: 'var(--text-muted)', fontSize: '12px' }}>
                            No rasters match {selectedCity !== 'All' ? selectedCity : ''} {selectedType !== 'All' ? selectedType : ''}.
                          </div>
                        );
                      }

                      return filtered.map((img) => {
                        const isSelected = activeImage?.id === img.id;
                        return (
                          <div
                            key={img.id}
                            onClick={() => setActiveImage(img)}
                            className="glass-card"
                            style={{
                              padding: '10px 12px',
                              borderRadius: '10px',
                              cursor: 'pointer',
                              border: isSelected ? '1px solid var(--cyan-core)' : '1px solid var(--border-subtle)',
                              background: isSelected ? 'rgba(0, 240, 255, 0.08)' : 'rgba(255, 255, 255, 0.03)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '12px',
                              transition: 'all 0.2s'
                            }}
                          >
                            {/* Live Satellite Raster Thumbnail */}
                            <div style={{
                              width: '46px',
                              height: '46px',
                              borderRadius: '6px',
                              overflow: 'hidden',
                              background: 'rgba(0, 0, 0, 0.5)',
                              border: isSelected ? '1px solid var(--cyan-core)' : '1px solid rgba(255, 255, 255, 0.1)',
                              flexShrink: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              position: 'relative'
                            }}>
                              <img
                                src={`${API_BASE}/images/${img.id}/thumbnail?max_size=96`}
                                alt={img.filename}
                                loading="lazy"
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                onError={(e) => {
                                  e.target.style.display = 'none';
                                  if (e.target.nextElementSibling) {
                                    e.target.nextElementSibling.style.display = 'flex';
                                  }
                                }}
                              />
                              <div style={{
                                display: 'none',
                                width: '100%',
                                height: '100%',
                                alignItems: 'center',
                                justifyContent: 'center',
                                background: 'rgba(255, 255, 255, 0.04)'
                              }}>
                                <Database size={16} color="var(--text-muted)" />
                              </div>
                            </div>

                            <div style={{ overflow: 'hidden', flex: 1 }}>
                              {/* City & Type Badges */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px', flexWrap: 'wrap' }}>
                                {img.city && (
                                  <span style={{
                                    fontSize: '9px',
                                    fontWeight: '700',
                                    background: 'rgba(0, 240, 255, 0.12)',
                                    color: 'var(--cyan-core)',
                                    padding: '1px 5px',
                                    borderRadius: '4px',
                                    border: '1px solid rgba(0, 240, 255, 0.25)'
                                  }}>
                                    {img.city}
                                  </span>
                                )}
                                {img.image_type === 'optical' && (
                                  <span style={{
                                    fontSize: '9px',
                                    fontWeight: '700',
                                    background: 'rgba(59, 130, 246, 0.15)',
                                    color: '#93c5fd',
                                    padding: '1px 5px',
                                    borderRadius: '4px'
                                  }}>
                                    OPTICAL
                                  </span>
                                )}
                                {img.image_type === 'sar' && (
                                  <span style={{
                                    fontSize: '9px',
                                    fontWeight: '700',
                                    background: 'rgba(168, 85, 247, 0.15)',
                                    color: '#d8b4fe',
                                    padding: '1px 5px',
                                    borderRadius: '4px'
                                  }}>
                                    SAR RADAR
                                  </span>
                                )}
                                {img.image_type === 'ndvi' && (
                                  <span style={{
                                    fontSize: '9px',
                                    fontWeight: '700',
                                    background: 'rgba(16, 185, 129, 0.15)',
                                    color: '#6ee7b7',
                                    padding: '1px 5px',
                                    borderRadius: '4px'
                                  }}>
                                    NDVI
                                  </span>
                                )}
                              </div>

                              <span style={{
                                fontSize: '12px',
                                fontWeight: '600',
                                color: isSelected ? '#fff' : 'var(--text-secondary)',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                display: 'block',
                                marginBottom: '2px'
                              }}>
                                {img.filename}
                              </span>

                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                                <span style={{
                                  fontSize: '10px',
                                  fontFamily: 'var(--font-mono)',
                                  background: 'rgba(0, 0, 0, 0.3)',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  color: 'var(--text-secondary)'
                                }}>
                                  {img.width}×{img.height}
                                </span>
                                {img.crs && (
                                  <span style={{
                                    fontSize: '10px',
                                    fontFamily: 'var(--font-mono)',
                                    color: 'var(--cyan-core)',
                                    background: 'rgba(0, 240, 255, 0.08)',
                                    padding: '1px 5px',
                                    borderRadius: '4px'
                                  }}>
                                    {img.crs}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Action Buttons: PDF Dossier & Delete */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadImagePdf(img);
                                }}
                                title="Download PDF Intelligence Dossier"
                                style={{
                                  background: 'rgba(239, 68, 68, 0.12)',
                                  border: '1px solid rgba(239, 68, 68, 0.35)',
                                  color: '#f87171',
                                  cursor: 'pointer',
                                  padding: '5px',
                                  borderRadius: '6px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  transition: 'all 0.15s'
                                }}
                              >
                                <FileText size={13} />
                              </button>

                              <button
                                onClick={(e) => handleDelete(img.id, e)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: 'var(--text-muted)',
                                  cursor: 'pointer',
                                  padding: '4px',
                                  borderRadius: '4px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  transition: 'color 0.15s'
                                }}
                                title="Remove raster"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      });
                    })()
                  )}
                </div>
              </>
            )}

            {/* TAB: AI COPILOT — ONE-CLICK SUMMARY & INTERACTIVE Q&A */}
            {activeTab === 'copilot' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {!activeImage ? (
                  <div style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--text-muted)' }}>
                    <Brain size={32} color="var(--cyan-core)" style={{ margin: '0 auto 12px', opacity: 0.6 }} />
                    <p style={{ fontSize: '13px', color: '#fff', fontWeight: '600' }}>No Active Satellite Image</p>
                    <p style={{ fontSize: '11px', marginTop: '4px' }}>
                      Select an image from the Catalog to unlock AI summarization and Q&A.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Active Scene Badge */}
                    <div style={{
                      background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.12), rgba(0, 240, 255, 0.08))',
                      border: '1px solid rgba(168, 85, 247, 0.35)',
                      borderRadius: '12px',
                      padding: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '10px', fontWeight: '700', color: '#c084fc', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                          Active Scene Copilot
                        </span>
                        <span style={{ fontSize: '10px', background: 'rgba(0, 240, 255, 0.15)', color: 'var(--cyan-core)', padding: '2px 8px', borderRadius: '10px', fontWeight: '600' }}>
                          {activeImage.city || 'Global'}
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', fontWeight: '600', color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {activeImage.filename}
                      </div>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                        {activeImage.width} × {activeImage.height} px • {activeImage.band_count || 3} Bands
                      </div>
                    </div>

                    {/* Prominent One-Click Complete Summary Button */}
                    <button
                      onClick={() => handleAskAiQuestion("Summarize this satellite image in detail with complete land cover, physical scale, and environmental analysis.")}
                      disabled={isAskingAi}
                      style={{
                        background: 'linear-gradient(135deg, #a855f7 0%, #3b82f6 50%, #00f0ff 100%)',
                        border: 'none',
                        borderRadius: '12px',
                        padding: '12px 14px',
                        color: '#080b11',
                        fontWeight: '700',
                        fontSize: '13px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        cursor: isAskingAi ? 'not-allowed' : 'pointer',
                        boxShadow: '0 0 20px rgba(168, 85, 247, 0.35)',
                        transition: 'all 0.2s',
                        opacity: isAskingAi ? 0.6 : 1
                      }}
                    >
                      {isAskingAi ? (
                        <Loader2 size={16} className="spin" />
                      ) : (
                        <Sparkles size={16} />
                      )}
                      <span>{isAskingAi ? 'Synthesizing Intelligence...' : '✨ Generate Complete AI Summary'}</span>
                    </button>

                    {/* Quick Question Preset Chips */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <span style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>
                        Quick Question Prompts
                      </span>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {[
                          { label: '🌊 Is there water or lakes?', query: 'Is there water, rivers, or lakes visible in this satellite scene?' },
                          { label: '🏙️ What is the terrain & land use?', query: 'What is the dominant terrain and land cover classification of this scene?' },
                          { label: '🏢 Are there buildings or roads?', query: 'Are there urban buildings, houses, or highway infrastructure visible?' },
                          { label: '🌲 Vegetation & green cover', query: 'What is the condition and extent of green vegetation and canopy cover?' },
                          { label: '✈️ Any aircraft or ships?', query: 'Are there discrete aerial targets like airplanes, ships, or storage tanks?' },
                          { label: '📐 Measure surface area (ha)', query: 'Calculate the total surface area of this satellite scene in hectares.' }
                        ].map((chip, idx) => (
                          <button
                            key={idx}
                            onClick={() => handleAskAiQuestion(chip.query)}
                            disabled={isAskingAi}
                            style={{
                              background: 'rgba(255, 255, 255, 0.05)',
                              border: '1px solid rgba(255, 255, 255, 0.12)',
                              borderRadius: '16px',
                              padding: '5px 10px',
                              fontSize: '11px',
                              color: '#cbd5e1',
                              cursor: isAskingAi ? 'not-allowed' : 'pointer',
                              transition: 'all 0.15s',
                              textAlign: 'left'
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--cyan-core)'; e.currentTarget.style.color = '#fff'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.12)'; e.currentTarget.style.color = '#cbd5e1'; }}
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Custom Question Input Form */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleAskAiQuestion(aiQuestion);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: 'rgba(0, 0, 0, 0.45)',
                        border: '1px solid rgba(0, 240, 255, 0.3)',
                        borderRadius: '10px',
                        padding: '6px 8px'
                      }}
                    >
                      <input
                        type="text"
                        placeholder="Ask any random question to this image..."
                        value={aiQuestion}
                        onChange={(e) => setAiQuestion(e.target.value)}
                        disabled={isAskingAi}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          color: '#fff',
                          fontSize: '11px',
                          width: '100%',
                          fontFamily: 'inherit'
                        }}
                      />
                      <button
                        type="submit"
                        disabled={!aiQuestion.trim() || isAskingAi}
                        style={{
                          background: 'var(--cyan-core)',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '6px 10px',
                          color: '#080b11',
                          fontWeight: '700',
                          fontSize: '11px',
                          cursor: (!aiQuestion.trim() || isAskingAi) ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          opacity: (!aiQuestion.trim() || isAskingAi) ? 0.5 : 1
                        }}
                      >
                        {isAskingAi ? <Loader2 size={12} className="spin" /> : <Send size={12} />}
                        <span>Ask</span>
                      </button>
                    </form>

                    {/* Conversation History */}
                    {vqaChatHistory.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
                        <span style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>
                          Recent AI Responses ({vqaChatHistory.length})
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '260px', overflowY: 'auto' }}>
                          {vqaChatHistory.map((item, idx) => (
                            <div
                              key={idx}
                              style={{
                                background: 'rgba(0, 0, 0, 0.35)',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: '8px',
                                padding: '10px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '6px'
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontSize: '11px', fontWeight: '700', color: '#c084fc' }}>
                                  Q: {item.question}
                                </span>
                                <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>{item.timestamp}</span>
                              </div>
                              <div style={{ fontSize: '11px', color: '#e2e8f0', lineHeight: '1.45', whiteSpace: 'pre-wrap' }}>
                                {item.answer}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB: AI VISION & FUSION (PHASE 2) */}
            {activeTab === 'vision' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {!activeImage ? (
                  <div style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--text-muted)', fontSize: '12px' }}>
                    Select an image from the catalog to run Phase 2 Vision & Fusion capabilities.
                  </div>
                ) : (
                  <>
                    {/* Active Image Badge */}
                    <div className="glass-card" style={{ padding: '10px 12px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <span style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block' }}>TARGET RASTER</span>
                        <span style={{ fontSize: '12px', fontWeight: '600', color: '#fff' }}>{activeImage.filename}</span>
                      </div>
                      {vectorOverlay && (
                        <button
                          onClick={clearOverlays}
                          style={{
                            background: 'rgba(239, 68, 68, 0.2)',
                            border: '1px solid rgba(239, 68, 68, 0.4)',
                            color: '#fca5a5',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '10px',
                            cursor: 'pointer'
                          }}
                        >
                          Clear Overlay
                        </button>
                      )}
                    </div>

                    {/* Notification Banner */}
                    {visionMessage && (
                      <div style={{
                        padding: '8px 10px',
                        borderRadius: '6px',
                        fontSize: '11px',
                        background: visionMessage.type === 'success' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                        color: visionMessage.type === 'success' ? 'var(--emerald-live)' : '#fca5a5',
                        border: `1px solid ${visionMessage.type === 'success' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
                      }}>
                        {visionMessage.text}
                      </div>
                    )}

                    {/* Task Switcher Pills */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '3px', background: 'rgba(0, 0, 0, 0.3)', padding: '3px', borderRadius: '8px' }}>
                      {[
                        { id: 'classify', label: 'Classify' },
                        { id: 'detect', label: 'Detect' },
                        { id: 'segment', label: 'Segment' },
                        { id: 'fuse', label: 'Fusion' },
                        { id: 'change', label: 'Change' }
                      ].map((t) => (
                        <button
                          key={t.id}
                          onClick={() => setVisionTask(t.id)}
                          style={{
                            padding: '6px 2px',
                            borderRadius: '6px',
                            border: 'none',
                            fontSize: '10px',
                            fontWeight: '600',
                            cursor: 'pointer',
                            background: visionTask === t.id ? 'var(--cyan-core)' : 'transparent',
                            color: visionTask === t.id ? '#080b11' : 'var(--text-secondary)',
                            transition: 'all 0.15s'
                          }}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    {/* TASK 1: CLASSIFICATION */}
                    {visionTask === 'classify' && (
                      <div className="glass-card" style={{ padding: '12px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '12px', fontWeight: '600', color: '#fff' }}>EuroSAT Land Cover</span>
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Top-3 Classes</span>
                        </div>
                        <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          Identifies dominant scene categories (Residential, Forest, Agriculture, Water, Industry).
                        </p>
                        <button
                          onClick={handleClassify}
                          disabled={visionLoading}
                          style={{
                            background: 'linear-gradient(135deg, #00f0ff 0%, #3b82f6 100%)',
                            border: 'none',
                            borderRadius: '8px',
                            padding: '8px 12px',
                            color: '#080b11',
                            fontWeight: '600',
                            fontSize: '12px',
                            cursor: visionLoading ? 'not-allowed' : 'pointer',
                            opacity: visionLoading ? 0.6 : 1
                          }}
                        >
                          {visionLoading ? 'Classifying Scene...' : 'Run Scene Classification'}
                        </button>

                        {classificationResult && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0, 0, 0, 0.3)', padding: '8px', borderRadius: '6px' }}>
                              <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Dominant:</span>
                              <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--cyan-core)' }}>
                                {classificationResult.dominant_class}
                              </span>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              {classificationResult.top_predictions?.map((pred, i) => (
                                <div key={i} style={{ fontSize: '11px' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                                    <span>{pred.class_name}</span>
                                    <span style={{ color: 'var(--cyan-core)' }}>{pred.percentage}</span>
                                  </div>
                                  <div style={{ width: '100%', height: '4px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '2px', overflow: 'hidden' }}>
                                    <div style={{ width: pred.percentage, height: '100%', background: 'var(--cyan-core)' }} />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* TASK 2: DETECTION */}
                    {visionTask === 'detect' && (
                      <div className="glass-card" style={{ padding: '12px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '12px', fontWeight: '600', color: '#fff' }}>YOLOv8-OBB Detector</span>
                          <span style={{ fontSize: '10px', color: 'var(--amber-warn)' }}>DOTA Remote Sensing</span>
                        </div>
                        <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          Detects oriented bounding boxes (ships, planes, fuel tanks, bridges, harbors) and reprojects to WGS84 GeoJSON.
                        </p>

                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '4px' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Confidence Threshold</span>
                            <span style={{ color: 'var(--cyan-core)', fontWeight: '600' }}>{Math.round(confThreshold * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min="0.05"
                            max="0.8"
                            step="0.05"
                            value={confThreshold}
                            onChange={(e) => setConfThreshold(parseFloat(e.target.value))}
                            style={{ width: '100%', accentColor: 'var(--cyan-core)', cursor: 'pointer' }}
                          />
                        </div>

                        {/* Target Class Filter */}
                        <div>
                          <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                            Target Class Filter
                          </div>
                          <select
                            value={detectTargetClass}
                            onChange={(e) => setDetectTargetClass(e.target.value)}
                            style={{
                              width: '100%',
                              background: 'rgba(0, 0, 0, 0.4)',
                              border: '1px solid var(--border-glass)',
                              borderRadius: '6px',
                              padding: '6px 8px',
                              color: '#fff',
                              fontSize: '11px',
                              outline: 'none'
                            }}
                          >
                            <option value="all">All Classes (DOTA)</option>
                            <option value="plane">Airplanes / Aircraft</option>
                            <option value="ship">Ships / Vessels</option>
                            <option value="storage tank">Storage Tanks</option>
                            <option value="large vehicle">Large Vehicles (Trucks / Busses)</option>
                            <option value="small vehicle">Small Vehicles (Cars)</option>
                            <option value="bridge">Bridges</option>
                            <option value="harbor">Harbor Infrastructure</option>
                            <option value="helicopter">Helicopters</option>
                          </select>
                        </div>

                        {/* Physical Dimension Guard & Water Filter Toggles */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', background: 'rgba(0, 0, 0, 0.25)', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
                          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', cursor: 'pointer' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Physical Dimension Guard (GSD Scale)</span>
                            <input
                              type="checkbox"
                              checked={filterPhysicalSize}
                              onChange={(e) => setFilterPhysicalSize(e.target.checked)}
                              style={{ accentColor: 'var(--cyan-core)', cursor: 'pointer' }}
                            />
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', cursor: 'pointer' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Water Context (Suppress inland ships)</span>
                            <input
                              type="checkbox"
                              checked={filterWaterContext}
                              onChange={(e) => setFilterWaterContext(e.target.checked)}
                              style={{ accentColor: 'var(--cyan-core)', cursor: 'pointer' }}
                            />
                          </label>
                        </div>

                        <button
                          onClick={handleDetect}
                          disabled={visionLoading}
                          style={{
                            background: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
                            border: 'none',
                            borderRadius: '8px',
                            padding: '8px 12px',
                            color: '#080b11',
                            fontWeight: '600',
                            fontSize: '12px',
                            cursor: visionLoading ? 'not-allowed' : 'pointer',
                            opacity: visionLoading ? 0.6 : 1
                          }}
                        >
                          {visionLoading ? 'Detecting Objects...' : 'Run YOLO-OBB Detection'}
                        </button>

                        {detectionResult && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0, 0, 0, 0.3)', padding: '8px', borderRadius: '6px' }}>
                              <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                                Total Detections {detectionResult.sensor_gsd_m ? `(${detectionResult.sensor_gsd_m}m/px)` : ''}:
                              </span>
                              <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--amber-warn)' }}>
                                {detectionResult.total_detections}
                              </span>
                            </div>
                            {Object.keys(detectionResult.class_summary || {}).length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                {Object.entries(detectionResult.class_summary).map(([cls, count]) => (
                                  <span key={cls} style={{ fontSize: '10px', background: 'rgba(245, 158, 11, 0.2)', border: '1px solid rgba(245, 158, 11, 0.4)', color: '#fde68a', padding: '2px 6px', borderRadius: '4px' }}>
                                    {cls}: {count}
                                  </span>
                                ))}
                              </div>
                            )}
                            {detectionResult.suppressed_summary && Object.keys(detectionResult.suppressed_summary).length > 0 && (
                              <div style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', borderRadius: '6px', padding: '6px 8px' }}>
                                <div style={{ fontSize: '10px', color: '#f87171', fontWeight: '600', marginBottom: '4px' }}>
                                  Suppressed by Physical / Water Guard:
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                  {Object.entries(detectionResult.suppressed_summary).map(([cls, count]) => (
                                    <span key={cls} style={{ fontSize: '9px', background: 'rgba(239, 68, 68, 0.15)', color: '#fca5a5', padding: '2px 6px', borderRadius: '3px' }}>
                                      {cls}: {count} (exceeded scale/land)
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* TASK 3: SEGMENTATION */}
                    {visionTask === 'segment' && (
                      <div className="glass-card" style={{ padding: '12px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '12px', fontWeight: '600', color: '#fff' }}>Semantic Delineation</span>
                          <span style={{ fontSize: '10px', color: 'var(--emerald-live)' }}>NDWI & NDVI</span>
                        </div>
                        <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          Extracts vectorized water and vegetation contours with geodesic ground area in hectares.
                        </p>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px' }}>
                          {[
                            { id: 'all', label: 'All' },
                            { id: 'water', label: 'Water' },
                            { id: 'vegetation', label: 'Vegetation' }
                          ].map((s) => (
                            <button
                              key={s.id}
                              onClick={() => setSegmentTarget(s.id)}
                              style={{
                                padding: '5px 4px',
                                borderRadius: '6px',
                                border: 'none',
                                fontSize: '10px',
                                fontWeight: '600',
                                cursor: 'pointer',
                                background: segmentTarget === s.id ? 'var(--emerald-live)' : 'rgba(255, 255, 255, 0.06)',
                                color: segmentTarget === s.id ? '#080b11' : 'var(--text-secondary)'
                              }}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>

                        <button
                          onClick={() => handleSegment(segmentTarget)}
                          disabled={visionLoading}
                          style={{
                            background: 'linear-gradient(135deg, #10b981 0%, #06b6d4 100%)',
                            border: 'none',
                            borderRadius: '8px',
                            padding: '8px 12px',
                            color: '#080b11',
                            fontWeight: '600',
                            fontSize: '12px',
                            cursor: visionLoading ? 'not-allowed' : 'pointer',
                            opacity: visionLoading ? 0.6 : 1
                          }}
                        >
                          {visionLoading ? 'Delineating Polygons...' : 'Run Segmentation'}
                        </button>

                        {segmentationResult && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                            <div style={{ background: 'rgba(0, 0, 0, 0.3)', padding: '8px', borderRadius: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px' }}>
                                <span style={{ color: 'var(--text-secondary)' }}>Polygons:</span>
                                <span style={{ fontWeight: '600', color: '#fff' }}>{segmentationResult.total_polygons}</span>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px' }}>
                                <span style={{ color: '#06b6d4' }}>Water Area:</span>
                                <span style={{ fontWeight: '600', color: '#06b6d4' }}>{segmentationResult.metrics?.water_area_hectares || 0} ha</span>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px' }}>
                                <span style={{ color: '#10b981' }}>Vegetation Area:</span>
                                <span style={{ fontWeight: '600', color: '#10b981' }}>{segmentationResult.metrics?.vegetation_area_hectares || 0} ha</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* TASK 4: OPTICAL-SAR FUSION */}
                    {visionTask === 'fuse' && (
                      <div className="glass-card" style={{ padding: '12px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '12px', fontWeight: '600', color: '#fff' }}>Optical–SAR Fusion</span>
                          <span style={{ fontSize: '10px', color: 'var(--purple-accent)' }}>~50ms Transform</span>
                        </div>
                        <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          Blends Optical RGB color with high-frequency SAR radar backscatter for cloud-penetrating imagery.
                        </p>

                        <div>
                          <label style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                            Secondary SAR / Radar Raster:
                          </label>
                          <select
                            value={sarImageId}
                            onChange={(e) => setSarImageId(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '6px',
                              borderRadius: '6px',
                              background: 'rgba(0, 0, 0, 0.4)',
                              border: '1px solid var(--border-subtle)',
                              color: '#fff',
                              fontSize: '11px'
                            }}
                          >
                            <option value="">-- Choose SAR Image --</option>
                            {images.filter(img => img.id !== activeImage.id).map(img => (
                              <option key={img.id} value={img.id}>{img.filename}</option>
                            ))}
                          </select>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                          {[
                            { id: 'ihs', label: 'IHS Transform' },
                            { id: 'pca', label: 'PCA Transform' }
                          ].map((m) => (
                            <button
                              key={m.id}
                              onClick={() => setFusionMethod(m.id)}
                              style={{
                                padding: '6px',
                                borderRadius: '6px',
                                border: 'none',
                                fontSize: '10px',
                                fontWeight: '600',
                                cursor: 'pointer',
                                background: fusionMethod === m.id ? 'var(--purple-accent)' : 'rgba(255, 255, 255, 0.06)',
                                color: fusionMethod === m.id ? '#fff' : 'var(--text-secondary)'
                              }}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>

                        {fusionMethod === 'ihs' && (
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '4px' }}>
                              <span style={{ color: 'var(--text-secondary)' }}>SAR Intensity Weight</span>
                              <span style={{ color: 'var(--purple-accent)', fontWeight: '600' }}>{Math.round(sarWeight * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min="0.1"
                              max="0.9"
                              step="0.05"
                              value={sarWeight}
                              onChange={(e) => setSarWeight(parseFloat(e.target.value))}
                              style={{ width: '100%', accentColor: 'var(--purple-accent)', cursor: 'pointer' }}
                            />
                          </div>
                        )}

                        <button
                          onClick={handleFuse}
                          disabled={visionLoading || !sarImageId}
                          style={{
                            background: 'linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)',
                            border: 'none',
                            borderRadius: '8px',
                            padding: '8px 12px',
                            color: '#fff',
                            fontWeight: '600',
                            fontSize: '12px',
                            cursor: (visionLoading || !sarImageId) ? 'not-allowed' : 'pointer',
                            opacity: (visionLoading || !sarImageId) ? 0.6 : 1
                          }}
                        >
                          {visionLoading ? 'Fusing Rasters...' : 'Execute Live Fusion'}
                        </button>
                      </div>
                    )}

                    {/* TASK 5: BI-TEMPORAL CHANGE DETECTION (Phase 3) */}
                    {visionTask === 'change' && (
                      <div className="glass-card" style={{ padding: '12px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '12px', fontWeight: '600', color: '#fff' }}>Siamese U-Net Change Engine</span>
                          <span style={{ fontSize: '10px', color: '#ef4444', fontWeight: '600' }}>Phase 3</span>
                        </div>
                        <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0 }}>
                          Detects structural and building changes across multi-date acquisitions with sub-pixel co-registration.
                        </p>

                        {/* Quick Load Jammu Bi-Temporal Pair */}
                        <button
                          onClick={handleLoadJammuPair}
                          style={{
                            background: 'linear-gradient(135deg, rgba(0, 240, 255, 0.15), rgba(239, 68, 68, 0.15))',
                            border: '1px solid rgba(0, 240, 255, 0.35)',
                            borderRadius: '8px',
                            padding: '8px 10px',
                            color: '#fff',
                            fontSize: '11px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px'
                          }}
                        >
                          <GitCompare size={14} color="var(--cyan-core)" />
                          <span>⚡ Load Jammu Pair (T1 & T2)</span>
                        </button>

                        {/* Custom Dual GeoTIFF Upload Button */}
                        <button
                          onClick={() => setIsDualUploadOpen(true)}
                          style={{
                            background: 'rgba(0, 240, 255, 0.08)',
                            border: '1px solid rgba(0, 240, 255, 0.3)',
                            borderRadius: '8px',
                            padding: '8px 10px',
                            color: 'var(--cyan-core)',
                            fontSize: '11px',
                            fontWeight: '600',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px'
                          }}
                        >
                          <UploadCloud size={14} color="var(--cyan-core)" />
                          <span>Upload Custom GeoTIFF Pair (T1 & T2)</span>
                        </button>

                        <div>
                          <label style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>

                            Comparison Image (T2 Post-Acquisition):
                          </label>
                          <select
                            value={changeImageId2}
                            onChange={(e) => setChangeImageId2(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '6px',
                              borderRadius: '6px',
                              background: 'rgba(0, 0, 0, 0.4)',
                              border: '1px solid var(--border-subtle)',
                              color: '#fff',
                              fontSize: '11px'
                            }}
                          >
                            <option value="">-- Select Comparison Raster (T2) --</option>
                            {images.filter(img => img.id !== activeImage.id).map(img => (
                              <option key={img.id} value={img.id}>{img.filename}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '4px' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Change Probability Threshold</span>
                            <span style={{ color: '#ef4444', fontWeight: '600' }}>{Math.round(changeThreshold * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min="0.1"
                            max="0.8"
                            step="0.05"
                            value={changeThreshold}
                            onChange={(e) => setChangeThreshold(parseFloat(e.target.value))}
                            style={{ width: '100%', accentColor: '#ef4444', cursor: 'pointer' }}
                          />
                        </div>

                        <button
                          onClick={handleChangeDetection}
                          disabled={visionLoading || !changeImageId2}
                          style={{
                            background: 'linear-gradient(135deg, #ef4444 0%, #f59e0b 100%)',
                            border: 'none',
                            borderRadius: '8px',
                            padding: '8px 12px',
                            color: '#fff',
                            fontWeight: '600',
                            fontSize: '12px',
                            cursor: (visionLoading || !changeImageId2) ? 'not-allowed' : 'pointer',
                            opacity: (visionLoading || !changeImageId2) ? 0.6 : 1
                          }}
                        >
                          {visionLoading ? 'Analyzing Change Dynamics...' : 'Run Bi-Temporal Change Detection'}
                        </button>

                        {/* Side-by-Side Dual Viewport Toggle */}
                        <button
                          onClick={() => {
                            if (!activeImage || !changeImageId2) {
                              setVisionMessage({ type: 'info', text: 'Select both T1 and T2 images to open Side-by-Side view.' });
                              return;
                            }
                            const img1 = activeImage;
                            const img2 = images.find(i => i.id === changeImageId2);
                            setSideBySideImage1(img1);
                            setSideBySideImage2(img2);
                            setIsSideBySide(!isSideBySide);
                          }}
                          style={{
                            background: isSideBySide ? 'rgba(0, 240, 255, 0.2)' : 'rgba(255, 255, 255, 0.06)',
                            border: `1px solid ${isSideBySide ? 'var(--cyan-core)' : 'var(--border-subtle)'}`,
                            borderRadius: '8px',
                            padding: '8px 12px',
                            color: isSideBySide ? 'var(--cyan-core)' : '#cbd5e1',
                            fontWeight: '600',
                            fontSize: '11px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px'
                          }}
                        >
                          <ArrowRightLeft size={14} />
                          <span>{isSideBySide ? 'Exit Side-by-Side View' : '↔️ Open Side-by-Side Dual View'}</span>
                        </button>

                        {/* Change Detection Summary Results */}
                        {changeResult && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px', padding: '10px', background: 'rgba(0, 0, 0, 0.4)', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Status</span>
                              <span style={{ fontSize: '11px', fontWeight: '600', color: changeResult.change_detected ? '#ef4444' : 'var(--emerald-live)' }}>
                                {changeResult.change_detected ? 'Changes Detected' : 'No Significant Changes'}
                              </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Total Change Area</span>
                              <span style={{ fontSize: '11px', fontWeight: '600', color: '#fff' }}>
                                {changeResult.change_area_hectares} ha ({changeResult.change_area_sq_m} m²)
                              </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Detected Polygons</span>
                              <span style={{ fontSize: '11px', fontWeight: '600', color: 'var(--cyan-core)' }}>
                                {changeResult.total_features} clusters
                              </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Scene Coverage</span>
                              <span style={{ fontSize: '11px', fontWeight: '600', color: '#f59e0b' }}>
                                {changeResult.change_percentage}%
                              </span>
                            </div>

                            {/* Quick image toggle buttons */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginTop: '4px' }}>
                              <button
                                onClick={() => {
                                  const t1 = images.find(i => i.id === changeResult.image_id_1);
                                  if (t1) setActiveImage(t1);
                                }}
                                style={{
                                  padding: '5px',
                                  borderRadius: '5px',
                                  border: '1px solid var(--border-subtle)',
                                  background: activeImage.id === changeResult.image_id_1 ? 'var(--cyan-core)' : 'rgba(255, 255, 255, 0.05)',
                                  color: activeImage.id === changeResult.image_id_1 ? '#080b11' : '#fff',
                                  fontSize: '10px',
                                  fontWeight: '600',
                                  cursor: 'pointer'
                                }}
                              >
                                View T1 (Pre)
                              </button>
                              <button
                                onClick={() => {
                                  const t2 = images.find(i => i.id === changeResult.image_id_2);
                                  if (t2) setActiveImage(t2);
                                }}
                                style={{
                                  padding: '5px',
                                  borderRadius: '5px',
                                  border: '1px solid var(--border-subtle)',
                                  background: activeImage.id === changeResult.image_id_2 ? '#ef4444' : 'rgba(255, 255, 255, 0.05)',
                                  color: '#fff',
                                  fontSize: '10px',
                                  fontWeight: '600',
                                  cursor: 'pointer'
                                }}
                              >
                                View T2 (Post)
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB: SPATIAL METADATA INSPECTOR */}
            {activeTab === 'metadata' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {!activeImage ? (
                  <div style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--text-muted)' }}>
                    Select an image from the catalog to inspect its spatial parameters.
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h3 style={{ fontSize: '14px', fontWeight: '600', color: '#fff' }}>
                        Raster Properties
                      </h3>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          id="download-dossier-pdf-btn"
                          onClick={() => handleDownloadImagePdf(activeImage)}
                          disabled={isDownloadingPdf}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                            background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.2) 0%, rgba(220, 38, 38, 0.25) 100%)',
                            border: '1px solid rgba(239, 68, 68, 0.45)',
                            borderRadius: '6px',
                            padding: '4px 10px',
                            color: '#fca5a5',
                            fontSize: '11px',
                            fontWeight: '600',
                            cursor: isDownloadingPdf ? 'not-allowed' : 'pointer',
                            boxShadow: '0 0 10px rgba(239, 68, 68, 0.2)'
                          }}
                          title="Download publication-grade ISRO SIH26167 intelligence dossier PDF"
                        >
                          {isDownloadingPdf ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} color="#fca5a5" />}
                          {isDownloadingPdf ? 'Exporting...' : 'Dossier (PDF)'}
                        </button>
                        <button
                          onClick={copyGeoJSON}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: 'rgba(255, 255, 255, 0.08)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '6px',
                            padding: '4px 8px',
                            color: 'var(--cyan-core)',
                            fontSize: '11px',
                            cursor: 'pointer'
                          }}
                        >
                          <FileCode size={12} />
                          {copyStatus || 'Copy GeoJSON'}
                        </button>
                      </div>
                    </div>

                    {/* Visual Satellite Preview Card */}
                    <div className="glass-card" style={{ padding: '10px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{
                        position: 'relative',
                        width: '100%',
                        height: '140px',
                        borderRadius: '8px',
                        overflow: 'hidden',
                        background: 'radial-gradient(circle at center, #111a2e 0%, #060913 100%)',
                        border: '1px solid rgba(0, 240, 255, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        <img
                          src={`${API_BASE}/images/${activeImage.id}/thumbnail?max_size=320`}
                          alt={activeImage.filename}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                          onError={(e) => { e.target.style.display = 'none'; }}
                        />
                        <div style={{
                          position: 'absolute',
                          bottom: '6px',
                          right: '6px',
                          background: 'rgba(0,0,0,0.7)',
                          backdropFilter: 'blur(6px)',
                          padding: '3px 8px',
                          borderRadius: '4px',
                          fontSize: '10px',
                          fontFamily: 'var(--font-mono)',
                          color: 'var(--cyan-core)',
                          border: '1px solid rgba(0,240,255,0.3)'
                        }}>
                          {activeImage.width} × {activeImage.height} px
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Satellite Preview</span>
                        <a
                          href={`${API_BASE}/images/${activeImage.id}/thumbnail?max_size=512`}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            color: 'var(--cyan-core)',
                            fontSize: '11px',
                            textDecoration: 'none'
                          }}
                        >
                          <ExternalLink size={11} /> View Raw Image
                        </a>
                      </div>
                    </div>

                    {/* One-Click Complete Summary Quick Action in Metadata Tab */}
                    <button
                      onClick={() => {
                        setActiveTab('copilot');
                        handleAskAiQuestion("Summarize this satellite image in detail with complete land cover, physical scale, and environmental analysis.");
                      }}
                      style={{
                        background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.25), rgba(0, 240, 255, 0.2))',
                        border: '1px solid rgba(168, 85, 247, 0.45)',
                        borderRadius: '8px',
                        padding: '10px 14px',
                        color: '#f8fafc',
                        fontSize: '12px',
                        fontWeight: '600',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        cursor: 'pointer',
                        boxShadow: '0 0 16px rgba(168, 85, 247, 0.2)',
                        transition: 'all 0.2s'
                      }}
                    >
                      <Sparkles size={14} color="#c084fc" />
                      <span>✨ Generate Complete AI Summary</span>
                    </button>

                    {/* Opacity Control Slider */}
                    <div className="glass-card" style={{ padding: '12px', borderRadius: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '8px' }}>
                        <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Sliders size={14} /> Layer Opacity
                        </span>
                        <span style={{ color: 'var(--cyan-core)', fontWeight: '600' }}>
                          {Math.round(opacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={opacity}
                        onChange={(e) => setOpacity(parseFloat(e.target.value))}
                        style={{ width: '100%', accentColor: 'var(--cyan-core)', cursor: 'pointer' }}
                      />
                    </div>

                    {/* Metadata Key-Value Grid */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {[
                        { label: 'Filename', val: activeImage.filename },
                        { label: 'Coordinate System (CRS)', val: activeImage.crs || 'Not Specified', highlight: true },
                        { label: 'Dimensions', val: `${activeImage.width} × ${activeImage.height} px (${((activeImage.width * activeImage.height) / 1000000).toFixed(2)} MP)` },
                        { label: 'Band Configuration', val: `${activeImage.band_count} Bands (${activeImage.dtypes ? activeImage.dtypes.join(', ') : 'uint8'})` },
                        { label: 'File Size', val: `${(activeImage.filesize / 1024).toFixed(1)} KB` },
                        { 
                          label: 'Spatial Resolution', 
                          val: activeImage.resolution ? `${activeImage.resolution[0].toFixed(6)}° / px` : 'N/A' 
                        }
                      ].map((item, idx) => (
                        <div key={idx} className="glass-card" style={{ padding: '10px 12px', borderRadius: '8px' }}>
                          <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block' }}>
                            {item.label}
                          </span>
                          <span style={{
                            fontSize: '12px',
                            fontWeight: '500',
                            fontFamily: item.highlight ? 'var(--font-mono)' : 'inherit',
                            color: item.highlight ? 'var(--cyan-core)' : '#fff',
                            wordBreak: 'break-all'
                          }}>
                            {item.val}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Bounding Extent */}
                    {activeImage.bounds && (
                      <div className="glass-card" style={{ padding: '12px', borderRadius: '8px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
                          Geographic Bounds (WGS84)
                        </span>
                        <div style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '11px',
                          color: 'var(--emerald-live)',
                          background: 'rgba(0, 0, 0, 0.3)',
                          padding: '8px',
                          borderRadius: '6px',
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          gap: '6px'
                        }}>
                          <div>W: {activeImage.bounds[0]?.toFixed(4)}</div>
                          <div>E: {activeImage.bounds[2]?.toFixed(4)}</div>
                          <div>S: {activeImage.bounds[1]?.toFixed(4)}</div>
                          <div>N: {activeImage.bounds[3]?.toFixed(4)}</div>
                        </div>
                      </div>
                    )}

                    {/* City Quantitative Geospatial Analysis Report */}
                    {cityAnalysis && (
                      <div className="glass-card" style={{ padding: '14px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '10px', border: '1px solid rgba(0, 240, 255, 0.25)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--cyan-core)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            {cityAnalysis.city} Analytical Report
                          </span>
                          <span style={{ fontSize: '10px', background: 'rgba(0, 240, 255, 0.1)', color: 'var(--cyan-core)', padding: '2px 6px', borderRadius: '4px', fontFamily: 'var(--font-mono)' }}>
                            {cityAnalysis.scene_area_km2} km²
                          </span>
                        </div>

                        {/* AI Summary */}
                        <p style={{ fontSize: '11px', lineHeight: '1.5', color: 'var(--text-secondary)', margin: 0 }}>
                          {cityAnalysis.ai_analytical_summary}
                        </p>

                        {/* Landcover Breakdown Bars */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', background: 'rgba(0,0,0,0.3)', padding: '8px', borderRadius: '6px' }}>
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: '600' }}>LANDCOVER COMPOSITION</span>
                          
                          {/* Urban */}
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '2px' }}>
                              <span style={{ color: '#cbd5e1' }}>Urban Build-up</span>
                              <span style={{ color: '#fff', fontWeight: '600' }}>{cityAnalysis.landcover_breakdown?.urban_buildup_percent}%</span>
                            </div>
                            <div style={{ height: '4px', background: 'rgba(255,255,255,0.1)', borderRadius: '2px', overflow: 'hidden' }}>
                              <div style={{ width: `${cityAnalysis.landcover_breakdown?.urban_buildup_percent || 0}%`, height: '100%', background: '#94a3b8' }} />
                            </div>
                          </div>

                          {/* Water */}
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '2px' }}>
                              <span style={{ color: '#60a5fa' }}>Water Bodies</span>
                              <span style={{ color: '#fff', fontWeight: '600' }}>{cityAnalysis.landcover_breakdown?.water_bodies_percent}%</span>
                            </div>
                            <div style={{ height: '4px', background: 'rgba(255,255,255,0.1)', borderRadius: '2px', overflow: 'hidden' }}>
                              <div style={{ width: `${cityAnalysis.landcover_breakdown?.water_bodies_percent || 0}%`, height: '100%', background: '#3b82f6' }} />
                            </div>
                          </div>

                          {/* Vegetation */}
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '2px' }}>
                              <span style={{ color: '#4ade80' }}>Vegetation Canopy</span>
                              <span style={{ color: '#fff', fontWeight: '600' }}>{cityAnalysis.landcover_breakdown?.vegetation_canopy_percent}%</span>
                            </div>
                            <div style={{ height: '4px', background: 'rgba(255,255,255,0.1)', borderRadius: '2px', overflow: 'hidden' }}>
                              <div style={{ width: `${cityAnalysis.landcover_breakdown?.vegetation_canopy_percent || 0}%`, height: '100%', background: '#22c55e' }} />
                            </div>
                          </div>

                          {/* Desert / Bare if present */}
                          {cityAnalysis.landcover_breakdown?.bare_soil_desert_percent > 0 && (
                            <div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '2px' }}>
                                <span style={{ color: '#fde047' }}>Bare Soil / Desert</span>
                                <span style={{ color: '#fff', fontWeight: '600' }}>{cityAnalysis.landcover_breakdown?.bare_soil_desert_percent}%</span>
                              </div>
                              <div style={{ height: '4px', background: 'rgba(255,255,255,0.1)', borderRadius: '2px', overflow: 'hidden' }}>
                                <div style={{ width: `${cityAnalysis.landcover_breakdown?.bare_soil_desert_percent || 0}%`, height: '100%', background: '#eab308' }} />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Radar Profile */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '10px' }}>
                          <div style={{ background: 'rgba(168, 85, 247, 0.1)', padding: '6px 8px', borderRadius: '6px', border: '1px solid rgba(168, 85, 247, 0.2)' }}>
                            <span style={{ color: '#d8b4fe', display: 'block' }}>SAR Contrast</span>
                            <span style={{ color: '#fff', fontWeight: '700', fontSize: '12px' }}>{cityAnalysis.radar_telemetry?.double_bounce_contrast_ratio}x</span>
                          </div>
                          <div style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '6px 8px', borderRadius: '6px', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                            <span style={{ color: '#6ee7b7', display: 'block' }}>Canopy NDVI</span>
                            <span style={{ color: '#fff', fontWeight: '700', fontSize: '12px' }}>{cityAnalysis.vegetation_telemetry?.mean_canopy_ndvi}</span>
                          </div>
                        </div>

                        {/* Key Landmarks */}
                        {cityAnalysis.key_landmarks && cityAnalysis.key_landmarks.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: '600' }}>IDENTIFIED LANDMARKS</span>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                              {cityAnalysis.key_landmarks.map((lm, i) => (
                                <div
                                  key={i}
                                  onClick={() => {
                                    if (mapViewerRef.current?.flyToCoords) {
                                      mapViewerRef.current.flyToCoords(lm.lat, lm.lng, 15);
                                    }
                                  }}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    background: 'rgba(255,255,255,0.03)',
                                    padding: '5px 8px',
                                    borderRadius: '5px',
                                    fontSize: '11px',
                                    cursor: 'pointer'
                                  }}
                                >
                                  <span style={{ color: '#fff', fontWeight: '500' }}>{lm.name}</span>
                                  <span style={{ color: 'var(--cyan-core)', fontSize: '10px', fontFamily: 'var(--font-mono)' }}>Fly To</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}


          </div>
        </aside>
        )}

        {/* Center Interactive Map View */}
        <main style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}>
          {isSideBySide && sideBySideImage1 && sideBySideImage2 ? (
            <SideBySideMapViewer
              image1={sideBySideImage1}
              image2={sideBySideImage2}
              changeResult={changeResult}
              activeBasemap={activeBasemap}
              onClose={() => setIsSideBySide(false)}
              apiBaseUrl={API_BASE}
            />
          ) : (
            <>
              {/* Interactive ROI Toolbar for Target Spatial Querying */}
              <MapRoiToolbar
                drawingMode={drawingMode}
                setDrawingMode={setDrawingMode}
                activeRoi={activeRoi}
                onClearRoi={handleClearRoi}
                style={{
                  left: sidebarOpen ? '424px' : '76px',
                  top: '76px',
                  transition: 'left 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
                }}
              />

              {/* Floating Basemap Switcher Pill (Google Earth First) */}
              <div style={{
                position: 'absolute',
                bottom: '12px',
                left: sidebarOpen ? '424px' : '76px',
                zIndex: 800,
                display: 'flex',
                background: 'rgba(9, 14, 26, 0.9)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                padding: '4px',
                borderRadius: '24px',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                boxShadow: '0 4px 20px rgba(0, 0, 0, 0.6)',
                gap: '4px',
                transition: 'left 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
                pointerEvents: 'auto'
              }}>
                {[
                  { id: 'googleHybrid', label: 'Hybrid' },
                  { id: 'googleSat', label: 'Satellite' },
                  { id: 'googleTerrain', label: 'Terrain' },
                  { id: 'esri', label: 'Esri' },
                  { id: 'dark', label: 'Dark' }
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setActiveBasemap(item.id)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '16px',
                      border: 'none',
                      fontSize: '11px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      background: activeBasemap === item.id ? 'var(--cyan-core)' : 'transparent',
                      color: activeBasemap === item.id ? '#080b11' : 'var(--text-secondary)'
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <MapViewer
                ref={mapViewerRef}
                activeImage={activeImage}
                activeBasemap={activeBasemap}
                opacity={opacity}
                is3DMode={is3DMode}
                vectorOverlay={vectorOverlay}
                onTelemetryUpdate={setTelemetry}
                apiBaseUrl={API_BASE}
                drawingMode={drawingMode}
                setDrawingMode={setDrawingMode}
                activeRoi={activeRoi}
                onRoiCreated={(geojson) => setActiveRoi(geojson)}
              />

              {/* Google Earth 3D Compass & Navigation Controls */}
              <EarthControls
                is3DMode={is3DMode}
                onToggle3D={() => setIs3DMode(!is3DMode)}
                onZoomIn={() => mapViewerRef.current?.zoomIn()}
                onZoomOut={() => mapViewerRef.current?.zoomOut()}
                onResetNorth={() => mapViewerRef.current?.resetNorth()}
                onCenterScene={() => mapViewerRef.current?.centerActiveScene()}
                isFullscreen={isFullscreen}
                onToggleFullscreen={toggleFullscreen}
                hasActiveScene={Boolean(activeImage?.bounds)}
              />

              {/* Google Earth Live Telemetry Bar */}
              <EarthTelemetry
                telemetry={telemetry}
                is3DMode={is3DMode}
                activeBasemapName={activeBasemap}
              />
            </>
          )}
        </main>
      </div>

      {/* Live STAC Satellite Ingestion Modal */}
      <StacIngestionModal
        isOpen={isStacModalOpen}
        onClose={() => setIsStacModalOpen(false)}
        activeRoi={activeRoi}
        activeImage={activeImage}
        onIngestSuccess={(newImage) => {
          setImages((prev) => [newImage, ...prev.filter(img => img.id !== newImage.id)]);
          setActiveImage(newImage);
          setActiveTab('catalog');
          setTimeout(() => {
            if (mapViewerRef.current?.centerActiveScene) {
              mapViewerRef.current.centerActiveScene();
            }
          }, 350);
        }}
      />

      {/* Custom Bi-Temporal Dual GeoTIFF Upload Modal */}
      <DualImageUploadModal
        isOpen={isDualUploadOpen}
        onClose={() => setIsDualUploadOpen(false)}
        onPairUploaded={handlePairUploaded}
      />


      {/* Footer / Status Bar */}
      <footer className="glass-panel" style={{
        height: '32px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        fontSize: '11px',
        color: 'var(--text-muted)',
        borderTop: '1px solid var(--border-subtle)',
        zIndex: 1000
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <span>SatQuery AI <strong style={{ color: 'var(--cyan-core)' }}>v1.0 (Production)</strong></span>
          <span>Engine: <span style={{ color: 'var(--cyan-core)' }}>Multi-Modal YOLO-OBB • Spectral Indices • Siamese U-Net • GeoAI Copilot</span></span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {activeImage ? (
            <span>Active: <strong style={{ color: '#fff' }}>{activeImage.filename}</strong></span>
          ) : (
            <span>No active raster</span>
          )}
        </div>
      </footer>
    </div>
  );
}
