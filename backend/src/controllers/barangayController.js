const Barangay = require('../models/Barangay');

const toRad = (d) => (d * Math.PI) / 180;

// Distance between two coordinates, in meters.
const distanceMeters = (lat1, lng1, lat2, lng2) => {
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};

// True when the point (lat, lng) is inside the polygon ring ([lng, lat] pairs).
const insidePolygon = (lat, lng, ring) => {
  if (!Array.isArray(ring) || ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
};

// Builds one closed [lng, lat] ring from a relation's outer way pieces.
const buildRing = (members) => {
  const segs = members
    .filter((m) => m.type === 'way' && m.role === 'outer' && m.geometry?.length)
    .map((m) => m.geometry.map((p) => [p.lon, p.lat]));
  if (!segs.length) return [];

  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  let ring = segs.shift();
  let progress = true;

  while (segs.length && progress) {
    progress = false;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const end = ring[ring.length - 1];
      const start = ring[0];
      if (same(end, s[0])) ring = ring.concat(s.slice(1));
      else if (same(end, s[s.length - 1])) ring = ring.concat(s.slice(0, -1).reverse());
      else if (same(start, s[s.length - 1])) ring = s.concat(ring.slice(1));
      else if (same(start, s[0])) ring = s.slice().reverse().concat(ring.slice(1));
      else continue;
      segs.splice(i, 1);
      progress = true;
      break;
    }
  }

  if (ring.length > 2 && !same(ring[0], ring[ring.length - 1])) ring.push(ring[0]);
  return ring;
};

// GET /api/barangays/nearest?lat=..&lng=..  (public)
// Returns every active barangay. The one containing the user comes first, then by distance.
exports.getNearest = async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ success: false, message: 'lat and lng are required.' });
  }
  try {
    const list = await Barangay.find({ isActive: { $ne: false } }).lean();

    const barangays = list
      .map((b) => {
        const hasPoint = Number.isFinite(b.latitude) && Number.isFinite(b.longitude);
        return {
          ...b,
          distanceMeters: hasPoint ? Math.round(distanceMeters(lat, lng, b.latitude, b.longitude)) : null,
          containsYou: insidePolygon(lat, lng, b.boundary),
        };
      })
      .sort((a, b) => {
        if (a.containsYou !== b.containsYou) return a.containsYou ? -1 : 1;
        return (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity);
      });

    res.json({ success: true, barangays });
  } catch (e) {
    console.error('[barangays/nearest] failed:', e);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/barangays  (admin)
exports.listAll = async (req, res) => {
  try {
    const list = await Barangay.find().sort({ name: 1 });
    res.json({ success: true, count: list.length, barangays: list });
  } catch (e) {
    console.error('[barangays/list] failed:', e);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/barangays  (admin)
exports.create = async (req, res) => {
  try {
    const { name, city, phone, email, latitude, longitude, boundary } = req.body;
    if (!name || latitude === undefined || longitude === undefined) {
      return res.status(400).json({ success: false, message: 'Name, latitude and longitude are required.' });
    }
    const b = await Barangay.create({ name, city, phone, email, latitude, longitude, boundary: boundary || [] });
    res.status(201).json({ success: true, barangay: b });
  } catch (e) {
    console.error('[barangays/create] failed:', e);
    res.status(500).json({ success: false, message: 'Server error', error: e.message });
  }
};

// PUT /api/barangays/:id  (admin)
exports.update = async (req, res) => {
  try {
    const b = await Barangay.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!b) return res.status(404).json({ success: false, message: 'Barangay not found.' });
    res.json({ success: true, barangay: b });
  } catch (e) {
    console.error('[barangays/update] failed:', e);
    res.status(500).json({ success: false, message: 'Server error', error: e.message });
  }
};

// DELETE /api/barangays/:id  (admin)
exports.remove = async (req, res) => {
  try {
    const b = await Barangay.findByIdAndDelete(req.params.id);
    if (!b) return res.status(404).json({ success: false, message: 'Barangay not found.' });
    res.json({ success: true, message: 'Barangay deleted.' });
  } catch (e) {
    console.error('[barangays/remove] failed:', e);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/barangays/import-osm  (admin)
// Body: { city: "Cebu City" }. Imports every admin-level 10 boundary in the city from OpenStreetMap.
exports.importFromOsm = async (req, res) => {
  const city = String(req.body?.city || '').trim();
  if (!city) return res.status(400).json({ success: false, message: 'City is required.' });

  const query = `[out:json][timeout:90];
area["name"="${city.replace(/"/g, '')}"]["boundary"="administrative"]->.c;
rel(area.c)["boundary"="administrative"]["admin_level"="10"];
out geom;`;

  const servers = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ];

  let elements = null;
  for (const s of servers) {
    try {
      const r = await fetch(s, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(query),
        signal: AbortSignal.timeout(120000),
      });
      const t = await r.text();
      if (t.trim().startsWith('{')) {
        elements = JSON.parse(t).elements || [];
        break;
      }
    } catch (e) {
      console.error('[osm import]', s, e.message);
    }
  }
  if (!elements) {
    return res.status(503).json({ success: false, message: 'Map server busy. Try again in a few minutes.' });
  }

  let saved = 0;
  let skipped = 0;
  for (const el of elements) {
    const name = el.tags?.name;
    const ring = buildRing(el.members || []);
    if (!name || ring.length < 4) {
      skipped++;
      continue;
    }
    const latitude = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    const longitude = ring.reduce((s, p) => s + p[0], 0) / ring.length;

    await Barangay.updateOne(
      { name, city },
      { $set: { boundary: ring, latitude, longitude, isActive: true } },
      { upsert: true }
    );
    saved++;
  }

  res.json({ success: true, saved, skipped, message: `Imported ${saved} barangays, skipped ${skipped}.` });
};