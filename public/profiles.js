const svg=(box,inside,cls='')=>`<svg aria-hidden="true" class="${cls}" viewBox="${box}" fill="none" xmlns="http://www.w3.org/2000/svg">${inside}</svg>`;
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
function leather(){
  return svg('-51 -51 102 102',`<g stroke="currentColor" stroke-width="3">
    <circle r="49"/>${repeat(3,i=>`<g transform="rotate(${i*120-12})">
    <path d="M0 0 Q-6 -23 14 -47 M0 0 Q18 -23 48 -10"/>
    ${repeat(5,k=>`<path stroke-width="1.6" d="M${3+k*3} ${-6-k*3} Q${7+k*3} -30 ${21+k*6} ${-44+k*5}"/>`)}
    <path d="M5 -31 Q28 -19 40 -28" stroke-width="1.6"/></g>`)}</g>`,'ball');
}
function recentForm(player){
 return ticks(player.recentForm??[]);
}
function ticks(form,count=6){
 return `<span class="ticks" title="${count===1?'Match result':'All time · Latest first'}" aria-label="${count===1?'Result':'Recent form, all time, latest first'}: ${form.slice(0,count).join(' ')||'No games'}">${repeat(count,i=>`<i class="${form[i]||''}">${form[i]||'·'}</i>`)}</span>`;
}
let insights={games:[],versions:[]}, partner=null, profileId=null, versionIndex=null;
const playerName=id=>escapeHtml(insights.names?.[id]??catalogue.find(p=>p.id===id)?.name??'Unknown');
const dateLabel=date=>new Date(date).toLocaleDateString('en-GB',{timeZone:'Europe/Lisbon',day:'2-digit',month:'short',year:'numeric'});
const periodLabel=()=> $('generation').value ? $('generation').selectedOptions[0].textContent : $('season').selectedOptions[0]?.textContent||'All time';
function recent(id,games){
 const form=[];
 for(const g of games){
   const a=g.a.includes(id);
   if(!a&&!g.b.includes(id))continue;
   const diff=(a?1:-1)*(g.x-g.y);
   form.push(diff>0?'W':diff<0?'L':'D');
 }
 return form;
}
function partnerships(id){
 const withTeam=new Map(),against=new Map();
 for(const g of insights.games){
   const a=g.a.includes(id);
   if(!a&&!g.b.includes(id))continue;
   const diff=(a?1:-1)*(g.x-g.y);
   for(const [team,map] of [[a?g.a:g.b,withTeam],[a?g.b:g.a,against]]){
     for(const other of team){
       if(other===id)continue;
       const s=map.get(other)||{id:other,games:0,w:0,l:0};
       s.games++;s.w+=diff>0;s.l+=diff<0;map.set(other,s);
     }
   }
 }
 function best(title,map,key,unit){
   const list=[...map.values()],max=Math.max(0,...list.map(p=>p[key]));
   const winners=list.filter(p=>p[key]===max&&max>0);
   return `<div class="pair"><span>${title}</span><b>${winners.length?winners.map(p=>`<a href="#player-${p.id}">${playerName(p.id)}</a>`).join(', '):'—'}</b><small>${max?max+' '+unit+(max===1?'':unit==='loss'?'es':'s'):''}</small></div>`;
 }
 return best('Most games together',withTeam,'games','game')+best('Most wins together',withTeam,'w','win')+best('Most frequent opponent',against,'games','game')+best('Most losses against',against,'l','loss');
}
function trend(id){
 const ids=partner?[id,partner]:[id];
 const series=ids.map(()=>[]);
 const labels=[];
 const last=new Map();
 for(const event of insights.versions){
   if(!ids.some(key=>event.ratings[key]!=null))continue;
   ids.forEach((key,j)=>{
     if(event.ratings[key]!=null)last.set(key,event.ratings[key]);
     series[j].push(last.get(key)??null);
   });
   const kind={legacy:'Legacy',voting:'Voted',initial:'Opening',admin:'Edit',manual:'Initial',vote:'Vote'}[event.kind]||'Update';
   labels.push(kind+' · '+dateLabel(event.date));
 }
 const title='<h2>Rating history</h2>';
 if(!labels.length)return title+'<p>No verified rating history.</p>';
 const numbers=series.flat().filter(x=>x!=null);
 const low=Math.min(...numbers),range=Math.max(1,Math.max(...numbers)-low);
 const width=Math.max(520,labels.length*165),active=Math.min(versionIndex??labels.length-1,labels.length-1);
 const lines=series.map((values,j)=>{
   const points=values.map((v,i)=>v==null?null:[(i+.5)*width/labels.length,148-114*(v-low)/range,i]).filter(Boolean);
   return `<g class="series${j}"><polyline points="${points.map(([x,y])=>x+','+y).join(' ')}" fill="none" stroke="currentColor" stroke-width="3"/>
   ${points.map(([x,y,i])=>`<circle class="${i===active?'highlight':''}" data-point="${i}" cx="${x}" cy="${y}" r="6" fill="currentColor"/>${j?'':`<text x="${x}" y="${y-15}" text-anchor="middle">${ratingText(values[i])}</text>`}`).join('')}</g>`;
 }).join('');
 return `${title}<p class="note">All time · Select a rating version</p><div class="plot-scroll"><div class="plot" style="min-width:${labels.length*116}px">
 <svg viewBox="0 0 ${width} 176" aria-hidden="true"><path d="M0 34H${width} M0 91H${width} M0 148H${width}" stroke="var(--line)" stroke-dasharray="3 5"/>${lines}</svg>
 <div class="versions">${labels.map((label,i)=>`<button data-version="${i}" aria-pressed="${i===active}">${label}</button>`).join('')}</div></div></div>
 <div class="values" aria-live="polite">${ids.map((k,j)=>`<div class="series${j}">${playerName(k)} <b data-values="${series[j].map(ratingText).join(',')}">${ratingText(series[j][active])}</b></div>`).join('')}</div>`;
}
function sharedGames(id){
 let together=0,against=0,wins=0,duels=0;
 const rows=insights.games.map((g,i)=>{
   const a=g.a.includes(id);
   if(!a&&!g.b.includes(id))return '';
   const own=a?g.x:g.y,other=a?g.y:g.x;
   const result=own===other?'D':own>other?'W':'L';
   const same=(a?g.a:g.b).includes(partner);
   if(partner!==null){
     if(!same&&!(a?g.b:g.a).includes(partner))return '';
     if(same){together++;wins+=result==='W'}
     else{against++;duels+=result==='W'}
   }
   return `<button data-report="${i}">${ticks([result],1)}<span>${dateLabel(g.date)}</span><small>${partner===null?(a?'Team A':'Team B'):same?'Together':'Opposed'}</small><b>${own} – ${other}</b><span aria-hidden="true">→</span></button>`;
 }).join('');
 return `<section class="logbook"><h2>${partner===null?'Match history':'Shared games'}</h2>
 <p class="note">${periodLabel()} · ${playerName(id)}’s score first</p>
 ${partner===null?'':`<div class="duels"><span>Wins together <b>${wins} / ${together}</b></span><span>Wins against <b>${duels} / ${against}</b></span></div>`}
 ${rows||'<p>No games in this period.</p>'}</section>`;
}
function profileOptions(){
 return catalogue.filter(p=>p.id!==profileId).sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<option value="${p.id}" ${partner===p.id?'selected':''}>${escapeHtml(p.name)}</option>`).join('');
}
function renderProfile(){
 const p=catalogue.find(x=>x.id===profileId);
 const root=$('view-profile');
 if(!p){root.rendered=null;root.innerHTML='<p>Player unavailable in this period.</p>';return}
 if(!catalogue.some(x=>x.id===partner))partner=null;
 const form=recent(p.id,insights.games);
 let best=0,run=0;
 for(const f of form){run=f==='W'?run+1:0;best=Math.max(best,run)}
 const stats=[['Rating',ratingCell(p)],['Played',p.games],['W / D / L',[p.wins,p.draws,p.losses].join(' / ')],['Win rate',p.winRate==null?'—':p.winRate.toFixed(1)+'%'],['Goal diff.',p.goalDifference],['Best win streak',best],['Recent form',recentForm(p)]];
 const initial=escapeHtml(p.name.split(/\s+/).map(n=>n[0]).slice(0,2).join(''));
 const html=`<div class="cover">${leather()}</div>
 <div class="identity"><div class="portrait">${initial}</div><h1>${escapeHtml(p.name)}</h1><button class="button secondary" id="compare" ${catalogue.length<2?'disabled':''}>Compare players</button></div>
 <div class="numbers">${stats.map(([label,v])=>`<div><small>${label}</small><strong>${v}</strong></div>`).join('')}</div>
 <label class="overlay">Explore with <select id="partner"><option value="">Just ${escapeHtml(p.name)}</option>${profileOptions()}</select></label>
 <div class="details"><section class="trend">${trend(p.id)}</section>${sharedGames(p.id)}</div>
 <section class="connections"><h2>On the pitch</h2><p class="note">${periodLabel()} · All players tied for first are shown</p>${partnerships(p.id)}</section>`;
 const focus=document.activeElement;
 if(root.rendered===html)return;
 root.innerHTML=html;root.rendered=html;
 if(focus.id==='partner')$('partner').focus({preventScroll:true});
 const plot=root.querySelector('.plot-scroll');
 if(plot)plot.scrollLeft=plot.scrollWidth;
}
function comparison(other){
 const p=catalogue.find(x=>x.id===profileId),q=catalogue.find(x=>x.id===other);
 if(!p||!q)return;
 $('compare-content').innerHTML=`<h2>${escapeHtml(p.name)}</h2><label>Compare with <select id="rival">${profileOptions()}</select></label>
 <dl>${[['Rating','rating'],['Played','games'],['Wins','wins'],['Draws','draws'],['Losses','losses'],['Goal difference','goalDifference']].map(([label,key])=>`<div><dd>${key==='rating'?ratingText(p[key]):p[key]}</dd><dt>${label}</dt><dd>${key==='rating'?ratingText(q[key]):q[key]}</dd></div>`).join('')}</dl>`;
 $('rival').value=other;
 if(!$('compare-dialog').open)$('compare-dialog').showModal();
 $('rival').focus();
}
document.addEventListener('change',e=>{
 if(e.target.id==='partner'){partner=e.target.value||null;versionIndex=null;renderProfile()}
 if(e.target.id==='rival')comparison(e.target.value);
});
document.addEventListener('click',e=>{
 const button=e.target.closest('button');
 if(!button)return;
 if(button.id==='compare')comparison(partner||catalogue.find(x=>x.id!==profileId)?.id);
 const {version,report}=button.dataset;
 if(version!=null){
   versionIndex=Number(version);
   document.querySelectorAll('[data-version]').forEach(x=>x.setAttribute('aria-pressed',x===button));
   document.querySelectorAll('[data-values]').forEach(x=>x.textContent=x.dataset.values.split(',')[versionIndex]);
   document.querySelectorAll('[data-point]').forEach(x=>x.classList.toggle('highlight',x.dataset.point===version));
 }
 if(report!=null){
   historyPage=Math.floor(Number(report)/12);
   selectedMatch=insights.games[report].id;
   location.hash='history';
 }
});
