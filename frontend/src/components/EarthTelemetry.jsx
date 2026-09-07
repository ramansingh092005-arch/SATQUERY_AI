import React from 'react';
import { Globe, Compass, Eye, Mountain } from 'lucide-react';

export default function EarthTelemetry({
  telemetry = {},
  is3DMode = false,
  activeBasemapName = 'Google Hybrid'
}) {
  const {
    formattedCoords = `28°39'00" N  77°15'00" E`,
    lat = 28.65,
    lng = 77.25,
    zoom = 12,
    eyeAlt = '18.4 km',
    elevation = '218 m'
  } = telemetry;

  return (
    <div style={{
      position: 'absolute',
      bottom: '12px',
      right: '20px',
      zIndex: 800,
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      pointerEvents: 'none'
    }}>
      {/* Google Earth Telemetry Pill */}
      <div style={{
        background: 'rgba(9, 14, 26, 0.88)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        borderRadius: '30px',
        padding: '6px 16px',
        display: 'flex',
        alignItems: 'center',
        gap: '14px',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.6)',
        color: '#94a3b8',
        fontSize: '11px',
        fontFamily: 'var(--font-mono)',
        letterSpacing: '0.02em',
        pointerEvents: 'auto'
      }}>
        {/* Dynamic Coordinates */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#f1f5f9' }}>
          <Globe size={13} color="var(--cyan-core)" />
          <span style={{ fontWeight: '500' }}>{formattedCoords}</span>
        </div>

        <div style={{ width: '1px', height: '12px', background: 'rgba(255, 255, 255, 0.15)' }} />

        {/* Eye Altitude */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <Eye size={13} color="#38bdf8" />
          <span>Eye alt <strong style={{ color: '#fff' }}>{eyeAlt}</strong></span>
        </div>

        <div style={{ width: '1px', height: '12px', background: 'rgba(255, 255, 255, 0.15)' }} />

        {/* Perspective / Tilt */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <Compass size={13} color={is3DMode ? '#10b981' : '#94a3b8'} />
          <span>
            {is3DMode ? (
              <span style={{ color: '#10b981', fontWeight: '600' }}>Tilt: 46° 3D</span>
            ) : (
              <span>Tilt: 0° 2D</span>
            )}
          </span>
        </div>

        <div style={{ width: '1px', height: '12px', background: 'rgba(255, 255, 255, 0.15)' }} />

        {/* Provider Attribution */}
        <span style={{ color: '#64748b', fontSize: '10px' }}>
          Imagery © Google • Maxar
        </span>
      </div>
    </div>
  );
}
