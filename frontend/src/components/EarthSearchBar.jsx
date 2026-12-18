import { API_BASE } from '../config';
import React, { useState, useEffect, useRef } from 'react';
import { Search, MapPin, Globe, Navigation, X, Loader2 } from 'lucide-react';
import { searchLocations, FEATURED_LOCATIONS, parseCoordinates, formatShortCoords } from '../services/geocoding';

export default function EarthSearchBar({ onFlyTo, activeImage, apiBase = API_BASE }) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState(FEATURED_LOCATIONS);
  const dropdownRef = useRef(null);

  // Debounced search for locations across the world
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(FEATURED_LOCATIONS);
      setIsLoading(false);
      return;
    }

    const coordObj = parseCoordinates(trimmed);
    if (coordObj) {
      setResults([coordObj]);
      setIsLoading(false);
      return;
    }

    if (trimmed.length < 2) {
      setResults(FEATURED_LOCATIONS);
      return;
    }

    setIsLoading(true);
    const timer = setTimeout(async () => {
      try {
        const found = await searchLocations(trimmed, apiBase, 6);
        setResults(found.length > 0 ? found : []);
      } catch (err) {
        console.warn('EarthSearchBar geocode error:', err);
      } finally {
        setIsLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query, apiBase]);

  // Outside click listener
  useEffect(() => {
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSelect = (item) => {
    onFlyTo?.(item.lat, item.lng, item.zoom || 14, item);
    setQuery(item.name);
    setIsOpen(false);
  };

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    // Check if input is "lat, lng"
    const coordObj = parseCoordinates(trimmed);
    if (coordObj) {
      handleSelect(coordObj);
      return;
    }

    if (results.length > 0) {
      handleSelect(results[0]);
    }
  };

  return (
    <div 
      ref={dropdownRef}
      style={{
        position: 'absolute',
        top: '16px',
        left: '390px',
        zIndex: 850,
        width: '360px',
        pointerEvents: 'auto'
      }}
    >
      {/* Search Input Bar */}
      <form onSubmit={handleCustomSubmit} style={{ position: 'relative' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          background: 'rgba(11, 17, 30, 0.94)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          border: '1.5px solid rgba(0, 240, 255, 0.35)',
          borderRadius: isOpen ? '16px 16px 0 0' : '24px',
          padding: '8px 14px',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.6), 0 0 16px rgba(0, 240, 255, 0.15)',
          transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
        }}>
          {isLoading ? (
            <Loader2 size={16} color="var(--cyan-core)" className="spin" />
          ) : (
            <Globe size={16} color="var(--cyan-core)" />
          )}
          <input
            type="text"
            placeholder="Search any location in the world..."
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
              style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer', padding: '2px' }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Dropdown list of Worldwide Locations */}
        {isOpen && (
          <div style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            background: 'rgba(9, 14, 26, 0.97)',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            border: '1.5px solid rgba(0, 240, 255, 0.35)',
            borderTop: 'none',
            borderRadius: '0 0 16px 16px',
            boxShadow: '0 16px 36px rgba(0, 0, 0, 0.75)',
            padding: '8px',
            maxHeight: '300px',
            overflowY: 'auto'
          }}>
            <div style={{ 
              display: 'flex', 
              justifyContent: 'space-between',
              padding: '4px 8px', 
              fontSize: '10px', 
              fontWeight: '700', 
              color: 'var(--text-muted)', 
              textTransform: 'uppercase', 
              letterSpacing: '0.05em' 
            }}>
              <span>Worldwide Locations</span>
              {isLoading && <span style={{ color: 'var(--cyan-core)' }}>Searching...</span>}
            </div>

            {results.length === 0 ? (
              <div style={{ padding: '12px', textAlign: 'center', fontSize: '11px', color: 'var(--text-muted)' }}>
                No global locations found.
              </div>
            ) : (
              results.map((item, idx) => (
                <div
                  key={item.id || idx}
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                    <MapPin size={14} color="var(--cyan-core)" style={{ flexShrink: 0 }} />
                    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                      <span style={{ fontSize: '12px', color: '#f1f5f9', fontWeight: '500' }}>
                        {item.name}
                      </span>
                      {item.subtitle && (
                        <span style={{ fontSize: '10px', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.subtitle}
                        </span>
                      )}
                    </div>
                  </div>
                  <span style={{
                    fontSize: '9px',
                    padding: '2px 6px',
                    borderRadius: '6px',
                    background: 'rgba(0, 240, 255, 0.1)',
                    color: 'var(--cyan-core)',
                    border: '1px solid rgba(0, 240, 255, 0.2)',
                    flexShrink: 0,
                    textTransform: 'uppercase'
                  }}>
                    {item.type || item.tag || 'Place'}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </form>
    </div>
  );
}
