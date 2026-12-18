const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const html = read('index.html');
const source = read('script.js');
const tick = () => new Promise(resolve => setImmediate(resolve));
const place = {name:'Kanpur', latitude:26.45, longitude:80.33};

// Exercise the real dashboard script without contacting providers or prompting for permissions.
async function boot() {
  const elements = {}, storage = {}, events = {}, calls = [];
  const state = {aqi:66, results:[], calls, storage, events, elements};
  const element = () => ({
    children:[], classList:{toggle(){},add(){}}, value:'',
    setAttribute(key,value){this[key]=value},
    append(child){this.children.push(child)},
    replaceChildren(){this.children=[]},
    showModal(){this.open=true}, close(){this.open=false}, click(){this.onclick()}
  });
  const document = {body:element(), createElement:element, getElementById(id){
    assert.ok(html.includes('id="'+id+'"'), 'Missing element '+id);
    return elements[id] ??= element();
  }};
  class Observer {
    constructor(callback){ this.callback=callback }
    disconnect(){}
    observe(target){
      if(target===elements.hours || target===elements.week) this.callback([{isIntersecting:true}]);
    }
  }
  const times = Array.from({length:168},(_,i)=>new Date(Date.UTC(2026,11,18,i)).toISOString().slice(0,16));
  async function fetch(url) {
    const {hostname, searchParams:p}=new URL(url);
    calls.push(url);
    const ok = body => ({ok:true,json:async()=>body});
    if(hostname.startsWith('geocoding')) return ok({results:state.results});
    if(hostname.startsWith('air-quality')) return ok({current:{us_aqi:state.aqi}});
    if(hostname.includes('bigdatacloud')) return ok({city:'Kanpur',countryName:'India'});
    if(state.fail) return {ok:false};
    if(state.malformed) return ok({});
    if(state.block) await state.block;
    const data={timezone:'Asia/Kolkata', current:{time:times[15],temperature_2m:20,
      apparent_temperature:19,weather_code:0,is_day:1,wind_direction_10m:90,wind_speed_10m:10,relative_humidity_2m:55},
      hourly:{time:times}, daily:{time:times.filter((_,i)=>i%24===0).map(t=>t.slice(0,10))}};
    for(const key of ['daily','hourly']){
      for(const field of p.get(key).split(',')){
        data[key][field]=data[key].time.map((_,i)=>field.startsWith('sun')?times[i]:10);
      }
    }
    data.hourly.visibility.fill(state.missing ? null : 10000);
    data.hourly.precipitation_probability.fill(state.missing ? null : 30);
    data.hourly.uv_index.fill(2);
    return ok(data);
  }
  const context = vm.createContext({document,fetch,URLSearchParams,AbortSignal,IntersectionObserver:Observer,
    navigator:{onLine:true},window:{IntersectionObserver:Observer,addEventListener(k,f){events[k]=f}},
    localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},
    setInterval(){},setTimeout(){},clearTimeout(){}});
  vm.runInContext(source,context);
  await tick();
  document.getElementById('query');
  return {...context, read:vm.runInContext('read',context), state, el:elements};
}

test('01 | Current reading and location',async()=>{
  const {el}=await boot();
  assert.equal(el.temp.textContent,'20°C');
  assert.match(el.city.textContent,/New Delhi/);
});
test('02 | Hourly forecast starts at current local hour and spans midnight',async()=>{
  const {el}=await boot();
  assert.equal(el.hours.innerHTML.match(/<article>/g).length,24);
  assert.match(el.hours.innerHTML,/^<article><small>15:00.*00:00.*14:00/);
});
test('03 | Seven daily rows',async()=>{
  const {el}=await boot();
  assert.equal(el.week.innerHTML.match(/class="day"/g).length,7);
});
test('04 | Unit round trip and saved preference',async()=>{
  const {el,state}=await boot();
  el.fahrenheit.click();assert.equal(el.temp.textContent,'68°F');
  assert.equal(state.storage['ws.f'],'true');
  el.celsius.click();assert.equal(el.temp.textContent,'20°C');
});
test('05 | Day, night, fog, snow and thunderstorm codes',async()=>{
  const {weather}=await boot();
  assert.equal(weather(0,false)[1],'Clear night');
  assert.deepEqual([0,45,71,95].map(c=>weather(c)[1]),['Clear sky','Fog','Snow','Thunderstorms']);
});
test('06 | Toggle favorite without duplicate entries',async()=>{
  const {el,state}=await boot();
  el.save.click();assert.equal(JSON.parse(state.storage['ws.favorites']).length,1);
  el.save.click();assert.equal(state.storage['ws.favorites'],'[]');
});
test('07 | Reject whitespace and single letters before requesting data',async()=>{
  const {el,state,search}=await boot();
  const count=state.calls.length;
  for(const q of ['  ','a']){el.query.value=q;await search();assert.match(el.status.textContent,/at least two/)}
  assert.equal(state.calls.length,count);
});
test('08 | Unknown city preserves the previous forecast',async()=>{
  const {el,search}=await boot();
  el.query.value='zzzzqqqq';await search();
  assert.match(el.status.textContent,/No matches/);assert.equal(el.temp.textContent,'20°C');
});
test('09 | Ambiguous results offer distinct choices',async()=>{
  const {el,state,search}=await boot();
  state.results=[place,{...place,country:'Pakistan'}];el.query.value='Kanpur';await search();
  assert.equal(el.matches.children.length,2);assert.match(el.matches.children[1].textContent,/Pakistan/);
});
test('10 | Unique match loads automatically',async()=>{
  const {el,state,search}=await boot();
  state.results=[place];el.query.value='Kanpur';await search();
  assert.equal(el.city.textContent,'Kanpur');
});
test('11 | History is deduplicated, bounded and clearable',async()=>{
  const {el,state,load}=await boot();
  for(let i=0;i<8;i++)await load({...place,longitude:i});
  await load({...place,longitude:7});
  const history=JSON.parse(state.storage['ws.recent']);
  assert.equal(history.length,6);assert.equal(history[1].longitude,6);
  el.clear.click();assert.equal(state.storage['ws.recent'],'[]');
});
test('12 | AQI category boundaries and missing readings',async()=>{
  const {el,state,load}=await boot();
  for(const [value,category] of [[50,'Good'],[51,'Moderate'],[100,'Moderate'],[101,'Sensitive groups'],[151,'Unhealthy'],[201,'Very unhealthy'],[301,'Hazardous'],[null,'Unavailable']]){
    state.aqi=value;await load(place);assert.ok(el.metrics.innerHTML.includes(category));
  }
});
test('13 | Failed refresh retains readings and retry recovers',async()=>{
  const {el,state,load}=await boot();
  state.fail=true;await load(place);
  assert.ok(el.failure.open);assert.match(el.status.textContent,/Previous forecast/);
  state.fail=false;el.retry.click();await tick();
  assert.equal(el.failure.open,false);assert.equal(el.city.textContent,'Kanpur');
});
test('14 | Incomplete HTTP 200 response enters recovery flow',async()=>{
  const {el,state,load}=await boot();
  state.malformed=true;await load(place);
  assert.ok(el.failure.open);assert.equal(el.temp.textContent,'20°C');
});
test('15 | Late request cannot overwrite the newer city',async()=>{
  const {el,state,load}=await boot();
  let release;state.block=new Promise(resolve=>{release=resolve});
  const slow=load({...place,name:'Old city'});state.block=null;
  await load(place);release();await slow;assert.equal(el.city.textContent,'Kanpur');
});
test('16 | Denied location clears loading status',async()=>{
  const {el,navigator}=await boot();
  navigator.geolocation={getCurrentPosition:(_,deny)=>deny()};el.gps.click();
  assert.match(el.status.textContent,/Location unavailable/);
});
test('17 | Simulated coordinates resolve to a city',async()=>{
  const {el,navigator}=await boot();
  navigator.geolocation={getCurrentPosition:accept=>accept({coords:place})};el.gps.click();await tick();
  assert.equal(el.city.textContent,'Kanpur, India');
});
test('18 | Speech recognition unsupported',async()=>{
  const {el}=await boot();el.voice.click();assert.match(el.status.textContent,/unavailable/);
});
test('19 | Simulated speech transcript drives city search',async()=>{
  const {el,window,state}=await boot();state.results=[place];
  window.SpeechRecognition=class {start(){this.onresult({results:[[{transcript:'Kanpur'}]]})}};
  el.voice.click();await tick();assert.equal(el.city.textContent,'Kanpur');
});
test('20 | Missing visibility and rain never become false measurements',async()=>{
  const {el,state,load}=await boot();state.missing=true;await load(place);
  assert.doesNotMatch(el.metrics.innerHTML,/null%|>0\.0 km/);
  assert.doesNotMatch(el.hours.innerHTML,/null%/);
});
test('21 | Invalid saved JSON falls back safely',async()=>{
  const {state,read}=await boot();state.storage['ws.bad']='{';
  assert.equal(read('bad','safe'),'safe');
});
test('22 | Map link uses latitude followed by longitude',async()=>{
  const {el,load}=await boot();await load(place);
  assert.equal(new URL(el.external.href).searchParams.get('query'),'26.45,80.33');
});

