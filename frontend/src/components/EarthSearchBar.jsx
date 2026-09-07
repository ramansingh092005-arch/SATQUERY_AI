import React, { useState } from 'react';
import { Search, MapPin, Sparkles, Navigation, X } from 'lucide-react';

const LANDMARKS = [
  { name: 'Mount Everest, Himalayas', lat: 27.9881, lng: 86.9250, zoom: 13, tag: '3D Terrain' },
  { name: 'Grand Canyon, Arizona', lat: 36.1069, lng: -112.1129, zoom: 13, tag: 'Geology' },
  { name: 'Palm Jumeirah, Dubai', lat: 25.1124, lng: 55.1390, zoom: 14, tag: 'Coastal' },
  { name: 'Great Pyramids of Giza', lat: 29.9792, lng: 31.1342, zoom: 16, tag: 'Archaeology' },
  { name: 'Tokyo Bay, Japan', lat: 35.6191, lng: 139.7514, zoom: 13, tag: 'Port' },
  { name: 'New Delhi (Sample Scene)', lat: 28.6500, lng: 77.2500, zoom: 12, tag: 'Urban' }
];

export default function EarthSearchBar({ onFlyTo, activeImage }) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);

  const handleSelect = (item) => {
    onFlyTo(item.lat, item.lng, item.zoom);
    setQuery(item.name);
    setIsOpen(false);
  };

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;

    // Check if input is "lat, lng"
    const coordParts = query.split(',').map(s => parseFloat(s.trim()));
    if (coordParts.length === 2 && !isNaN(coordParts[0]) && !isNaN(coordParts[1])) {
      onFlyTo(coordParts[0], coordParts[1], 13);
      setIsOpen(false);
      return;
    }

    // Match landmark
    const found = LANDMARKS.find(l => l.name.toLowerCase().includes(query.toLowerCase()));
    if (found) {
      handleSelect(found);
    }
  };

  return (
    <div style={{
      position: 'absolute',
      top: '16px',
      left: '390px',
      zIndex: 850,
      width: '320px',
      pointerEvents: 'auto'
    }}>
      {/* Search Input Bar */}
      <form onSubmit={handleCustomSubmit} style={{ position: 'relative' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          background: 'rgba(11, 17, 30, 0.88)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          border: '1.5px solid rgba(255, 255, 255, 0.15)',
          borderRadius: isOpen ? '16px 16px 0 0' : '24px',
          padding: '8px 14px',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.45)',
          transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
        }}>
          <Search size={16} color="var(--cyan-core)" />
          <input
            type="text"
            placeholder="Explore Earth or jump to lat, lng..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!isOpen) setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            style={{
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#f1f5f9',
              fontSize: '13px',
              fontFamily: 'var(--font-main)',
              width: '100%'
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => { setQuery(''); setIsOpen(false); }}
              style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer' }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Dropdown list of Landmarks */}
        {isOpen && (
          <div style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            background: 'rgba(9, 14, 26, 0.95)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1.5px solid rgba(255, 255, 255, 0.15)',
            borderTop: 'none',
            borderRadius: '0 0 16px 16px',
            boxShadow: '0 16px 36px rgba(0, 0, 0, 0.6)',
            padding: '6px',
            maxHeight: '260px',
            overflowY: 'auto'
          }}>
            <div style={{ padding: '6px 10px', fontSize: '10px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Suggested Google Earth Locations
            </div>

            {LANDMARKS.map((item, idx) => (
              <div
                key={idx}
                onClick={() => handleSelect(item)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                className="earth-dropdown-item"
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <MapPin size={14} color="var(--cyan-core)" />
                  <span style={{ fontSize: '12px', color: '#f1f5f9', fontWeight: '500' }}>{item.name}</span>
                </div>
                <span style={{
                  fontSize: '10px',
                  padding: '2px 6px',
                  borderRadius: '6px',
                  background: 'rgba(0, 240, 255, 0.1)',
                  color: 'var(--cyan-core)',
                  border: '1px solid rgba(0, 240, 255, 0.2)'
                }}>
                  {item.tag}
                </span>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}
