'use strict';
const $ = id => document.getElementById(id);
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem('ws.'+key)) ?? fallback; }
  catch { return fallback; }
};
function save(key,value) {
  try { localStorage.setItem('ws.'+key, JSON.stringify(value)); } catch {}
}
const forecast = 'https://api.open-meteo.com/v1/forecast';
const home = {name:'New Delhi, India',latitude:28.61,longitude:77.21};
let current, map, marker, revision=0, searchId=0, charts=[];
let fahrenheit=read('f',false), favorites=read('favorites',[]), recent=read('recent',[]);
const convert = n => fahrenheit ? n*1.8+32 : n;
const temp = n => n==null?'—':Math.round(convert(n))+'°';
const same = (a,b) => a.latitude===b.latitude && a.longitude===b.longitude;
const note = s => $('status').textContent=s;
const coordinates = p => ({latitude:p.latitude,longitude:p.longitude});
async function request(url,params) {
  const response=await fetch(url+'?'+new URLSearchParams(params),{signal:AbortSignal.timeout(12000)});
  if(!response.ok) throw Error('Service unavailable');
  return response.json();
}
function weather(code,day=true) {
  if(code==null)return ['–','Unknown'];
  if(code===0)return day?['☀️','Clear sky']:['🌙','Clear night'];
  if(code<=2)return [day?'🌤️':'☁️','Partly cloudy'];
  if(code===3)return ['☁️','Overcast'];
  if(code<=48)return ['🌫️','Fog'];
  if(code>=95)return ['⛈️','Thunderstorms'];
  if((code>=71 && code<=77)||code>=85)return ['❄️','Snow'];
  return code<60?['🌦️','Drizzle']:['🌧️','Rain'];
}
function cityButton(id,p,label=p.name) {
  const button=document.createElement('button');
  button.textContent=label;
  button.onclick=()=>{load(p);window.scrollTo(0,0)};
  $(id).append(button);
}
function lists() {
  for(const [id,items] of Object.entries({favorites,recent})) {
    $(id).textContent=items.length?'':'No cities yet';
    items.forEach(p=>cityButton(id,p));
  }
  if(current) $('save').textContent=favorites.some(p=>same(p,current.place))?'★ Saved · Remove':'☆ Save city';
}
$('save').onclick=()=>{
  const p=current.place;
  favorites=favorites.some(x=>same(p,x))?favorites.filter(x=>!same(x,p)):[p,...favorites];
  save('favorites',favorites); lists();
};
async function search() {
  const name=$('query').value.trim(), id=++searchId;
  $('matches').replaceChildren();
  if(name.length<2)return note('Type at least two characters.');
  note('Searching…');
  try {
    const {results=[]}=await request('https://geocoding-api.open-meteo.com/v1/search',{name,count:5});
    if(id!==searchId)return;
    const places=results.map(p=>({...coordinates(p),name:[...new Set([p.name,p.admin1,p.country].filter(Boolean))].join(', ')}));
    if(places.length===1)return load(places[0]);
    note(places.length?'Select a city above.':'No matches. Try another spelling.');
    places.forEach(p=>cityButton('matches',p));
  } catch { if(id===searchId)note('City search unavailable. Check your connection and retry.'); }
}
$('search').onsubmit=e=>{e.preventDefault();search()};
function locate(){
  if(!navigator.geolocation)return note('Location unavailable. Search by city.');
  note('Locating…');
  navigator.geolocation.getCurrentPosition(({coords})=>load({name:'Current location',...coordinates(coords)},false),
    ()=>note('Location unavailable. Search by city.'),{timeout:10000});
}
$('gps').onclick=locate;
$('voice').onclick=()=>{
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Recognition)return note('Voice search unavailable in this browser.');
  const mic=new Recognition();
  mic.lang='en-IN';
  mic.onresult=e=>{$('query').value=e.results[0][0].transcript;search()};
  mic.onerror=()=>note('Voice search failed. Try typing the city.');
  mic.start();note('Listening for a city…');
};
async function load(place,remember=true) {
  const id=++revision;
  ++searchId;
  $('matches').replaceChildren();
  note('Updating '+place.name+'…');
  const coords=coordinates(place);
  const air=request('https://air-quality-api.open-meteo.com/v1/air-quality',{...coords,current:'us_aqi'}).catch(()=>null);
  let data;
  try {
    data=await request(forecast,{...coords,timezone:'auto',forecast_days:7,
      current:'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code,is_day,cloud_cover,surface_pressure,precipitation',
      hourly:'temperature_2m,relative_humidity_2m,wind_speed_10m,surface_pressure,weather_code,precipitation_probability,uv_index,visibility,dew_point_2m,is_day',
      daily:'temperature_2m_min,temperature_2m_max,weather_code,sunrise,sunset,precipitation_probability_max'});
  } catch {
    if(id===revision){
      note('Could not update '+place.name+'. '+(current?'Previous forecast still displayed. ':''));
      const retry=document.createElement('button');
      retry.textContent='Retry';retry.onclick=()=>load(place,remember);$('status').append(retry);
    }
    return;
  }
  if(id!==revision)return;
  const start=Math.max(0,data.hourly.time.findLastIndex(t=>t<=data.current.time));
  current={place,data,start,aqi:null};
  if(remember){
    recent=[place,...recent.filter(x=>!same(x,place))].slice(0,6);
    save('recent',recent);
  }
  $('dashboard').hidden=false;
  note('Updated '+data.current.time.slice(11)+' · '+data.timezone.replaceAll('_',' '));
  render(); showMap(); lists();
  const result=await air;
  if(id===revision){current.aqi=result?.current?.us_aqi??null; highlights();}
}
function clock(){
  if(current)$('time').textContent=new Date().toLocaleString('en-GB',{timeZone:current.data.timezone,weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',second:'2-digit'});
}
setInterval(clock,1000);
function render(){
  if(!current)return;
  const {place,data:{current:c,hourly:h,daily:d},start}=current;
  clock();
  $('hero').className=(c.is_day?'':'night ')+(c.weather_code===0?'clear':c.weather_code>=51?'wet':'');
  $('city').textContent=place.name;
  $('temp').textContent=temp(c.temperature_2m)+(fahrenheit?'F':'C');
  $('condition').textContent=weather(c.weather_code,c.is_day).join('  ')+' · Feels like '+temp(c.apparent_temperature);
  $('summary').textContent=c.relative_humidity_2m+'% humidity   •   '+c.wind_speed_10m+' km/h wind';
  $('hours').innerHTML=h.time.slice(start,start+24).map((t,j)=>{
    const i=start+j;
    return '<article><small>'+t.slice(11)+'</small><span>'+weather(h.weather_code[i],h.is_day[i])[0]+'</span><b>'+temp(h.temperature_2m[i])+'</b><br><small>'+h.precipitation_probability[i]+'%</small></article>';
  }).join('');
  $('week').innerHTML=d.time.map((t,i)=>{
    const day=i?new Date(t+'T12:00').toLocaleDateString('en',{weekday:'short'}):'Today';
    return '<div class="day"><b>'+day+'</b><span>'+weather(d.weather_code[i])[0]+'</span><small>'+d.precipitation_probability_max[i]+'%</small><span>'+temp(d.temperature_2m_min[i])+' / <b>'+temp(d.temperature_2m_max[i])+'</b></span></div>';
  }).join('');
  highlights(); plot();
}
function cards(id,values) {
  $(id).innerHTML=Object.entries(values).map(([label,v])=>'<article><small>'+label+'</small><b>'+v+'</b></article>').join('');
}
function highlights(){
  const {data:{current:c,hourly:h,daily:d},start:i,aqi}=current;
  const rain=h.precipitation_probability[i], uv=h.uv_index[i], storm=d.weather_code[0]>=95;
  const quality=aqi==null?'Unavailable':aqi+' · '+(aqi<=50?'Good':aqi<=100?'Moderate':aqi<=150?'Sensitive groups':aqi<=200?'Unhealthy':aqi<=300?'Very unhealthy':'Hazardous');
  cards('metrics',{
    'US AQI':quality,'UV index':uv??'—','Sunrise / sunset':d.sunrise[0]?.slice(11)+' / '+d.sunset[0]?.slice(11),
    Visibility:(h.visibility[i]/1000).toFixed(1)+' km',Pressure:c.surface_pressure+' hPa','Cloud cover':c.cloud_cover+'%',
    'Rain chance':rain+'%','Wind direction':c.wind_direction_10m+'°','Dew point':temp(h.dew_point_2m[i]),
    Precipitation:c.precipitation+' mm','Storm forecast':storm?'Yes':'No','Low / high':temp(d.temperature_2m_min[0])+' / '+temp(d.temperature_2m_max[0])
  });
  cards('insights',{'Today':d.precipitation_probability_max[0]>=50?'Pack an umbrella.':uv>=3?'Bring sun protection.':'Check the hourly outlook before leaving.',
    'Air quality':aqi==null?'No air data available.':aqi>100?'Consider reducing outdoor exertion.':'US AQI is 100 or below.',
    'Outdoor outlook':storm?'Thunderstorms forecast today.':c.wind_speed_10m>=40?'Strong winds right now.':rain>=50?'Rain likely this hour.':'No storm or strong wind flag.'});
}
function plot(){
  charts.forEach(chart=>chart.destroy()); charts=[];
  $('charts').replaceChildren();
  if(!window.Chart){$('charts').textContent='Charts unavailable. Reload to retry.';return}
  const {start:i,data:{hourly:h}}=current;
  const color=getComputedStyle(document.body).color;
  for(const [title,key,shade] of [
    ['Temperature °'+(fahrenheit?'F':'C'),'temperature_2m','#ed8538'],
    ['Humidity %','relative_humidity_2m','#5083fa'],
    ['Wind km/h','wind_speed_10m','#14ad96'],
    ['Pressure hPa','surface_pressure','#9671ef']]){
    const panel=document.createElement('article'), canvas=document.createElement('canvas');
    panel.append(title,canvas);$('charts').append(panel);
    const values=h[key].slice(i,i+24);
    charts.push(new Chart(canvas,{type:'line',data:{labels:h.time.slice(i,i+24).map(t=>t.slice(11)),datasets:[{
      label:title,data:key==='temperature_2m'?values.map(n=>+convert(n).toFixed(1)):values,
      borderColor:shade,backgroundColor:shade+'20',fill:true,pointRadius:1.5,tension:.3
    }]},options:{animation:$('motion').checked?{duration:400}:false,interaction:{intersect:false,mode:'index'},
      plugins:{legend:{display:false}},scales:{x:{ticks:{color,maxTicksLimit:6}},y:{ticks:{color}}}}}));
  }
}
function showMap(){
  if(!window.L){$('map').textContent='Map unavailable. Reload to retry.';return}
  const {latitude,longitude}=current.place, point=[latitude,longitude];
  if(!map){
    $('map').replaceChildren();
    map=L.map('map').setView(point,9);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map);
    marker=L.marker(point).addTo(map);
    map.on('click',({latlng:{lat,lng}})=>load({latitude:lat,longitude:lng,name:lat.toFixed(2)+', '+lng.toFixed(2)},false));
  }
  map.panTo(point);
  const label=document.createElement('b');
  label.textContent=current.place.name+' · '+temp(current.data.current.temperature_2m);
  marker.setLatLng(point).bindPopup(label).openPopup();
}
window.addEventListener('load',()=>{if(current){plot();showMap()}});
const cities=[['London',51.51,-.13],['Tokyo',35.68,139.69],['New York',40.71,-74],['Sydney',-33.87,151.21],['Mumbai',19.08,72.88]];
let conditions=[];
function world(){
  $('world').replaceChildren();
  cities.forEach(([name,latitude,longitude],i)=>{
    const c=conditions[i]?.current;
    cityButton('world',{name,latitude,longitude},name+(c?' '+weather(c.weather_code,c.is_day)[0]+' '+temp(c.temperature_2m):''));
  });
}
async function updateWorld(){
  try {
    conditions=await request(forecast,{latitude:cities.map(x=>x[1]).join(','),longitude:cities.map(x=>x[2]).join(','),current:'temperature_2m,weather_code,is_day'});
  } catch { conditions=[]; }
  world();
}
function preferences(){
  document.body.classList.toggle('dark',read('dark',false));
  document.body.classList.toggle('still',!$('motion').checked);
  $('unit').textContent=fahrenheit?'°F':'°C';
  world();render();if(current)showMap();
}
for(const key of ['motion','auto']){
  $(key).checked=read(key,key==='motion');
  $(key).onchange=()=>{save(key,$(key).checked);preferences()};
}
$('theme').onclick=()=>{save('dark',!document.body.classList.contains('dark'));preferences()};
$('unit').onclick=()=>{fahrenheit=!fahrenheit;save('f',fahrenheit);preferences()};
$('refresh').onclick=()=>{load(current?.place??home,false);updateWorld()};
window.addEventListener('offline',()=>note('Offline · Forecast updates paused.'));
window.addEventListener('online',$('refresh').onclick);
lists();preferences();updateWorld();
if($('auto').checked)locate();else load(recent[0]??home,false);
