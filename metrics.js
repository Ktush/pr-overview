const dayMs = 86400000;
export const day = iso => new Date(Date.parse(iso) + 10800000).toISOString().slice(0,10);
export const offset = (iso, n) => new Date(Date.parse(iso) + n*dayMs).toISOString().slice(0,10);

// Approximate the standard normal CDF and invert it by bisection.
function cdf(z) {
  const x = Math.abs(z);
  const t = 1 / (1 + 0.2316419*x);
  const q = 0.3989422804014327*Math.exp(-0.5*x*x)*t*
    (0.31938153+t*(-0.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return z < 0 ? q : 1-q;
}
export function indexFor(rank, count) {
  if (!count) return null;
  const quantile = (rank-0.5)/count;
  let low=-6, high=6;
  for (let i=0;i<30;i++) {
    const mid=(low+high)/2;
    if(cdf(mid)<quantile) low=mid;
    else high=mid;
  }
  return Math.max(0,Math.min(100,Math.round(50+15*(low+high)/2)));
}
export function totals(prs, asOf) {
  const lines=prs.map(p=>p.added+p.removed).sort((a,b)=>a-b);
  const half=Math.floor(lines.length/2);
  const count=f=>prs.filter(f).length;
  const waiting=p=>p.state==='OPEN' && !p.draft && p.requests>0;
  return {
    total:prs.length, open:count(p=>p.state==='OPEN'), merged:count(p=>p.state==='MERGED'),
    closed:count(p=>p.state==='CLOSED'), waiting:count(waiting),
    late:count(p=>waiting(p)&&p.requested && Date.parse(asOf)-Date.parse(p.requested)>dayMs),
    edits:count(p=>p.reviews.some(r=>r[1]==='CHANGES_REQUESTED')),
    reopened:count(p=>p.reopened.length>0),
    mean:lines.length?Math.round(lines.reduce((a,b)=>a+b,0)/lines.length):null,
    median:lines.length?(lines.length%2?lines[half]:(lines[half]+lines[half-1])/2):null
  };
}
export function aggregate(data, from, to) {
  const people=new Map(), daily=new Map(), created=[];
  for(let d=from;d<=to;d=offset(d,1)) daily.set(d,0);
  function person(name) {
    if(!people.has(name))people.set(name,{name,prs:[],reviews:[],days:new Map()});
    return people.get(name);
  }
  function record(who,d) {
    const prev=who.days.get(d)||0;
    if(!prev)daily.set(d,daily.get(d)+1);
    who.days.set(d,prev+1);
  }
  const seen=new Set();
  const last=day(data.asOf);
  for (const p of data.rows) {
    const date=day(p.date);
    if(date>=data.since && date<=last) {
      if(p.user) person(p.user);
      if(daily.has(date)) {
        created.push(p);
        if(p.user) {
          const who=person(p.user);
          who.prs.push(p);
          record(who,date);
        }
      }
    }
    for (const [user,status,stamp] of p.reviews) {
      if(!user || user===p.user || status==='PENDING' || !stamp) continue;
      const d=day(stamp);
      if(d<data.since || d>last) continue;
      const who=person(user);
      if(!daily.has(d)) continue;
      const id=[user,p.repo,p.id,d].join('/');
      if(seen.has(id)) continue;
      seen.add(id);
      who.reviews.push({p,date:d});
      record(who,d);
    }
  }
  const team=[...people.values()];
  for (const who of team) {
    who.reviews.sort((a,b)=>b.date.localeCompare(a.date));
    who.stats=totals(who.prs,data.asOf);
    who.events=[...who.days.values()].reduce((a,n)=>a+Math.min(n,4),0);
    who.raw=2*who.days.size+who.events;
  }
  team.sort((a,b)=>b.raw-a.raw || a.name.localeCompare(b.name,'en'));
  const active=team.filter(w=>w.raw>0).length;
  for(let i=0;i<team.length;){
    let j=i+1;
    while(j<team.length && team[j].raw===team[i].raw)j++;
    const rank=active-(i+j-1)/2;
    for(let k=i;k<j;k++) {
      const who=team[k];
      who.rank=who.raw ? rank : null;
      who.score=who.raw ? indexFor(rank,active) : null;
      who.band=!who.raw?'none':who.score>=60?'high':who.score<=40?'low':'mid';
    }
    i=j;
  }
  return {team,active,daily,stats:totals(created,data.asOf)};
}
