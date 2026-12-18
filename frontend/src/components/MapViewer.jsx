import { API_BASE } from '../config';
import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import L from 'leaflet';

const CARTO_KEY = import.meta.env.VITE_CARTO_API_KEY || '';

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
    name: 'Dark Canvas',
    url: CARTO_KEY
      ? `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?api_key=${CARTO_KEY}`
      : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    subdomains: CARTO_KEY ? ['a', 'b', 'c', 'd'] : [],
    maxZoom: 19,
    attribution: CARTO_KEY ? '&copy; CartoDB &copy; OpenStreetMap' : '&copy; Esri &mdash; DeLorme, NAVTEQ'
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

// Metric calculation for any geodesic polygon ring
export function calculatePolygonMetrics(coordinates) {
  if (!coordinates || coordinates.length < 3) return { areaM2: 0, areaHa: 0, perimeterM: 0 };
  const ring = [...coordinates];
  if (ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) {
    ring.pop();
  }
  if (ring.length < 3) return { areaM2: 0, areaHa: 0, perimeterM: 0 };

  const R = 6378137;
  let meanLat = 0;
  for (const pt of ring) {
    meanLat += pt[1];
  }
  meanLat = (meanLat / ring.length) * (Math.PI / 180);
  const cosLat = Math.cos(meanLat);

  const refLng = ring[0][0];
  const refLat = ring[0][1];
  const pts = ring.map(pt => [
    (pt[0] - refLng) * (Math.PI / 180) * R * cosLat,
    (pt[1] - refLat) * (Math.PI / 180) * R
  ]);

  let areaSum = 0;
  let perimeterSum = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    areaSum += pts[i][0] * pts[next][1] - pts[next][0] * pts[i][1];
    const dx = pts[next][0] - pts[i][0];
    const dy = pts[next][1] - pts[i][1];
    perimeterSum += Math.sqrt(dx * dx + dy * dy);
  }
  const areaM2 = Math.abs(areaSum) / 2;
  const areaHa = areaM2 / 10000;
  return {
    areaM2: Math.round(areaM2),
    areaHa: Number(areaHa.toFixed(2)),
    perimeterM: Math.round(perimeterSum)
  };
}

const MapViewer = forwardRef(function MapViewer({
  activeImage,
  activeBasemap = 'googleHybrid',
  opacity = 1,
  is3DMode = false,
  vectorOverlay = null,
  onTelemetryUpdate,
  apiBaseUrl = API_BASE,
  drawingMode = null,
  setDrawingMode,
  activeRoi = null,
  onRoiCreated
}, ref) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const baseTileLayerRef = useRef(null);
  const rasterTileLayerRef = useRef(null);
  const geojsonLayerRef = useRef(null);
  const vectorOverlayLayerRef = useRef(null);
  const searchMarkerRef = useRef(null);
  const roiLayerRef = useRef(null);
  const drawingLayerGroupRef = useRef(null);
  const isDrawingBoxRef = useRef(false);
  const boxStartPointRef = useRef(null);
  const tempBoxRef = useRef(null);
  const polygonPointsRef = useRef([]);
  const tempPolylineRef = useRef(null);

  // Expose imperative flyTo and camera methods via ref
  useImperativeHandle(ref, () => ({
    flyTo: (lat, lng, zoom = 14, placeInfo = null) => {
      const map = mapInstanceRef.current;
      if (!map) return;

      map.flyTo([lat, lng], zoom, {
        duration: 2.2,
        easeLinearity: 0.25
      });

      // Clear previous destination beacon if any
      if (searchMarkerRef.current) {
        map.removeLayer(searchMarkerRef.current);
        searchMarkerRef.current = null;
      }

      // If placeInfo is provided, drop glowing destination beacon with popup
      if (placeInfo) {
        const placeName = placeInfo.name || 'Searched Destination';
        const placeSub = placeInfo.subtitle || placeInfo.display_name || '';
        const placeCoords = placeInfo.formattedCoords || `${formatDMS(lat, true)}  ${formatDMS(lng, false)}`;
        const placeType = (placeInfo.type || 'Location').toUpperCase();

        const beaconIcon = L.divIcon({
          className: 'custom-beacon-div',
          html: '<div class="earth-destination-beacon"><div class="beacon-pulse"></div><div class="beacon-center"></div></div>',
          iconSize: [36, 36],
          iconAnchor: [18, 18],
          popupAnchor: [0, -22]
        });

        const popupContent = `
          <div style="font-family: 'Outfit', -apple-system, sans-serif; color: #f8fafc; min-width: 170px; padding: 4px 2px;">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px;">
              <span style="font-size: 13px; font-weight: 700; color: #00f0ff; letter-spacing: 0.02em;">
                📍 ${placeName}
              </span>
              <span style="font-size: 9px; padding: 2px 6px; border-radius: 4px; background: rgba(0, 240, 255, 0.15); color: #00f0ff; font-weight: 700; border: 1px solid rgba(0, 240, 255, 0.3);">
                ${placeType}
              </span>
            </div>
            ${placeSub ? `<div style="font-size: 11px; color: #94a3b8; margin-bottom: 6px; line-height: 1.3;">${placeSub}</div>` : ''}
            <div style="font-size: 10px; color: #38bdf8; font-family: 'JetBrains Mono', monospace; background: rgba(0, 0, 0, 0.3); padding: 3px 6px; border-radius: 4px;">
              ${placeCoords}
            </div>
          </div>
        `;

        const marker = L.marker([lat, lng], { icon: beaconIcon })
          .addTo(map)
          .bindPopup(popupContent, {
            className: 'earth-location-popup',
            closeButton: true,
            autoPan: false
          });

        searchMarkerRef.current = marker;

        setTimeout(() => {
          if (searchMarkerRef.current === marker) {
            marker.openPopup();
          }
        }, 1200);
      }
    },
    clearDestinationMarker: () => {
      if (searchMarkerRef.current && mapInstanceRef.current) {
        mapInstanceRef.current.removeLayer(searchMarkerRef.current);
        searchMarkerRef.current = null;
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
    },
    fitGeoJson: (geojson) => {
      if (mapInstanceRef.current && geojson) {
        try {
          const lGeo = L.geoJSON(geojson);
          const b = lGeo.getBounds();
          if (b.isValid()) {
            mapInstanceRef.current.flyToBounds(b, {
              padding: [80, 80],
              duration: 1.8
            });
          }
        } catch (e) {
          console.warn('fitGeoJson error:', e);
        }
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
      if (searchMarkerRef.current && map) {
        try { map.removeLayer(searchMarkerRef.current); } catch (e) {}
        searchMarkerRef.current = null;
      }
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

  // Render Vector Overlays (YOLOv8-OBB Detections & Segmentation Polygons)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (vectorOverlayLayerRef.current) {
      map.removeLayer(vectorOverlayLayerRef.current);
      vectorOverlayLayerRef.current = null;
    }

    if (!vectorOverlay || !vectorOverlay.features || vectorOverlay.features.length === 0) return;

    const layer = L.geoJSON(vectorOverlay, {
      style: (feature) => {
        const props = feature.properties || {};
        // Phase 4: GIS Measurement Bounding Frame
        if (props.type === 'Geodesic Extent') {
          return {
            color: '#10b981',
            weight: 2.5,
            fillColor: '#10b981',
            fillOpacity: 0.12,
            dashArray: '4, 4'
          };
        }
        // Phase 4: Scene Footprint (VQA / Caption)
        if (props.type === 'Scene Footprint') {
          return {
            color: '#a855f7',
            weight: 2.5,
            fillColor: '#a855f7',
            fillOpacity: 0.12,
            dashArray: '3, 5'
          };
        }
        // Phase 3: Change detection polygon styling
        if (props.feature_type === 'change_detected') {
          return {
            color: '#ef4444',
            weight: 2.5,
            fillColor: '#ef4444',
            fillOpacity: 0.4,
            dashArray: '3, 4'
          };
        }
        // Detection box styling
        if (props.class_name && props.confidence !== undefined) {
          return {
            color: '#f59e0b',
            weight: 2.5,
            fillColor: '#f59e0b',
            fillOpacity: 0.2,
            dashArray: '2, 4'
          };
        }
        // Segmentation mask styling
        const color = props.color || '#00f0ff';
        return {
          color: color,
          weight: 2,
          fillColor: color,
          fillOpacity: 0.35
        };
      },
      onEachFeature: (feature, featureLayer) => {
        const props = feature.properties || {};
        if (props.type === 'Geodesic Extent') {
          featureLayer.bindTooltip(
            `<strong>GEODESIC EXTENT</strong><br/>Area: ${props.area_ha} ha (${props.area_sq_km} km²)<br/>Width: ${props.width_km} km × Height: ${props.height_km} km<br/>Resolution: ${props.gsd_m} m/px`,
            { permanent: false, direction: 'top', className: 'hud-tooltip' }
          );
        } else if (props.type === 'Scene Footprint') {
          featureLayer.bindTooltip(
            `<strong>SCENE FOOTPRINT</strong><br/>Dominant: ${props.category || 'N/A'} (${Math.round((props.confidence || 0) * 100)}%)<br/>Area: ${props.area_sq_km} km²`,
            { permanent: false, direction: 'top', className: 'hud-tooltip' }
          );
        } else if (props.feature_type === 'change_detected') {
          featureLayer.bindTooltip(
            `<strong>CHANGE DETECTED</strong><br/>Area: ${props.area_hectares || 0} ha (${props.area_sq_m || 0} m²)<br/>Confidence: ${(props.confidence * 100).toFixed(1)}%`,
            { permanent: false, direction: 'top', className: 'hud-tooltip' }
          );
        } else if (props.class_name && props.confidence !== undefined) {
          const sizeInfo = props.length_m ? `<br/>Size: ${props.length_m}m × ${props.width_m}m` : '';
          featureLayer.bindTooltip(
            `<strong>${props.class_name.toUpperCase()}</strong> (${(props.confidence * 100).toFixed(1)}%)${sizeInfo}`,
            { permanent: false, direction: 'top', className: 'hud-tooltip' }
          );
        } else if (props.class_name) {
          featureLayer.bindTooltip(
            `<strong>${props.class_name.toUpperCase()}</strong>: ${props.area_hectares || 0} ha`,
            { permanent: false, direction: 'top', className: 'hud-tooltip' }
          );
        }
      }
    }).addTo(map);

    vectorOverlayLayerRef.current = layer;
    layer.bringToFront();
  }, [vectorOverlay]);

  // Handle Interactive ROI Drawing Mode (Box & Polygon)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const container = map.getContainer();

    if (!drawingMode) {
      container.style.cursor = '';
      if (tempBoxRef.current) {
        try { map.removeLayer(tempBoxRef.current); } catch (e) {}
        tempBoxRef.current = null;
      }
      if (tempPolylineRef.current) {
        try { map.removeLayer(tempPolylineRef.current); } catch (e) {}
        tempPolylineRef.current = null;
      }
      if (drawingLayerGroupRef.current) {
        try { map.removeLayer(drawingLayerGroupRef.current); } catch (e) {}
        drawingLayerGroupRef.current = null;
      }
      isDrawingBoxRef.current = false;
      boxStartPointRef.current = null;
      polygonPointsRef.current = [];
      map.dragging.enable();
      map.doubleClickZoom.enable();
      return;
    }

    container.style.cursor = 'crosshair';
    map.doubleClickZoom.disable();

    // -------------------------------------------------------------
    // BOX ROI: Click-and-drag OR click-to-corner bounding box
    // -------------------------------------------------------------
    if (drawingMode === 'box') {
      map.dragging.disable();
      let isMouseDown = false;
      let startPoint = null;

      const finishBox = (p1, p2) => {
        if (!p1 || !p2) return;
        const minLat = Math.min(p1.lat, p2.lat);
        const maxLat = Math.max(p1.lat, p2.lat);
        const minLng = Math.min(p1.lng, p2.lng);
        const maxLng = Math.max(p1.lng, p2.lng);

        if (Math.abs(maxLat - minLat) > 0.0001 && Math.abs(maxLng - minLng) > 0.0001) {
          const geojson = {
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [[
                [minLng, minLat],
                [maxLng, minLat],
                [maxLng, maxLat],
                [minLng, maxLat],
                [minLng, minLat]
              ]]
            },
            properties: {
              type: 'ROI',
              shape: 'box'
            }
          };
          onRoiCreated?.(geojson);
          setDrawingMode?.(null);
        }

        if (tempBoxRef.current) {
          try { map.removeLayer(tempBoxRef.current); } catch (e) {}
          tempBoxRef.current = null;
        }
        isMouseDown = false;
        startPoint = null;
      };

      const handleClick = (e) => {
        if (!startPoint) {
          startPoint = e.latlng;
          if (tempBoxRef.current) {
            try { map.removeLayer(tempBoxRef.current); } catch (err) {}
          }
          tempBoxRef.current = L.rectangle([e.latlng, e.latlng], {
            interactive: false,
            color: '#00f0ff',
            weight: 2,
            dashArray: '5, 5',
            fillColor: '#00f0ff',
            fillOpacity: 0.22
          }).addTo(map);
        } else {
          finishBox(startPoint, e.latlng);
        }
      };

      const handleMouseDown = (e) => {
        if (e.originalEvent) e.originalEvent.preventDefault();
        isMouseDown = true;
        startPoint = e.latlng;
        if (tempBoxRef.current) {
          try { map.removeLayer(tempBoxRef.current); } catch (err) {}
        }
        tempBoxRef.current = L.rectangle([e.latlng, e.latlng], {
          interactive: false,
          color: '#00f0ff',
          weight: 2,
          dashArray: '5, 5',
          fillColor: '#00f0ff',
          fillOpacity: 0.22
        }).addTo(map);
      };

      const handleMouseMove = (e) => {
        if (!tempBoxRef.current || !startPoint) return;
        tempBoxRef.current.setBounds(L.latLngBounds(startPoint, e.latlng));
      };

      const handleMouseUp = (e) => {
        if (!isMouseDown || !startPoint) return;
        const currentLatLng = e.latlng || (tempBoxRef.current ? tempBoxRef.current.getBounds().getNorthEast() : null);
        if (currentLatLng && map.latLngToContainerPoint(startPoint).distanceTo(map.latLngToContainerPoint(currentLatLng)) > 15) {
          finishBox(startPoint, currentLatLng);
        }
        isMouseDown = false;
      };

      const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
          if (tempBoxRef.current) {
            try { map.removeLayer(tempBoxRef.current); } catch (err) {}
            tempBoxRef.current = null;
          }
          startPoint = null;
          isMouseDown = false;
          setDrawingMode?.(null);
        }
      };

      map.on('click', handleClick);
      map.on('mousedown', handleMouseDown);
      map.on('mousemove', handleMouseMove);
      map.on('mouseup', handleMouseUp);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('keydown', handleKeyDown);

      return () => {
        map.off('click', handleClick);
        map.off('mousedown', handleMouseDown);
        map.off('mousemove', handleMouseMove);
        map.off('mouseup', handleMouseUp);
        window.removeEventListener('mouseup', handleMouseUp);
        window.removeEventListener('keydown', handleKeyDown);
        map.dragging.enable();
        map.doubleClickZoom.enable();
        if (tempBoxRef.current) {
          try { map.removeLayer(tempBoxRef.current); } catch (err) {}
          tempBoxRef.current = null;
        }
      };
    }

    // -------------------------------------------------------------
    // POLYGON ROI: Click vertices, click start point or Enter to close
    // -------------------------------------------------------------
    if (drawingMode === 'polygon') {
      polygonPointsRef.current = [];
      const markersGroup = L.layerGroup().addTo(map);
      drawingLayerGroupRef.current = markersGroup;

      const polyline = L.polyline([], {
        interactive: false,
        color: '#00f0ff',
        weight: 2,
        dashArray: '5, 5'
      }).addTo(map);
      tempPolylineRef.current = polyline;

      const finishPolygon = () => {
        const pts = polygonPointsRef.current;
        if (pts.length >= 3) {
          const coords = pts.map(p => [p.lng, p.lat]);
          coords.push([pts[0].lng, pts[0].lat]);
          const geojson = {
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [coords]
            },
            properties: {
              type: 'ROI',
              shape: 'polygon'
            }
          };
          onRoiCreated?.(geojson);
          setDrawingMode?.(null);
        }
        try { map.removeLayer(polyline); } catch (err) {}
        try { map.removeLayer(markersGroup); } catch (err) {}
        tempPolylineRef.current = null;
        drawingLayerGroupRef.current = null;
        polygonPointsRef.current = [];
      };

      const handleClick = (e) => {
        const pt = e.latlng;
        // Check if clicking close to the first point when points >= 3
        if (polygonPointsRef.current.length >= 3) {
          const firstPt = polygonPointsRef.current[0];
          const distPx = map.latLngToContainerPoint(pt).distanceTo(map.latLngToContainerPoint(firstPt));
          if (distPx < 25) {
            finishPolygon();
            return;
          }
        }

        polygonPointsRef.current.push(pt);

        // Marker for vertex
        const isFirst = polygonPointsRef.current.length === 1;
        const marker = L.circleMarker(pt, {
          interactive: isFirst,
          radius: isFirst ? 7 : 5,
          color: isFirst ? '#a855f7' : '#00f0ff',
          fillColor: '#ffffff',
          fillOpacity: 0.95,
          weight: 2
        }).addTo(markersGroup);

        if (isFirst) {
          marker.on('click', () => {
            if (polygonPointsRef.current.length >= 3) {
              finishPolygon();
            }
          });
        }

        polyline.setLatLngs(polygonPointsRef.current);
      };

      const handleMouseMove = (e) => {
        if (polygonPointsRef.current.length > 0) {
          polyline.setLatLngs([...polygonPointsRef.current, e.latlng]);
        }
      };

      const handleDblClick = (e) => {
        L.DomEvent.stopPropagation(e);
        L.DomEvent.preventDefault(e);
        finishPolygon();
      };

      const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
          finishPolygon();
        } else if (e.key === 'Escape') {
          try { map.removeLayer(polyline); } catch (err) {}
          try { map.removeLayer(markersGroup); } catch (err) {}
          tempPolylineRef.current = null;
          drawingLayerGroupRef.current = null;
          polygonPointsRef.current = [];
          setDrawingMode?.(null);
        }
      };

      map.on('click', handleClick);
      map.on('mousemove', handleMouseMove);
      map.on('dblclick', handleDblClick);
      window.addEventListener('keydown', handleKeyDown);

      return () => {
        map.off('click', handleClick);
        map.off('mousemove', handleMouseMove);
        map.off('dblclick', handleDblClick);
        window.removeEventListener('keydown', handleKeyDown);
        map.doubleClickZoom.enable();
        if (tempPolylineRef.current) {
          try { map.removeLayer(tempPolylineRef.current); } catch (err) {}
          tempPolylineRef.current = null;
        }
        if (drawingLayerGroupRef.current) {
          try { map.removeLayer(drawingLayerGroupRef.current); } catch (err) {}
          drawingLayerGroupRef.current = null;
        }
        polygonPointsRef.current = [];
      };
    }
  }, [drawingMode, onRoiCreated, setDrawingMode]);

  // Render Active ROI Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (roiLayerRef.current) {
      try { map.removeLayer(roiLayerRef.current); } catch (e) {}
      roiLayerRef.current = null;
    }

    if (!activeRoi) return;

    const ring = activeRoi.geometry?.coordinates?.[0];
    const metrics = calculatePolygonMetrics(ring);

    const layer = L.geoJSON(activeRoi, {
      style: {
        color: '#00f0ff',
        weight: 2.5,
        fillColor: '#00f0ff',
        fillOpacity: 0.2,
        dashArray: '6, 6'
      }
    }).addTo(map);

    layer.bindTooltip(
      `<div style="font-family: 'Outfit', -apple-system, sans-serif; min-width: 140px; padding: 2px;">
        <div style="display: flex; align-items: center; gap: 4px; margin-bottom: 3px;">
          <span style="color: #00f0ff; font-weight: 800; font-size: 11px; letter-spacing: 0.04em;">📍 ACTIVE REGION (ROI)</span>
        </div>
        <div style="font-size: 11px; color: #f8fafc; font-weight: 600;">
          Area: <strong style="color: #38bdf8;">${metrics.areaHa} ha</strong> (${metrics.areaM2.toLocaleString()} m²)
        </div>
        <div style="font-size: 10px; color: #94a3b8; margin-top: 1px;">
          Perimeter: ${metrics.perimeterM.toLocaleString()} m
        </div>
        <div style="font-size: 9px; color: #38bdf8; margin-top: 3px; font-weight: 600;">
          AI Queries & Detections Bounded to this ROI
        </div>
      </div>`,
      { permanent: false, direction: 'top', className: 'hud-tooltip' }
    );

    roiLayerRef.current = layer;
    layer.bringToFront();
  }, [activeRoi]);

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
