// Imports barangay boundaries from a JSON file exported from Overpass Turbo.
// Run from the backend folder:
//   set FILE=scripts\cebu-barangays.json
//   set CITY=Cebu City
//   node scripts/importBarangayFile.js
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Barangay = require('../src/models/Barangay');

const CITY = process.env.CITY || 'Cebu City';
const FILE = process.env.FILE || 'scripts/cebu-barangays.json';

// Joins the outer way pieces of one relation into a single closed [lng, lat] ring.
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
  const file = path.resolve(FILE);
  if (!fs.existsSync(file)) {
    console.error(`File not found: ${file}`);
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const elements = data.elements || [];
  await mongoose.connect(process.env.MONGODB_URI);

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
      { name, city: CITY },
      { $set: { boundary: ring, latitude, longitude, isActive: true } },
      { upsert: true }
    );
    console.log(`Saved boundary: ${name} (${ring.length} points)`);
    saved++;
  }

  console.log(`Done. Saved ${saved}, skipped ${skipped}.`);
  await mongoose.disconnect();
  process.exit(0);
})().catch(async (e) => {
  console.error('Import failed:', e.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});