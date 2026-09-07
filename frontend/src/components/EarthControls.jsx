import React from 'react';
import { 
  ZoomIn, 
  ZoomOut, 
  Crosshair, 
  Maximize2, 
  Minimize2, 
  Compass as CompassIcon,
  Layers,
  Sparkles
} from 'lucide-react';

export default function EarthControls({
  is3DMode,
  onToggle3D,
  onZoomIn,
  onZoomOut,
  onResetNorth,
  onCenterScene,
  isFullscreen,
  onToggleFullscreen,
  hasActiveScene
}) {
  return (
    <div style={{
      position: 'absolute',
      right: '20px',
      bottom: '60px',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '12px',
      zIndex: 850,
      pointerEvents: 'auto'
    }}>
      {/* Google Earth Circular Compass Widget */}
      <div 
        onClick={onResetNorth}
        title="Reset to North / True Bearing"
        style={{
          width: '56px',
          height: '56px',
          borderRadius: '50%',
          background: 'rgba(11, 17, 30, 0.85)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          border: '1.5px solid rgba(255, 255, 255, 0.15)',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5), inset 0 0 12px rgba(0, 240, 255, 0.1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          position: 'relative',
          transition: 'all 0.25s ease'
        }}
        className="earth-compass-btn"
      >
        {/* Cardinal North Marker */}
        <span style={{
          position: 'absolute',
          top: '3px',
          fontSize: '10px',
          fontWeight: '800',
          color: '#ff4d4d',
          letterSpacing: '0.05em'
        }}>
          N
        </span>

        {/* Cardinal Markers */}
        <span style={{ position: 'absolute', right: '5px', fontSize: '9px', color: 'rgba(255,255,255,0.4)' }}>E</span>
        <span style={{ position: 'absolute', bottom: '3px', fontSize: '9px', color: 'rgba(255,255,255,0.4)' }}>S</span>
        <span style={{ position: 'absolute', left: '5px', fontSize: '9px', color: 'rgba(255,255,255,0.4)' }}>W</span>

        {/* Compass Needle */}
        <div style={{
          width: '4px',
          height: '28px',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column'
        }}>
          {/* North Red Needle */}
          <div style={{
            width: 0,
            height: 0,
            borderLeft: '4px solid transparent',
            borderRight: '4px solid transparent',
            borderBottom: '14px solid #ff4444',
            filter: 'drop-shadow(0 0 4px rgba(255, 68, 68, 0.6))'
          }} />
          {/* South Silver Needle */}
          <div style={{
            width: 0,
            height: 0,
            borderLeft: '4px solid transparent',
            borderRight: '4px solid transparent',
            borderTop: '14px solid #94a3b8'
          }} />
        </div>
      </div>

      {/* Main Control Pill */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        background: 'rgba(11, 17, 30, 0.85)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1.5px solid rgba(255, 255, 255, 0.12)',
        borderRadius: '24px',
        overflow: 'hidden',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.45)',
        padding: '4px'
      }}>
        {/* 3D / 2D Perspective Toggle (Signature Google Earth Feature) */}
        <button
          onClick={onToggle3D}
          title={is3DMode ? "Switch to 2D Overhead View" : "Switch to 3D Oblique Earth View"}
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '20px',
            border: 'none',
            background: is3DMode 
              ? 'linear-gradient(135deg, #00f0ff 0%, #0284c7 100%)' 
              : 'transparent',
            color: is3DMode ? '#080b11' : '#f1f5f9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '13px',
            fontWeight: '800',
            cursor: 'pointer',
            transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
            boxShadow: is3DMode ? '0 0 16px rgba(0, 240, 255, 0.5)' : 'none'
          }}
          className="earth-nav-btn"
        >
          {is3DMode ? '3D' : '2D'}
        </button>

        <div style={{ width: '28px', height: '1px', background: 'rgba(255, 255, 255, 0.1)', margin: '4px auto' }} />

        {/* Zoom In */}
        <button
          onClick={onZoomIn}
          title="Zoom In"
          style={{
            width: '42px',
            height: '40px',
            borderRadius: '12px',
            border: 'none',
            background: 'transparent',
            color: '#f1f5f9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
          className="earth-nav-btn"
        >
          <ZoomIn size={18} />
        </button>

        {/* Zoom Out */}
        <button
          onClick={onZoomOut}
          title="Zoom Out"
          style={{
            width: '42px',
            height: '40px',
            borderRadius: '12px',
            border: 'none',
            background: 'transparent',
            color: '#f1f5f9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
          className="earth-nav-btn"
        >
          <ZoomOut size={18} />
        </button>

        {/* Target Active Imagery Footprint */}
        {hasActiveScene && (
          <>
            <div style={{ width: '28px', height: '1px', background: 'rgba(255, 255, 255, 0.1)', margin: '4px auto' }} />
            <button
              onClick={onCenterScene}
              title="Fly Camera to Active GeoTIFF Target"
              style={{
                width: '42px',
                height: '40px',
                borderRadius: '12px',
                border: 'none',
                background: 'transparent',
                color: 'var(--cyan-core)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              className="earth-nav-btn"
            >
              <Crosshair size={18} />
            </button>
          </>
        )}

        {/* Fullscreen Toggle */}
        <div style={{ width: '28px', height: '1px', background: 'rgba(255, 255, 255, 0.1)', margin: '4px auto' }} />
        <button
          onClick={onToggleFullscreen}
          title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
          style={{
            width: '42px',
            height: '40px',
            borderRadius: '12px',
            border: 'none',
            background: 'transparent',
            color: '#94a3b8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
          className="earth-nav-btn"
        >
          {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
    </div>
  );
}
