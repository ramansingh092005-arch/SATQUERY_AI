import React from 'react';
import { Square, Pentagon, Trash2, Crosshair, Check, AlertCircle, Sparkles } from 'lucide-react';
import { calculatePolygonMetrics } from './MapViewer';

export default function MapRoiToolbar({
  drawingMode,
  setDrawingMode,
  activeRoi,
  onClearRoi,
  embedded = false,
  style = {}
}) {
  const metrics = activeRoi?.geometry?.coordinates?.[0]
    ? calculatePolygonMetrics(activeRoi.geometry.coordinates[0])
    : null;

  return (
    <div
      style={embedded ? {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        position: 'relative',
        pointerEvents: 'auto',
        ...style
      } : {
        position: 'absolute',
        top: '76px',
        left: '80px',
        zIndex: 800,
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        pointerEvents: 'auto',
        ...style
      }}
    >
      <div
        className={embedded ? '' : 'glass-panel'}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: embedded ? '0 4px' : '6px 8px',
          borderRadius: '12px',
          background: embedded ? 'transparent' : 'rgba(8, 14, 26, 0.85)',
          border: embedded ? 'none' : '1px solid rgba(0, 240, 255, 0.25)',
          boxShadow: embedded ? 'none' : '0 8px 24px rgba(0, 0, 0, 0.6), 0 0 16px rgba(0, 240, 255, 0.15)',
          backdropFilter: embedded ? 'none' : 'blur(12px)'
        }}
      >
        <span
          style={{
            fontSize: '10px',
            fontWeight: '800',
            color: 'var(--cyan-core)',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            paddingRight: '6px',
            borderRight: '1px solid rgba(255, 255, 255, 0.1)',
            display: 'flex',
            alignItems: 'center',
            gap: '4px'
          }}
        >
          <Crosshair size={12} color="var(--cyan-core)" />
          ROI
        </span>

        {/* Rectangle Bounding Box Button */}
        <button
          onClick={() => setDrawingMode(drawingMode === 'box' ? null : 'box')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            padding: '5px 9px',
            borderRadius: '8px',
            fontSize: '11px',
            fontWeight: '600',
            cursor: 'pointer',
            background: drawingMode === 'box' ? 'rgba(0, 240, 255, 0.25)' : 'rgba(255, 255, 255, 0.05)',
            color: drawingMode === 'box' ? '#38bdf8' : '#cbd5e1',
            border: `1px solid ${drawingMode === 'box' ? 'rgba(0, 240, 255, 0.6)' : 'rgba(255, 255, 255, 0.1)'}`,
            boxShadow: drawingMode === 'box' ? '0 0 10px rgba(0, 240, 255, 0.3)' : 'none',
            transition: 'all 0.2s ease'
          }}
          title="Click and drag on map to draw a rectangular bounding box"
        >
          <Square size={13} />
          <span>Box ROI</span>
        </button>

        {/* Arbitrary Polygon Button */}
        <button
          onClick={() => setDrawingMode(drawingMode === 'polygon' ? null : 'polygon')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            padding: '5px 9px',
            borderRadius: '8px',
            fontSize: '11px',
            fontWeight: '600',
            cursor: 'pointer',
            background: drawingMode === 'polygon' ? 'rgba(0, 240, 255, 0.25)' : 'rgba(255, 255, 255, 0.05)',
            color: drawingMode === 'polygon' ? '#38bdf8' : '#cbd5e1',
            border: `1px solid ${drawingMode === 'polygon' ? 'rgba(0, 240, 255, 0.6)' : 'rgba(255, 255, 255, 0.1)'}`,
            boxShadow: drawingMode === 'polygon' ? '0 0 10px rgba(0, 240, 255, 0.3)' : 'none',
            transition: 'all 0.2s ease'
          }}
          title="Click on map to add polygon vertices; double-click or click first point to close"
        >
          <Pentagon size={13} />
          <span>Polygon ROI</span>
        </button>

        {/* Active ROI Telemetry Pill */}
        {activeRoi && metrics && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 8px',
              borderRadius: '8px',
              background: 'rgba(0, 240, 255, 0.12)',
              border: '1px solid rgba(0, 240, 255, 0.35)',
              fontSize: '11px',
              color: '#38bdf8',
              fontWeight: '600'
            }}
          >
            <span style={{ color: '#fff' }}>{metrics.areaHa} ha</span>
            <span style={{ color: 'rgba(255,255,255,0.4)' }}>|</span>
            <span style={{ color: '#94a3b8', fontSize: '10px' }}>{metrics.perimeterM}m peri</span>
          </div>
        )}

        {/* Clear Active ROI Button */}
        {activeRoi && (
          <button
            onClick={() => {
              onClearRoi?.();
              setDrawingMode(null);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '5px 8px',
              borderRadius: '8px',
              fontSize: '11px',
              fontWeight: '600',
              cursor: 'pointer',
              background: 'rgba(239, 68, 68, 0.15)',
              color: '#f87171',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              transition: 'all 0.2s ease'
            }}
            title="Clear active region of interest"
          >
            <Trash2 size={12} />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* Dynamic Instruction Tooltip when drawing */}
      {drawingMode && (
        <div
          className="slide-down-in"
          style={{
            background: 'rgba(11, 18, 32, 0.95)',
            border: '1px solid rgba(0, 240, 255, 0.4)',
            borderRadius: '8px',
            padding: '6px 12px',
            fontSize: '11px',
            color: '#e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            boxShadow: '0 6px 20px rgba(0,0,0,0.6)',
            maxWidth: '420px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: 'var(--cyan-core)',
                boxShadow: '0 0 8px var(--cyan-core)',
                animation: 'pulse 1.5s infinite',
                flexShrink: 0
              }}
            />
            <span>
              {drawingMode === 'box'
                ? 'Click & drag on the map to define a bounding box (Esc to cancel).'
                : 'Click map to place vertices. Click start point, double-click, or press Enter to close.'}
            </span>
          </div>
          <button
            onClick={() => setDrawingMode(null)}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '4px',
              color: '#cbd5e1',
              cursor: 'pointer',
              padding: '2px 6px',
              fontSize: '10px',
              fontWeight: '600'
            }}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
