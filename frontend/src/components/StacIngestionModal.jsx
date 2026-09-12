import React, { useState, useEffect } from 'react';
import { 
  Radio, 
  Satellite, 
  X, 
  Search, 
  CloudRain, 
  Calendar, 
  MapPin, 
  Check, 
  Loader2, 
  Sparkles, 
  Layers, 
  Crosshair, 
  Database, 
  Globe, 
  ChevronRight,
  ShieldCheck
} from 'lucide-react';

const API_BASE = `http://${window.location.hostname}:8000`;

const CITY_PRESETS = ['Nagpur', 'Delhi', 'Jammu', 'Tokyo', 'Mumbai', 'Dubai'];

export default function StacIngestionModal({
  isOpen,
  onClose,
  activeRoi = null,
  activeImage = null,
  onIngestSuccess
}) {
  const [targetMode, setTargetMode] = useState(activeRoi ? 'roi' : 'city'); // 'roi' | 'viewport' | 'city'
  const [selectedCity, setSelectedCity] = useState(activeImage?.city || 'Nagpur');
  const [maxCloudCover, setMaxCloudCover] = useState(15.0);
  const [daysBack, setDaysBack] = useState(45);
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [ingestingId, setIngestingId] = useState(null);
  const [ingestStatusMessage, setIngestStatusMessage] = useState('');
  const [ingestSuccessItem, setIngestSuccessItem] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  // Auto-search on initial open
  useEffect(() => {
    if (isOpen) {
      handleSearch();
    } else {
      setIngestSuccessItem(null);
      setErrorMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSearch = async () => {
    setIsSearching(true);
    setErrorMsg(null);
    setIngestSuccessItem(null);

    let bbox = null;
    let city = selectedCity;

    if (targetMode === 'roi' && activeRoi?.geometry?.coordinates?.[0]) {
      const coords = activeRoi.geometry.coordinates[0];
      const lngs = coords.map(c => c[0]);
      const lats = coords.map(c => c[1]);
      bbox = [
        Math.min(...lngs),
        Math.min(...lats),
        Math.max(...lngs),
        Math.max(...lats)
      ];
      city = null; // Let backend infer from bbox
    } else if (targetMode === 'city') {
      city = selectedCity;
      bbox = null;
    }

    try {
      const payload = {
        bbox: bbox,
        city: city,
        max_cloud_cover: parseFloat(maxCloudCover),
        days_back: parseInt(daysBack, 10),
        limit: 6
      };

      const res = await fetch(`${API_BASE}/stac/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || 'STAC catalog query failed');
      }

      const data = await res.json();
      setSearchResults(data.items || []);
    } catch (err) {
      console.error('STAC search error:', err);
      setErrorMsg(err.message || 'Failed to search STAC catalog');
    } finally {
      setIsSearching(false);
    }
  };

  const handleIngest = async (item) => {
    setIngestingId(item.id);
    setIngestStatusMessage('Synthesizing Cloud-Optimized GeoTIFF & Pyramid Overviews...');
    setErrorMsg(null);

    try {
      const payload = {
        id: item.id,
        title: item.title,
        platform: item.platform,
        bbox: item.bbox,
        city: item.city,
        visual_url: item.visual_url,
        cloud_cover: item.cloud_cover
      };

      const res = await fetch(`${API_BASE}/stac/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || 'Failed to ingest STAC asset');
      }

      const data = await res.json();
      setIngestSuccessItem(data.image);
      setIngestStatusMessage('Ingestion complete! Scene ready for analysis.');

      if (onIngestSuccess) {
        onIngestSuccess(data.image);
      }
    } catch (err) {
      console.error('STAC ingestion error:', err);
      setErrorMsg(err.message || 'Failed to ingest satellite pass');
    } finally {
      setIngestingId(null);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(4, 7, 14, 0.78)',
        backdropFilter: 'blur(16px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !ingestingId) onClose();
      }}
    >
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '860px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'linear-gradient(180deg, rgba(16, 22, 38, 0.96) 0%, rgba(9, 13, 24, 0.98) 100%)',
          border: '1px solid rgba(168, 85, 247, 0.4)',
          borderRadius: '16px',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.8), 0 0 30px rgba(168, 85, 247, 0.2)',
          overflow: 'hidden',
          animation: 'fadeIn 0.2s ease-out'
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            background: 'rgba(168, 85, 247, 0.06)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 16px rgba(168, 85, 247, 0.4)'
              }}
            >
              <Satellite size={20} color="#ffffff" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#f1f5f9', letterSpacing: '-0.01em' }}>
                  Live STAC Satellite Ingestion
                </h3>
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: 'rgba(168, 85, 247, 0.2)',
                    color: '#c084fc',
                    border: '1px solid rgba(168, 85, 247, 0.35)'
                  }}
                >
                  Sentinel-2 L2A
                </span>
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#34d399',
                    border: '1px solid rgba(16, 185, 129, 0.3)'
                  }}
                >
                  Element84 Open STAC
                </span>
              </div>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#94a3b8' }}>
                Discover, stream, and synthesize fresh multi-spectral acquisitions into SatQuery AI
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={!!ingestingId}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#94a3b8',
              cursor: ingestingId ? 'not-allowed' : 'pointer',
              padding: '6px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.15s'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Search & Filter Controls Bar */}
        <div
          style={{
            padding: '16px 20px',
            background: 'rgba(10, 15, 29, 0.6)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          {/* Target Area Selection */}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: '600', color: '#cbd5e1', marginRight: '4px' }}>
              Target Area:
            </span>

            {activeRoi && (
              <button
                onClick={() => setTargetMode('roi')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '600',
                  border: targetMode === 'roi' ? '1px solid var(--cyan-core)' : '1px solid rgba(255, 255, 255, 0.1)',
                  background: targetMode === 'roi' ? 'rgba(0, 240, 255, 0.15)' : 'rgba(255, 255, 255, 0.04)',
                  color: targetMode === 'roi' ? 'var(--cyan-core)' : '#94a3b8',
                  cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
              >
                <Crosshair size={13} />
                Active Drawn ROI
              </button>
            )}

            {CITY_PRESETS.map((city) => (
              <button
                key={city}
                onClick={() => {
                  setTargetMode('city');
                  setSelectedCity(city);
                }}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '500',
                  border: (targetMode === 'city' && selectedCity === city)
                    ? '1px solid #a855f7'
                    : '1px solid rgba(255, 255, 255, 0.08)',
                  background: (targetMode === 'city' && selectedCity === city)
                    ? 'rgba(168, 85, 247, 0.2)'
                    : 'rgba(255, 255, 255, 0.03)',
                  color: (targetMode === 'city' && selectedCity === city) ? '#e9d5ff' : '#94a3b8',
                  cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
              >
                {city}
              </button>
            ))}
          </div>

          {/* Sliders and Query Execution */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '16px',
              paddingTop: '6px'
            }}
          >
            {/* Cloud Cover Slider */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <CloudRain size={15} color="#38bdf8" />
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>Max Cloud:</span>
              <input
                type="range"
                min="1"
                max="30"
                step="1"
                value={maxCloudCover}
                onChange={(e) => setMaxCloudCover(parseFloat(e.target.value))}
                style={{
                  width: '100px',
                  accentColor: '#a855f7',
                  cursor: 'pointer'
                }}
              />
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#38bdf8', minWidth: '32px' }}>
                {maxCloudCover}%
              </span>
            </div>

            {/* Recency Time Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Calendar size={15} color="#c084fc" />
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>Time Horizon:</span>
              {[30, 60, 90].map((d) => (
                <button
                  key={d}
                  onClick={() => setDaysBack(d)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontWeight: '600',
                    border: daysBack === d ? '1px solid #a855f7' : '1px solid rgba(255, 255, 255, 0.08)',
                    background: daysBack === d ? 'rgba(168, 85, 247, 0.25)' : 'transparent',
                    color: daysBack === d ? '#f1f5f9' : '#94a3b8',
                    cursor: 'pointer'
                  }}
                >
                  {d}d
                </button>
              ))}
            </div>

            {/* Execute Search Button */}
            <button
              id="stac-search-btn"
              onClick={handleSearch}
              disabled={isSearching}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '7px 18px',
                borderRadius: '8px',
                border: 'none',
                background: 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: '600',
                cursor: isSearching ? 'not-allowed' : 'pointer',
                boxShadow: '0 0 16px rgba(168, 85, 247, 0.35)',
                transition: 'all 0.2s'
              }}
            >
              {isSearching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
              {isSearching ? 'Querying STAC...' : 'Search Satellite Passes'}
            </button>
          </div>
        </div>

        {/* Status / Feedback Banner */}
        {errorMsg && (
          <div
            style={{
              padding: '10px 20px',
              background: 'rgba(239, 68, 68, 0.15)',
              borderBottom: '1px solid rgba(239, 68, 68, 0.3)',
              color: '#f87171',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <span>⚠️ {errorMsg}</span>
          </div>
        )}

        {ingestSuccessItem && (
          <div
            style={{
              padding: '10px 20px',
              background: 'rgba(16, 185, 129, 0.15)',
              borderBottom: '1px solid rgba(16, 185, 129, 0.3)',
              color: '#34d399',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={16} color="#34d399" />
              <span>
                <strong>Success:</strong> Ingested <code>{ingestSuccessItem.filename}</code>. Selected as active raster on map!
              </span>
            </div>
            <button
              onClick={onClose}
              style={{
                padding: '4px 10px',
                borderRadius: '6px',
                border: '1px solid rgba(16, 185, 129, 0.4)',
                background: 'rgba(16, 185, 129, 0.2)',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              View on Map →
            </button>
          </div>
        )}

        {/* Ingestion In-Progress Progress Bar */}
        {ingestingId && (
          <div
            style={{
              padding: '12px 20px',
              background: 'rgba(99, 102, 241, 0.15)',
              borderBottom: '1px solid rgba(99, 102, 241, 0.3)',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <Loader2 size={18} className="animate-spin" color="#a855f7" />
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#e0e7ff' }}>
                <span>{ingestStatusMessage}</span>
                <span style={{ fontWeight: '600', color: '#c084fc' }}>Processing</span>
              </div>
            </div>
          </div>
        )}

        {/* Results Gallery Grid */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '20px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))',
            gap: '14px',
            background: 'rgba(5, 8, 16, 0.4)'
          }}
        >
          {searchResults.length === 0 && !isSearching && (
            <div
              style={{
                gridColumn: '1 / -1',
                textAlign: 'center',
                padding: '40px 20px',
                color: '#64748b'
              }}
            >
              <Satellite size={36} color="#475569" style={{ margin: '0 auto 12px', display: 'block' }} />
              <p style={{ margin: 0, fontSize: '14px', fontWeight: '500' }}>
                No satellite passes found matching the specified cloud threshold and date range.
              </p>
              <p style={{ margin: '4px 0 0', fontSize: '12px' }}>
                Try increasing the cloud cover limit or selecting a different strategic hotspot.
              </p>
            </div>
          )}

          {searchResults.map((item) => {
            const isIngesting = ingestingId === item.id;
            const isCloudLow = item.cloud_cover <= 5.0;

            return (
              <div
                key={item.id}
                className="glass-panel"
                style={{
                  borderRadius: '12px',
                  background: 'rgba(15, 23, 42, 0.65)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  transition: 'all 0.2s',
                  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.3)'
                }}
              >
                {/* Item Top Bar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: '6px',
                        background: 'rgba(168, 85, 247, 0.15)',
                        border: '1px solid rgba(168, 85, 247, 0.3)',
                        fontSize: '11px',
                        fontWeight: '700',
                        color: '#c084fc'
                      }}
                    >
                      {item.platform}
                    </span>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: '6px',
                        background: isCloudLow ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                        border: isCloudLow ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(245, 158, 11, 0.3)',
                        fontSize: '11px',
                        fontWeight: '600',
                        color: isCloudLow ? '#34d399' : '#fbbf24'
                      }}
                    >
                      ☁️ {item.cloud_cover}% Cloud
                    </span>
                  </div>

                  <span style={{ fontSize: '12px', fontWeight: '500', color: '#94a3b8' }}>
                    {item.acquisition_date}
                  </span>
                </div>

                {/* Title & Coordinates */}
                <div>
                  <h4 style={{ margin: '0 0 4px', fontSize: '13px', fontWeight: '600', color: '#f1f5f9' }}>
                    {item.title}
                  </h4>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11px', color: '#64748b' }}>
                    <span>Tile: <strong>{item.mgrs_tile}</strong></span>
                    <span>Orbit: <strong>{item.orbit}</strong></span>
                    <span>Res: <strong>{item.gsd_m}m GSD</strong></span>
                  </div>
                </div>

                {/* Bands Tagline */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                  {(item.bands || ['B02 (Blue)', 'B03 (Green)', 'B04 (Red)', 'B08 (NIR)']).map((b, i) => (
                    <span
                      key={i}
                      style={{
                        fontSize: '10px',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        background: 'rgba(255, 255, 255, 0.04)',
                        border: '1px solid rgba(255, 255, 255, 0.06)',
                        color: '#94a3b8'
                      }}
                    >
                      {b}
                    </span>
                  ))}
                </div>

                {/* Ingest Action Button */}
                <div style={{ paddingTop: '4px', marginTop: 'auto' }}>
                  <button
                    className="stac-ingest-btn"
                    onClick={() => handleIngest(item)}
                    disabled={!!ingestingId}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid rgba(168, 85, 247, 0.4)',
                      background: isIngesting
                        ? 'rgba(168, 85, 247, 0.2)'
                        : 'linear-gradient(135deg, rgba(168, 85, 247, 0.25) 0%, rgba(99, 102, 241, 0.25) 100%)',
                      color: '#f1f5f9',
                      fontSize: '12px',
                      fontWeight: '600',
                      cursor: ingestingId ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      transition: 'all 0.2s'
                    }}
                  >
                    {isIngesting ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        Synthesizing GeoTIFF...
                      </>
                    ) : (
                      <>
                        <Sparkles size={14} color="#c084fc" />
                        Ingest into SatQuery AI
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            background: 'rgba(10, 15, 29, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '11px',
            color: '#64748b'
          }}
        >
          <span>
            🛰️ Public STAC API • ESA Copernicus Sentinel-2 L2A • EPSG:4326 Cloud-Optimized GeoTIFFs
          </span>
          <button
            onClick={onClose}
            disabled={!!ingestingId}
            style={{
              background: 'transparent',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              color: '#cbd5e1',
              padding: '4px 12px',
              borderRadius: '6px',
              fontSize: '11px',
              cursor: ingestingId ? 'not-allowed' : 'pointer'
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
