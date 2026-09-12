import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, 
  Send, 
  Loader2, 
  X, 
  MapPin, 
  Compass, 
  CheckCircle2, 
  Zap, 
  Layers, 
  Crosshair, 
  Shapes, 
  GitCompare, 
  Ruler, 
  Eye,
  Brain,
  Globe,
  Navigation
} from 'lucide-react';
import { searchLocations, FEATURED_LOCATIONS, parseCoordinates, formatShortCoords } from '../services/geocoding';
import { calculatePolygonMetrics } from './MapViewer';

export const isQuestionOrAiText = (text) => {
  if (!text) return false;
  const t = text.trim();
  if (t.endsWith('?')) return true;
  if (/^(what|where|why|how|who|is|are|can|could|does|do|did|will|would|tell|explain|give|summarize|summary|describe|detail|show|analyze|inspect|check)\b/i.test(t)) {
    return true;
  }
  const aiKeywords = [
    'summarize', 'summary', 'overview', 'describe', 'caption', 'explain', 'detail', 'details', 'report',
    'detect', 'find', 'spot', 'locate', 'count', 'box', 'ship', 'plane', 'aircraft', 'vehicle', 'car',
    'classify', 'land use', 'land cover', 'terrain', 'category', 'residential', 'forest', 'urban', 'rural',
    'segment', 'ndwi', 'ndvi', 'water', 'vegetation', 'lake', 'river', 'canopy', 'greenery',
    'change', 'changes', 'new building', 'construction', 'compare', 'difference', 'bitemporal',
    'what', 'where', 'why', 'how', 'is there', 'are there', 'infrastructure', 'building', 'buildings',
    'measure', 'area', 'hectares', 'dimensions', 'resolution', 'perimeter', 'gsd'
  ];
  return aiKeywords.some(kw => t.toLowerCase().includes(kw));
};

const AI_PRESETS = [
  { intent: 'vqa_caption', label: 'Summarize this satellite image in detail', tag: 'VLM Summary', icon: Sparkles },
  { intent: 'vqa_caption', label: 'What is visible in this satellite scene?', tag: 'VLM Reasoning', icon: Brain },
  { intent: 'vqa_caption', label: 'Is there water, lakes, or rivers in this scene?', tag: 'VLM VQA', icon: Brain },
  { intent: 'detect', label: 'Detect ships and maritime vessels', tag: 'YOLO-OBB', icon: Crosshair },
  { intent: 'vqa_caption', label: 'What type of terrain is shown in this scene?', tag: 'VLM VQA', icon: Brain },
  { intent: 'vqa_caption', label: 'Are there industrial structures or storage tanks visible?', tag: 'VLM VQA', icon: Brain },
  { intent: 'gis_measure', label: 'Calculate total surface area in hectares', tag: 'GIS Telemetry', icon: Ruler },
  { intent: 'segment', label: 'Segment water bodies and lakes (NDWI)', tag: 'Spectral', icon: Shapes },
  { intent: 'segment', label: 'Extract green vegetation canopy (NDVI)', tag: 'Spectral', icon: Shapes },
  { intent: 'classify', label: 'Classify dominant land use of this scene', tag: 'EuroSAT', icon: Layers },
  { intent: 'change', label: 'Detect new buildings and construction changes', tag: 'Siamese U-Net', icon: GitCompare }
];

const INTENT_THEMES = {
  detect: { 
    bg: 'rgba(0, 240, 255, 0.16)', 
    text: 'var(--cyan-core)', 
    border: 'rgba(0, 240, 255, 0.45)', 
    badge: 'YOLO-OBB Target' 
  },
  gis_measure: { 
    bg: 'rgba(16, 185, 129, 0.16)', 
    text: 'var(--emerald-live)', 
    border: 'rgba(16, 185, 129, 0.45)', 
    badge: 'GIS Measurement' 
  },
  vqa_caption: { 
    bg: 'rgba(168, 85, 247, 0.16)', 
    text: '#c084fc', 
    border: 'rgba(168, 85, 247, 0.45)', 
    badge: 'Scene Caption' 
  },
  segment: { 
    bg: 'rgba(59, 130, 246, 0.16)', 
    text: '#60a5fa', 
    border: 'rgba(59, 130, 246, 0.45)', 
    badge: 'Spectral Mask' 
  },
  classify: { 
    bg: 'rgba(245, 158, 11, 0.16)', 
    text: '#fbbf24', 
    border: 'rgba(245, 158, 11, 0.45)', 
    badge: 'EuroSAT Class' 
  },
  change: { 
    bg: 'rgba(239, 68, 68, 0.16)', 
    text: '#f87171', 
    border: 'rgba(239, 68, 68, 0.45)', 
    badge: 'Siamese U-Net' 
  }
};

export default function NaturalLanguageQueryBar({
  apiBase,
  activeImage,
  changeImageId2,
  activeRoi = null,
  onClearRoi,
  onQueryResult,
  onNotify,
  onFlyTo
}) {
  const [query, setQuery] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [isSearchingLocations, setIsSearchingLocations] = useState(false);
  const [locationResults, setLocationResults] = useState(FEATURED_LOCATIONS);
  const [parsedPlan, setParsedPlan] = useState(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activeFilterTab, setActiveFilterTab] = useState('all'); // 'all' | 'locations' | 'ai' | 'featured'
  const dropdownRef = useRef(null);

  const roiMetrics = activeRoi?.geometry?.coordinates?.[0]
    ? calculatePolygonMetrics(activeRoi.geometry.coordinates[0])
    : null;

  // Real-time worldwide geocoding search as user types
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setLocationResults(FEATURED_LOCATIONS);
      setIsSearchingLocations(false);
      return;
    }

    // Direct coordinates test
    const coordObj = parseCoordinates(trimmed);
    if (coordObj) {
      setLocationResults([coordObj]);
      setIsSearchingLocations(false);
      return;
    }

    if (trimmed.length < 2) {
      setLocationResults(FEATURED_LOCATIONS);
      return;
    }

    setIsSearchingLocations(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchLocations(trimmed, apiBase, 6);
        if (results && results.length > 0) {
          setLocationResults(results);
        } else {
          // Fallback filter on featured if no external results
          const matchedFeatured = FEATURED_LOCATIONS.filter(l => 
            l.name.toLowerCase().includes(trimmed.toLowerCase()) ||
            l.subtitle.toLowerCase().includes(trimmed.toLowerCase())
          );
          setLocationResults(matchedFeatured.length > 0 ? matchedFeatured : []);
        }
      } catch (err) {
        console.warn('Geocoding search error:', err);
      } finally {
        setIsSearchingLocations(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query, apiBase]);

  // Debounced live parse for remote sensing AI commands
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 3) {
      setParsedPlan(null);
      return;
    }

    // Skip AI parse if input looks like coordinates
    const coordObj = parseCoordinates(trimmed);
    if (coordObj) {
      setParsedPlan(null);
      return;
    }

    const hasAiKeyword = isQuestionOrAiText(trimmed);
    if (!hasAiKeyword) {
      setParsedPlan(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setIsParsing(true);
        const res = await fetch(`${apiBase}/query/parse`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: trimmed,
            image_id: activeImage?.id || null,
            image_id_2: changeImageId2 || null
          })
        });
        if (res.ok) {
          const data = await res.json();
          setParsedPlan(data);
        }
      } catch (err) {
        console.warn('Live query parse failed:', err);
      } finally {
        setIsParsing(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query, activeImage, changeImageId2, apiBase]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSelectLocation = (item) => {
    onFlyTo?.(item.lat, item.lng, item.zoom || 14, item);
    setQuery(item.name);
    setIsDropdownOpen(false);
    onNotify?.({ 
      type: 'success', 
      text: `Navigated to ${item.name}${item.country ? `, ${item.country}` : ''} (${formatShortCoords(item.lat, item.lng)})` 
    });
  };

  const handleSelectPreset = (item) => {
    setQuery(item.label);
    setIsDropdownOpen(false);
  };

  const handleExecute = async (e) => {
    if (e) e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    // 1. Check coordinates
    const coordObj = parseCoordinates(trimmed);
    if (coordObj) {
      onFlyTo?.(coordObj.lat, coordObj.lng, 14, coordObj);
      setIsDropdownOpen(false);
      onNotify?.({ type: 'success', text: `Navigated to coordinates (${coordObj.name})` });
      return;
    }

    // 2. If AI intent detected (from parsedPlan OR question words / AI keywords), execute AI pipeline
    const isAiQuery = Boolean(
      (parsedPlan && parsedPlan.confidence >= 0.60) || 
      isQuestionOrAiText(trimmed)
    );

    if (isAiQuery) {
      try {
        setIsExecuting(true);
        const res = await fetch(`${apiBase}/query/execute`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: trimmed,
            image_id: activeImage?.id || null,
            image_id_2: changeImageId2 || null,
            roi_geojson: activeRoi || null
          })
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({ detail: 'Execution failed' }));
          onNotify?.({ type: 'error', text: err.detail || 'Query execution failed.' });
          return;
        }

        const execData = await res.json();
        setParsedPlan(execData);
        setIsDropdownOpen(false);
        onQueryResult?.(execData);
        onNotify?.({
          type: 'success',
          text: `Executed [${execData.intent?.toUpperCase()}]: ${execData.execution?.summary || 'Task completed'}`
        });
      } catch (err) {
        console.error('Execute error:', err);
        onNotify?.({ type: 'error', text: 'Network error executing natural language query.' });
      } finally {
        setIsExecuting(false);
      }
      return;
    }

    // 3. Otherwise treat as Worldwide Location Search
    if (locationResults && locationResults.length > 0) {
      const topLocation = locationResults[0];
      handleSelectLocation(topLocation);
      return;
    }

    // 4. Fallback: try immediate geocode lookup
    try {
      setIsSearchingLocations(true);
      const freshResults = await searchLocations(trimmed, apiBase, 1);
      if (freshResults && freshResults.length > 0) {
        handleSelectLocation(freshResults[0]);
      } else {
        onNotify?.({ type: 'info', text: `No world location found for "${trimmed}". Try entering coordinates or city name.` });
      }
    } catch (err) {
      onNotify?.({ type: 'error', text: 'Geocoding service unavailable.' });
    } finally {
      setIsSearchingLocations(false);
    }
  };

  const isQuestionDetected = isQuestionOrAiText(query.trim());
  const isAiAction = Boolean((parsedPlan && parsedPlan.confidence >= 0.60) || isQuestionDetected);
  const currentTheme = parsedPlan?.intent 
    ? (INTENT_THEMES[parsedPlan.intent] || INTENT_THEMES.detect) 
    : (isQuestionDetected ? INTENT_THEMES.vqa_caption : null);

  return (
    <div
      style={{
        position: 'absolute',
        top: '16px',
        left: '392px',
        right: '24px',
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 850
      }}
    >
      <div
        ref={dropdownRef}
        style={{
          width: '100%',
          maxWidth: '720px',
          pointerEvents: 'auto',
          position: 'relative'
        }}
      >
        <form onSubmit={handleExecute} style={{ position: 'relative' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              background: 'rgba(9, 14, 25, 0.94)',
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
              border: `1.5px solid ${currentTheme ? currentTheme.border : 'rgba(0, 240, 255, 0.35)'}`,
              borderRadius: isDropdownOpen ? '18px 18px 0 0' : '26px',
              padding: '7px 14px',
              boxShadow: currentTheme
                ? `0 12px 36px rgba(0, 0, 0, 0.6), 0 0 20px ${currentTheme.bg}`
                : '0 12px 36px rgba(0, 0, 0, 0.55), 0 0 18px rgba(0, 240, 255, 0.18)',
              transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
          >
            {/* Left AI / Global Mode Indicator */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              <div
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  background: currentTheme ? currentTheme.bg : 'rgba(0, 240, 255, 0.12)',
                  border: `1px solid ${currentTheme ? currentTheme.border : 'rgba(0, 240, 255, 0.35)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {isAiAction ? (
                  <Sparkles 
                    size={14} 
                    color={currentTheme ? currentTheme.text : 'var(--cyan-core)'} 
                    className={isParsing ? 'spin-pulse' : ''} 
                  />
                ) : (
                  <Globe 
                    size={15} 
                    color="var(--cyan-core)" 
                    className={isSearchingLocations ? 'spin-pulse' : ''} 
                  />
                )}
              </div>

              {/* Live Recognized Intent Badge */}
              {parsedPlan?.intent && isAiAction && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '10px',
                    fontWeight: '700',
                    padding: '2px 8px',
                    borderRadius: '12px',
                    background: currentTheme.bg,
                    color: currentTheme.text,
                    border: `1px solid ${currentTheme.border}`,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <span>{parsedPlan.intent}</span>
                  <span style={{ opacity: 0.75 }}>{Math.round((parsedPlan.confidence || 0) * 100)}%</span>
                </div>
              )}

              {/* Active Target ROI Spatial Badge */}
              {activeRoi && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '10px',
                    fontWeight: '700',
                    padding: '2px 8px',
                    borderRadius: '12px',
                    background: 'rgba(0, 240, 255, 0.18)',
                    color: 'var(--cyan-core)',
                    border: '1px solid rgba(0, 240, 255, 0.45)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Crosshair size={11} color="var(--cyan-core)" />
                  <span>ROI: {roiMetrics?.areaHa ? `${roiMetrics.areaHa} ha` : 'Active'}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onClearRoi?.();
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#f87171',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'flex',
                      alignItems: 'center'
                    }}
                    title="Clear active ROI boundary"
                  >
                    <X size={11} />
                  </button>
                </div>
              )}
            </div>

            {/* Omnibar Input */}
            <input
              type="text"
              placeholder="Search any location worldwide (Paris, Tokyo, Nagpur, Grand Canyon) or ask SatQuery AI..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!isDropdownOpen) setIsDropdownOpen(true);
              }}
              onFocus={() => setIsDropdownOpen(true)}
              style={{
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#f8fafc',
                fontSize: '13px',
                fontFamily: 'var(--font-main)',
                width: '100%',
                letterSpacing: '0.01em'
              }}
            />

            {/* Loading Indicator */}
            {(isParsing || isSearchingLocations) && (
              <Loader2 size={15} className="spin" color="var(--cyan-core)" style={{ flexShrink: 0 }} />
            )}

            {/* Clear Button */}
            {query && !isParsing && !isSearchingLocations && (
              <button
                type="button"
                onClick={() => { setQuery(''); setParsedPlan(null); }}
                style={{ 
                  background: 'transparent', 
                  border: 'none', 
                  color: '#64748b', 
                  cursor: 'pointer', 
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center'
                }}
                title="Clear query"
              >
                <X size={15} />
              </button>
            )}

            {/* Dynamic Action Button (Fly To or Ask AI / Execute AI) */}
            <button
              type="submit"
              disabled={!query.trim() || isExecuting}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: isAiAction && currentTheme 
                  ? `linear-gradient(135deg, ${currentTheme.text}, #0284c7)` 
                  : isAiAction
                  ? 'linear-gradient(135deg, #c084fc, #0284c7)'
                  : 'linear-gradient(135deg, var(--cyan-core), #0284c7)',
                color: '#080b11',
                border: 'none',
                borderRadius: '18px',
                padding: '6px 14px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: (!query.trim() || isExecuting) ? 'not-allowed' : 'pointer',
                opacity: (!query.trim() || isExecuting) ? 0.55 : 1,
                boxShadow: isAiAction
                  ? '0 0 18px rgba(192, 132, 252, 0.45)'
                  : '0 0 16px rgba(0, 240, 255, 0.4)',
                transition: 'all 0.18s ease',
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}
            >
              {isExecuting ? (
                <Loader2 size={13} className="spin" />
              ) : isAiAction ? (
                <Sparkles size={13} />
              ) : (
                <Compass size={13} />
              )}
              <span>
                {isAiAction 
                  ? (isQuestionDetected || parsedPlan?.intent === 'vqa_caption' ? 'Ask SatQuery AI' : 'Execute AI') 
                  : 'Fly To'}
              </span>
            </button>
          </div>

          {/* Interactive Suggestions Dropdown */}
          {isDropdownOpen && (
            <div
              className="slide-down-in"
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                background: 'rgba(8, 13, 24, 0.97)',
                backdropFilter: 'blur(28px)',
                WebkitBackdropFilter: 'blur(28px)',
                border: `1.5px solid ${currentTheme ? currentTheme.border : 'rgba(0, 240, 255, 0.35)'}`,
                borderTop: 'none',
                borderRadius: '0 0 18px 18px',
                boxShadow: '0 20px 48px rgba(0, 0, 0, 0.85)',
                padding: '10px 12px 14px',
                maxHeight: '420px',
                overflowY: 'auto'
              }}
            >
              {/* Live Intent Details Banner if active */}
              {parsedPlan && isAiAction && (
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: '10px',
                    background: currentTheme ? currentTheme.bg : 'rgba(255, 255, 255, 0.05)',
                    border: `1px solid ${currentTheme ? currentTheme.border : 'rgba(255, 255, 255, 0.1)'}`,
                    marginBottom: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <CheckCircle2 size={14} color={currentTheme ? currentTheme.text : 'var(--cyan-core)'} />
                      <span style={{ fontSize: '11px', fontWeight: '700', color: '#f8fafc' }}>
                        {parsedPlan.intent_label || parsedPlan.intent}
                      </span>
                    </div>
                    <span style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>
                      Confidence: {Math.round((parsedPlan.confidence || 0) * 100)}% via {parsedPlan.router_engine}
                    </span>
                  </div>
                </div>
              )}

              {/* Suggestions Filter Tabs */}
              <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
                {[
                  { id: 'all', label: 'All Suggestions' },
                  { 
                    id: 'locations', 
                    label: `Worldwide Places (${locationResults.length})`,
                    icon: Globe 
                  },
                  { id: 'ai', label: 'AI Capabilities' },
                  { id: 'featured', label: 'Featured 3D Landmarks' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFilterTab(tab.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 10px',
                      borderRadius: '8px',
                      fontSize: '10px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      background: activeFilterTab === tab.id ? 'rgba(0, 240, 255, 0.18)' : 'rgba(255, 255, 255, 0.05)',
                      color: activeFilterTab === tab.id ? 'var(--cyan-core)' : 'var(--text-secondary)',
                      border: activeFilterTab === tab.id ? '1px solid rgba(0, 240, 255, 0.4)' : '1px solid transparent',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {tab.icon && <tab.icon size={11} />}
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>

              {/* Worldwide Locations Section */}
              {(activeFilterTab === 'all' || activeFilterTab === 'locations') && (
                <div style={{ marginBottom: '12px' }}>
                  <div style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between',
                    padding: '4px 6px', 
                    fontSize: '10px', 
                    fontWeight: '700', 
                    color: 'var(--text-muted)', 
                    textTransform: 'uppercase', 
                    letterSpacing: '0.05em' 
                  }}>
                    <span>Locations Across the Globe</span>
                    {isSearchingLocations && (
                      <span style={{ color: 'var(--cyan-core)', fontSize: '9px', fontWeight: '500' }}>
                        Searching OpenStreetMap...
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    {locationResults.length === 0 ? (
                      <div style={{ padding: '12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '11px' }}>
                        No global locations matched. Try searching by city, country, landmark, or "lat, lng".
                      </div>
                    ) : (
                      locationResults.slice(0, activeFilterTab === 'all' ? 4 : 8).map((item, idx) => (
                        <div
                          key={item.id || idx}
                          onClick={() => handleSelectLocation(item)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '7px 10px',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                            background: 'transparent'
                          }}
                          className="earth-dropdown-item"
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '9px', overflow: 'hidden' }}>
                            <MapPin size={14} color="var(--cyan-core)" style={{ flexShrink: 0 }} />
                            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontSize: '12px', color: '#f1f5f9', fontWeight: '600' }}>
                                  {item.name}
                                </span>
                                {item.type && (
                                  <span style={{
                                    fontSize: '8px',
                                    padding: '1px 5px',
                                    borderRadius: '4px',
                                    background: 'rgba(0, 240, 255, 0.1)',
                                    color: 'var(--cyan-core)',
                                    border: '1px solid rgba(0, 240, 255, 0.25)',
                                    textTransform: 'uppercase',
                                    fontWeight: '700'
                                  }}>
                                    {item.type}
                                  </span>
                                )}
                              </div>
                              <span style={{ 
                                fontSize: '10px', 
                                color: 'var(--text-secondary)', 
                                whiteSpace: 'nowrap', 
                                overflow: 'hidden', 
                                textOverflow: 'ellipsis' 
                              }}>
                                {item.subtitle || item.display_name}
                              </span>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                            <span style={{
                              fontSize: '9px',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              background: 'rgba(0, 0, 0, 0.4)',
                              color: '#94a3b8',
                              fontFamily: 'var(--font-mono)'
                            }}>
                              {item.shortCoords || `${item.lat?.toFixed(2)}°, ${item.lng?.toFixed(2)}°`}
                            </span>
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px',
                              fontSize: '10px',
                              fontWeight: '600',
                              color: 'var(--cyan-core)'
                            }}>
                              <Navigation size={10} />
                              <span>Fly</span>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* AI Prompts Section */}
              {(activeFilterTab === 'all' || activeFilterTab === 'ai') && (
                <div style={{ marginBottom: '10px' }}>
                  <div style={{ padding: '4px 6px', fontSize: '10px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Satellite AI Queries & Computer Vision
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    {AI_PRESETS.slice(0, activeFilterTab === 'all' ? 4 : AI_PRESETS.length).map((item, idx) => {
                      const IconComp = item.icon || Sparkles;
                      const theme = INTENT_THEMES[item.intent] || INTENT_THEMES.detect;
                      return (
                        <div
                          key={idx}
                          onClick={() => handleSelectPreset(item)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '7px 10px',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                            background: 'transparent'
                          }}
                          className="earth-dropdown-item"
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                            <IconComp size={13} color={theme.text} />
                            <span style={{ fontSize: '12px', color: '#f1f5f9', fontWeight: '500' }}>
                              {item.label}
                            </span>
                          </div>
                          <span
                            style={{
                              fontSize: '9px',
                              padding: '2px 7px',
                              borderRadius: '6px',
                              background: theme.bg,
                              color: theme.text,
                              border: `1px solid ${theme.border}`,
                              fontWeight: '600'
                            }}
                          >
                            {item.tag}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Featured 3D Landmarks Section */}
              {(activeFilterTab === 'featured') && (
                <div>
                  <div style={{ padding: '4px 6px', fontSize: '10px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Iconic 3D Landmarks & Geographies
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    {FEATURED_LOCATIONS.map((item, idx) => (
                      <div
                        key={idx}
                        onClick={() => handleSelectLocation(item)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '7px 10px',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                          background: 'transparent'
                        }}
                        className="earth-dropdown-item"
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                          <Compass size={13} color="var(--cyan-core)" />
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontSize: '12px', color: '#f1f5f9', fontWeight: '600' }}>
                              {item.name}
                            </span>
                            <span style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>
                              {item.subtitle}
                            </span>
                          </div>
                        </div>
                        <span
                          style={{
                            fontSize: '9px',
                            padding: '2px 7px',
                            borderRadius: '6px',
                            background: 'rgba(0, 240, 255, 0.08)',
                            color: 'var(--cyan-core)',
                            border: '1px solid rgba(0, 240, 255, 0.25)',
                            fontWeight: '600'
                          }}
                        >
                          {item.tag || item.type}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
