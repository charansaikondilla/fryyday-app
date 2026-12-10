/** Real-world coordinates (Hyderabad) for areas and known venues. Used by the real map and "near me". */

export const AREA_COORDS = {
  'Jubilee Hills': [17.4326, 78.4071],
  'Banjara Hills': [17.4156, 78.4347],
  Gachibowli: [17.4401, 78.3489],
  Madhapur: [17.4483, 78.3915],
  'Hitech City': [17.4435, 78.3772],
  Kondapur: [17.4698, 78.3575],
  Begumpet: [17.4440, 78.4676],
  Kukatpally: [17.4948, 78.3996],
  Secunderabad: [17.4399, 78.4983],
  Manikonda: [17.4018, 78.3871],
  Panjagutta: [17.4256, 78.4505],
  'Tank Bund': [17.4239, 78.4738],
};
export const HYDERABAD = [17.385, 78.4867];

const VENUE_COORDS = {
  'Jubilee Hills Café': [17.4326, 78.4071],
  'Third Wave Coffee': [17.431, 78.41],
  'The Daily Bean': [17.435, 78.405],
  'Roastery Coffee House': [17.4156, 78.4347],
  'KBR Park': [17.4239, 78.4254],
  'Jubilee Hills Nature Park': [17.428, 78.4],
  'Tank Bund Promenade': [17.4239, 78.4738],
  'Hyderabad Paddle Club': [17.438, 78.412],
  'Gachibowli Sports Arena': [17.4401, 78.3489],
  'Galleria Cinemas': [17.4256, 78.4505],
  'Inorbit Cinemas': [17.435, 78.3871],
  'Spice Route Kitchen': [17.41, 78.44],
  'Sunday Table Bistro': [17.4295, 78.4115],
};

/**
 * Where to put the pin. Known venues use their coordinates; a place the host typed is pinned
 * near the centre of its area (`exact: false`) so the map never claims more than it knows.
 */
export function placeCoords(venue, area) {
  const known = VENUE_COORDS[venue];
  if (known) return { lat: known[0], lng: known[1], exact: true };
  const [lat, lng] = AREA_COORDS[area] || HYDERABAD;
  let h = 2166136261;
  for (const ch of String(venue || '')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return { lat: lat + ((h % 41) - 20) / 4000, lng: lng + (((h >>> 8) % 41) - 20) / 4000, exact: false };
}

const rad = (d) => (d * Math.PI) / 180;
export function distanceKm(a, b) {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(x));
}

/** Nearest listed area to a GPS position, or null when the person is not near Hyderabad (> 60 km). */
export function nearestArea(lat, lng) {
  let best = null;
  Object.entries(AREA_COORDS).forEach(([name, c]) => {
    if (name === 'Panjagutta' || name === 'Tank Bund') return; // venue-only areas, not selectable
    const d = distanceKm([lat, lng], c);
    if (!best || d < best.km) best = { name, km: d };
  });
  return best && best.km <= 60 ? best : null;
}
