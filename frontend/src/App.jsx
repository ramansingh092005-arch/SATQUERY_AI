import React, { useState, useEffect, useRef } from 'react';
import MapViewer from './components/MapViewer';
import EarthControls from './components/EarthControls';
import EarthTelemetry from './components/EarthTelemetry';
import EarthSearchBar from './components/EarthSearchBar';
import { 
  Layers, 
  Upload, 
  Globe, 
  Info, 
  Trash2, 
  Maximize2, 
  Sliders, 
  CheckCircle2, 
  AlertCircle, 
  FileCode, 
  Compass, 
  Cpu, 
  ChevronRight,
  Database,
  ExternalLink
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
  const [activeTab, setActiveTab] = useState('catalog'); // 'catalog' | 'metadata' | 'phases'
  const [apiConnected, setApiConnected] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [copyStatus, setCopyStatus] = useState('');
  
  const fileInputRef = useRef(null);
  const mapViewerRef = useRef(null);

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
                fontWeight: '600',
                padding: '2px 8px',
                borderRadius: '12px',
                background: 'rgba(0, 240, 255, 0.12)',
                color: 'var(--cyan-core)',
                border: '1px solid rgba(0, 240, 255, 0.3)'
              }}>
                Phase 1 Active
              </span>
            </div>
            <p style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Remote-Sensing Pipeline & Dynamic Tile Engine
            </p>
          </div>
        </div>

        {/* Center Basemap Switcher (Google Earth First) */}
        <div style={{
          display: 'flex',
          background: 'rgba(0, 0, 0, 0.4)',
          padding: '4px',
          borderRadius: '8px',
          border: '1px solid var(--border-subtle)',
          gap: '4px'
        }}>
          {[
            { id: 'googleHybrid', label: 'Google Hybrid' },
            { id: 'googleSat', label: 'Google Satellite' },
            { id: 'googleTerrain', label: 'Google Terrain' },
            { id: 'esri', label: 'Esri Clarity' },
            { id: 'dark', label: 'Dark Cosmos' }
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveBasemap(item.id)}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: 'none',
                fontSize: '12px',
                fontWeight: '500',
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
        
        {/* Google Earth Search & Landmark Fly-To Pill */}
        <EarthSearchBar
          onFlyTo={(lat, lng, zoom) => mapViewerRef.current?.flyTo(lat, lng, zoom)}
          activeImage={activeImage}
        />

        {/* Floating Sidebar (Left) */}
        <aside className="glass-panel" style={{
          position: 'absolute',
          top: '16px',
          left: '16px',
          bottom: '16px',
          width: '360px',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 900,
          overflow: 'hidden'
        }}>
          {/* Sidebar Tabs */}
          <div style={{
            display: 'flex',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'rgba(0, 0, 0, 0.2)'
          }}>
            {[
              { id: 'catalog', label: 'Catalog', icon: Layers, count: images.length },
              { id: 'metadata', label: 'Metadata', icon: Info },
              { id: 'phases', label: 'AI Roadmap', icon: Cpu }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '12px 8px',
                    background: isActive ? 'rgba(0, 240, 255, 0.08)' : 'transparent',
                    border: 'none',
                    borderBottom: isActive ? '2px solid var(--cyan-core)' : '2px solid transparent',
                    color: isActive ? 'var(--cyan-core)' : 'var(--text-secondary)',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  <Icon size={14} />
                  {tab.label}
                  {tab.count !== undefined && (
                    <span style={{
                      background: 'rgba(255, 255, 255, 0.1)',
                      padding: '1px 6px',
                      borderRadius: '10px',
                      fontSize: '10px'
                    }}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Sidebar Tab Content */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            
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

                {/* Imagery List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
                      Ingested Rasters ({images.length})
                    </span>
                    <button
                      onClick={fetchImages}
                      style={{ background: 'none', border: 'none', color: 'var(--cyan-core)', fontSize: '11px', cursor: 'pointer' }}
                    >
                      Refresh
                    </button>
                  </div>

                  {images.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '30px 16px', color: 'var(--text-muted)', fontSize: '13px' }}>
                      No satellite images uploaded yet. Upload a GeoTIFF to see dynamic tile rendering!
                    </div>
                  ) : (
                    images.map((img) => {
                      const isSelected = activeImage?.id === img.id;
                      return (
                        <div
                          key={img.id}
                          onClick={() => setActiveImage(img)}
                          className="glass-card"
                          style={{
                            padding: '12px',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            border: isSelected ? '1px solid var(--cyan-core)' : '1px solid var(--border-subtle)',
                            background: isSelected ? 'rgba(0, 240, 255, 0.08)' : 'var(--bg-card)',
                            display: 'flex',
                            gap: '12px',
                            alignItems: 'center'
                          }}
                        >
                          {/* Thumbnail preview */}
                          <div style={{
                            width: '56px',
                            height: '56px',
                            borderRadius: '6px',
                            overflow: 'hidden',
                            backgroundColor: '#000',
                            flexShrink: 0,
                            border: '1px solid rgba(255, 255, 255, 0.1)'
                          }}>
                            <img
                              src={`${API_BASE}${img.thumbnail_url}`}
                              alt={img.filename}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              onError={(e) => { e.target.style.display = 'none'; }}
                            />
                          </div>

                          {/* Info */}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <h4 style={{
                              fontSize: '13px',
                              fontWeight: '600',
                              color: isSelected ? 'var(--cyan-core)' : '#fff',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}>
                              {img.filename}
                            </h4>
                            <div style={{ display: 'flex', gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
                              <span style={{
                                fontSize: '10px',
                                background: 'rgba(255, 255, 255, 0.08)',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                color: 'var(--text-secondary)'
                              }}>
                                {img.crs || 'CRS unknown'}
                              </span>
                              <span style={{
                                fontSize: '10px',
                                background: 'rgba(255, 255, 255, 0.08)',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                color: 'var(--text-secondary)'
                              }}>
                                {img.width}×{img.height}
                              </span>
                              <span style={{
                                fontSize: '10px',
                                background: 'rgba(16, 185, 129, 0.15)',
                                color: 'var(--emerald-live)',
                                padding: '1px 6px',
                                borderRadius: '4px'
                              }}>
                                {img.band_count} {img.band_count === 1 ? 'band' : 'bands'}
                              </span>
                            </div>
                          </div>

                          {/* Delete Icon */}
                          <button
                            onClick={(e) => handleDelete(img.id, e)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: 'var(--text-muted)',
                              cursor: 'pointer',
                              padding: '6px',
                              borderRadius: '4px'
                            }}
                            title="Delete raster"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}

            {/* TAB 2: SPATIAL METADATA INSPECTOR */}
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
                  </>
                )}
              </div>
            )}

            {/* TAB 3: PHASE ROADMAP & AI PIPELINES */}
            {activeTab === 'phases' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  The SatQuery architecture builds modular capabilities. Phase 1 provides the foundational image tiles for all downstream intelligence:
                </div>

                {[
                  { phase: 'Phase 1', title: 'Raster Pipeline & Tiling', status: 'Active (Current)', color: 'var(--emerald-live)' },
                  { phase: 'Phase 2', title: 'Baseline Vision (YOLO/U-Net)', status: 'Upcoming', desc: 'Object detection & land classification' },
                  { phase: 'Phase 3', title: 'Change Detection (Bi-temporal)', status: 'Upcoming', desc: 'Siamese change mask inference' },
                  { phase: 'Phase 4', title: 'Natural Language Query Layer', status: 'Upcoming', desc: 'Intent classification & task routing' },
                  { phase: 'Phase 5', title: 'VLM Reasoning (GeoChat / Qwen)', status: 'Upcoming', desc: 'Multimodal grounded spatial dialogue' },
                  { phase: 'Phase 6', title: 'GIS Geometric Reasoning', status: 'Upcoming', desc: 'Area (UTM/equal-area) & distance calculations' },
                  { phase: 'Phase 7', title: 'Grounded Evidence Bundling', status: 'Upcoming', desc: 'Visual polygons & audit confidence' }
                ].map((p, idx) => (
                  <div key={idx} className="glass-card" style={{ padding: '12px', borderRadius: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ fontSize: '11px', fontWeight: '700', color: p.color || 'var(--cyan-core)' }}>
                        {p.phase}
                      </span>
                      <span style={{
                        fontSize: '10px',
                        padding: '2px 6px',
                        borderRadius: '6px',
                        background: p.status.includes('Active') ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255, 255, 255, 0.06)',
                        color: p.status.includes('Active') ? 'var(--emerald-live)' : 'var(--text-muted)'
                      }}>
                        {p.status}
                      </span>
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: '600', color: '#fff' }}>
                      {p.title}
                    </div>
                    {p.desc && (
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {p.desc}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Center Interactive Map View */}
        <main style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}>
          <MapViewer
            ref={mapViewerRef}
            activeImage={activeImage}
            activeBasemap={activeBasemap}
            opacity={opacity}
            is3DMode={is3DMode}
            onTelemetryUpdate={setTelemetry}
            apiBaseUrl={API_BASE}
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
        </main>
      </div>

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
          <span>SatQuery AI v0.1.0</span>
          <span>Engine: <span style={{ color: 'var(--cyan-core)' }}>rio-tiler + FastAPI</span></span>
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
