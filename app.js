import {compare,day,offset,checkBaseline,checkHistory,monthChoices,weeklyActivity} from './metrics.js?v=5';
const $=s=>document.querySelector(s);
const app=$('#app'), modal=$('#modal');
const escape=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>n==null?'—':n.toLocaleString('ru-RU');
const plural=(n,a,b,c)=>n%100>=11&&n%100<=14?c:n%10===1?a:n%10>=2&&n%10<=4?b:c;
const date=(s,options={day:'numeric',month:'short'})=>new Date(s).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow',...options}).replace(/\.$/,'');
const dates=(a,b)=>a===b?date(b):`${a.slice(0,7)===b.slice(0,7)?+a.slice(-2):date(a)} — ${date(b)}`;
function monthName(day){
  const label=date(day,{month:'long'});
  return label[0].toUpperCase()+label.slice(1)+' '+day.slice(0,4);
}
function previousLabel(){
  const {from:a,to:b}=result.comparison;
  return dates(a,b)+(b.slice(0,4)===to.slice(0,4)?'':' '+b.slice(0,4));
}
const stamp=s=>date(s,{day:'numeric',month:'long',year:'numeric'}).replace(' г','')+', '+new Date(s).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'})+' мск';
const paths={
  right:'M9 5l7 7-7 7',left:'M20 12H4m7-7-7 7 7 7',down:'m6 9 6 6 6-6',close:'M6 6l12 12M6 18 18 6',
  calendar:'M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3M7 3v4M17 3v4M3 10h18M7 14h2m3 0h2m-7 3h2',
  info:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0M12 11v5M12 7.5v.3',
  lock:'M7 10V7a5 5 0 0 1 10 0v3M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2M12 14v3',
  time:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0M12 6.5V12l3.5 2',
  link:'M6 18 18 6M6 6h12v12', sort:'M12 4v16m-5-5 5 5 5-5',
  pr:'M6 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M6 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M18 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M6 8v8M18 16v-6q0-4-4-4h-2m3-3-3 3 3 3'
};
const icon=(name,size=16)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const bands={high:'Выше эталона',mid:'На уровне',low:'Ниже эталона',none:'Без событий'};
const short={high:'Выше',mid:'На уровне',low:'Ниже',none:'Без событий'};
const rate=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
function referenceDates(){
  const {from:a,to:b}=data.baseline;
  const startYear=a.slice(0,4)===b.slice(0,4)?'':' '+a.slice(0,4);
  return date(a)+startYear+' — '+date(b)+' '+b.slice(0,4);
}
const badge=w=>`<span class="badge ${w.band}">${bands[w.band]}</span>`;
const avatar=name=>`<span aria-hidden="true" class="avatar a${[...name].reduce((a,c)=>a+c.charCodeAt(0),0)%6}">${escape(name.slice(0,2).toUpperCase())}</span>`;
let data,from,to,last,result,months,weeks,filter='all',selected=null,mode='prs',preset='month',revision=0;
function locked(msg='') {
  app.innerHTML=`<main class="entry"><section><div class="lock">${icon('lock',26)}</div>
    <h1>Закрытый отчёт</h1><p>Откройте полную ссылку от владельца или вставьте её в поле ниже.</p>
    <form id="unlock"><input required type="password" autocomplete="off" aria-label="Ссылка или ключ" placeholder="Ссылка или ключ доступа">
    <button class="primary">Открыть отчёт</button></form><p class="error" role="alert">${msg}</p></section></main>`;
  $('#unlock').onsubmit=e=>{
    e.preventDefault();
    const key=$('#unlock input').value.trim().split('#').at(-1);
    if(!/^[\w-]{43}$/.test(key))return locked('В ссылке нет подходящего ключа. Скопируйте её целиком.');
    history.replaceState(null,'','#'+key);
    start();
  };
}
async function start(){
  const rev=++revision;
  data=null;result=null;weeks=null;selected=null;filter='all';preset='month';modal.close();
  const key=location.hash.slice(1);
  if(!key)return locked();
  if(!/^[\w-]{43}$/.test(key))return locked('Проверьте, что ссылка скопирована целиком.');
  app.innerHTML='<div class="entry" role="status">Открываем отчёт…</div>';
  let bytes;
  try{
    const r=await fetch('./data.enc?v=4',{cache:'no-store',credentials:'omit',redirect:'error'});
    if(!r.ok)throw Error();
    bytes=new Uint8Array(await r.arrayBuffer());
  }catch{
    if(rev===revision)locked('Не удалось загрузить данные. Проверьте соединение и обновите страницу.');
    return;
  }
  try{
    const raw=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='),s=>s.charCodeAt(0));
    const secret=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:new TextEncoder().encode('pr-overview/v2')},secret,bytes.subarray(12));
    if(rev!==revision)return;
    data=JSON.parse(new TextDecoder().decode(plain));
    if(data.schema!==2)throw Error();
  }catch{
    if(rev===revision)locked('Ключ не подошёл. Запросите у владельца актуальную ссылку.');
    return;
  }
  try{ checkBaseline(data.baseline);checkHistory(data) }
  catch{ return locked('Данные обновляются. Перезагрузите страницу через минуту.') }
  last=day(data.asOf);
  months=monthChoices(data.since,last);
  weeks=weeklyActivity(data);
  changePeriod(last.slice(0,7)+'-01',last,'month');
}
function changePeriod(a,b,id){
  from=a<data.since?data.since:a;to=b;preset=id;filter='all';
  result=compare(data,from,to,id==='month'||id==='calendar');
  if(selected){
    const w=result.team.find(x=>x.name===selected);
    if(!w)selected=null;
    else if(!w.prs.length&&w.reviews.length)mode='reviews';
    else if(!w.reviews.length&&w.prs.length)mode='prs';
    scroll=0;backFocus='';
  }
  render();
}
function toolbar(){
  const options=[['7','7 дней'],['14','14 дней'],['30','30 дней'],['month','С начала месяца']];
  const i=months.findIndex(m=>m.to.slice(0,7)===to.slice(0,7));
  const label=months[i]?.full && ['month','calendar'].includes(preset)?monthName(to):dates(from,to);
  const step=(j,side,name)=>`<button data-month="${j}" class="step" ${months[j]?'':'disabled'} aria-label="${name}${months[j]?', '+monthName(months[j].to):''}" title="${name}">${icon(side,15)}</button>`;
  return `<div class="period"><div class="seg">${options.map(([id,label])=>`<button data-preset="${id}" aria-pressed="${preset===id}">${label}</button>`).join('')}</div>
    <div class="calendar-nav">${step(i+1,'right','Предыдущий месяц')}
    <button class="outline" data-action="dates" aria-haspopup="dialog" aria-label="Изменить период, ${label}">${icon('calendar',17)}${label}${icon('down',15)}</button>
    ${step(i-1,'right','Следующий месяц')}</div></div>`;
}
function delta(w,unit=false){
  const n=w.delta;
  const change=n==null?'empty-delta':n===0?'flat':n>0?'up':'down';
  const text=n==null?'—':(n>0?'↑ ':n<0?'↓ ':'')+num(Math.abs(n))+(unit?' п.':'');
  const title=`${previousLabel()} · ${w.previous==null?'без событий':num(w.previous)}. ${n==null?'Нет сравнения':n===0?'Без изменений':(n>0?'Рост':'Снижение')+' на '+num(Math.abs(n))+' п.'}`;
  return `<span class="delta ${change}" title="${title}" aria-label="${title}">${text}</span>`;
}
function comparisonBlock(w,team=false){
  const previous=w.previous==null?'Без событий':num(w.previous);
  return `<div class="comparison${team?' team-score':''}">
    <div class="over">${team?'Индекс команды':'Индекс активности'}${team?`<button data-action="help" aria-label="Как считается индекс команды" title="Медиана индексов активных участников">${icon('info',15)}</button>`:badge(w)}</div>
    <div class="value"><strong>${num(w.score)}</strong>${delta(w,true)}</div>
    <div class="prior">${previousLabel()} · ${previous}</div>
  </div>`;
}
function summary(){
  const {stats:s,active,daily}=result;
  const days=[...daily], max=Math.max(...daily.values(),1);
  const steps=Math.max(1,Math.ceil((days.length-1)/5));
  const bar=([d,v],i)=>{
    const txt=`${date(d,{weekday:'short',day:'numeric',month:'long'})} · ${v} ${plural(v,'участник','участника','участников')}`;
    return `<div class="column" data-tip="${escape(txt)}" aria-label="${escape(txt)}">
      <i class="${[0,6].includes(new Date(d).getUTCDay())?'weekend':''}" style="height:${v*100/max}%"></i>
      ${days.length<=17?`<b style="bottom:${v*100/max}%">${v}</b>`:''}
      <small>${(i%steps===0&&i<=days.length-1-steps*.6)||i===days.length-1?d.slice(-2)+'.'+d.slice(5,7):''}</small></div>`;
  };
  return `<section class="summary">
    ${comparisonBlock(result.comparison,true)}
    <div class="breakdown">
    <div class="over">${icon('pr',18)}Создано PR <strong>${num(s.total)}</strong></div>
    <div class="stripe">${['merged','open','closed'].map(k=>`<i class="${k}" style="flex:${s[k]}"></i>`).join('')}</div>
    <div class="numbers">${[['merged','Принято'],['open','Открыто'],['closed','Без слияния']].map(([k,label])=>`<div><span><i class="dot ${k}"></i>${label}</span><b>${num(s[k])}</b></div>`).join('')}</div></div>
    <div class="trend"><div class="trend-head">Активные участники по дням<span>За период · ${active}</span></div><div class="bars">${days.map(bar).join('')}</div><output hidden></output></div>
  </section>`;
}
function weekText(i){
  const {from:a,to:b,partial,score,active,people}=weeks[i];
  const personal=selected?people.get(selected):null;
  const value=selected?(personal?.score??null):score;
  const info=value==null?'Нет событий':personal
    ?`${personal.prs} PR · ${personal.reviews} ${plural(personal.reviews,'проверка','проверки','проверок')}`
    :`${active} ${plural(active,'участник','участника','участников')}`;
  const label=dates(a,b);
  return {value,teamScore:score,info,label,partial};
}
function weekReadout(i){
  const {value,teamScore,info,label,partial}=weekText(i);
  const week=`<span class="week-detail"><b>${label}${partial?' · неполная неделя':''}</b><span>${info}</span></span>`;
  if(!selected)return week+`<strong>${num(value)}</strong>`;
  return week+`<div class="week-values">
    <span class="week-stat"><span>${escape(selected)}</span><strong>${num(value)}</strong></span>
    <span class="week-stat team-stat"><span>Команда</span><strong>${num(teamScore)}</strong></span>
  </div>`;
}
function weeklyChart(){
  const count=weeks.length;
  const series=weeks.map((_,i)=>weekText(i));
  const active=Math.max(0,series.findLastIndex(p=>p.value!=null));
  const x=i=>(i+.5)*1000/count;
  const fills=[];
  function linePaths(key){
    const paths=[];
    for(let i=1;i<count;i++){
      const a=series[i-1],b=series[i];
      if(a[key]==null||b[key]==null)continue;
      const line=`M${x(i-1)} ${100-a[key]} L${x(i)} ${100-b[key]}`;
      if(key==='value')fills.push(`${line} V100 H${x(i-1)} Z`);
      const same=key==='teamScore'&&a.value===a.teamScore&&b.value===b.teamScore;
      paths.push(`<path d="${line}" vector-effect="non-scaling-stroke" ${same?'stroke-width="5"':''} ${a.partial||b.partial?'stroke-dasharray="5 5"':''}/>`);
    }
    return paths.join('');
  }
  const paths=linePaths('value');
  const teamLine=selected?`<g fill="none" stroke="var(--team-ink)" stroke-width="2" stroke-linecap="round">${linePaths('teamScore')}</g>`:'';
  const ticks=[100,75,50,25,0].map(n=>`<span aria-hidden="true" class="week-level ${n===50?'center':''}" style="top:${100-n}%"><i>${n}</i></span>`).join('');
  const controls=series.map(({value,teamScore,label,info,partial},i)=>{
    const shown=i===active;
    const paired=selected&&teamScore!=null;
    const same=paired&&value===teamScore;
    const teamPoint=paired?`<span class="week-team-point${same?' coincident':''}" style="top:${100-teamScore}%"></span>`:'';
    const below=paired&&teamScore>value&&value>20&&teamScore-value<25;
    const mark=value==null?'<span class="week-missing">—</span>':
      `<span class="week-point${below?' label-below':''}" style="top:${100-value}%"><b>${num(value)}</b></span>`;
    const skip=i!==count-1&&(i%3!==0||i>count-3);
    const description=`${label}${partial?', неполная неделя':''}${value==null?'':', индекс '+num(value)}, ${info}${selected?', индекс команды '+num(teamScore):''}`;
    return `<button class="week-cell ${partial?'partial':''}" data-week="${i}" role="radio" aria-checked="${shown}" tabindex="${shown?0:-1}" aria-label="${escape(description)}">
      ${teamPoint}${mark}<small class="${skip?'wide-tick':''}">${date(weeks[i].from)}</small></button>`;
  }).join('');
  return `<section class="panel weekly${selected?' with-team':''}" aria-labelledby="week-title">
    <div class="week-header">
      <div><h2 id="week-title">${selected?'Индекс по неделям':'Индекс команды по неделям'}</h2>
        <p>Последние 90 дней · ${dates(weeks[0].from,weeks.at(-1).to)}</p></div>
      <div class="week-readout" aria-hidden="true">${weekReadout(active)}</div>
    </div>
    <div class="week-plot">
      ${ticks}
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="week-fill" x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse"><stop stop-color="#17a57d" stop-opacity=".23"/><stop offset="1" stop-color="#17a57d" stop-opacity=".015"/></linearGradient></defs>
        <path fill="url(#week-fill)" d="${fills.join(' ')}"/>
        ${teamLine}
        <g fill="none" stroke="#0c8a6a" stroke-width="2.5" stroke-linecap="round">${paths}</g>
      </svg>
      <div class="week-controls" role="radiogroup" aria-labelledby="week-title">${controls}</div>
    </div>
  </section>`;
}
function chooseWeek(btn){
  if(btn.getAttribute('aria-checked')==='true')return;
  const old=$('.week-cell[aria-checked=true]');
  old.setAttribute('aria-checked','false');
  old.tabIndex=-1;
  btn.setAttribute('aria-checked','true');
  btn.tabIndex=0;
  $('.week-readout').innerHTML=weekReadout(Number(btn.dataset.week));
}
app.addEventListener('keydown',e=>{
  const btn=e.target.closest('[data-week]');
  if(!btn)return;
  const i=Number(btn.dataset.week);
  const next={ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i-1,ArrowDown:i+1,Home:0,End:weeks.length-1}[e.key];
  if(next==null)return;
  e.preventDefault();
  const goal=$('[data-week="'+((next+weeks.length)%weeks.length)+'"]');
  chooseWeek(goal);
  goal.focus({preventScroll:true});
});
function table(){
  const visible=result.team.filter(w=>filter==='all'||w.band===filter);
  const filters=['all',...Object.keys(bands)].map(k=>{
    const count=result.team.filter(w=>k==='all'||w.band===k).length;
    return `<button data-filter="${k}" aria-pressed="${k===filter}" ${count?'':'disabled'}>${k!=='all'?`<i class="dot ${k}"></i>`:''}${k==='all'?'Все':short[k]} <b>${count}</b></button>`;
  }).join('');
  const row=w=>`<button class="trow" data-who="${escape(w.name)}">
    <span class="name">${avatar(w.name)}<strong>${escape(w.name)}</strong></span>
    <span class="index ${w.band}"><b>${num(w.score)}</b>${delta(w)}<span class="track"><i style="width:${w.score||0}%"></i></span>${badge(w)}</span>
    ${[[w.days.size,'Активных дней'],[w.prs.length,'Создано PR'],[w.reviews.length,'Проверок'],[w.stats.merged,'Принято'],[w.stats.open,'Открыто'],[w.stats.edits,'На правки'],[w.stats.mean,'Строк / PR']].map(([n,label],i)=>`<span class="cell c${i} ${!n?'muted':''}"><small>${label}</small>${num(n)}</span>`).join('')}
    ${icon('right')}</button>`;
  return `<section class="panel roster"><div class="panel-head"><div><h2>Активность разработчиков</h2><p>${result.active?'Изменение в пунктах к периоду '+previousLabel()+' · Эталон за 90 дней':'За этот период нет событий.'}</p></div><div class="filters">${filters}</div></div>
    <div class="thead"><span>Разработчик</span><button data-action="help">Индекс и динамика ${icon('sort',14)} ${icon('info',15)}</button><span>Активных<br>дней</span><span>Создано<br>PR</span><span>Проверок<br>чужих PR</span><span>Принято</span><span>Открыто</span><span>На<br>правки</span><span>Строк<br>на PR</span><span></span></div>
    ${visible.map(row).join('')||'<p class="empty">За этот период нет событий.</p>'}
    </section>`;
}
function team(){
  const s=result.stats;
  return `<div class="title"><h1>Работа команды</h1>${toolbar()}</div>${summary()}
    ${weeklyChart()}${table()}<section class="panel more"><h2>Ревью и размер PR</h2>
    ${facts([['Ждут ревью',s.waiting],['Ждут более суток',s.late],['На правки',s.edits],['Переоткрыто',s.reopened],['Строк в среднем',s.mean],['Медиана строк',s.median]])}</section>`;
}
function facts(items) {
  return `<dl>${items.map(([label,n])=>`<div><dt>${label}</dt><dd>${num(n)}</dd></div>`).join('')}</dl>`;
}
const state=p=>p.state==='MERGED'?'Принят':p.state==='CLOSED'?'Без слияния':p.draft?'Черновик':'Открыт';
function list(w){
  const checks=mode==='reviews';
  const rows=checks?w.reviews:w.prs.map(p=>({p,date:day(p.date)}));
  return `<section class="panel list"><div class="tabs" role="group" aria-label="События">
    <button data-tab="prs" aria-pressed="${!checks}">Создано PR <b>${w.prs.length}</b></button>
    <button data-tab="reviews" aria-pressed="${checks}">Проверки <b>${w.reviews.length}</b></button></div>
    ${rows.length?`<div class="phead"><span>${checks?'Проверен':'Создан'}</span><span>Pull request</span><span>Статус</span><span>${checks?'Автор':'Ревью'}</span><span>Строки</span></div>`:''}
    ${rows.map(({p,date:d})=>{
      const edits=p.reviews.some(r=>r[1]==='CHANGES_REQUESTED');
      const wait=p.state==='OPEN'&&!p.draft&&p.requests>0;
      const late=wait&&p.requested&&Date.parse(data.asOf)-Date.parse(p.requested)>86400000;
      const url='https://github.com/'+[data.org,p.repo,'pull',p.id].map(encodeURIComponent).join('/');
      return `<a class="pline" target="_blank" rel="noopener noreferrer" href="${escape(url)}">
        <span>${date(d)}</span><span class="ptitle"><strong>${escape(p.title)}</strong><small>${escape(p.repo)} #${p.id}${p.reopened.length?' · Переоткрывали':''}</small></span>
        <span class="status ${p.state.toLowerCase()}">${state(p)}</span>
        <span class="${!checks&&(edits||late)?'warning':''}">${checks?escape(p.user||'—'):[edits?'Были правки':'',wait?(late?'Ждёт > 24 ч':'Ждёт ревью'):''].filter(Boolean).join(' · ')||'—'}</span>
        <span class="diff">+${num(p.added)} <i>−${num(p.removed)}</i></span>${icon('link')}</a>`;
    }).join('')||`<p class="empty">${checks?'Нет проверок чужих PR':'Нет созданных PR'} за выбранный период.</p>`}
    </section>`;
}
function detail(w) {
  const s=w.stats;
  return `<div class="return"><button data-action="back">${icon('left')}К команде</button><span>${dates(from,to)} · ${result.active} ${plural(result.active,'участник','участника','участников')} с событиями</span></div>
    <div class="title"><h1>${avatar(w.name)}${escape(w.name)}</h1>${toolbar()}</div>
    <section class="person">
      <div class="scorebox">${comparisonBlock(w)}
      <div class="formula">${w.raw?`<strong>${rate(w.weekly)} ${Number.isInteger(w.weekly)?plural(w.weekly,'балл','балла','баллов'):'балла'} в неделю</strong>
        <p>Баллы за период · 2 × ${w.days.size} + ${w.events} = ${w.raw}</p>
        <p>Темп за неделю · ${w.raw} × 7 / ${result.daily.size} = ${rate(w.weekly)}</p>
        <p>Эталон · ${referenceDates()} · p = ${rate(w.quantile*100)} %</p>`:'Нет событий за период.'}</div>
        <button data-action="help">${icon('info')}Как считаем</button>
      </div>
      ${facts([['Активных дней',w.days.size],['Создано PR',s.total],['Проверок',w.reviews.length],['Принято',s.merged],['Открыто',s.open],['Без слияния',s.closed],
        ['Ждут ревью',s.waiting],['Ждут более суток',s.late],['На правки',s.edits],['Переоткрыто',s.reopened],['Строк в среднем',s.mean],['Медиана строк',s.median]])}
    </section>${weeklyChart()}${list(w)}`;
}
function render(){
  const w=result.team.find(x=>x.name===selected);
  document.title=data.project+' · '+(w?w.name:'Работа команды');
  app.innerHTML=`<header><div class="wrap"><div class="brand"><span class="mark"><i></i><i></i><i></i></span>${escape(data.project)}</div>
    <span class="head-note">${icon('time')}Срез ${stamp(data.asOf)}</span>
    <button data-action="help">${icon('info',17)}Как считаем</button></div></header>
    <main class="wrap">${w?detail(w):team()}</main>
    <footer class="wrap"><span>GitHub · ${data.repos.length} ${plural(data.repos.length,'репозиторий','репозитория','репозиториев')} · ${date(data.since)} — ${date(last)} · мск</span><span>${icon('lock',14)}Доступ по полной ссылке</span></footer>`;
}
function dialog(title,html){
  modal.innerHTML=`<div class="dialoghead"><h2 id="modal-title">${title}</h2><button aria-label="Закрыть" data-action="close">${icon('close',20)}</button></div>${html}`;
  modal.showModal();
  modal.scrollTop=0;
}
function chooseDates(){
  const input=(id,value)=>`<input type="date" required id="${id}" min="${data.since}" max="${last}" value="${value}">`;
  const buttons=months.map((m,i)=>`<button data-month="${i}" aria-pressed="${['month','calendar'].includes(preset)&&m.from===from&&m.to===to}">
    <span>${monthName(m.to)}</span><small>${m.full?'Весь месяц':dates(m.from,m.to)}</small></button>`).join('');
  dialog('Период отчёта',`<div class="months">${buttons}</div><form id="range">
    <h3>Свой период</h3>
    <div><label>С ${input('from',from)}</label><label>По ${input('to',to)}</label></div>
    <p>Доступны даты с ${date(data.since,{dateStyle:'long'})} по ${date(last,{dateStyle:'long'})} включительно. Время московское.</p>
    <p class="error" role="alert"></p><div class="buttons"><button type="button" data-preset="90">Все 90 дней</button><button class="primary">Применить</button></div></form>`);
  $('#range').onsubmit=e=>{
    e.preventDefault();
    const a=$('#from').value,b=$('#to').value;
    if(!a||!b||a>b||a<data.since||b>last){
      $('#range .error').textContent='Проверьте порядок дат и границы периода.';return;
    }
    modal.close();changePeriod(a,b,'custom');
  };
}
function help(){
  dialog('Как считаем активность',`<div class="help">
   <h3>1. Баллы за каждый день</h3>
   <div class="equation">2 балла за активный день + до 4 баллов за события</div>
   <p>За каждый созданный PR и каждую проверку чужого PR начисляем по 1 баллу. Если участник проверил один и тот же PR несколько раз за день, засчитываем одну проверку.</p>
   <h3>2. Сравнение с эталоном за 90 дней</h3>
   <p><b>${referenceDates()}</b> · ${num(data.baseline.size)} недельных результатов. Для каждого участника учли все отрезки из семи дней подряд, в которых у него были события. Эталон фиксирован для всех периодов и составов команды.</p>
   <div class="equation">Темп = баллы × 7 / календарные дни периода<br>Индекс = 50 + 15 × Φ⁻¹(p)</div>
   <p>Для каждого темпа в эталоне p — доля результатов ниже него плюс половина доли равных. Между соседними значениями используем линейную интерполяцию.</p>
   <p>Φ⁻¹(p) — квантиль стандартного нормального распределения. Округляем индекс до целого в диапазоне от 0 до 100.</p>
   <div class="legend"><span class="badge low">0–40 · Ниже</span><span class="badge mid">41–59 · На уровне</span><span class="badge high">60–100 · Выше</span></div>
   <h3>3. Динамика</h3>
   <p>Стрелки показывают изменение индекса в пунктах. Сравниваем ${dates(from,to)} с периодом ${previousLabel()}. Прочерк означает, что в одном из периодов нет событий.</p>
   <p>Индекс команды — медиана индексов активных участников каждого периода. Сейчас в расчёте ${result.active}, в прошлом периоде — ${result.comparison.active}.</p>
   <p>График охватывает последние 90 дней выгрузки. Каждая точка показывает индекс за неделю с понедельника по воскресенье. Пунктир отмечает неполные недели, разрывы — недели без событий.</p>
   <p>В карточке разработчика зелёная линия с кругами показывает его индекс. Фиолетовая линия с ромбами показывает медиану всей команды за те же недели.</p>
   <p>Полный месяц сравниваем с предыдущим месяцем, неполный — с теми же числами предыдущего месяца. Для остальных интервалов берём столько же дней перед началом периода.</p>
   <h3>4. Показатели PR</h3>
   <p>PR учитываем по дате создания, проверки — по дате отправки ревью. Статус и размер PR фиксируем на момент выгрузки.</p>
   <p><b>Принято</b> — PR со слиянием. <b>На правки</b> — PR, по которым хотя бы раз запросили изменения. <b>Переоткрыто</b> — число PR, которые открыли повторно.</p>
   <p><b>Ждут ревью</b> — открытые PR с активным запросом ревью, кроме черновиков. Срок ожидания считаем с последнего запроса.</p>
   <p><b>Строк на PR</b> — средняя сумма добавленных и удалённых строк.</p>
   <p>Репозитории · ${data.repos.map(escape).join(', ')}</p></div>`);
}
let scroll=0,backFocus='';
function restore(){
  selected=null;render();window.scrollTo(0,scroll);
  if(backFocus)document.querySelector('[data-who="'+CSS.escape(backFocus)+'"]')?.focus({preventScroll:true});
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');
  if(!btn)return;
  const d=btn.dataset;
  if(d.week!==undefined){chooseWeek(btn);return}
  if(d.month!==undefined){
    const i=Number(d.month),m=months[i];
    if(!m)return;
    modal.close();
    changePeriod(m.from,m.to,i===0?'month':'calendar');
    $('[data-action="dates"]').focus({preventScroll:true});
  }
  if(d.preset){
    modal.close();
    const a=d.preset==='month'?last.slice(0,7)+'-01':offset(last,1-Number(d.preset));
    changePeriod(a,last,d.preset);
  }
  if(d.action==='dates')chooseDates();
  if(d.action==='close')modal.close();
  if(d.action==='help')help();
  if(d.action==='back')restore();
  if(d.filter){
    filter=d.filter;
    $('.roster').outerHTML=table();
    $('[data-filter="'+filter+'"]')?.focus({preventScroll:true});
  }
  if(d.who){
    scroll=window.scrollY;backFocus=selected=d.who;
    const who=result.team.find(x=>x.name===selected);
    mode=who.prs.length?'prs':'reviews';
    render();window.scrollTo(0,0);$('[data-action=back]').focus({preventScroll:true});
  }
  if(d.tab){
    mode=d.tab;
    $('.list').outerHTML=list(result.team.find(x=>x.name===selected));
    $('[data-tab="'+mode+'"]').focus({preventScroll:true});
  }
});
app.addEventListener('pointerover',e=>{
  const week=e.target.closest('[data-week]');
  if(week&&e.pointerType==='mouse'&&!$('.week-cell:focus-visible'))chooseWeek(week);
  const col=e.target.closest('.column'),tip=$('.trend output');
  if(!tip)return;
  tip.hidden=!col;
  if(col)tip.textContent=col.dataset.tip;
});
app.addEventListener('pointerleave',()=>{const tip=$('.trend output');if(tip)tip.hidden=true});
modal.addEventListener('click',e=>{
  if(e.target!==modal)return;
  const r=modal.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
});
window.addEventListener('hashchange',start);
start();
