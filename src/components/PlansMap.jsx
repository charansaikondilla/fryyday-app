import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { HYDERABAD } from '../data/places';

const pin = (active) =>
  L.divIcon({ className: active ? 'rm-pin is-active' : 'rm-pin', html: '<span></span>', iconSize: [30, 30], iconAnchor: [15, 30] });

/**
 * A real street map (OpenStreetMap, free, no key) with one pin per plan.
 * `points`: [{ id, lat, lng, label }] · `me`: [lat, lng] of the person, when they shared it.
 */
export default function PlansMap({ points, selectedId, onSelect, me = null, height = 320 }) {
  const el = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const markersRef = useRef(new Map());
  const meRef = useRef(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (!el.current) return undefined;
    const map = L.map(el.current, { center: HYDERABAD, zoom: 12, zoomControl: false, attributionControl: true, scrollWheelZoom: true });
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    });
    let errors = 0;
    tiles.on('tileerror', () => {
      errors += 1;
      if (errors > 3) setOffline(true);
    });
    tiles.on('tileload', () => {
      errors = 0;
      setOffline(false);
    });
    tiles.addTo(map);
    L.control.zoom({ position: 'topright' }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const fix = setTimeout(() => map.invalidateSize(), 250);
    return () => {
      clearTimeout(fix);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      markersRef.current = new Map();
      meRef.current = null;
    };
  }, []);

  // Pins follow the list of plans; the view fits all of them.
  const signature = points.map((p) => `${p.id}:${p.lat}:${p.lng}`).join('|');
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    markersRef.current = new Map();
    points.forEach((p) => {
      const m = L.marker([p.lat, p.lng], { icon: pin(false), title: p.label, keyboard: false });
      m.on('click', () => onSelectRef.current?.(p.id));
      m.addTo(layer);
      markersRef.current.set(p.id, m);
    });
    if (points.length === 1) map.setView([points[0].lat, points[0].lng], 14);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [36, 36], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  // Highlight the chosen plan and bring it into view.
  useEffect(() => {
    markersRef.current.forEach((m, id) => {
      m.setIcon(pin(id === selectedId));
      m.setZIndexOffset(id === selectedId ? 1000 : 0);
    });
    const chosen = markersRef.current.get(selectedId);
    if (chosen && mapRef.current) mapRef.current.panTo(chosen.getLatLng());
  }, [selectedId, signature]);

  // "You are here" dot.
  const meKey = me ? `${me[0]}:${me[1]}` : '';
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (meRef.current) {
      meRef.current.remove();
      meRef.current = null;
    }
    if (me) {
      meRef.current = L.circleMarker(me, { radius: 8, color: '#ffffff', weight: 3, fillColor: '#2f7bff', fillOpacity: 1 }).addTo(map);
      map.setView(me, Math.max(map.getZoom(), 13));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meKey]);

  return (
    <div className="rm plans-map" style={{ height }}>
      <div ref={el} className="rm-canvas" role="region" aria-label="Map of nearby plans" />
      {offline && <div className="rm-off">Map needs an internet connection</div>}
    </div>
  );
}
