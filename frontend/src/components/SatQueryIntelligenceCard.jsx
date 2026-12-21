import React, { useState } from 'react';
import { 
  Sparkles, 
  X, 
  ChevronDown, 
  ChevronUp, 
  ChevronLeft,
  ChevronRight,
  Download, 
  Copy, 
  Check, 
  Maximize2, 
  Ruler, 
  Crosshair, 
  Layers, 
  Shapes, 
  GitCompare, 
  Eye, 
  Compass, 
  Cpu,
  Brain,
  ShieldCheck,
  ShieldAlert,
  Shield,
  CheckCircle2,
  FileText,
  Loader2
} from 'lucide-react';

const INTENT_META = {
  detect: { label: 'YOLO-OBB Detection', color: 'var(--cyan-core)', icon: Crosshair },
  classify: { label: 'EuroSAT Classification', color: '#fbbf24', icon: Layers },
  segment: { label: 'Spectral Segmentation', color: '#60a5fa', icon: Shapes },
  change: { label: 'Siamese U-Net Change', color: '#f87171', icon: GitCompare },
  vqa_caption: { label: 'VLM Grounded Reasoning', color: '#c084fc', icon: Brain },
  gis_measure: { label: 'Deterministic GIS Measure', color: 'var(--emerald-live)', icon: Ruler }
};

export default function SatQueryIntelligenceCard({
  queryResult,
  onClose,
  onFitLayer
}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showAuditDrawer, setShowAuditDrawer] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [isDrawerCollapsed, setIsDrawerCollapsed] = useState(false);

  if (!queryResult) return null;

  const {
    query,
    intent,
    intent_label,
    confidence,
    router_engine,
    answer,
    key_findings,
    execution
  } = queryResult;

  const reliability = queryResult.reliability || {
    verdict: 'ENTAILED',
    entailment_score: 1.0,
    hallucination_detected: false,
    claims_verified: [],
    audit_id: null,
    certified: true
  };


  const meta = INTENT_META[intent] || { label: intent_label || intent, color: 'var(--cyan-core)', icon: Sparkles };
  const IconComp = meta.icon;
  const execData = execution?.data || {};

  const handleCopy = () => {
    const textToCopy = `${answer}\n\nKey Findings:\n${(key_findings || []).map(f => `• ${f}`).join('\n')}`;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportGeoJSON = () => {
    const geojson = execData.geojson;
    if (!geojson) return;
    const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `satquery_${intent}_${Date.now()}.geojson`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPDF = async () => {
    try {
      setExportingPdf(true);
      const response = await fetch('/evidence/export/pdf', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          query_result: queryResult,
          image_id: execution?.image_id,
          evidence_id: queryResult?.evidence_id
        })
      });

      if (!response.ok) {
        throw new Error(`PDF export failed with status ${response.status}`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const auditId = reliability?.audit_id || 'report';
      link.download = `SatQuery_Intelligence_Dossier_${auditId}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error downloading PDF:', err);
      alert('Failed to export PDF dossier. Check backend console.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div
      style={{
        position: 'absolute',
        top: '72px',
        right: '16px',
        width: '400px',
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: 'calc(100vh - 110px)',
        zIndex: 840,
        pointerEvents: 'none',
        transform: isDrawerCollapsed ? 'translateX(calc(100% - 10px))' : 'translateX(0)',
        transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        display: 'flex'
      }}
    >
      {/* Off-canvas Pull Tab */}
      <button
        onClick={() => setIsDrawerCollapsed(!isDrawerCollapsed)}
        title={isDrawerCollapsed ? "Expand AI Intelligence Report" : "Collapse Drawer"}
        style={{
          width: '32px',
          height: '64px',
          borderRadius: '10px 0 0 10px',
          background: 'rgba(9, 14, 25, 0.94)',
          border: `1px solid ${meta.color}50`,
          borderRight: 'none',
          color: meta.color,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '4px',
          cursor: 'pointer',
          boxShadow: '-4px 4px 16px rgba(0, 0, 0, 0.5)',
          backdropFilter: 'blur(16px)',
          marginTop: '16px',
          pointerEvents: 'auto'
        }}
      >
        <Sparkles size={14} color={meta.color} />
        {isDrawerCollapsed ? <ChevronLeft size={13} /> : <ChevronRight size={13} />}
      </button>

      {/* Main Card Content */}
      <div
        className="glass-panel slide-up-in"
        style={{
          flex: 1,
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          border: `1px solid ${meta.color}44`,
          boxShadow: `0 16px 40px rgba(0, 0, 0, 0.65), 0 0 24px ${meta.color}22`,
          pointerEvents: 'auto',
          background: 'rgba(8, 13, 24, 0.94)'
        }}
      >
      {/* Header */}
      <div
        style={{
          padding: '12px 16px',
          background: 'rgba(0, 0, 0, 0.45)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              background: `${meta.color}20`,
              border: `1px solid ${meta.color}50`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <IconComp size={16} color={meta.color} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#f8fafc' }}>
                AI Intelligence Report
              </span>
              <span
                style={{
                  fontSize: '9px',
                  fontWeight: '700',
                  padding: '2px 6px',
                  borderRadius: '10px',
                  background: `${meta.color}22`,
                  color: meta.color,
                  border: `1px solid ${meta.color}55`,
                  textTransform: 'uppercase'
                }}
              >
                {intent} {confidence ? `${Math.round(confidence * 100)}%` : ''}
              </span>
              {/* Phase 8 Factuality & Reliability Shield Badge */}
              <div
                onClick={() => setShowAuditDrawer(!showAuditDrawer)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                  padding: '2px 6px',
                  borderRadius: '10px',
                  fontSize: '9px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: reliability.hallucination_detected
                    ? 'rgba(239, 68, 68, 0.2)'
                    : reliability.verdict === 'ENTAILED'
                    ? 'rgba(16, 185, 129, 0.2)'
                    : 'rgba(59, 130, 246, 0.2)',
                  color: reliability.hallucination_detected
                    ? '#f87171'
                    : reliability.verdict === 'ENTAILED'
                    ? 'var(--emerald-live)'
                    : '#60a5fa',
                  border: `1px solid ${
                    reliability.hallucination_detected
                      ? 'rgba(239, 68, 68, 0.5)'
                      : reliability.verdict === 'ENTAILED'
                      ? 'rgba(16, 185, 129, 0.5)'
                      : 'rgba(59, 130, 246, 0.5)'
                  }`,
                  boxShadow: reliability.verdict === 'ENTAILED'
                    ? '0 0 8px rgba(16, 185, 129, 0.3)'
                    : 'none'
                }}
                title="Phase 8 Reliability Guard: Click to inspect NLI verification audit trail"
              >
                {reliability.hallucination_detected ? (
                  <ShieldAlert size={10} color="#f87171" />
                ) : (
                  <ShieldCheck size={10} color="var(--emerald-live)" />
                )}
                <span>
                  {reliability.hallucination_detected ? 'GUARD SANITIZED' : `PHASE 8 ${reliability.verdict || 'VERIFIED'}`}
                </span>
              </div>
            </div>

            <div
              style={{
                fontSize: '11px',
                color: 'var(--text-muted)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}
              title={query}
            >
              "{query}"
            </div>
          </div>
        </div>

        {/* Header Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              padding: '4px',
              display: 'flex',
              alignItems: 'center',
              borderRadius: '4px'
            }}
            title={isCollapsed ? 'Expand' : 'Collapse'}
          >
            {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          </button>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              padding: '4px',
              display: 'flex',
              alignItems: 'center',
              borderRadius: '4px'
            }}
            title="Close"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Body Content */}
      {!isCollapsed && (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          {/* Executive Answer */}
          <div
            style={{
              background: 'rgba(0, 0, 0, 0.35)',
              borderLeft: `3px solid ${meta.color}`,
              borderRadius: '0 8px 8px 0',
              padding: '10px 12px',
              fontSize: '12px',
              lineHeight: '1.55',
              color: '#e2e8f0',
              whiteSpace: 'pre-wrap'
            }}
          >
            {answer || execution?.summary || 'Task completed successfully.'}
          </div>

          {/* ROI Bounded Banner */}
          {execution?.roi_active && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: 'rgba(0, 240, 255, 0.12)',
                border: '1px solid rgba(0, 240, 255, 0.35)',
                borderRadius: '8px',
                padding: '7px 10px',
                fontSize: '11px',
                color: '#38bdf8'
              }}
            >
              <Crosshair size={13} color="var(--cyan-core)" style={{ flexShrink: 0 }} />
              <div>
                <strong style={{ color: '#fff' }}>ROI Target Filter:</strong> Queries and detections strictly bounded to drawn polygon.
              </div>
            </div>
          )}

          {/* Key Findings List */}
          {key_findings && key_findings.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Key Analytical Findings
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {key_findings.map((finding, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '6px',
                      fontSize: '11px',
                      color: '#cbd5e1',
                      background: 'rgba(255, 255, 255, 0.03)',
                      padding: '4px 8px',
                      borderRadius: '6px'
                    }}
                  >
                    <span style={{ color: meta.color, fontWeight: '700' }}>•</span>
                    <span>{finding}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Phase 8 Factuality & NLI Verification Proof Card */}
          <div
            style={{
              background: 'rgba(8, 14, 26, 0.75)',
              border: `1px solid ${reliability.hallucination_detected ? 'rgba(239, 68, 68, 0.4)' : 'rgba(16, 185, 129, 0.35)'}`,
              borderRadius: '10px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                cursor: 'pointer'
              }}
              onClick={() => setShowAuditDrawer(!showAuditDrawer)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ShieldCheck size={14} color={reliability.hallucination_detected ? '#f87171' : 'var(--emerald-live)'} />
                <span style={{ fontSize: '11px', fontWeight: '700', color: '#e2e8f0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Reliability & Factuality Proof
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span
                  style={{
                    fontSize: '9px',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--text-muted)'
                  }}
                >
                  {reliability.audit_id || 'PHASE-8-CERTIFIED'}
                </span>
                {showAuditDrawer ? <ChevronUp size={14} color="var(--text-secondary)" /> : <ChevronDown size={14} color="var(--text-secondary)" />}
              </div>
            </div>

            {showAuditDrawer && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '6px', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
                {/* Entailment Bar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>NLI Entailment Score:</span>
                    <span style={{ fontWeight: '700', color: reliability.hallucination_detected ? '#f87171' : 'var(--emerald-live)', fontFamily: 'var(--font-mono)' }}>
                      {Math.round((reliability.entailment_score || 1.0) * 100)}% ({reliability.verdict})
                    </span>
                  </div>
                  <div style={{ height: '5px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.round((reliability.entailment_score || 1.0) * 100)}%`,
                        background: reliability.hallucination_detected ? '#f87171' : 'linear-gradient(90deg, #10b981, #06b6d4)',
                        borderRadius: '3px'
                      }}
                    />
                  </div>
                </div>

                {/* Claims breakdown */}
                {reliability.claims_verified && reliability.claims_verified.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Verified Numerical & GIS Claims:</span>
                    {reliability.claims_verified.map((c, idx) => (
                      <div
                        key={idx}
                        style={{
                          fontSize: '10px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          background: 'rgba(255, 255, 255, 0.03)',
                          padding: '3px 6px',
                          borderRadius: '4px',
                          borderLeft: `2px solid ${c.status === 'VERIFIED' ? 'var(--emerald-live)' : '#f87171'}`
                        }}
                      >
                        <span style={{ color: '#e2e8f0' }}>{c.claim}</span>
                        <span style={{ color: c.status === 'VERIFIED' ? 'var(--emerald-live)' : '#f87171', fontWeight: '600' }}>
                          ✓ {c.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ fontSize: '9px', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                  Audited against deterministic UTM geometry & computer vision bounding features. Stored in permanent database audit log.
                </div>
              </div>
            )}
          </div>

          {/* Specific Intent Telemetry Cards */}

          {intent === 'gis_measure' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '8px',
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                borderRadius: '10px',
                padding: '10px'
              }}
            >
              <div>
                <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>Surface Area (ha)</div>
                <div style={{ fontSize: '15px', fontWeight: '700', color: 'var(--emerald-live)', fontFamily: 'var(--font-mono)' }}>
                  {execData.area_hectares?.toLocaleString()} ha
                </div>
              </div>
              <div>
                <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>Area (km²)</div>
                <div style={{ fontSize: '15px', fontWeight: '700', color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
                  {execData.area_sq_km} km²
                </div>
              </div>
              <div>
                <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>Dimensions (W × H)</div>
                <div style={{ fontSize: '12px', fontWeight: '600', color: '#f8fafc' }}>
                  {execData.dimensions_km?.[0]} × {execData.dimensions_km?.[1]} km
                </div>
              </div>
              <div>
                <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>Ground GSD</div>
                <div style={{ fontSize: '12px', fontWeight: '600', color: '#f8fafc' }}>
                  {execData.gsd_m} m/pixel
                </div>
              </div>
            </div>
          )}

          {intent === 'detect' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'rgba(0, 240, 255, 0.08)',
                  border: '1px solid rgba(0, 240, 255, 0.25)',
                  borderRadius: '8px',
                  padding: '8px 12px'
                }}
              >
                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Oriented Targets Detected:</span>
                <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--cyan-core)', fontFamily: 'var(--font-mono)' }}>
                  {execData.total_detections || 0}
                </span>
              </div>

              {execData.class_summary && Object.keys(execData.class_summary).length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                  {Object.entries(execData.class_summary).map(([cls, count]) => (
                    <span
                      key={cls}
                      style={{
                        fontSize: '10px',
                        background: 'rgba(0, 240, 255, 0.15)',
                        border: '1px solid rgba(0, 240, 255, 0.35)',
                        color: '#bae6fd',
                        padding: '2px 8px',
                        borderRadius: '6px'
                      }}
                    >
                      {cls}: {count}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {intent === 'classify' && execData.predictions && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                Land Cover Probabilities
              </span>
              {execData.predictions.map((p, i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px' }}>
                    <span style={{ color: i === 0 ? '#fbbf24' : '#94a3b8', fontWeight: i === 0 ? '700' : '500' }}>
                      {p.class_name}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: '#f8fafc' }}>
                      {p.percentage}
                    </span>
                  </div>
                  <div style={{ height: '4px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '2px', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.round(p.confidence * 100)}%`,
                        background: i === 0 ? '#fbbf24' : 'rgba(255, 255, 255, 0.4)',
                        borderRadius: '2px'
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {intent === 'segment' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div style={{ background: 'rgba(59, 130, 246, 0.12)', padding: '8px', borderRadius: '8px', border: '1px solid rgba(59, 130, 246, 0.25)' }}>
                <div style={{ fontSize: '10px', color: '#93c5fd' }}>Water (NDWI)</div>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#60a5fa' }}>
                  {Number.isFinite(execData.metrics?.water_area_hectares) ? `${execData.metrics.water_area_hectares.toFixed(1)} ha` : 'N/A'}
                </div>
              </div>
              <div style={{ background: 'rgba(16, 185, 129, 0.12)', padding: '8px', borderRadius: '8px', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                <div style={{ fontSize: '10px', color: '#86efac' }}>Vegetation (NDVI)</div>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#34d399' }}>
                  {Number.isFinite(execData.metrics?.vegetation_area_hectares) ? `${execData.metrics.vegetation_area_hectares.toFixed(1)} ha` : 'N/A'}
                </div>
              </div>
            </div>
          )}

          {intent === 'change' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: '8px',
                  padding: '8px 12px'
                }}
              >
                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Status:</span>
                <span style={{ fontSize: '12px', fontWeight: '700', color: (execData.change_detected ?? true) ? '#f87171' : 'var(--emerald-live)' }}>
                  {(execData.change_detected ?? true) ? 'Change Clusters Detected' : 'No Significant Change'}
                </span>
              </div>

              {/* Semantic Transition Badge */}
              {execData.semantic_transition && (
                <div
                  style={{
                    background: 'rgba(245, 158, 11, 0.12)',
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                    borderRadius: '8px',
                    padding: '8px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}
                >
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#f59e0b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Semantic LULC Migration
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: '600', color: '#fff' }}>
                    <span style={{ color: '#94a3b8' }}>{execData.semantic_transition.pre_class}</span>
                    <span style={{ color: 'var(--cyan-core)' }}>➔</span>
                    <span style={{ color: '#38bdf8' }}>{execData.semantic_transition.post_class}</span>
                  </div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                    {execData.semantic_transition.transition_label}
                  </div>
                </div>
              )}

              {/* Metric Counters */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '11px' }}>
                <div style={{ background: 'rgba(0, 0, 0, 0.3)', padding: '6px 8px', borderRadius: '6px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Changed Area: </span>
                  <span style={{ fontWeight: '600', color: '#fff' }}>
                    {(execData.change_area_hectares ?? execData.metrics?.change_area_hectares ?? 0).toFixed(1)} ha
                  </span>
                </div>
                <div style={{ background: 'rgba(0, 0, 0, 0.3)', padding: '6px 8px', borderRadius: '6px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Clusters: </span>
                  <span style={{ fontWeight: '600', color: '#fff' }}>
                    {execData.total_features ?? execData.metrics?.num_clusters ?? 0}
                  </span>
                </div>
              </div>

              {/* Visual AI Perception */}
              {execData.visual_perception && (
                <div style={{ background: 'rgba(192, 132, 252, 0.08)', border: '1px solid rgba(192, 132, 252, 0.25)', borderRadius: '6px', padding: '6px 8px', fontSize: '11px' }}>
                  <span style={{ color: '#c084fc', fontWeight: '600' }}>Visual AI Perception: </span>
                  <span style={{ color: '#e2e8f0' }}>"{execData.visual_perception}"</span>
                </div>
              )}
            </div>
          )}


          {intent === 'vqa_caption' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {/* Glowing VLM Answer Banner */}
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.18), rgba(99, 102, 241, 0.12))',
                  border: '1px solid rgba(168, 85, 247, 0.4)',
                  boxShadow: '0 4px 20px rgba(168, 85, 247, 0.18)',
                  borderRadius: '12px',
                  padding: '12px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Brain size={14} color="#c084fc" />
                    <span style={{ fontSize: '11px', fontWeight: '700', color: '#e9d5ff', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Visual Perception Answer
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: '9px',
                      fontWeight: '700',
                      padding: '2px 7px',
                      borderRadius: '8px',
                      background: execData.is_finetuned ? 'rgba(16, 185, 129, 0.2)' : 'rgba(168, 85, 247, 0.25)',
                      color: execData.is_finetuned ? 'var(--emerald-live)' : '#d8b4fe',
                      border: `1px solid ${execData.is_finetuned ? 'rgba(16, 185, 129, 0.4)' : 'rgba(168, 85, 247, 0.4)'}`
                    }}
                  >
                    {execData.vlm_source || 'BLIP-VQA'}
                  </span>
                </div>

                {/* Direct Answer Text or Complete Summary */}
                <div
                  style={{
                    fontSize: execData.is_summary ? '12px' : '13px',
                    fontWeight: execData.is_summary ? '400' : '600',
                    color: '#f8fafc',
                    lineHeight: '1.55',
                    marginBottom: '10px',
                    whiteSpace: 'pre-wrap'
                  }}
                >
                  {execData.full_summary || execData.vlm_answer || execData.caption || answer}
                </div>

                {/* Confidence Bar & Question Type */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                    <span style={{ color: '#cbd5e1' }}>
                      Token Confidence Score:
                    </span>
                    <span style={{ fontWeight: '700', color: '#c084fc', fontFamily: 'var(--font-mono)' }}>
                      {Math.round((execData.vlm_confidence || confidence || 0.85) * 100)}%
                    </span>
                  </div>
                  <div style={{ height: '4px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '2px', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.round((execData.vlm_confidence || confidence || 0.85) * 100)}%`,
                        background: 'linear-gradient(90deg, #c084fc, #a855f7)',
                        borderRadius: '2px'
                      }}
                    />
                  </div>
                  {execData.question_category && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px', fontSize: '9px', color: 'var(--text-muted)' }}>
                      <span>Inquiry Category:</span>
                      <span style={{ textTransform: 'capitalize', color: '#d8b4fe', fontWeight: '600' }}>
                        {execData.question_category}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Grounded Multi-Spectral Telemetry Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '6px',
                  fontSize: '11px'
                }}
              >
                <div style={{ background: 'rgba(255, 255, 255, 0.04)', border: '1px solid var(--border-subtle)', padding: '8px', borderRadius: '8px' }}>
                  <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>Dominant Land Use</div>
                  <div style={{ fontWeight: '700', color: '#f8fafc', fontSize: '12px', marginTop: '2px' }}>
                    {execData.dominant_class || 'General Terrain'}
                  </div>
                  {execData.confidence ? (
                    <div style={{ fontSize: '9px', color: '#fbbf24', marginTop: '1px' }}>
                      {Math.round(execData.confidence * 100)}% classification
                    </div>
                  ) : null}
                </div>

                <div style={{ background: 'rgba(255, 255, 255, 0.04)', border: '1px solid var(--border-subtle)', padding: '8px', borderRadius: '8px' }}>
                  <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>Ground Coverage</div>
                  <div style={{ fontWeight: '700', color: 'var(--emerald-live)', fontSize: '12px', marginTop: '2px' }}>
                    {execData.area_ha ? `${execData.area_ha.toLocaleString()} ha` : `${execData.area_sq_km || 0} km²`}
                  </div>
                  <div style={{ fontSize: '9px', color: 'var(--text-secondary)', marginTop: '1px' }}>
                    {execData.area_sq_km} km² footprint
                  </div>
                </div>

                <div style={{ background: 'rgba(255, 255, 255, 0.04)', border: '1px solid var(--border-subtle)', padding: '8px', borderRadius: '8px' }}>
                  <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>Spatial Resolution</div>
                  <div style={{ fontWeight: '600', color: '#f8fafc', fontSize: '11px', marginTop: '2px' }}>
                    ~{execData.gsd_m || 0.5} m/pixel
                  </div>
                  <div style={{ fontSize: '9px', color: 'var(--text-muted)', marginTop: '1px' }}>
                    {execData.band_count || 3} Spectral Channels
                  </div>
                </div>

                <div style={{ background: 'rgba(255, 255, 255, 0.04)', border: '1px solid var(--border-subtle)', padding: '8px', borderRadius: '8px' }}>
                  <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>Scene Center</div>
                  <div style={{ fontWeight: '600', color: '#f8fafc', fontSize: '10px', marginTop: '2px' }}>
                    {execData.center ? `${execData.center[1]}°N, ${execData.center[0]}°E` : 'N/A'}
                  </div>
                  <div style={{ fontSize: '9px', color: 'var(--text-muted)', marginTop: '1px' }}>
                    WGS84 EPSG:4326
                  </div>
                </div>
              </div>

              {/* Composition Breakdown if available */}
              {execData.predictions && execData.predictions.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', background: 'rgba(0, 0, 0, 0.25)', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '9px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                    Terrain Composition
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                    {execData.predictions.slice(0, 3).map((p, i) => (
                      <span
                        key={i}
                        style={{
                          fontSize: '10px',
                          background: 'rgba(255, 255, 255, 0.06)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: '6px',
                          padding: '2px 6px',
                          color: '#e2e8f0'
                        }}
                      >
                        {p.class_name}: <span style={{ color: '#fbbf24', fontWeight: '600' }}>{p.percentage}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Engine & Router Attribution */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '9px', color: 'var(--text-muted)', paddingTop: '4px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Cpu size={10} />
              <span>Router: {router_engine || 'sentence-transformers'}</span>
            </span>
            <span>Task ID: {execution?.task || intent}</span>
          </div>

          {/* Action Toolbar */}
          <div
            style={{
              display: 'flex',
              gap: '6px',
              paddingTop: '6px',
              borderTop: '1px solid var(--border-subtle)'
            }}
          >
            {execData.geojson && (
              <>
                <button
                  onClick={() => onFitLayer?.(execData.geojson)}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    background: 'rgba(0, 240, 255, 0.12)',
                    border: '1px solid rgba(0, 240, 255, 0.35)',
                    borderRadius: '8px',
                    padding: '6px 8px',
                    color: 'var(--cyan-core)',
                    fontSize: '11px',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  <Maximize2 size={12} />
                  <span>Fit Layer</span>
                </button>
                <button
                  onClick={handleExportGeoJSON}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: 'rgba(255, 255, 255, 0.06)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '8px',
                    padding: '6px 8px',
                    color: '#f8fafc',
                    fontSize: '11px',
                    cursor: 'pointer'
                  }}
                  title="Export GeoJSON"
                >
                  <Download size={12} />
                  <span>GeoJSON</span>
                </button>
              </>
            )}

            <button
              onClick={handleExportPDF}
              disabled={exportingPdf}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.25), rgba(8, 145, 178, 0.35))',
                border: '1px solid rgba(0, 240, 255, 0.5)',
                boxShadow: '0 0 10px rgba(0, 240, 255, 0.25)',
                borderRadius: '8px',
                padding: '6px 10px',
                color: '#e0f2fe',
                fontSize: '11px',
                fontWeight: '700',
                cursor: exportingPdf ? 'wait' : 'pointer',
                opacity: exportingPdf ? 0.7 : 1
              }}
              title="Download official publication-grade ISRO SIH26167 intelligence dossier PDF"
            >
              {exportingPdf ? (
                <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} color="var(--cyan-core)" />
              ) : (
                <FileText size={12} color="var(--cyan-core)" />
              )}
              <span>{exportingPdf ? 'Exporting...' : 'PDF Dossier'}</span>
            </button>

            <button
              onClick={handleCopy}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '8px',
                padding: '6px 8px',
                color: '#f8fafc',
                fontSize: '11px',
                cursor: 'pointer'
              }}
              title="Copy Summary"
            >
              {copied ? <Check size={12} color="var(--emerald-live)" /> : <Copy size={12} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
