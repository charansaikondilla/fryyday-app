import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const PIN = L.divIcon({
  className: 'rm-pin',
  html: '<span></span>',
  iconSize: [30, 30],
  iconAnchor: [15, 30],
});

/**
 * A real, zoomable street map (OpenStreetMap tiles — free, no key) with one pin.
 * `exact=false` draws an area circle instead of a precise pin position claim.
 */
export default function RealMap({ lat, lng, exact = true, label, height = 190 }) {
  const el = useRef(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (!el.current) return undefined;
    const map = L.map(el.current, {
      center: [lat, lng],
      zoom: exact ? 15 : 14,
      zoomControl: false,
      attributionControl: true,
      dragging: !L.Browser.mobile, // one finger scrolls the page on phones; use the Directions button / pinch
      scrollWheelZoom: false,
      tap: false,
    });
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
    if (exact) L.marker([lat, lng], { icon: PIN, title: label, keyboard: false }).addTo(map);
    else L.circle([lat, lng], { radius: 450, color: '#d6ea00', weight: 2, fillColor: '#eaff00', fillOpacity: 0.25 }).addTo(map);
    const fix = setTimeout(() => map.invalidateSize(), 250);
    return () => {
      clearTimeout(fix);
      map.remove();
    };
  }, [lat, lng, exact, label]);

  return (
    <div className="rm" style={{ height }}>
      <div ref={el} className="rm-canvas" role="region" aria-label={label ? `Map: ${label}` : 'Map'} />
      {offline && <div className="rm-off">Map needs an internet connection</div>}
    </div>
  );
}
