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
  save('favorites',favorites); lists();toast(favorites.some(x=>same(x,p))?'City saved':'City removed');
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
async function locationName(place){
  try{
    const info=await request('https://api.bigdatacloud.net/data/reverse-geocode-client',{...coordinates(place),localityLanguage:'en'});
    const name=[info.city||info.locality,info.countryName].filter(Boolean).join(', ');
    if(name&&current?.place===place){
      place.name=name;$('city').textContent=name;showMap();
    }
  }catch{}
}
function locate(){
  const startedAt=revision;
  function unavailable(){
    if(startedAt!==revision)return;
    const message='Location unavailable. Search by city.';
    if(!current)load(home,false);
    else note(message);
    toast(message);
  }
  if(!navigator.geolocation)return unavailable();
  note('Locating…');
  navigator.geolocation.getCurrentPosition(async ({coords})=>{
    if(startedAt!==revision)return;
    const p={name:'Current location',...coordinates(coords)};
    await load(p,false);
    if(current?.place===p)locationName(p);
  },unavailable,{timeout:10000});
}
$('gps').onclick=locate;
$('voice').onclick=()=>{
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Recognition)return note('Voice search unavailable in this browser.');
  const mic=new Recognition();
  mic.lang='en-IN';
  mic.onresult=e=>{$('query').value=e.results[0][0].transcript;search()};
  mic.onerror=()=>note('Voice search failed. Try typing the city.');
  
  mic.onend=()=>$('speech').close();
  $('speech').oncancel=()=>mic.abort();
  $('cancelVoice').onclick=()=>{mic.abort();$('speech').close()};
  try{mic.start();$('speech').showModal()}catch{note('Microphone unavailable. Type a city instead.')}

};
const percent = value => Number.isFinite(value) ? value+'%' : '—';
function validateForecast(data){
  if(!data?.current?.time || !Number.isFinite(data.current.temperature_2m) || !data.timezone)
    throw Error('Missing current weather');

  const required={
    hourly:['time','temperature_2m','relative_humidity_2m','wind_speed_10m','surface_pressure','weather_code','precipitation_probability','uv_index','visibility','dew_point_2m','is_day'],
    daily:['time','temperature_2m_min','temperature_2m_max','weather_code','sunrise','sunset','precipitation_probability_max']
  };
  for(const [section,fields] of Object.entries(required)){
    const size=data[section]?.time?.length;
    if(!size || fields.some(key=>!Array.isArray(data[section][key])||data[section][key].length<size))
      throw Error('Missing '+section+' forecast');
  }
  if(data.daily.time.length!==7 || data.daily.time.some(date=>!Number.isFinite(Date.parse(date+'T12:00'))) ||
     data.hourly.time.length<24)throw Error('Incomplete forecast');
}
async function load(place,remember=true) {
  const id=++revision;
  if(!current)$('loading').hidden=false;
  ++searchId;
  $('matches').replaceChildren();
  note('Updating '+place.name+'…');
  const coords=coordinates(place);

  let data,formatter;
  try {
    data=await request(forecast,{...coords,timezone:'auto',forecast_days:7,
      current:'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code,is_day,cloud_cover,surface_pressure,precipitation',
      hourly:'temperature_2m,relative_humidity_2m,wind_speed_10m,surface_pressure,weather_code,precipitation_probability,uv_index,visibility,dew_point_2m,is_day',
      daily:'temperature_2m_min,temperature_2m_max,weather_code,sunrise,sunset,precipitation_probability_max'});
    validateForecast(data);
    formatter=current?.data.timezone===data.timezone ? current.formatter :
      new Intl.DateTimeFormat('en-GB',{timeZone:data.timezone,weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  } catch {
    if(id===revision){
      note('Could not update '+place.name+'. '+(current?'Previous forecast still displayed. ':''));
      $('loading').hidden=true;
      $('reason').textContent=$('status').textContent;
      $('retry').onclick=()=>{$('failure').close();load(place,remember)};
      $('failure').showModal();
      const retry=document.createElement('button');
      retry.textContent='Retry';retry.onclick=()=>load(place,remember);$('status').append(retry);
    }
    return;
  }
  if(id!==revision)return;
  const start=Math.max(0,data.hourly.time.findLastIndex(t=>t<=data.current.time));
  current={place,data,start,aqi:null,formatter};
  if(remember){
    recent=[place,...recent.filter(x=>!same(x,place))].slice(0,6);
    save('recent',recent);
  }
  $('loading').hidden=true; $('dashboard').hidden=false;
  note('Updated '+data.current.time.slice(11)+' · '+data.timezone.replaceAll('_',' '));
  render(); showMap(); lists();watchSections();
  await updateAir(current);
}
async function updateAir(record){
  if(!detailsReady||record.airRequested)return;
  record.airRequested=true;
  const result=await request('https://air-quality-api.open-meteo.com/v1/air-quality',{...coordinates(record.place),current:'us_aqi'}).catch(()=>null);
  if(record===current){current.aqi=result?.current?.us_aqi??null; if(detailsReady)highlights();}
}
function clock(){
  if(current)$('time').textContent=current.formatter.format(new Date());
}
setInterval(()=>{if(!document.hidden)clock()},1000);
function render(){
  if(!current)return;
  const {place,data:{current:c,hourly:h,daily:d},start}=current;
  clock();
  $('hero').className=(c.is_day?'':'night ')+(c.weather_code===0?'clear':c.weather_code>=51?'wet':'');
  const code=c.weather_code;
  $('hero').classList.add(code>=95?'storm':(code>=71&&code<=77)||(code>=85&&code<90)?'snow':code>=51?'rain':code>=45?'fog':'sky');
  $('city').textContent=place.name;
  $('temp').textContent=temp(c.temperature_2m)+(fahrenheit?'F':'C');
  $('condition').textContent=weather(c.weather_code,c.is_day).join('  ')+' · Feels like '+temp(c.apparent_temperature);
  $('summary').textContent=c.relative_humidity_2m+'% humidity   •   '+c.wind_speed_10m+' km/h wind';
  if(hoursReady)renderHours();
  if(detailsReady)renderDetails();
  plot();
}
function renderHours(){
  const {data:{hourly:h},start}=current;
  $('hours').innerHTML=h.time.slice(start,start+24).map((t,j)=>{
    const i=start+j;
    return '<article><small>'+t.slice(11)+'</small><span>'+weather(h.weather_code[i],h.is_day[i])[0]+'</span><b>'+temp(h.temperature_2m[i])+'</b><br><small>'+percent(h.precipitation_probability[i])+'</small></article>';
  }).join('');
}
function renderDetails(){
  const d=current.data.daily;
  const shortDay=new Intl.DateTimeFormat('en',{weekday:'short'});
  $('week').innerHTML=d.time.map((t,i)=>{
    const day=i?shortDay.format(new Date(t+'T12:00')):'Today';
    return '<div class="day"><b>'+day+'</b><span>'+weather(d.weather_code[i])[0]+'</span><small>'+percent(d.precipitation_probability_max[i])+'</small><span>'+temp(d.temperature_2m_min[i])+' / <b>'+temp(d.temperature_2m_max[i])+'</b></span></div>';
  }).join('');
  highlights();
}
function cards(id,values) {
  $(id).innerHTML=Object.entries(values).map(([label,v])=>'<article><small>'+label+'</small><b>'+v+'</b></article>').join('');
}
function highlights(){
  const {data:{current:c,hourly:h,daily:d},start:i,aqi}=current;
  const rain=h.precipitation_probability[i], uv=h.uv_index[i], storm=d.weather_code[0]>=95;
  const quality=aqi==null?'Unavailable':aqi+' · '+(aqi<=50?'Good':aqi<=100?'Moderate':aqi<=150?'Sensitive groups':aqi<=200?'Unhealthy':aqi<=300?'Very unhealthy':'Hazardous');
  const level=uv==null?'Unavailable':uv<3?'Low':uv<6?'Moderate':uv<8?'High':uv<11?'Very high':'Extreme';
  const direction=['N','NE','E','SE','S','SW','W','NW'][Math.round(c.wind_direction_10m/45)%8];
  const flags=[];
  if(storm)flags.push('Thunderstorms in today’s forecast');
  if(c.temperature_2m>=35)flags.push('High temperature');
  if(c.temperature_2m<=0)flags.push('Freezing conditions');
  if(c.wind_speed_10m>=40)flags.push('Strong winds');
  if(uv>=8)flags.push('Very high UV exposure');
  if(aqi>100)flags.push('Elevated air pollution');
  if(rain>=70)flags.push('Rain likely this hour');
  if(h.visibility[i]!=null && h.visibility[i]<1000)flags.push('Low visibility');
  $('alerts').textContent=(flags.join(' • ')||'No forecast thresholds triggered.')+' · Local estimates only. Check official alerts separately.';
  $('alerts').classList.toggle('warning',flags.length>0);
  cards('metrics',{
    'US AQI':quality+(aqi==null?'':'<span class="ring" style="--fill:'+Math.min(100,aqi/5)+'%"></span>'),'UV index':(uv??'—')+' · '+level+(uv==null?'':'<meter min="0" max="12" low="3" high="8" optimum="0" aria-label="UV index" value="'+uv+'"></meter>'),'Sunrise / sunset':d.sunrise[0]?.slice(11)+' / '+d.sunset[0]?.slice(11),
    Visibility:Number.isFinite(h.visibility[i])?(h.visibility[i]/1000).toFixed(1)+' km':'—',Pressure:c.surface_pressure+' hPa','Cloud cover':c.cloud_cover+'%',
    'Rain chance':percent(rain),'Wind direction':direction+' '+c.wind_direction_10m+'°','Dew point':temp(h.dew_point_2m[i]),
    Precipitation:c.precipitation+' mm','Storm forecast':storm?'Yes':'No','Low / high':temp(d.temperature_2m_min[0])+' / '+temp(d.temperature_2m_max[0])
  });
  cards('insights',{'Today':c.temperature_2m>=35?'Plan breaks in the shade.':c.precipitation>0?'Rain now. Take an umbrella.':d.precipitation_probability_max[0]>=50?'Pack an umbrella.':uv>=3?'Bring sun protection.':'Check the hourly outlook before leaving.',
    'Air quality':aqi==null?'No air data available.':aqi>100?'Consider reducing outdoor exertion.':'US AQI is 100 or below.',
    'Outdoor outlook':storm?'Thunderstorms forecast today.':rain==null?'Rain probability unavailable.':c.wind_speed_10m>=40?'Strong winds right now.':rain>=50?'Rain likely this hour.':'No storm or strong wind flag.'});
}
function plot(){
  if(!chartsReady)return;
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
const cities=[['London',51.51,-.13],['Tokyo',35.68,139.69],['New York',40.71,-74],['Paris',48.86,2.35],['Dubai',25.2,55.27],['Sydney',-33.87,151.21],['Mumbai',19.08,72.88]];
let conditions=[];
function world(){
  $('world').replaceChildren();
  cities.forEach(([name,latitude,longitude],i)=>{
    const c=conditions[i]?.current;
    cityButton('world',{name,latitude,longitude},name+(c?' '+weather(c.weather_code,c.is_day).join(' ')+' '+temp(c.temperature_2m):''));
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
  $('celsius').setAttribute('aria-pressed',!fahrenheit);
  $('fahrenheit').setAttribute('aria-pressed',fahrenheit);
  if(conditions.length)world();render();if(current)showMap();
}
for(const key of ['motion','auto']){
  $(key).checked=read(key,key==='motion');
  $(key).onchange=()=>{save(key,$(key).checked);preferences()};
}
$('theme').onclick=()=>{save('dark',!document.body.classList.contains('dark'));preferences()};
$('unit').onclick=()=>{fahrenheit=!fahrenheit;save('f',fahrenheit);preferences()};
$('refresh').onclick=()=>{load(current?.place??home,false);updateWorld()};
window.addEventListener('offline',()=>{$('offline').hidden=false});
window.addEventListener('online',()=>{$('offline').hidden=true});
window.addEventListener('offline',()=>note('Offline · Forecast updates paused.'));
window.addEventListener('online',$('refresh').onclick);
let hoursReady=false,detailsReady=false;
let timer, chartsReady=false, mapReady=false, watching=false, tiles, fallback=false;
function toast(message){
  clearTimeout(timer);
  $('toast').textContent=message;
  $('toast').hidden=false;
  timer=setTimeout(()=>$('toast').hidden=true,2800);
}
$('dismiss').onclick=()=>$('failure').close();
$('clear').onclick=()=>{recent=[];save('recent',[]);lists();toast('Search history cleared')};
$('menu').onclick=()=>{
  const open=$('links').classList.toggle('open');
  $('menu').setAttribute('aria-expanded',open);
  $('menu').textContent=open?'Close':'Menu';
};
$('links').onclick=()=>{if($('links').classList.contains('open'))$('menu').click()};
$('celsius').onclick=()=>{if(fahrenheit)$('unit').click()};
$('fahrenheit').onclick=()=>{if(!fahrenheit)$('unit').click()};
window.addEventListener('scroll',()=>{$('top').hidden=scrollY<600},{passive:true});
$('offline').hidden=navigator.onLine!==false;

function near(id,fn){
  if(!window.IntersectionObserver)return fn();
  const observer=new IntersectionObserver(entries=>{
    if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();fn()}
  },{rootMargin:['map','charts'].includes(id)?'350px 0px':'80px 0px'});
  observer.observe($(id));
}
function resource(url,css=false){
  return new Promise((resolve,reject)=>{
    const tag=document.createElement(css?'link':'script');
    if(css){tag.rel='stylesheet';tag.href=url}else tag.src=url;
    const timeout=setTimeout(reject,10000);
    tag.onload=()=>{clearTimeout(timeout);resolve()};
    tag.onerror=()=>{clearTimeout(timeout);reject()};
    document.head.append(tag);
  });
}
function observeWorld(){near('world',()=>{world();updateWorld()})}
function watchSections(){
  if(watching)return;
  watching=true;
  near('hours',()=>{hoursReady=true;renderHours()});
  near('week',()=>{detailsReady=true;renderDetails();updateAir(current)});
  near('charts',async()=>{
    try{await resource('https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js')}
    catch{try{await resource('https://unpkg.com/chart.js@4.4.7/dist/chart.umd.js')}catch{}}
    chartsReady=true;plot();
  });
  near('map',async()=>{
    try{
      const base='https://cdn.jsdelivr.net/npm/maplibre-gl@5.6.1/dist/maplibre-gl.';
      await Promise.all([resource(base+'css',true),resource(base+'js')]);
    }catch{fallback=true}
    mapReady=true;showMap();
  });
}
function alternateMap(){
  if(map){map.remove();map=null}
  fallback=true;
  const p=current.place;
  const frame=document.createElement('iframe');
  frame.title='Map of '+p.name;
  frame.src='https://maps.google.com/maps?output=embed&z=10&q='+encodeURIComponent(p.latitude+','+p.longitude);
  $('map').replaceChildren(frame);
  $('mapNote').textContent='Backup map active. Use city search to change the forecast.';
}
function showMap(){
  if(!current)return;
  const {latitude,longitude}=current.place, point=[longitude,latitude];
  $('external').href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([latitude,longitude].join(','));
  if(!mapReady)return;
  if(fallback||!window.maplibregl)return alternateMap();
  const gl=window.maplibregl;
  try{
    if(!map){
      map=new gl.Map({container:'map',center:point,zoom:9,style:'https://tiles.openfreemap.org/styles/liberty',scrollZoom:false,renderWorldCopies:true});
      map.addControl(new gl.NavigationControl(),'top-left');
      let failures=0;
      const timeout=setTimeout(()=>{if(map&&!map.isStyleLoaded())alternateMap()},16000);
      map.once('load',()=>clearTimeout(timeout));
      map.on('error',()=>{if(++failures>=4&&map)setTimeout(()=>{if(map)alternateMap()},0)});
      marker=new gl.Marker({color:'#1b56c9'}).setLngLat(point).addTo(map);
      marker.setPopup(new gl.Popup({offset:32,closeOnClick:false}));
      map.on('click',event=>{
        const {lat,lng}=event.lngLat.wrap();
        load({latitude:lat,longitude:lng,name:lat.toFixed(2)+', '+lng.toFixed(2)},false);
      });
    }
    map.jumpTo({center:point});
    marker.setLngLat(point);
    marker.getPopup().setText(current.place.name+' · '+temp(current.data.current.temperature_2m));
    if(!marker.getPopup().isOpen())marker.togglePopup();
  }catch{alternateMap()}
}
setInterval(()=>{if(current&&!document.hidden&&navigator.onLine)load(current.place,false)},900000);

lists();preferences();observeWorld();
if($('auto').checked)locate();else load(recent[0]??home,false);
