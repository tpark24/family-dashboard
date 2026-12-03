// Renders every box at every grid size it allows and reports clipped or overflowing content.
const { chromium } = require('playwright');
const MIN = { calendar:[2,2], todo:[2,2], notes:[2,2], photos:[1,1], fact:[2,1], word:[2,1], news:[2,1], timer:[2,1], countdown:[1,1], weather:[1,1], sports:[2,1], cookbook:[2,1], stocks:[2,1], carousel:[2,1] };
const ONLY = process.argv[2] ? process.argv[2].split(',') : Object.keys(MIN);
const SHOTS = process.argv[3] === 'shots';
const now = new Date(); const iso = h => new Date(now.getTime()+h*3600000).toISOString().replace(/:\d\d\.\d+Z/,'Z');
const ics = h => new Date(now.getTime()+h*3600000).toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
const ICS = 'BEGIN:VCALENDAR\n' + [[1,'Soccer practice'],[5,'Dinner with the Hendersons at the Italian place downtown'],[26,'Dentist'],[50,'Piano recital'],[75,'Book club'],[100,'Grocery run'],[130,'Christmas party at church fellowship hall'],[170,'Haircut']].map(([h,s])=>'BEGIN:VEVENT\nDTSTART:'+ics(h)+'\nDTEND:'+ics(h+1)+'\nSUMMARY:'+s+'\nEND:VEVENT\n').join('') + 'END:VCALENDAR\n';
const comp = (h, a, hs, as) => [{homeAway:'home', score:hs, team:{id:h[0], abbreviation:h[1], logo:'https://a.espncdn.com/i/teamlogos/x/500/'+h[1]+'.png'}}, {homeAway:'away', score:as, team:{id:a[0], abbreviation:a[1]}}];
const ev = (h, state, detail, cs) => ({date: iso(h), status:{type:{state, shortDetail:detail}}, competitions:[{competitors:cs, broadcasts:[{names:['ESPN2']}]}]});
const boards = { 'basketball/nba': {events:[ev(-1,'in','3rd Qtr 10:12',comp(['30','CHA'],['2','BOS'],'101','99'))]}, 'football/nfl': {events:[ev(-3,'post','Final/OT',comp(['29','CAR'],['5','CLE'],'24','17'))]}, 'hockey/nhl': {events:[ev(2,'pre','7:00 PM',comp(['7','CAR'],['1','BOS'],'0','0'))]} };
const sched = {events:[ev(72,'pre','',comp(['999','UNC'],['228','CLEM'],null,null))]};
const WXD = (()=>{ const days=[0,1,2,3,4,5,6,7].map(d=>new Date(now.getTime()+d*864e5).toISOString().slice(0,10)); const hrs=[]; const h0=new Date(now); h0.setMinutes(0,0,0); for(let i=-5;i<190;i++){ const t=new Date(h0.getTime()+i*36e5); const pad=n=>String(n).padStart(2,'0'); hrs.push(t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())+'T'+pad(t.getHours())+':00'); }
  return {current:{temperature_2m:61,weather_code:0,apparent_temperature:58,relative_humidity_2m:44,wind_speed_10m:12},
  hourly:{time:hrs,temperature_2m:hrs.map((_,i)=>50+i%10),weather_code:hrs.map((_,i)=>[0,2,61,3][i%4]),precipitation_probability:hrs.map((_,i)=>(i*7)%100)},
  daily:{time:days,weather_code:[0,61,71,95,2,3,45,0],temperature_2m_max:[61,104,33,30,36,40,41,42],temperature_2m_min:[31,-12,25,18,22,20,21,22],precipitation_probability_max:[10,80,60,5,40,0,30,90],uv_index_max:[3,2,1,4,5,2,1,3],sunrise:days.map(d=>d+'T07:12'),sunset:days.map(d=>d+'T17:08')}}; })();
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 800 }, timezoneId:'America/New_York' });
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/__ics**', r => r.fulfill({ contentType:'text/calendar', body: ICS }));
  if (process.env.WORD) await p.route('**/words.js', async r => { const src = require('fs').readFileSync('/home/user/family-dashboard/site/words.js', 'utf8'); const w = {}; new Function('window', src)(w);
    r.fulfill({ contentType:'text/javascript', body: 'window.WORDS=' + JSON.stringify(w.WORDS.filter(x => x[0] === process.env.WORD)) }); });
  await p.route('**/facts.js', r => r.fulfill({ contentType:'text/javascript', body: 'window.FUN_FACTS=' + JSON.stringify(['Iceland has no forests of tall trees in many areas, so a joke there says: if you’re lost in an Icelandic forest, just stand up.']) }));
  await p.route('http://api.open-meteo.com/**', r => r.fulfill({ contentType:'application/json', headers:{'access-control-allow-origin':'*'}, body: JSON.stringify(WXD) }));
  await p.route('http://site.api.espn.com/**', r => { const u=r.request().url(); const m=u.match(/sports\/(\w+\/[\w-]+)\/(scoreboard|teams\/(\d+)\/schedule)/);
    r.fulfill({ contentType:'application/json', headers:{'access-control-allow-origin':'*'}, body: JSON.stringify(m[2]==='scoreboard' ? (boards[m[1]]||{events:[]}) : m[1].includes('college') ? sched : {events:[]}) }); });
  await p.route('**/__page?**', r => { const u = decodeURIComponent(r.request().url().split('u=')[1]);
    if (/nbcnews|nytimes|npr\.org|bbci|google\.com/.test(u)) { const src = u.split('/')[2]; const heads = ['Senate passes sweeping year-end spending bill after a marathon overnight session that ran past the deadline', 'Storm brings snow to the mountains', 'Local bakery wins national award for its holiday pound cake recipe', 'Stocks rise as investors weigh new jobs data', 'Scientists find a new species of deep-sea octopus off the coast of California'];
      return r.fulfill({ contentType:'text/html', body: '<?xml version="1.0"?><rss><channel>' + heads.map((h,i)=>'<item><title><![CDATA['+h+' ('+src.slice(0,8)+')]]></title><link>https://'+src+'/a'+i+'</link><pubDate>'+new Date(Date.now()-i*2400000-(src.length%5)*600000).toUTCString()+'</pubDate></item>').join('') + '</channel></rss>' }); }
    if (u.includes('yahoo')) { const sym = u.split('/chart/')[1].split('?')[0]; const pts = Array.from({length:79},(_,i)=>100+Math.sin(i/6)*3);
      return r.fulfill({ contentType:'text/html', body: JSON.stringify({chart:{result:[{meta:{symbol:sym,shortName:sym+' Corp',regularMarketPrice:1234.56,chartPreviousClose:1200},indicators:{quote:[{close:pts}]}}]}}) }); }
    const m = u.match(/sports\/(\w+\/[\w-]+)\/(scoreboard|teams\/(\d+)\/schedule)/);
    r.fulfill({ contentType:'text/html', body: JSON.stringify(!m ? {} : m[2]==='scoreboard' ? (boards[m[1]]||{events:[]}) : m[1].includes('college') ? sched : {events:[]}) }); });
  const bad = []; await p.goto('http://127.0.0.1:8765/');
  for (const id of ONLY) for (let w = MIN[id][0]; w <= 6; w++) for (let h = MIN[id][1]; h <= 4; h++) for (const ci of (id==='carousel' ? (process.env.CI_ITEMS||'weather,sports,fact,word,news,timer,countdown,todo,calendar,notes,photos,cookbook,stocks').split(',') : [''])) {
    const st = { name:'Mom', guided:true, font: process.env.FONT || 'classic', widgets: Object.keys(MIN).map(k => k===id ? {id:k,on:true,x:0,y:0,w,h} : {id:k,on:false,x:0,y:0,w:1,h:1}),
      calendars:[{name:'Family', url:'https://example.test/fam.ics', color:'#4a74c9'}],
      todos: ['Pick up dry cleaning','Call Grandma about Christmas dinner plans this year','Buy wrapping paper','Water plants','Return library books','Mail cards'].map((t,i)=>({id:'t'+i,text:t,done:i===3})),
      notes: ['Back by 6!','Remember the dog’s vet appointment is moved to Thursday at 4:30 PM','Love you ❤️','Leftovers in fridge'].map((t,i)=>({id:'n'+i,text:t,color:'#fff6d8',at:i})),
      countdown:{label:'Grandma’s 80th birthday', date: new Date(now.getTime()+123*864e5).toISOString().slice(0,10), slides:false},
      weather:{name:'Winston-Salem',lat:36.1,lon:-80.2,unit:'F'},
      sports:[{lg:'nba',id:'30',name:'Hornets'},{lg:'nfl',id:'29',name:'Panthers'},{lg:'nhl',id:'7',name:'Hurricanes'},{lg:'cbb',id:'999',name:'North Carolina'},{lg:'mlb',id:'10',name:'Yankees'}],
      stocks: [{sym:'AAPL',name:'Apple Inc.'},{sym:'KO',name:'Coca-Cola Company (The)'},{sym:'BRK-B',name:'Berkshire Hathaway Inc. New'},{sym:'MSFT',name:'Microsoft Corporation'}], stockTape: process.env.TAPE === '1', sportsTape: process.env.TAPE === '1', newsTape: process.env.TAPE === '1', news:['nbc','nyt'], timer: process.env.TIMER ? { end: null, left: +process.env.TIMER, total: +process.env.TIMER } : { end: null, left: null, total: 0 },
      cookbook: [{name:'The Best Homemade Southern Chicken and Dumplings (Grandma’s Sunday Recipe)', url:'u1', ingredients:['x'], steps:[]}],
      carousel: ci ? [ci] : [] };
    await p.evaluate(s => { localStorage.clear(); localStorage.setItem('fd:v1', JSON.stringify(s)); }, st);
    await p.goto('http://127.0.0.1:8765/?' + id + w + h); if (process.env.EMOJI_INFLATE) await p.addStyleTag({content:'.wx-icon,.wx-day-icon,.sp-icon{line-height:1.3!important}'}); await p.waitForTimeout(+(process.env.WAIT||700));
    const slides = 1;
    for (let s = 0; s < slides; s++) {
            const res = await p.evaluate(() => {
        const box = document.querySelector('.widget:not(.empty)'); if (!box) return ['no box'];
        const R = box.getBoundingClientRect(), out = [];
        const scrollerOf = e => { for (let a = e.parentElement; a && a !== box; a = a.parentElement) { const o = getComputedStyle(a).overflowY; if (o === 'auto' || o === 'scroll') return a; } return null; };
        const name = e => e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '');
        box.querySelectorAll('*').forEach(e => {
          const r = e.getBoundingClientRect(); if (!r.width || !r.height) return;
          const sc = scrollerOf(e);
          if (!sc && (r.right > R.right + 1 || r.bottom > R.bottom + 1 || r.left < R.left - 1 || r.top < R.top - 1)) out.push('outside: ' + name(e) + ' "' + (e.textContent||'').slice(0,30) + '"');
          const cs = getComputedStyle(e);
          if (cs.overflow === 'hidden' && !sc && (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2) && e.tagName !== 'IMG') out.push('clipped: ' + name(e));
          if (sc && r.bottom > R.bottom + 1 && sc.scrollHeight <= sc.clientHeight) out.push('hidden-noscroll: ' + name(e));
        });
        if (box.scrollHeight > box.clientHeight + 2 || box.scrollWidth > box.clientWidth + 2) out.push('box overflows');
        return out;
      });
      const label = id + ' ' + w + 'x' + h + (ci ? '[' + ci + ']' : '');
      if (res.length) bad.push(label + ': ' + [...new Set(res)].slice(0,4).join(' | '));
      if (SHOTS) await p.locator('.widget:not(.empty)').first().screenshot({ path: 'au-' + label.replace(/ /g,'_') + '.png' });
    }
  }
  console.log(bad.join('\n') || 'all fit'); console.log('errors', [...new Set(errs)]);
  await b.close();
})();
