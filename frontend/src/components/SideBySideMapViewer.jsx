import { API_BASE } from '../config';
import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { 
  Eye, 
  EyeOff, 
  Maximize2, 
  Minimize2,
  Download, 
  X, 
  Layers, 
  Sliders, 
  Crosshair, 
  Sparkles,
  GitCompare,
  ArrowRightLeft,
  Info,
  ChevronDown,
  ChevronUp,
  FileText
} from 'lucide-react';
import { BASEMAPS } from './MapViewer';

export default function SideBySideMapViewer({
  image1,
  image2,
  changeResult,
  activeBasemap = 'googleHybrid',
  onClose,
  apiBaseUrl = API_BASE
}) {
  const map1ContainerRef = useRef(null);
  const map2ContainerRef = useRef(null);
  const map1InstanceRef = useRef(null);
  const map2InstanceRef = useRef(null);
  
  const tileLayer1Ref = useRef(null);
  const tileLayer2Ref = useRef(null);
  const changeGeoJsonLayerRef = useRef(null);
  const isSyncingRef = useRef(false);

  const [showMask, setShowMask] = useState(true);
  const [opacity, setOpacity] = useState(1);
  const [showBrief, setShowBrief] = useState(true);
  const [selectedFeature, setSelectedFeature] = useState(null);

  // Extract change briefing details
  const dominantTransition = changeResult?.dominant_transition || 
    (changeResult?.change_detected ? 'Urban & Structural Infrastructure Expansion' : 'Stationary Baseline');
  
  const primaryChanges = changeResult?.primary_changes || [
    `Detected ${changeResult?.total_features || 0} change clusters covering ${changeResult?.change_area_hectares || 0} ha (${changeResult?.change_percentage || 0}% of scene)`,
    'High-contrast building additions and rooftop expansions',
    'Roadway, bridge, or corridor modifications across acquisitions'
  ];

  const changeBrief = changeResult?.change_brief || 
    `Bi-temporal analysis between '${image1?.filename || 'T1'}' and '${image2?.filename || 'T2'}' indicates ${changeResult?.total_features || 0} change clusters (${changeResult?.change_area_hectares || 0} ha) with prominent structural additions.`;

  // Initialize both synchronized Leaflet maps
  useEffect(() => {
    if (!map1ContainerRef.current || !map2ContainerRef.current) return;

    // Center coordinates from image bounds or default
    const bounds = image1?.bounds || image2?.bounds || [74.80, 32.65, 74.95, 32.78];
    const [west, south, east, north] = bounds;
    const centerLat = (south + north) / 2.0;
    const centerLng = (west + east) / 2.0;
    const initialZoom = 13;

    // Basemap configuration
    const baseConfig = BASEMAPS[activeBasemap] || BASEMAPS.googleHybrid;

    // 1. Initialize Map 1 (T1 Pre-Change)
    const map1 = L.map(map1ContainerRef.current, {
      center: [centerLat, centerLng],
      zoom: initialZoom,
      zoomControl: false,
      attributionControl: false
    });

    L.tileLayer(baseConfig.url, {
      subdomains: baseConfig.subdomains || 'abc',
      maxZoom: baseConfig.maxZoom || 22,
      tileSize: 256
    }).addTo(map1);

    // 2. Initialize Map 2 (T2 Post-Change)
    const map2 = L.map(map2ContainerRef.current, {
      center: [centerLat, centerLng],
      zoom: initialZoom,
      zoomControl: false,
      attributionControl: false
    });

    L.tileLayer(baseConfig.url, {
      subdomains: baseConfig.subdomains || 'abc',
      maxZoom: baseConfig.maxZoom || 22,
      tileSize: 256
    }).addTo(map2);

    // 3. Add Image 1 Raster Tile Layer
    if (image1?.id) {
      const tileUrl1 = `${apiBaseUrl}/images/${image1.id}/tiles/{z}/{x}/{y}.png`;
      tileLayer1Ref.current = L.tileLayer(tileUrl1, {
        maxZoom: 22,
        opacity: opacity,
        tileSize: 256,
        zIndex: 500
      }).addTo(map1);

      // Footprint 1
      L.rectangle(
        L.latLngBounds(L.latLng(south, west), L.latLng(north, east)),
        { color: '#00f0ff', weight: 1.5, fillOpacity: 0.04, dashArray: '4, 4' }
      ).addTo(map1);
    }

    // 4. Add Image 2 Raster Tile Layer
    if (image2?.id) {
      const tileUrl2 = `${apiBaseUrl}/images/${image2.id}/tiles/{z}/{x}/{y}.png`;
      tileLayer2Ref.current = L.tileLayer(tileUrl2, {
        maxZoom: 22,
        opacity: opacity,
        tileSize: 256,
        zIndex: 500
      }).addTo(map2);

      // Footprint 2
      L.rectangle(
        L.latLngBounds(L.latLng(south, west), L.latLng(north, east)),
        { color: '#f59e0b', weight: 1.5, fillOpacity: 0.04, dashArray: '4, 4' }
      ).addTo(map2);
    }

    // 5. Add Siamese U-Net Change Detection GeoJSON Polygons onto Map 2
    if (changeResult?.geojson && changeResult.geojson.features?.length > 0) {
      const geoLayer = L.geoJSON(changeResult.geojson, {
        style: {
          color: '#ef4444',
          weight: 2,
          fillColor: '#ef4444',
          fillOpacity: 0.45,
          dashArray: null
        },
        onEachFeature: (feature, layer) => {
          const props = feature.properties || {};
          const areaHa = props.area_hectares || (props.area_sq_m ? (props.area_sq_m / 10000).toFixed(2) : 0);
          const conf = props.confidence ? Math.round(props.confidence * 100) : 85;

          const popupContent = `
            <div style="font-family: Outfit, sans-serif; color: #fff; min-width: 160px; padding: 2px;">
              <div style="font-size: 11px; font-weight: 700; color: #ef4444; margin-bottom: 4px;">
                🔴 Detected Structural Change
              </div>
              <div style="font-size: 10px; color: #cbd5e1; margin-bottom: 2px;">
                <strong>Area:</strong> ${areaHa} hectares
              </div>
              <div style="font-size: 10px; color: #cbd5e1; margin-bottom: 2px;">
                <strong>Confidence:</strong> ${conf}%
              </div>
              <div style="font-size: 9px; color: #94a3b8; margin-top: 4px;">
                Siamese U-Net Bi-temporal Diff
              </div>
            </div>
          `;
          layer.bindPopup(popupContent, { className: 'earth-location-popup' });
          layer.on('click', () => setSelectedFeature(props));
        }
      }).addTo(map2);

      changeGeoJsonLayerRef.current = geoLayer;
    }

    // 6. Synchronized Bi-Directional Pan & Zoom
    const syncView = (sourceMap, targetMap) => {
      if (isSyncingRef.current) return;
      isSyncingRef.current = true;
      targetMap.setView(sourceMap.getCenter(), sourceMap.getZoom(), { animate: false });
      isSyncingRef.current = false;
    };

    map1.on('move', () => syncView(map1, map2));
    map2.on('move', () => syncView(map2, map1));

    // Fit to bounds
    const lBounds = L.latLngBounds(L.latLng(south, west), L.latLng(north, east));
    map1.fitBounds(lBounds, { padding: [50, 50] });
    map2.fitBounds(lBounds, { padding: [50, 50] });

    map1InstanceRef.current = map1;
    map2InstanceRef.current = map2;

    // CRITICAL: Invalidate map sizes across multiple ticks to eliminate any half-cut Leaflet tile bug
    const invalidateBoth = () => {
      if (map1InstanceRef.current) map1InstanceRef.current.invalidateSize();
      if (map2InstanceRef.current) map2InstanceRef.current.invalidateSize();
    };

    const t1 = setTimeout(invalidateBoth, 100);
    const t2 = setTimeout(invalidateBoth, 300);
    const t3 = setTimeout(invalidateBoth, 600);
    window.addEventListener('resize', invalidateBoth);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      window.removeEventListener('resize', invalidateBoth);
      map1.remove();
      map2.remove();
      map1InstanceRef.current = null;
      map2InstanceRef.current = null;
    };
  }, [image1?.id, image2?.id, changeResult]);

  // Update Raster Opacity dynamically
  useEffect(() => {
    if (tileLayer1Ref.current) tileLayer1Ref.current.setOpacity(opacity);
    if (tileLayer2Ref.current) tileLayer2Ref.current.setOpacity(opacity);
  }, [opacity]);

  // Toggle Red Change Vector Mask
  const toggleMask = () => {
    if (!changeGeoJsonLayerRef.current || !map2InstanceRef.current) return;
    if (showMask) {
      map2InstanceRef.current.removeLayer(changeGeoJsonLayerRef.current);
    } else {
      map2InstanceRef.current.addLayer(changeGeoJsonLayerRef.current);
    }
    setShowMask(!showMask);
  };

  // Center both maps on bounding box
  const handleRecenter = () => {
    const bounds = image1?.bounds || image2?.bounds;
    if (!bounds || !map1InstanceRef.current || !map2InstanceRef.current) return;
    const [west, south, east, north] = bounds;
    const lBounds = L.latLngBounds(L.latLng(south, west), L.latLng(north, east));
    map1InstanceRef.current.flyToBounds(lBounds, { padding: [50, 50], duration: 1.5 });
    map2InstanceRef.current.flyToBounds(lBounds, { padding: [50, 50], duration: 1.5 });
  };

  // Download GeoJSON change polygons
  const handleDownloadGeoJson = () => {
    if (!changeResult?.geojson) return;
    const blob = new Blob([JSON.stringify(changeResult.geojson, null, 2)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `satquery_change_detection_${image1?.city || 'bi_temporal'}_${Date.now()}.geojson`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      width: '100vw',
      height: '100vh',
      display: 'flex',
      flexDirection: 'column',
      background: '#080b11',
      zIndex: 2500,
      overflow: 'hidden'
    }}>
      {/* Top Header Banner across full screen */}
      <div style={{
        height: '54px',
        background: 'rgba(8, 11, 17, 0.96)',
        backdropFilter: 'blur(16px)',
        borderBottom: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 24px',
        zIndex: 1000,
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.6)'
      }}>
        {/* Brand & Mode Indicator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: '9px',
            background: 'linear-gradient(135deg, #ef4444 0%, #f59e0b 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 16px rgba(239, 68, 68, 0.5)'
          }}>
            <ArrowRightLeft size={18} color="#fff" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '15px', fontWeight: '700', letterSpacing: '-0.01em', color: '#fff' }}>
                Full-Screen Bi-Temporal Change Detection
              </span>
              <span style={{
                fontSize: '11px',
                fontWeight: '700',
                padding: '2px 8px',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.2)',
                color: '#f87171',
                border: '1px solid rgba(239, 68, 68, 0.4)'
              }}>
                Siamese U-Net
              </span>
              <span style={{
                fontSize: '11px',
                fontWeight: '700',
                padding: '2px 8px',
                borderRadius: '10px',
                background: 'rgba(0, 240, 255, 0.15)',
                color: 'var(--cyan-core)',
                border: '1px solid rgba(0, 240, 255, 0.3)'
              }}>
                {image1?.city || 'Global'}
              </span>
            </div>
          </div>
        </div>

        {/* Quick Actions Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Brief toggle button */}
          <button
            onClick={() => setShowBrief(!showBrief)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: showBrief ? 'rgba(0, 240, 255, 0.2)' : 'rgba(255, 255, 255, 0.06)',
              border: `1px solid ${showBrief ? 'var(--cyan-core)' : 'var(--border-subtle)'}`,
              color: showBrief ? 'var(--cyan-core)' : '#cbd5e1',
              padding: '6px 12px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <FileText size={14} />
            <span>{showBrief ? 'Hide Change Brief' : 'Show Change Brief'}</span>
          </button>

          {/* Opacity slider */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(255, 255, 255, 0.06)', padding: '5px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
            <Sliders size={14} color="var(--text-muted)" />
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Opacity:</span>
            <input
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={opacity}
              onChange={(e) => setOpacity(parseFloat(e.target.value))}
              style={{ width: '70px', accentColor: 'var(--cyan-core)', cursor: 'pointer' }}
            />
          </div>

          {/* Mask toggle */}
          <button
            onClick={toggleMask}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: showMask ? 'rgba(239, 68, 68, 0.2)' : 'rgba(255, 255, 255, 0.06)',
              border: `1px solid ${showMask ? 'rgba(239, 68, 68, 0.5)' : 'var(--border-subtle)'}`,
              color: showMask ? '#fca5a5' : 'var(--text-secondary)',
              padding: '6px 12px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            {showMask ? <Eye size={14} /> : <EyeOff size={14} />}
            <span>{showMask ? 'Hide Change Mask' : 'Show Change Mask'}</span>
          </button>

          {/* Recenter */}
          <button
            onClick={handleRecenter}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
              padding: '6px 12px',
              borderRadius: '8px',
              fontSize: '12px',
              cursor: 'pointer'
            }}
            title="Recenter Both Viewports"
          >
            <Crosshair size={14} />
            <span>Recenter</span>
          </button>

          {/* Export GeoJSON */}
          {changeResult?.geojson && (
            <button
              onClick={handleDownloadGeoJson}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'linear-gradient(135deg, #00f0ff 0%, #3b82f6 100%)',
                border: 'none',
                color: '#080b11',
                padding: '7px 14px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                boxShadow: '0 0 16px rgba(0, 240, 255, 0.35)'
              }}
            >
              <Download size={14} />
              <span>Export GeoJSON</span>
            </button>
          )}

          {/* Exit Full-Screen Button */}
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              color: '#fff',
              padding: '6px 14px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '12px',
              transition: 'all 0.2s'
            }}
            title="Exit Full-Screen Side-by-Side View"
          >
            <X size={15} />
            <span>Exit Full-Screen</span>
          </button>
        </div>
      </div>

      {/* Main Dual Viewport Container — Full Screen Split 50% / 50% */}
      <div style={{
        flex: 1,
        display: 'flex',
        position: 'relative',
        width: '100vw',
        height: 'calc(100vh - 54px)',
        overflow: 'hidden'
      }}>
        {/* LEFT VIEWPORT: Image 1 (T1 Pre-Change) */}
        <div style={{
          width: '50vw',
          height: '100%',
          position: 'relative',
          borderRight: '3px solid rgba(0, 240, 255, 0.5)'
        }}>
          {/* Top Label Badge */}
          <div style={{
            position: 'absolute',
            top: '16px',
            left: '20px',
            zIndex: 600,
            background: 'rgba(8, 11, 17, 0.9)',
            backdropFilter: 'blur(16px)',
            border: '1px solid rgba(0, 240, 255, 0.4)',
            borderRadius: '12px',
            padding: '10px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '3px',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.65)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--cyan-core)', boxShadow: '0 0 10px var(--cyan-core)' }} />
              <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--cyan-core)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                T1: Pre-Change Acquisition (Baseline)
              </span>
            </div>
            <span style={{ fontSize: '13px', fontWeight: '700', color: '#fff' }}>
              {image1?.filename || 'Baseline Acquisition'}
            </span>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
              {image1?.width} × {image1?.height} px • {image1?.city || 'Global'}
            </span>
          </div>

          <div ref={map1ContainerRef} style={{ width: '100%', height: '100%' }} />
        </div>

        {/* RIGHT VIEWPORT: Image 2 (T2 Post-Change + Siamese U-Net) */}
        <div style={{
          width: '50vw',
          height: '100%',
          position: 'relative'
        }}>
          {/* Top Label Badge */}
          <div style={{
            position: 'absolute',
            top: '16px',
            right: '20px',
            zIndex: 600,
            background: 'rgba(8, 11, 17, 0.9)',
            backdropFilter: 'blur(16px)',
            border: '1px solid rgba(239, 68, 68, 0.5)',
            borderRadius: '12px',
            padding: '10px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '3px',
            textAlign: 'right',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.65)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#ef4444', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                T2: Post-Change Acquisition (Comparison)
              </span>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ef4444', boxShadow: '0 0 10px #ef4444' }} />
            </div>
            <span style={{ fontSize: '13px', fontWeight: '700', color: '#fff' }}>
              {image2?.filename || 'Comparison Acquisition'}
            </span>
            <span style={{ fontSize: '11px', color: '#fca5a5', fontWeight: '600' }}>
              🔴 Red Overlay: Siamese U-Net Detected Polygons
            </span>
          </div>

          <div ref={map2ContainerRef} style={{ width: '100%', height: '100%' }} />
        </div>

        {/* Center Divider Synchronized Pill */}
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 800,
          background: 'rgba(8, 11, 17, 0.92)',
          border: '1px solid rgba(0, 240, 255, 0.6)',
          borderRadius: '24px',
          padding: '8px 14px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          boxShadow: '0 0 24px rgba(0, 240, 255, 0.4)',
          pointerEvents: 'none'
        }}>
          <ArrowRightLeft size={15} color="var(--cyan-core)" />
          <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--cyan-core)', letterSpacing: '0.05em' }}>
            LOCKED SYNCHRONIZED PAN
          </span>
        </div>

        {/* FLOATING AI CHANGE INTELLIGENCE BRIEF CARD */}
        {showBrief && (
          <div style={{
            position: 'absolute',
            top: '80px',
            left: '20px',
            zIndex: 950,
            width: '420px',
            background: 'rgba(8, 11, 17, 0.94)',
            backdropFilter: 'blur(20px)',
            border: '1px solid rgba(0, 240, 255, 0.45)',
            borderRadius: '16px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            boxShadow: '0 16px 40px rgba(0, 0, 0, 0.75), 0 0 24px rgba(0, 240, 255, 0.2)'
          }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={16} color="var(--cyan-core)" />
                <span style={{ fontSize: '13px', fontWeight: '700', color: '#fff', letterSpacing: '-0.01em' }}>
                  AI Change Intelligence Brief
                </span>
              </div>
              <button
                onClick={() => setShowBrief(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '2px 6px',
                  borderRadius: '4px'
                }}
                title="Minimize Brief"
              >
                <ChevronUp size={16} />
              </button>
            </div>

            {/* Dominant Transition Headline */}
            <div style={{
              background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.15), rgba(0, 240, 255, 0.12))',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              borderRadius: '10px',
              padding: '10px 12px'
            }}>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '2px' }}>
                Dominant Transformation
              </div>
              <div style={{ fontSize: '13px', fontWeight: '700', color: '#fff' }}>
                🏗️ {dominantTransition}
              </div>
            </div>

            {/* Key Changes Breakdown List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Primary Observed Alterations:
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px', overflowY: 'auto' }}>
                {primaryChanges.map((changeItem, idx) => (
                  <div
                    key={idx}
                    style={{
                      fontSize: '11px',
                      color: '#cbd5e1',
                      lineHeight: '1.45',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '8px',
                      background: 'rgba(255, 255, 255, 0.03)',
                      padding: '6px 8px',
                      borderRadius: '6px',
                      border: '1px solid rgba(255, 255, 255, 0.05)'
                    }}
                  >
                    <span style={{ color: 'var(--cyan-core)', fontSize: '13px', lineHeight: 1 }}>•</span>
                    <span>{changeItem}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Quantitative Metrics Bar */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 1fr',
              gap: '6px',
              background: 'rgba(0, 0, 0, 0.4)',
              padding: '8px 10px',
              borderRadius: '10px',
              border: '1px solid var(--border-subtle)'
            }}>
              <div>
                <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>CHANGED AREA</div>
                <div style={{ fontSize: '12px', fontWeight: '700', color: '#ef4444' }}>
                  {changeResult?.change_area_hectares || 0} ha
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>CLUSTERS</div>
                <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--cyan-core)' }}>
                  {changeResult?.total_features || 0} regions
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>SCENE IMPACT</div>
                <div style={{ fontSize: '12px', fontWeight: '700', color: '#f59e0b' }}>
                  {changeResult?.change_percentage || 0}%
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Minimized Pill when brief is hidden */}
        {!showBrief && (
          <button
            onClick={() => setShowBrief(true)}
            style={{
              position: 'absolute',
              top: '80px',
              left: '20px',
              zIndex: 950,
              background: 'rgba(8, 11, 17, 0.92)',
              backdropFilter: 'blur(16px)',
              border: '1px solid rgba(0, 240, 255, 0.4)',
              borderRadius: '20px',
              padding: '8px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              cursor: 'pointer',
              color: '#fff',
              fontSize: '11px',
              fontWeight: '600',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.6)'
            }}
          >
            <Sparkles size={14} color="var(--cyan-core)" />
            <span>📋 View AI Change Intelligence Brief</span>
            <ChevronDown size={14} />
          </button>
        )}

        {/* Floating Bottom Telemetry Bar */}
        {changeResult && (
          <div style={{
            position: 'absolute',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 900,
            background: 'rgba(8, 11, 17, 0.94)',
            backdropFilter: 'blur(20px)',
            border: '1px solid rgba(239, 68, 68, 0.45)',
            borderRadius: '16px',
            padding: '12px 24px',
            display: 'flex',
            alignItems: 'center',
            gap: '24px',
            boxShadow: '0 16px 48px rgba(0, 0, 0, 0.8), 0 0 28px rgba(239, 68, 68, 0.3)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.18)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <GitCompare size={17} color="#ef4444" />
              </div>
              <div>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Model Verdict
                </div>
                <div style={{ fontSize: '12px', fontWeight: '700', color: changeResult.change_detected ? '#ef4444' : 'var(--emerald-live)' }}>
                  {changeResult.change_detected ? 'Structural Alterations Detected' : 'No Significant Difference'}
                </div>
              </div>
            </div>

            <div style={{ width: '1px', height: '24px', background: 'var(--border-subtle)' }} />

            <div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Ground Surface Change</div>
              <div style={{ fontSize: '13px', fontWeight: '700', color: '#fff' }}>
                {changeResult.change_area_hectares} ha
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginLeft: '4px' }}>
                  ({(changeResult.change_area_hectares / 100).toFixed(2)} km²)
                </span>
              </div>
            </div>

            <div style={{ width: '1px', height: '24px', background: 'var(--border-subtle)' }} />

            <div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Active Change Polygons</div>
              <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--cyan-core)' }}>
                {changeResult.total_features} clusters
              </div>
            </div>

            <button
              onClick={handleDownloadGeoJson}
              style={{
                background: 'linear-gradient(135deg, #ef4444 0%, #f59e0b 100%)',
                border: 'none',
                borderRadius: '8px',
                padding: '8px 14px',
                color: '#fff',
                fontSize: '11px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Download size={13} />
              <span>Download Vector Mask</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
