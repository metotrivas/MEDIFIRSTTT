// Imports every barangay boundary in a city from OpenStreetMap (admin_level 10).
// Run from the backend folder:
//   set CITY=Cebu City
//   node scripts/importBarangayBoundaries.js
require('dotenv').config();
const mongoose = require('mongoose');
const Barangay = require('../src/models/Barangay');

const CITY = process.env.CITY || 'Cebu City';
const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.openstreetmap.fr/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

const query = `[out:json][timeout:90];
area["name"="${CITY}"]["boundary"="administrative"]->.c;
rel(area.c)["boundary"="administrative"]["admin_level"="10"];
out geom;`;

const fetchOverpass = async () => {
  for (const s of SERVERS) {
    try {
      const r = await fetch(s, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(query),
        signal: AbortSignal.timeout(120000),
      });
      const t = await r.text();
      if (t.trim().startsWith('{')) return JSON.parse(t).elements || [];
      console.log(s, 'returned a non-JSON reply');
    } catch (e) {
      console.log(s, 'failed:', e.message);
    }
  }
  throw new Error('No Overpass server answered. Try again in a few minutes.');
};

// Joins the outer way pieces of one relation into a single closed ring of [lng, lat] points.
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

(async () => {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is missing from .env');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI);
  console.log(`Fetching barangay boundaries for ${CITY}...`);

  const elements = await fetchOverpass();
  let saved = 0;
  let skipped = 0;

  for (const el of elements) {
    const name = el.tags?.name;
    const ring = buildRing(el.members || []);
    if (!name || ring.length < 4) {
      skipped++;
      continue;
    }
    // Center point, used only as a fallback distance.
    const latitude = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    const longitude = ring.reduce((s, p) => s + p[0], 0) / ring.length;

    await Barangay.updateOne(
      { name, city: CITY },
      { $set: { boundary: ring, latitude, longitude, isActive: true } },
      { upsert: true }
    );
    console.log(`Saved boundary: ${name} (${ring.length} points)`);
    saved++;
  }

  console.log(`Done. Saved ${saved}, skipped ${skipped} without a usable boundary.`);
  await mongoose.disconnect();
  process.exit(0);
})().catch(async (e) => {
  console.error('Import failed:', e.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});