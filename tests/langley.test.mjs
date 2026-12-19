import test from 'node:test';
import assert from 'node:assert/strict';
import {points, decodeLangley, compareLocal} from '../web/langley-model.mjs';

const station = (id, position=0) => ({id, title:'Test', provider:1, ...points[position]});
const api = {
  schema:'coolcode.chargegaps.langley.v1', centre:{lat:49.1395, lon:-122.6597}, radiusKm:12,
  checkedAt:'2026-12-16T12:00:00Z', sourceRecords:4, recordCount:3, excludedLicence:1,
  providers:{1:{title:'Example',license:'CC BY'}}, records:[station(1),station(2),station(3,2)]
};
test('validate attribution, containment, IDs and counts', () => {
  assert.equal(decodeLangley(api),api);
  for (const diff of [{providers:{}}, {centre:points[2]}, {sourceRecords:5}, {checkedAt:'?'},
    {records:[station(1),station(1),station(2)]}]) {
    assert.throws(() => decodeLangley({...api,...diff}));
  }
});
test('compare OCM IDs inside each circle and keep AFDC separate', () => {
  const country = {records:[station(1),station(2,2),station(4)]};
  const afdc = {records:[station(2)]};
  const city = compareLocal(api,country,afdc,points[0],1);
  assert.deepEqual([city.api,city.country,city.both,city.afdc], [2,2,1,1]);
  assert.deepEqual(city.pairs.map(p=>p.match), ['both','api','country']);
  const grove = compareLocal(api,country,afdc,points[2],1);
  assert.deepEqual([grove.api,grove.country,grove.both,grove.afdc], [1,1,0,0]);
  const only = compareLocal(api,null,null,points[0],1);
  assert.deepEqual([only.api,only.country,only.both,only.afdc], [2,null,null,null]);
  assert.equal(only.pairs[0].match, 'unchecked');
});
