import {aggregate,day,offset} from './metrics.js';
const $=s=>document.querySelector(s);
const app=$('#app'), modal=$('#modal');
const escape=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>n==null?'—':n.toLocaleString('ru-RU');
const plural=(n,a,b,c)=>n%100>=11&&n%100<=14?c:n%10===1?a:n%10>=2&&n%10<=4?b:c;
const date=(s,options={day:'numeric',month:'short'})=>new Date(s).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow',...options}).replace(/\.$/,'');
const dates=(a,b)=>a===b?date(b):`${a.slice(0,7)===b.slice(0,7)?+a.slice(-2):date(a)} — ${date(b)}`;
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
const bands={high:'Выше среднего',mid:'Средняя',low:'Ниже среднего',none:'Без событий'};
const short={high:'Выше',mid:'Средняя',low:'Ниже',none:'Без событий'};
const badge=w=>`<span class="badge ${w.band}">${bands[w.band]}</span>`;
const avatar=name=>`<span aria-hidden="true" class="avatar a${[...name].reduce((a,c)=>a+c.charCodeAt(0),0)%6}">${escape(name.slice(0,2).toUpperCase())}</span>`;
let data,from,to,last,result,filter='all',selected=null,mode='prs',preset='month',revision=0;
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
  data=null;result=null;selected=null;filter='all';preset='month';modal.close();
  const key=location.hash.slice(1);
  if(!key)return locked();
  if(!/^[\w-]{43}$/.test(key))return locked('Проверьте, что ссылка скопирована целиком.');
  app.innerHTML='<div class="entry" role="status">Открываем отчёт…</div>';
  let bytes;
  try{
    const r=await fetch('./data.enc',{cache:'no-store',credentials:'omit',redirect:'error'});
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
  last=day(data.asOf);
  changePeriod(last.slice(0,7)+'-01',last,'month');
}
function changePeriod(a,b,id){
  from=a<data.since?data.since:a;to=b;preset=id;filter='all';
  result=aggregate(data,from,to);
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
  return `<div class="period"><div class="seg">${options.map(([id,label])=>`<button data-preset="${id}" aria-pressed="${preset===id}">${label}</button>`).join('')}</div>
    <button class="outline" data-action="dates" aria-label="Изменить период, ${dates(from,to)}">${icon('calendar',17)}${dates(from,to)}${icon('down',15)}</button></div>`;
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
    <div class="pr-total"><div class="over">${icon('pr',18)}Создано PR</div><strong>${num(s.total)}</strong></div>
    <div class="breakdown">
    <div class="stripe">${['merged','open','closed'].map(k=>`<i class="${k}" style="flex:${s[k]}"></i>`).join('')}</div>
    <div class="numbers">${[['merged','Принято'],['open','Открыто'],['closed','Без слияния']].map(([k,label])=>`<div><span><i class="dot ${k}"></i>${label}</span><b>${num(s[k])}</b></div>`).join('')}</div></div>
    <div class="trend"><div class="trend-head">Активные участники по дням<span>За период · ${active}</span></div><div class="bars">${days.map(bar).join('')}</div><output hidden></output></div>
  </section>`;
}
function table(){
  const visible=result.team.filter(w=>filter==='all'||w.band===filter);
  const filters=['all',...Object.keys(bands)].map(k=>{
    const count=result.team.filter(w=>k==='all'||w.band===k).length;
    return count?`<button data-filter="${k}" aria-pressed="${k===filter}">${k!=='all'?`<i class="dot ${k}"></i>`:''}${k==='all'?'Все':short[k]} <b>${count}</b></button>`:'';
  }).join('');
  const row=w=>`<button class="trow" data-who="${escape(w.name)}">
    <span class="name">${avatar(w.name)}<strong>${escape(w.name)}</strong></span>
    <span class="index ${w.band}"><b>${num(w.score)}</b><span class="track"><i style="width:${w.score||0}%"></i></span>${badge(w)}</span>
    ${[[w.days.size,'Активных дней'],[w.prs.length,'Создано PR'],[w.reviews.length,'Проверок'],[w.stats.merged,'Принято'],[w.stats.open,'Открыто'],[w.stats.edits,'На правки'],[w.stats.mean,'Строк / PR']].map(([n,label],i)=>`<span class="cell c${i} ${!n?'muted':''}"><small>${label}</small>${num(n)}</span>`).join('')}
    ${icon('right')}</button>`;
  return `<section class="panel"><div class="panel-head"><div><h2>Активность разработчиков</h2><p>${result.active===0?'За этот период нет событий. Индекс не рассчитывается.':result.active===1?'Активен один участник. Для сравнения выберите более длинный период.':'50 — середина команды. В расчёт входят дни активности, PR и ревью.'}</p></div><div class="filters">${filters}</div></div>
    <div class="thead"><span>Разработчик</span><button data-action="help">Индекс активности ${icon('sort',14)} ${icon('info',15)}</button><span>Активных<br>дней</span><span>Создано<br>PR</span><span>Проверок<br>чужих PR</span><span>Принято</span><span>Открыто</span><span>На<br>правки</span><span>Строк<br>на PR</span><span></span></div>
    ${visible.map(row).join('')||'<p class="empty">За этот период нет событий.</p>'}
    <div class="footnote">Статусы PR указаны на момент выгрузки. Выберите разработчика, чтобы увидеть расчёт и список PR.</div>
    </section>`;
}
function team(){
  const s=result.stats;
  return `<div class="title"><h1>Работа команды</h1>${toolbar()}</div>${summary()}
    ${table()}<section class="panel more"><h2>Ревью и размер PR</h2>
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
    <div class="footnote">Ссылки ведут в GitHub. Для просмотра кода нужен доступ к репозиторию.</div></section>`;
}
function detail(w) {
  const s=w.stats;
  return `<div class="return"><button data-action="back">${icon('left')}К команде</button><span>${dates(from,to)} · ${result.active} ${plural(result.active,'участник','участника','участников')} с событиями</span></div>
    <div class="title"><h1>${avatar(w.name)}${escape(w.name)}</h1>${toolbar()}</div>
    <section class="person">
      <div class="scorebox"><div><div class="over">Индекс активности</div><strong>${num(w.score)}</strong>${badge(w)}</div>
      <div class="formula">${w.raw?`<strong>2 × ${w.days.size} + ${w.events} = ${w.raw}</strong><p>Дни активности × 2 + события с лимитом 4 в день</p>
        <p>Ранг по возрастанию ${num(w.rank)} из ${result.active} · индекс ${num(w.score)}</p>`:'Нет событий за период. Индекс не рассчитывается.'}</div>
        <button data-action="help">${icon('info')}Как считаем</button>
      </div>
      ${facts([['Активных дней',w.days.size],['Создано PR',s.total],['Проверок',w.reviews.length],['Принято',s.merged],['Открыто',s.open],['Без слияния',s.closed],
        ['Ждут ревью',s.waiting],['Ждут более суток',s.late],['На правки',s.edits],['Переоткрыто',s.reopened],['Строк в среднем',s.mean],['Медиана строк',s.median]])}
    </section>${list(w)}`;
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
  dialog('Период отчёта',`<form id="range">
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
   <p>Видны только события в GitHub. Встречи, исследования, помощь коллегам и работа до открытия PR сюда не попадают. По индексу нельзя определить часы занятости или качество кода.</p>
   <h3>1. Баллы за каждый день</h3>
   <div class="equation">2 за активный день + до 4 за события</div>
   <p>Событие — создание PR или проверка чужого PR. Несколько опубликованных ревью одного PR одним человеком за день считаем один раз. Например, за 6 PR в один день участник получает 6 баллов. За те же 6 PR в разные дни — 18 баллов.</p>
   <h3>2. Сравнение внутри команды</h3>
   <p>Суммируем баллы за период. Участников с событиями упорядочиваем от меньшего результата к большему. При равенстве даём средний ранг. Участников без событий за период показываем отдельно, без оценки.</p>
   <div class="equation">p = (ранг − 0,5) / число активных<br>Индекс = 50 + 15 × Φ⁻¹(p)</div>
   <p>Φ⁻¹ переводит долю в квантиль стандартного нормального распределения. Округляем индекс до целого в пределах 0–100. При равенстве всех баллов или одном участнике индекс равен 50. В малой команде оценки приблизительны. Индекс может меняться вместе с составом группы.</p>
   <div class="legend"><span class="badge low">0–40 · Ниже</span><span class="badge mid">41–59 · Средняя</span><span class="badge high">60–100 · Выше</span></div>
   <h3>3. Что показывают остальные столбцы</h3>
   <p>Берём PR по дате создания, а проверки по дате отправки ревью. Даты включают обе границы по Москве. Состояние, правки и размер PR фиксируем на дату выгрузки. Последний день может быть неполным.</p>
   <p><b>Принято</b> — изменения слиты. Закрытие без слияния бывает по разным причинам, в том числе из-за замены PR. В «На правки» попадают PR, для которых хотя бы раз запросили изменения. Переоткрытые PR считаем один раз.</p>
   <p><b>Ждут ревью</b> — открытые PR с активным запросом ревью, исключая черновики. Срок ожидания считаем с последнего запроса. <b>Строк на PR</b> — среднее число добавленных и удалённых строк. Эти показатели в индекс не входят.</p>
   <p>В списке есть авторы и ревьюеры за доступные 90 дней. Источники · ${data.repos.map(escape).join(', ')}.</p></div>`);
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
    $('.panel').outerHTML=table();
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
