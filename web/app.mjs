import {registerCountry} from './langley.mjs';
import {point,decode,select,withinRadius,maxPower,quantities,safeUrl,sourceUrl,compare,csv,bounded,fetchBytes,stationIndex,stationChoices,radiusCounts} from './model.mjs?v=highway';
const $=id=>document.getElementById(id),e=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
let config,index,data,all=[],near=[],origin,page=0,selected=null,map,markers,pointMarker,circle,tiles,loadSerial=0,importNumber=0;
const imported=new Map(),formatter=new Intl.NumberFormat('en-CA'),n=x=>formatter.format(x),date=s=>s&&Number.isFinite(Date.parse(s))?new Date(s).toLocaleString('en-CA',{timeZone:'UTC',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})+' UTC':'Not reported';
function link(label,url){const a=e('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
function lookup(group,id){return data.lookup[group][String(id)]||'Unknown';}
function save(value,name,type='application/json'){const a=e('a');a.href=URL.createObjectURL(new Blob([value],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);}
function options(id,items,first){const chosen=$(id).value;$(id).replaceChildren(new Option(first,''));for(const [key,label] of items)$(id).append(new Option(label,key));$(id).value=[...$(id).options].some(o=>o.value===chosen)?chosen:'';}

let directory=[], picked=null, listOrigin=null;
const search=$('locate');

function locate(){
  const {count,items}=stationChoices(directory,search.value);
  const holder=$('locations');
  holder.replaceChildren();
  $('locator-status').textContent=!search.value.trim()?'':!count?'No listing found. Try a different name or use the coordinates below.':
    count===1?'One matching listing.':count>items.length?'Showing '+items.length+' of '+n(count)+' listings. Type more to narrow the search.':n(count)+' matching listings.';
  for(const record of items){
    const option=e('button');
    option.type='button';
    option.append(e('strong',record.title),e('span',[record.address,record.town,record.region,record.country,'OCM '+record.id].filter(Boolean).join(' · ')));
    option.onclick=()=>{
      $('lat').value=record.lat;
      $('lon').value=record.lon;
      selected=record.id;
      picked=record;
      search.value='';
      locate();
      refresh(true);
      $('locator-note').focus();
    };
    holder.append(option);
  }
}
search.oninput=locate;
search.onkeydown=event=>{
  if(event.key==='Escape'){search.value='';locate();}
  if(event.key==='ArrowDown' || event.key==='Enter'){
    const first=$('locations').firstElementChild;
    if(first){event.preventDefault();first.focus();}
  }
};
$('locations').onkeydown=event=>{
  const item=event.target;
  if(event.key==='Escape'){search.value='';locate();search.focus();}
  if(event.key==='ArrowUp'){event.preventDefault();(item.previousElementSibling||search).focus();}
  if(event.key==='ArrowDown'){event.preventDefault();item.nextElementSibling?.focus();}
};
function highlightPoint(){
  let place='';
  [...$('presets').children].forEach((button,i)=>{
    const p=config.presets[i];
    const active=origin.lat===p.lat && origin.lon===p.lon;
    button.setAttribute('aria-pressed',String(active));
    if(active)place=p.name;
  });
  if(picked && (origin.lat!==picked.lat || origin.lon!==picked.lon))picked=null;
  $('locator-note').textContent=picked
    ? 'Starting at '+picked.title+' · OCM '+picked.id+'. This record counts at 0 km if it matches the filters.'
    : (place?place+' selected. ':'')+'Choose a listing to centre the map on its coordinates, or use a shortcut below.';
}

function showRadii(){
  const root=$('distance-options'), km=Number($('radius').value);
  root.replaceChildren();
  for(const tally of radiusCounts(all,km)){
    const button=e('button');
    button.type='button';
    button.dataset.km=tally.km;
    button.setAttribute('aria-pressed',String(tally.km===km));
    button.setAttribute('aria-label',tally.km+' km, '+n(tally.count)+' matching listings');
    button.append(e('span',tally.km+' km'),e('strong',n(tally.count)));
    button.onclick=()=>{
      $('radius').value=tally.km;
      refresh(true);
      root.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    };
    root.append(button);
  }
}

$('return-list').onclick=event=>{
  if(listOrigin?.isConnected){
    event.preventDefault();
    listOrigin.focus();
    listOrigin.scrollIntoView({block:'center'});
  }
};

function populate(){
  directory=stationIndex(data.records);
  search.disabled=false;
  search.value='';
  picked=null;
  locate();
for(const [id,key,label] of [['connector','connectors','Any connector'],['operator','operators','Any operator'],['usage','usage','Any access'],['status-filter','status','Any status']])options(id,Object.entries(data.lookup[key]).sort((a,b)=>a[1].localeCompare(b[1])),label);options('region',[...new Set(data.records.map(r=>r.region).filter(Boolean))].sort().map(v=>[v,v]),'All regions');$('source-summary').textContent=`${n(data.records.length)} locations · ${data.coverage.join(', ')} · Export ${date(data.sourceUpdatedAt)}`;const age=Math.max(0,Math.floor((Date.now()-Date.parse(data.sourceUpdatedAt))/86400000));$('source-age').textContent=`The source export is ${n(age)} days old (retrieved ${date(data.capturedAt)}). This is recorded infrastructure, not live charger availability. Check the operator before travelling.`;$('capture-detail').textContent=`Retrieved ${date(data.capturedAt)}. Source commit ${data.sourceCommit.slice(0,8)}. ${n(data.records.length)} licensed, geolocated records in ${data.coverage.join(', ')}.`;const c=data.changes;$('change-summary').textContent=!c||c.kind==='baseline'?'First capture: baseline only. Later source editions can show changes.':c.kind==='coverage-changed'?'Coverage changed. This capture begins a new comparison baseline.':`${n(c.added)} added · ${n(c.absent)} absent · ${n(c.changed)} changed records since the preceding comparable capture.`;$('attribution').replaceChildren();for(const p of Object.values(data.lookup.providers)){const card=e('article'),url=safeUrl(p.url);card.append(e('h4',p.title),e('p',p.license));if(url)card.append(link('Provider website',url));$('attribution').append(card);}$('exclusions').textContent=data.excluded?`${n(data.sourceRecords)} source rows inspected; ${n(data.excluded.licence||0)} excluded because open-data licensing was not explicit, ${n(data.excluded.coordinates||0)} lacked valid coordinates.`:'Imported capture: review its coverage and provider metadata.';$('save').disabled=false;}
function mapInit(){if(map)return;if(!window.L)throw Error('The map library could not load. Reload the page.');map=L.map('map',{preferCanvas:true,scrollWheelZoom:false}).setView([origin.lat,origin.lon],10);markers=L.layerGroup().addTo(map);pointMarker=L.circleMarker([origin.lat,origin.lon],{radius:8,color:'#123f75',fillColor:'#2878c8',fillOpacity:1,weight:3}).addTo(map).bindTooltip('Your reference point');circle=L.circle([origin.lat,origin.lon],{radius:1000,color:'#2878c8',weight:1,dashArray:'5 5',fillOpacity:0.035}).addTo(map);const template=config.tiles?.url;if(typeof template==='string'&&template.startsWith('https://')){tiles=L.tileLayer(template,{maxZoom:18,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'});tiles.on('tileerror',()=>{$('tile-status').textContent='Street tiles unavailable; location markers still work.';});if($('tiles').checked)tiles.addTo(map);}else $('tiles').disabled=true;}
function displayRecord(record,fromList=null){
  listOrigin=fromList;
  $('return-list').textContent=fromList?'Return to this listing ↓':'View nearby list ↓';
  selected=record.id;$('record-title').textContent=record.title;$('record-address').textContent=[record.address,record.town,record.region,record.country].filter(Boolean).join(' · ');const root=$('record-detail');root.replaceChildren();const dl=e('dl');for(const [key,value] of [['Distance',record.distance.toFixed(2)+' km straight line'],['Operator',lookup('operators',record.operator)],['Recorded status',lookup('status',record.status)],['Recorded access',lookup('usage',record.usage)],['Last verified',date(record.verified)],['Status updated',date(record.updated)],['Coordinates',record.lat.toFixed(5)+', '+record.lon.toFixed(5)],['OCM ID',String(record.id)]])dl.append(e('dt',key),e('dd',value));root.append(dl,e('h4','Reported connections'));for(const c of record.connections){const p=e('p',`${lookup('connectors',c[0])} · ${c[1]===null?'Power not reported':c[1]+' kW'} · ${c[2]===null?'Quantity not reported':c[2]+' reported'}${c[3]!==null&&c[3]!==undefined?' · '+lookup('status',c[3]):''}`,'connection');root.append(p);}if(!record.connections.length)root.append(e('p','No connection details reported.'));if(record.cost)root.append(e('h4','Cost text from source'),e('p',record.cost));const provider=data.lookup.providers[record.provider];root.append(e('p',`Source: ${provider.title}`,'provider'),e('p',provider.license,'provider'),link('Inspect the Open Charge Map record',sourceUrl(record.id)));}
function drawMap(fit){mapInit();markers.clearLayers();pointMarker.setLatLng([origin.lat,origin.lon]);circle.setLatLng([origin.lat,origin.lon]).setRadius(Number($('radius').value)*1000);for(const r of near.slice(0,config.maxMapPoints)){const operational=[50,75].includes(r.status),marker=L.circleMarker([r.lat,r.lon],{radius:5,color:operational?'#246746':'#735e40',fillColor:operational?'#52a67c':'#fff',fillOpacity:.9,weight:2}).addTo(markers);marker.bindTooltip(e('span',r.title));marker.on('click',()=>displayRecord(r));}$('map-note').textContent=`${n(Math.min(near.length,config.maxMapPoints))} mapped of ${n(near.length)} nearby matches${near.length>config.maxMapPoints?' (nearest first; zoom/filter to narrow the list)':''}. Blue: reference point. Green: recorded operational/partly operational; hollow: other or unknown status.`;if(fit)map.fitBounds(circle.getBounds(),{maxZoom:14,padding:[12,12]});}
function renderList(){const start=page*config.pageSize,items=near.slice(start,start+config.pageSize);$('results').replaceChildren();for(const r of items){const card=e('article',undefined,'result'),button=e('button',r.title,'record-button');button.addEventListener('click',()=>{displayRecord(r,button);
  map.setView([r.lat,r.lon],Math.max(map.getZoom(),13));
  $('station').scrollTop=0;
  $('station').focus({preventScroll:true});
  $('station').scrollIntoView({block:'start'});
});const head=e('div',undefined,'result-head');head.append(button,e('span',r.distance.toFixed(1)+' km','distance'));card.append(head,e('p',[r.town,r.region].filter(Boolean).join(' · ')||'Location name not reported'));const power=maxPower(r),q=quantities(r);card.append(e('p',`${power===null?'Unknown power':power+' kW maximum'} · ${lookup('usage',r.usage)}`,'result-meta'),e('p',lookup('status',r.status)+' · '+(q.unknown?`${q.reported} known + unspecified quantities`:`${q.reported} reported connection quantities`),'result-meta'));$('results').append(card);}$('empty').hidden=near.length>0;$('result-count').textContent=n(near.length)+' matching locations';$('prev').disabled=page===0;$('next').disabled=start+config.pageSize>=near.length;$('page-label').textContent=near.length?`${start+1}–${Math.min(start+config.pageSize,near.length)} of ${n(near.length)}`:'No matches';}
function refresh(fit=false){if(!data)return;try{origin=point($('lat').value,$('lon').value);window.dispatchEvent(new Event('chargegaps:point'));const filters={query:$('query').value,connector:$('connector').value,power:$('power').value,operator:$('operator').value,usage:$('usage').value,status:$('status-filter').value,region:$('region').value};all=select(data.records,filters,origin);near=withinRadius(all,$('radius').value);page=0;$('near-count').textContent=n(near.length);$('global-count').textContent=n(all.length);$('nearest').textContent=all.length?all[0].distance.toFixed(1)+' km':'No match';$('status').textContent=`${n(near.length)} matching records within ${$('radius').value} km of ${origin.lat.toFixed(4)}, ${origin.lon.toFixed(4)}. Filters include private and planned locations unless selected otherwise.`;$('export').disabled=!near.length;
  highlightPoint();
  showRadii();
  drawMap(fit);renderList();if(near.length)displayRecord(near.find(r=>r.id===selected)||near[0]);else{listOrigin=null;$('return-list').textContent='View nearby list ↓';$('record-title').textContent='No matching record in this radius';$('record-address').textContent='Try another point, a wider radius or fewer filters.';$('record-detail').replaceChildren();}}catch(err){$('distance-options').replaceChildren();$('status').textContent=err.message+' Previous results are unchanged.';}}
async function unpack(bytes){return JSON.parse(new TextDecoder().decode(await bounded(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),100*1024*1024)));}
async function loadCapture(value){const serial=++loadSerial;$('status').textContent='Opening the selected capture…';try{let raw;if(imported.has(value))raw=imported.get(value);else{const entry=index.captures.find(x=>x.file===value);if(!entry||!/^captures\/[A-Za-z0-9.-]+\.json\.gz$/.test(value))throw Error('Invalid capture path.');const bytes=await fetchBytes('./data/'+value,25*1024*1024);const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');if(digest!==entry.sha256)throw Error('Capture update is incomplete. Reload in a moment.');raw=await unpack(bytes);}const parsed=decode(raw);if(serial!==loadSerial)return;data=parsed;populate();refresh(true);if(value===index.captures[0].file)queueMicrotask(()=>registerCountry(parsed));}catch(err){if(serial===loadSerial)$('status').textContent='Capture could not load: '+err.message+' Previous results are unchanged.';}}
$('filters').addEventListener('submit',ev=>{ev.preventDefault();refresh(true);});for(const id of ['query','power'])$(id).addEventListener('input',()=>refresh());for(const id of ['connector','operator','usage','status-filter','region'])$(id).addEventListener('change',()=>refresh());$('reset').addEventListener('click',()=>{for(const id of ['query','connector','operator','usage','status-filter','region'])$(id).value='';$('power').value=0;refresh(true);});$('fit').addEventListener('click',()=>{if(map)map.fitBounds(circle.getBounds(),{maxZoom:14,padding:[12,12]});});$('tiles').addEventListener('change',()=>{if(tiles&&map){if($('tiles').checked)tiles.addTo(map);else tiles.remove();}});$('prev').addEventListener('click',()=>{page--;renderList();});$('next').addEventListener('click',()=>{page++;renderList();});$('save').addEventListener('click',()=>save(JSON.stringify(data.raw),`chargegaps-${data.capturedAt.slice(0,10)}.json`));$('export').addEventListener('click',()=>save(csv(near,data.lookup),'chargegaps-nearby.csv','text/csv;charset=utf-8'));$('capture').addEventListener('change',()=>loadCapture($('capture').value));$('import').addEventListener('change',async()=>{const f=$('import').files[0];if(!f)return;try{if(f.size>25*1024*1024)throw Error('Choose a capture no larger than 25 MB.');const bytes=await f.arrayBuffer();const raw=f.name.endsWith('.gz')?await unpack(bytes):JSON.parse(new TextDecoder().decode(bytes));const next=decode(raw);if(data)raw.changes=compare(data,next);const key='import-'+(++importNumber);imported.set(key,raw);$('capture').append(new Option('Imported · '+date(raw.capturedAt),key));$('capture').value=key;await loadCapture(key);}catch(err){$('status').textContent='Import failed: '+err.message+' Previous results are unchanged.';}finally{$('import').value='';}});
try{if(!globalThis.DecompressionStream)throw Error('Use a current browser that supports compressed data.');const [a,b]=await Promise.all([fetchBytes('./config.json',256000,15000),fetchBytes('./data/index.json',1000000,15000)]);config=JSON.parse(new TextDecoder().decode(a));index=JSON.parse(new TextDecoder().decode(b));config.pageSize=Math.max(1,Math.min(100,Number(config.pageSize)||30));config.maxMapPoints=Math.max(1,Math.min(5000,Number(config.maxMapPoints)||1200));$('lat').value=config.defaultPoint.lat;$('lon').value=config.defaultPoint.lon;$('radius').value=config.defaultRadiusKm;for(const p of config.presets){const button=e('button',p.name);button.type='button';button.addEventListener('click',()=>{picked=null;search.value='';locate();$('lat').value=p.lat;$('lon').value=p.lon;refresh(true);});$('presets').append(button);}if(!Array.isArray(index.captures)||!index.captures.length)throw Error('No retained captures are available.');$('capture').replaceChildren();for(const entry of index.captures)$('capture').append(new Option(date(entry.capturedAt)+' · '+n(entry.count)+' locations',entry.file));await loadCapture(index.captures[0].file);}catch(err){$('status').textContent='Could not start: '+err.message;}
