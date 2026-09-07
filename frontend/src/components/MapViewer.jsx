import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import L from 'leaflet';

// Basemap configurations with Google Earth as primary
export const BASEMAPS = {
  googleHybrid: {
    id: 'googleHybrid',
    name: 'Google Hybrid',
    url: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    maxZoom: 22,
    attribution: '&copy; Google &mdash; Imagery &copy; Maxar, CNES/Airbus'
  },
  googleSat: {
    id: 'googleSat',
    name: 'Google Satellite',
    url: 'https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    maxZoom: 22,
    attribution: '&copy; Google &mdash; Imagery &copy; Maxar, CNES/Airbus'
  },
  googleTerrain: {
    id: 'googleTerrain',
    name: 'Google Terrain',
    url: 'https://mt1.google.com/vt/lyrs=p&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    maxZoom: 20,
    attribution: '&copy; Google &mdash; Terrain &amp; Relief'
  },
  esri: {
    id: 'esri',
    name: 'Esri World Imagery',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19,
    attribution: '&copy; Esri, USGS, NOAA'
  },
  dark: {
    id: 'dark',
    name: 'CartoDB Dark',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    maxZoom: 19,
    attribution: '&copy; CartoDB &copy; OpenStreetMap'
  }
};

// Coordinate DMS formatting helper
function formatDMS(val, isLat) {
  const dir = isLat ? (val >= 0 ? 'N' : 'S') : (val >= 0 ? 'E' : 'W');
  const abs = Math.abs(val);
  const deg = Math.floor(abs);
  const min = Math.floor((abs - deg) * 60);
  const sec = ((abs - deg - min / 60) * 3600).toFixed(1);
  return `${deg}°${min.toString().padStart(2, '0')}'${sec.padStart(4, '0')}" ${dir}`;
}

// Eye Altitude calculation from zoom level
function calculateEyeAlt(zoom) {
  const meters = Math.round(40075000 / Math.pow(2, zoom));
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  return `${meters} m`;
}

const MapViewer = forwardRef(function MapViewer({
  activeImage,
  activeBasemap = 'googleHybrid',
  opacity = 1,
  is3DMode = false,
  onTelemetryUpdate,
  apiBaseUrl = 'http://localhost:8000'
}, ref) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const baseTileLayerRef = useRef(null);
  const rasterTileLayerRef = useRef(null);
  const geojsonLayerRef = useRef(null);

  // Expose imperative flyTo and camera methods via ref
  useImperativeHandle(ref, () => ({
    flyTo: (lat, lng, zoom = 14) => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.flyTo([lat, lng], zoom, {
          duration: 2.2,
          easeLinearity: 0.25
        });
      }
    },
    zoomIn: () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.zoomIn();
      }
    },
    zoomOut: () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.zoomOut();
      }
    },
    resetNorth: () => {
      if (mapInstanceRef.current) {
        const center = mapInstanceRef.current.getCenter();
        const zoom = mapInstanceRef.current.getZoom();
        mapInstanceRef.current.setView(center, zoom, { animate: true });
      }
    },
    centerActiveScene: () => {
      if (mapInstanceRef.current && activeImage?.bounds?.length === 4) {
        const [west, south, east, north] = activeImage.bounds;
        const bounds = L.latLngBounds(L.latLng(south, west), L.latLng(north, east));
        mapInstanceRef.current.flyToBounds(bounds, {
          padding: [80, 80],
          duration: 1.8,
          maxZoom: 15
        });
      }
    }
  }), [activeImage]);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Default over New Delhi, India
    const map = L.map(mapContainerRef.current, {
      center: [28.65, 77.25],
      zoom: 12,
      zoomControl: false,
      attributionControl: false // Telemetry HUD handles attribution
    });

    // Initial base layer (Google Hybrid)
    const baseConfig = BASEMAPS[activeBasemap] || BASEMAPS.googleHybrid;
    baseTileLayerRef.current = L.tileLayer(baseConfig.url, {
      subdomains: baseConfig.subdomains || 'abc',
      maxZoom: baseConfig.maxZoom || 22,
      tileSize: 256
    }).addTo(map);

    // Mousemove listener for real-time Google Earth telemetry HUD
    const updateTelemetry = (e) => {
      if (!onTelemetryUpdate) return;
      const lat = e ? e.latlng.lat : map.getCenter().lat;
      const lng = e ? e.latlng.lng : map.getCenter().lng;
      const zoom = map.getZoom();
      const formattedCoords = `${formatDMS(lat, true)}  ${formatDMS(lng, false)}`;
      const eyeAlt = calculateEyeAlt(zoom);

      onTelemetryUpdate({
        lat,
        lng,
        formattedCoords,
        zoom,
        eyeAlt
      });
    };

    map.on('mousemove', updateTelemetry);
    map.on('moveend', () => updateTelemetry());
    map.on('zoomend', () => updateTelemetry());

    // Initial telemetry dispatch
    updateTelemetry();

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update Basemap when activeBasemap changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !baseTileLayerRef.current) return;

    const baseConfig = BASEMAPS[activeBasemap] || BASEMAPS.googleHybrid;
    map.removeLayer(baseTileLayerRef.current);

    baseTileLayerRef.current = L.tileLayer(baseConfig.url, {
      subdomains: baseConfig.subdomains || 'abc',
      maxZoom: baseConfig.maxZoom || 22,
      tileSize: 256
    }).addTo(map);

    if (rasterTileLayerRef.current) {
      rasterTileLayerRef.current.bringToFront();
    }
  }, [activeBasemap]);

  // Update Custom GeoTIFF Raster Layer & Footprint Outline
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (rasterTileLayerRef.current) {
      map.removeLayer(rasterTileLayerRef.current);
      rasterTileLayerRef.current = null;
    }

    if (geojsonLayerRef.current) {
      map.removeLayer(geojsonLayerRef.current);
      geojsonLayerRef.current = null;
    }

    if (!activeImage) return;

    // 1. SatQuery dynamic tile endpoint
    const tileUrl = `${apiBaseUrl}/images/${activeImage.id}/tiles/{z}/{x}/{y}.png`;
    const newRasterLayer = L.tileLayer(tileUrl, {
      maxZoom: 22,
      opacity: opacity,
      tileSize: 256,
      zIndex: 500
    }).addTo(map);

    rasterTileLayerRef.current = newRasterLayer;

    // 2. Glowing vector footprint outline
    if (activeImage.bounds && activeImage.bounds.length === 4) {
      const [west, south, east, north] = activeImage.bounds;
      const corner1 = L.latLng(south, west);
      const corner2 = L.latLng(north, east);
      const bounds = L.latLngBounds(corner1, corner2);

      const footprint = L.rectangle(bounds, {
        color: '#00f0ff',
        weight: 2,
        fillColor: '#00f0ff',
        fillOpacity: 0.08,
        dashArray: '4, 6'
      }).addTo(map);

      geojsonLayerRef.current = footprint;

      // Google Earth fly-to camera animation
      map.flyToBounds(bounds, {
        padding: [80, 80],
        duration: 1.8,
        maxZoom: 15
      });
    }
  }, [activeImage, apiBaseUrl]);

  // Update Opacity dynamically
  useEffect(() => {
    if (rasterTileLayerRef.current) {
      rasterTileLayerRef.current.setOpacity(opacity);
    }
  }, [opacity]);

  return (
    <div className={`earth-viewport-container ${is3DMode ? 'earth-3d-active' : ''}`}>
      {/* Google Earth Atmosphere Horizon Glow (rendered in 3D mode) */}
      <div className={`earth-atmosphere-glow ${is3DMode ? 'visible' : ''}`} />

      {/* Map Element */}
      <div 
        ref={mapContainerRef} 
        className={`earth-leaflet-map ${is3DMode ? 'earth-map-3d' : 'earth-map-2d'}`} 
      />
    </div>
  );
});

export default MapViewer;
