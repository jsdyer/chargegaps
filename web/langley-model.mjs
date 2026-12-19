import {distance} from './model.mjs';

export const points = [
  {name:'Langley City', lat:49.1044, lon:-122.6606},
  {name:'Willoughby', lat:49.1450, lon:-122.6495},
  {name:'Walnut Grove', lat:49.1750, lon:-122.6400}
];

const usable = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon) &&
  Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
const label = s => typeof s === 'string' && s.trim();

export function decodeLangley(data) {
  if (data?.schema !== 'coolcode.chargegaps.langley.v1' || !usable(data.centre) ||
      data.radiusKm !== 12 || points.some(p => distance(p,data.centre)+5 > data.radiusKm) ||
      !Number.isFinite(Date.parse(data.checkedAt)) || !Array.isArray(data.records) ||
      !data.records.length || data.records.length !== data.recordCount ||
      data.sourceRecords !== data.recordCount + data.excludedLicence || data.sourceRecords >= 1000)
    throw Error('Unusable Langley sample');
  const seen = new Set();
  for (const r of data.records) {
    const provider = data.providers?.[r.provider];
    if (!Number.isSafeInteger(r.id) || r.id <= 0 || seen.has(r.id) ||
        !label(r.title) || !usable(r) || distance(r,data.centre) > data.radiusKm + 0.2 ||
        !label(provider?.title) || !label(provider?.license))
      throw Error('Unusable Langley location');
    seen.add(r.id);
  }
  return data;
}

// Filter each edition at its own coordinates before comparing IDs. A correction
// across a circle boundary can produce a difference without an ID being deleted.
export function nearby(rows, origin, radius) {
  return rows.filter(r => distance(origin, r) <= radius);
}

export function compareLocal(api, country, afdc, origin, radius) {
  const a = nearby(api.records, origin, radius);
  const b = country ? nearby(country.records, origin, radius) : null;
  const ids = new Map();
  for (const [source, records] of [['api', a], ['country', b ?? []]]) {
    for (const row of records) {
      const pair = ids.get(row.id) ?? {id:row.id};
      pair[source] = {...row, distance:distance(origin, row)};
      ids.set(row.id, pair);
    }
  }
  const pairs = [...ids.values()];
  for (const pair of pairs) {
    pair.match = !b ? 'unchecked' : pair.api && pair.country ? 'both' : pair.api ? 'api' : 'country';
    pair.distance = Math.min(pair.api?.distance ?? Infinity, pair.country?.distance ?? Infinity);
  }
  pairs.sort((x,y) => x.distance - y.distance || x.id - y.id);
  return {api:a.length, country:b?.length ?? null,
    afdc:afdc ? nearby(afdc.records,origin,radius).length : null,
    both:b ? pairs.filter(pair => pair.match === 'both').length : null, pairs};
}
