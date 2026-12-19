import {fetchBytes, sourceUrl} from './model.mjs';
import {points, compareLocal, decodeLangley, nearby} from './langley-model.mjs';

const node = id => document.getElementById('langley-' + id);
const create = (tag, text) => {
  const n = document.createElement(tag);
  n.textContent = text;
  return n;
};
const date = value => Number.isFinite(Date.parse(value)) ? new Date(value).toISOString().slice(0,16).replace('T',' ') + ' UTC' : 'date unavailable';
const issues = {
  missing:'The API credential is missing.', rejected:'The API refused access.',
  quota:'The API request limit was reached.', upstream:'The provider could not be reached.',
  invalid:'The response failed validation.'
};
const labels = {both:'Both editions', api:'API only', country:'Export only', unchecked:'API record'};
let api, country, afdc, receipt;
const local = data => nearby(data.records, {lat:49.1395,lon:-122.6597}, 12.2);

export function registerCountry(data) {
  if (data.coverage.includes('CA')) {
    country = {records:local(data), providers:data.lookup.providers, edition:data.sourceUpdatedAt};
    render();
  }
}
export function registerAFDC(data) {
  afdc = {records:local(data), checkedAt:data.checkedAt};
  render();
}

function showCheck() {
  const warning = node('warning');
  const issue = issues[receipt?.status] ?? (receipt?.status === 'ok' ? '' : 'API check status unavailable.');
  const when = Number.isFinite(Date.parse(receipt?.checkedAt)) ? ' Checked ' + date(receipt.checkedAt) + '.' : '';
  warning.textContent = issue ? issue + when + (api ? ' Showing the last accepted sample.' : '') :
    api && receipt.lastSuccessAt !== api.checkedAt ? 'The new sample is still publishing. Check the date below.' :
    api && Date.now() - Date.parse(api.checkedAt) > 10*86400000 ? 'The weekly sample is over ten days old.' : '';
  warning.hidden = !warning.textContent;
}

function render() {
  if (!api) return;
  const origin = points[Number(node('point').value)], radius = Number(node('radius').value);
  const comparison = compareLocal(api, country, afdc, origin, radius);
  const filter = node('match');
  filter.disabled = !country;
  if (!country) filter.value = '';
  node('centre').textContent = 'Reference point ' + origin.lat.toFixed(4) + ', ' + origin.lon.toFixed(4) +
    ' · straight-line distance · all access types and recorded statuses';
  for (const key of ['api','country','afdc']) node(key).textContent = comparison[key] ?? '—';
  node('api-date').textContent = 'Retrieved ' + date(api.checkedAt);
  node('country-date').textContent = country ? 'Published ' + date(country.edition) : 'No Canadian export loaded';
  node('afdc-date').textContent = afdc ? 'Retrieved ' + date(afdc.checkedAt) : 'No capture loaded';
  const matches = comparison.pairs.filter(p => !filter.value || p.match === filter.value);
  node('status').textContent = (country ? comparison.both + ' OCM IDs in both circles. ' :
    'ID comparison needs the Canadian export. ') + (matches.length ?
    'Showing ' + matches.length + ' matching OCM IDs, nearest first.' : 'No IDs match these filters.');
  const list = node('results');
  list.replaceChildren();
  for (const pair of matches) {
    const li = document.createElement('li');
    const link = create('a', (pair.api ?? pair.country).title);
    link.href = sourceUrl(pair.id);
    link.rel = 'noreferrer';
    li.append(create('strong', labels[pair.match]), link, create('span', 'OCM ' + pair.id));
    for (const key of ['api','country']) {
      const row = pair[key];
      if (!row) continue;
      const credit = (key === 'api' ? api : country).providers[row.provider].title;
      li.append(create('span', (key === 'api' ? 'API' : 'Export') + ' · ' +
        row.distance.toFixed(2) + ' km · ' + credit));
    }
    list.append(li);
  }
  const credits = new Set();
  for (const source of [api,country]) {
    for (const r of source?.records ?? []) {
      const p = source.providers[r.provider];
      credits.add(p.title + ' — ' + p.license);
    }
  }
  node('credits').replaceChildren(...[...credits].map(s => create('li',s)));
  node('details').hidden = false;
}

const read = async path => JSON.parse(new TextDecoder().decode(await fetchBytes(path, 1000000, 15000)));
async function start() {
  points.forEach((p,i) => node('point').append(new Option(p.name, i)));
  for (const id of ['point','radius','match']) node(id).addEventListener('change', render);
  const [health, sample] = await Promise.all([
    read('./api-health.json').catch(() => null),
    read('./data/langley.json').then(decodeLangley).catch(() => null)
  ]);
  receipt = Array.isArray(health) ? health.find(x => x.key === 'OPENCHARGEMAP_API_KEY') : null;
  api = sample;
  showCheck();
  if (!api) {
    node('loading').textContent = 'The Langley sample is unavailable. You can still explore the country map and AFDC.';
    return;
  }
  node('loading').hidden = true;
  render();
}
start();
