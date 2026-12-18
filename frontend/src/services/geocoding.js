import { API_BASE } from '../config';
/**
 * SatQuery AI — Worldwide Geocoding & Coordinate Service.
 * Provides real-time global location resolution across cities, countries,
 * natural landmarks, airports, ports, monuments, and coordinates.
 */

// Coordinate DMS formatting helper
export function formatDMS(val, isLat) {
  const dir = isLat ? (val >= 0 ? 'N' : 'S') : (val >= 0 ? 'E' : 'W');
  const abs = Math.abs(val);
  const deg = Math.floor(abs);
  const min = Math.floor((abs - deg) * 60);
  const sec = ((abs - deg - min / 60) * 3600).toFixed(1);
  return `${deg}°${min.toString().padStart(2, '0')}'${sec.padStart(4, '0')}" ${dir}`;
}

export function formatShortCoords(lat, lng) {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

// Check if string matches "lat, lng" coordinates
export function parseCoordinates(input) {
  if (!input || typeof input !== 'string') return null;
  const cleaned = input.trim();
  const parts = cleaned.split(',').map(s => s.trim());
  if (parts.length === 2) {
    const lat = parseFloat(parts[0]);
    const lng = parseFloat(parts[1]);
    if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return {
        lat,
        lng,
        name: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        subtitle: 'Custom Geographic Coordinates',
        display_name: `Coordinates: ${formatShortCoords(lat, lng)}`,
        formattedCoords: `${formatDMS(lat, true)}  ${formatDMS(lng, false)}`,
        type: 'coordinate',
        zoom: 14
      };
    }
  }
  return null;
}

// Curated iconic worldwide landmarks for initial recommendations
export const FEATURED_LOCATIONS = [
  {
    name: 'Mount Everest',
    subtitle: 'Himalayas, Nepal / China',
    lat: 27.9881,
    lng: 86.9250,
    zoom: 13,
    type: 'mountain',
    tag: '3D Elevation'
  },
  {
    name: 'Grand Canyon',
    subtitle: 'Arizona, United States',
    lat: 36.1069,
    lng: -112.1129,
    zoom: 13,
    type: 'nature',
    tag: 'Geology'
  },
  {
    name: 'Palm Jumeirah',
    subtitle: 'Dubai, United Arab Emirates',
    lat: 25.1124,
    lng: 55.1390,
    zoom: 14,
    type: 'coastal',
    tag: 'Maritime'
  },
  {
    name: 'Great Pyramids of Giza',
    subtitle: 'Al Jizah, Egypt',
    lat: 29.9792,
    lng: 31.1342,
    zoom: 16,
    type: 'monument',
    tag: 'Archaeology'
  },
  {
    name: 'Tokyo Bay',
    subtitle: 'Tokyo, Japan',
    lat: 35.6191,
    lng: 139.7514,
    zoom: 13,
    type: 'port',
    tag: 'Harbor'
  },
  {
    name: 'New Delhi',
    subtitle: 'Delhi NCT, India',
    lat: 28.6139,
    lng: 77.2090,
    zoom: 12,
    type: 'city',
    tag: 'Capital'
  },
  {
    name: 'Paris',
    subtitle: 'Île-de-France, France',
    lat: 48.8566,
    lng: 2.3522,
    zoom: 13,
    type: 'city',
    tag: 'Metropolis'
  },
  {
    name: 'San Francisco Bay',
    subtitle: 'California, United States',
    lat: 37.7749,
    lng: -122.4194,
    zoom: 13,
    type: 'coastal',
    tag: 'Urban Bay'
  }
];

// Helper to determine zoom by OSM type
function determineZoom(type) {
  if (!type) return 13;
  const t = type.toLowerCase();
  if (['country'].includes(t)) return 6;
  if (['state', 'province', 'region'].includes(t)) return 8;
  if (['county', 'district'].includes(t)) return 10;
  if (['city', 'town', 'municipality'].includes(t)) return 12;
  if (['aeroway', 'airport', 'port', 'harbor', 'bay', 'island'].includes(t)) return 14;
  if (['monument', 'landmark', 'attraction', 'tourism', 'building'].includes(t)) return 16;
  return 13;
}

/**
 * Worldwide Geocoding Search:
 * Queries Photon OSM first, falls back to SatQuery Backend proxy or Nominatim.
 */
export async function searchLocations(query, apiBase = API_BASE, limit = 6) {
  const trimmed = (query || '').trim();
  if (!trimmed || trimmed.length < 2) return [];

  // 1. Direct coordinate format check
  const directCoord = parseCoordinates(trimmed);
  if (directCoord) {
    return [directCoord];
  }

  // 2. Primary: Photon Komoot API (High performance, OpenStreetMap-based, open CORS)
  try {
    const encoded = encodeURIComponent(trimmed);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2800);

    const res = await fetch(`https://photon.komoot.io/api/?q=${encoded}&limit=${limit}&lang=en`, {
      signal: controller.signal,
      headers: { 'Accept': 'application/json' }
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (data && data.features && data.features.length > 0) {
        return data.features.map((feat) => {
          const coords = feat.geometry?.coordinates || [0, 0];
          const lng = coords[0];
          const lat = coords[1];
          const props = feat.properties || {};
          const name = props.name || props.city || trimmed;
          const country = props.country || '';
          const state = props.state || '';
          const city = props.city || '';
          const type = props.type || props.osm_value || 'location';

          const subtitleParts = [];
          if (city && city !== name) subtitleParts.push(city);
          if (state && state !== name) subtitleParts.push(state);
          if (country) subtitleParts.push(country);
          const subtitle = subtitleParts.join(', ') || country || 'Worldwide Location';

          return {
            id: `photon_${props.osm_id || `${lat}_${lng}`}`,
            name,
            subtitle,
            display_name: `${name}, ${subtitle}`,
            lat,
            lng,
            type,
            country,
            state,
            formattedCoords: `${formatDMS(lat, true)}  ${formatDMS(lng, false)}`,
            shortCoords: formatShortCoords(lat, lng),
            zoom: determineZoom(type),
            extent: props.extent
          };
        });
      }
    }
  } catch (err) {
    // Network timeout or CORS fallback
    console.debug('Photon search fallback to backend/nominatim:', err);
  }

  // 3. Secondary: SatQuery Backend Geocode Proxy
  try {
    const encoded = encodeURIComponent(trimmed);
    const res = await fetch(`${apiBase}/query/geocode?q=${encoded}&limit=${limit}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data.map(item => ({
          ...item,
          subtitle: item.display_name?.replace(item.name + ',', '').trim() || item.country || '',
          formattedCoords: `${formatDMS(item.lat, true)}  ${formatDMS(item.lng, false)}`,
          shortCoords: formatShortCoords(item.lat, item.lng),
          zoom: item.zoom || determineZoom(item.type)
        }));
      }
    }
  } catch (err) {
    console.debug('Backend geocode fallback to Nominatim:', err);
  }

  // 4. Tertiary: Direct OSM Nominatim
  try {
    const encoded = encodeURIComponent(trimmed);
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encoded}&limit=${Math.min(limit, 5)}&addressdetails=1`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data.map(item => {
          const lat = parseFloat(item.lat);
          const lng = parseFloat(item.lon);
          const name = item.display_name ? item.display_name.split(',')[0].trim() : trimmed;
          const country = item.address?.country || '';
          const state = item.address?.state || '';
          const type = item.type || 'place';

          return {
            id: `nom_${item.place_id}`,
            name,
            subtitle: item.display_name || country,
            display_name: item.display_name,
            lat,
            lng,
            type,
            country,
            state,
            formattedCoords: `${formatDMS(lat, true)}  ${formatDMS(lng, false)}`,
            shortCoords: formatShortCoords(lat, lng),
            zoom: determineZoom(type)
          };
        });
      }
    }
  } catch (err) {
    console.warn('All geocoding services failed:', err);
  }

  return [];
}
