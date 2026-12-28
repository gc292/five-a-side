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
function records(id,opposed=false){
 const map=new Map();
 for(const g of insights.games){
   const a=g.a.includes(id);
   if(!a&&!g.b.includes(id))continue;
   const diff=(a?1:-1)*(g.x-g.y);
   for(const other of a!==opposed?g.a:g.b){
     if(other===id)continue;
     const s=map.get(other)||{id:other,games:0,w:0,l:0};
     s.games++;s.w+=diff>0;s.l+=diff<0;map.set(other,s);
   }
 }
 return map;
}
const winPct=p=>(100*p.w/p.games).toFixed(1)+'%';
function partnerships(id){
 const withTeam=records(id),against=records(id,true);
 function best(title,map,low=false){
   const eligible=[...map.values()].filter(p=>p.games>=6);
   const max=(low?Math.min:Math.max)(...eligible.map(p=>p.w/p.games));
   const winners=eligible.filter(p=>p.w/p.games===max);
   return '<div class="pair"><span>'+title+'</span><b>'+ (winners.map(p=>
     '<button class="text-button" data-partner="'+p.id+'">'+playerName(p.id)+' · '+winPct(p)+' ('+p.games+' GP)</button>').join('<br>')||'—')+'</b></div>';
 }
 return best('Best partnership',withTeam)+best('Nemesis',against,true)+best('Best record against',against);
}
function matrix(id,opposed=false){
 const ids=[id,...catalogue.map(p=>p.id).filter(k=>k!==id)];
 const dialog=$('matrix');
 if(!catalogue.length)return;
 const names=new Map(catalogue.map(p=>[p.id,p.name.replace(/\s+/g,'').toUpperCase()]));
 const short=k=>{
   const name=names.get(k);
   let size=2;
   while(size<name.length && ids.some(j=>j!==k && names.get(j).startsWith(name.slice(0,size))))size++;
   return escapeHtml(name.slice(0,size));
 };
 dialog.innerHTML=`<div class="dialog-head"><h2>Partnerships</h2><button class="icon-button" aria-label="Close" data-dismiss>×</button></div>
 <div class="modes"><button data-side="0" aria-pressed="${!opposed}">Together</button><button data-side="1" aria-pressed="${opposed}">Against</button></div>
 <p class="note">${periodLabel()} · Each row shows that player’s win rate. Grey cells show progress towards six games.</p>
 <div id="pair-info" aria-live="polite">Select a pairing to compare players.</div>
 <div class="matrix-scroll"><table><thead><tr><th>Player</th>${ids.map(k=>`<th scope="col" title="${playerName(k)}">${short(k)}</th>`).join('')}</tr></thead><tbody>
 ${ids.map(a=>{
   const map=records(a,opposed);
   return `<tr><th scope="row">${playerName(a)}</th>${ids.map(b=>{
     if(a===b)return '<td>—</td>';
     const t=map.get(b)||{games:0,w:0,l:0};
     const rate=t.w/t.games;
     const level=t.games<6?'':rate>=.65?'strong':rate>=.5?'good':rate>=.35?'fair':'low';
     const label=level?winPct(t):t.games+'/6';
     return `<td><button class="${level}" data-duo="${a},${b}" aria-label="${playerName(a)} ${opposed?'against':'with'} ${playerName(b)}, ${label}, ${t.games} games">${label}${level?'<small>'+t.games+' GP</small>':''}</button></td>`;
   }).join('')}</tr>`;
 }).join('')}</tbody></table></div>`;
 dialog.onclick=e=>{
   const btn=e.target.closest('button');
   if(!btn)return;
   if(btn.hasAttribute('data-dismiss'))return dialog.close();
   if(btn.dataset.side){
     matrix(id,btn.dataset.side==='1');
     dialog.querySelector('[aria-pressed=true]').focus();return;
   }
   if(btn.dataset.duo){
     const [a,b]=btn.dataset.duo.split(','),t=records(a,opposed).get(b)||{games:0};
     dialog.querySelectorAll('[data-duo]').forEach(x=>x.setAttribute('aria-pressed',x===btn));
     $('pair-info').innerHTML=`${playerName(a)} ${opposed?'vs':'+'} ${playerName(b)} · ${t.games<6?(6-t.games)+' more needed':t.w+' W / '+(t.games-t.w-t.l)+' D / '+t.l+' L'} <button class="text-button">Compare →</button>`;
     $('pair-info').querySelector('button').onclick=()=>{
       dialog.close();history.pushState(null,'','#player-'+a);
       profileId=a;partner=b;versionIndex=null;setView('profile');window.scrollTo(0,0);
     };
   }
 };
 if(!dialog.open)dialog.showModal();
}
let showRank=false;
function progression(){
 const last=new Map(),events=[];
 for(const event of insights.versions){
   for(const [id,v] of Object.entries(event.ratings))if(v!=null)last.set(id,v);
   if($('season').value!=='all' && $('season').value && event.year!==+$('season').value)continue;
   if($('generation').value==='1' && event.kind!=='legacy')continue;
   if($('generation').value==='2' && event.kind==='legacy')continue;
   events.push({...event,ratings:Object.fromEntries(last)});
 }
 return events;
}
function trend(id){
 const ids=partner?[id,partner]:[id];
 const series=ids.map(()=>[]);
 const labels=[];
 const last=new Map();
 const fmt=v=>showRank?(v==null?'—':'#'+v):ratingText(v);
 for(const event of progression()){
   if(!ids.some(key=>event.ratings[key]!=null))continue;
   ids.forEach((key,j)=>{
     if(event.ratings[key]!=null)last.set(key,event.ratings[key]);
     const v=last.get(key);
     series[j].push(showRank&&v!=null?1+Object.values(event.ratings).filter(x=>x>v).length:v??null);
   });
   const kind={legacy:'Legacy',voting:'Voted',initial:'Opening',admin:'Edit',manual:'Initial',vote:'Vote'}[event.kind]||'Update';
   labels.push(kind+' · '+dateLabel(event.date));
 }
 const title=`<h2>Progression</h2><div class="modes"><button data-rank="0" aria-pressed="${!showRank}">Rating</button><button data-rank="1" aria-pressed="${showRank}">Rank</button></div>`;
 if(!labels.length)return title+'<p>No verified rating history.</p>';
 const numbers=series.flat().filter(x=>x!=null);
 const low=Math.min(...numbers),range=Math.max(1,Math.max(...numbers)-low);
 const width=Math.max(520,labels.length*165),active=Math.min(versionIndex??labels.length-1,labels.length-1);
 const lines=series.map((values,j)=>{
   const points=values.map((v,i)=>v==null?null:[(i+.5)*width/labels.length,showRank?34+114*(v-low)/range:148-114*(v-low)/range,i]).filter(Boolean);
   return `<g class="series${j}"><polyline points="${points.map(([x,y])=>x+','+y).join(' ')}" fill="none" stroke="currentColor" stroke-width="3"/>
   ${points.map(([x,y,i])=>`<circle class="${i===active?'highlight':''}" data-point="${i}" cx="${x}" cy="${y}" r="6" fill="currentColor"/>${j?'':`<text x="${x}" y="${y-15}" text-anchor="middle">${fmt(values[i])}</text>`}`).join('')}</g>`;
 }).join('');
 return `${title}<p class="note">${periodLabel()} · ${showRank?"Rank among known ratings":"Select a rating version"}</p><div class="plot-scroll"><div class="plot" style="min-width:${labels.length*116}px">
 <svg viewBox="0 0 ${width} 176" aria-hidden="true"><path d="M0 34H${width} M0 91H${width} M0 148H${width}" stroke="var(--line)" stroke-dasharray="3 5"/>${lines}</svg>
 <div class="versions">${labels.map((label,i)=>`<button data-version="${i}" aria-pressed="${i===active}">${label}</button>`).join('')}</div></div></div>
 <div class="values" aria-live="polite">${ids.map((k,j)=>`<div class="series${j}">${playerName(k)} <b data-values="${series[j].map(fmt).join(',')}">${fmt(series[j][active])}</b></div>`).join('')}</div>`;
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
 const verified=progression().map(e=>e.ratings[p.id]).filter(v=>v!=null);
 const peak=p.games>=6&&verified.length?ratingText(Math.max(...verified)):'—';
 const win=insights.games.filter(g=>(g.a.includes(p.id)&&g.x>g.y)||(g.b.includes(p.id)&&g.y>g.x))
   .sort((a,b)=>Math.abs(b.x-b.y)-Math.abs(a.x-a.y))[0];
 const media=insights.profiles?.[p.id]||{};
 const image=field=>`<img alt="" src="${escapeHtml(footballUrl('/api/profile/image?id='+p.id+'&field='+field+'&v='+media.revision))}">`;
 const stats=[['Rating',ratingCell(p)],['Played',p.games],['W / D / L',[p.wins,p.draws,p.losses].join(' / ')],['Win rate',p.winRate==null?'—':p.winRate.toFixed(1)+'%'],['Goal diff.',p.goalDifference],['Peak rating',peak],['Recent form',recentForm(p)]];
 const initial=escapeHtml(p.name.split(/\s+/).map(n=>n[0]).slice(0,2).join(''));
 const html=`<div class="cover">${media.banner?image('banner'):leather()}${media.shirt?'<strong class="jersey">'+media.shirt+'</strong>':''}</div>
 <div class="identity"><div class="portrait">${media.portrait?image('portrait'):initial}</div><h1>${escapeHtml(p.name)}</h1><button class="button secondary" id="edit-profile">Edit profile</button><button class="button secondary" id="compare" ${catalogue.length<2?'disabled':''}>Compare players</button></div>
 <div class="numbers">${stats.map(([label,v])=>`<div><small>${label}</small><strong>${v}</strong></div>`).join('')}</div>
 <label class="overlay">Explore with <select id="partner"><option value="">Just ${escapeHtml(p.name)}</option>${profileOptions()}</select></label>
 <div class="details"><section class="trend">${trend(p.id)}</section>
 <section class="connections"><h2>On the pitch</h2><p class="note">${periodLabel()} · Win rate over 6+ shared games</p>${partnerships(p.id)}
 <button id="open-matrix" class="text-button">Explore partnerships →</button></section></div>
 <div class="details"><section><h2>Personal records</h2>${p.games<6?'<p class="note">Available after six games in this period.</p>':
 `<div class="pair"><span>Longest winning streak</span><b>${best} ${best===1?'win':'wins'}</b></div>
 <div class="pair"><span>Biggest win</span><b>${win?'Game '+win.id+' · '+Math.max(win.x,win.y)+'–'+Math.min(win.x,win.y):'—'}</b></div>`}</section>${sharedGames(p.id)}</div>`;
 const focus=document.activeElement;
 if(root.rendered===html)return;
 root.innerHTML=html;root.rendered=html;
 if(invitation?.id===profileId&&!invitation.shown&&!$('profile-dialog').open){invitation.shown=true;editProfile()}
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
 if(button.id==='open-matrix')matrix(profileId);
 if(button.id==='players-matrix'&&catalogue.length)matrix(catalogue[0].id);
 if(button.id==='edit-profile')editProfile();
 if(button.dataset.partner){partner=button.dataset.partner;versionIndex=null;renderProfile();$('partner').focus()}
 if(button.dataset.rank){showRank=button.dataset.rank==='1';renderProfile();document.querySelector('.trend [aria-pressed=true]')?.focus({preventScroll:true})}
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

// Keep invitation secrets out of request URLs and browser history.
let invitation=null;
function readInvitation(){
 const match=location.hash.match(/^#activate-([0-9]+)-([a-f0-9]{64})$/);
 if(!match)return;
 invitation={id:match[1],token:match[2]};
 history.replaceState(null,'','#player-'+match[1]);
}
readInvitation();
window.addEventListener('hashchange',readInvitation);
async function crop(file,field){
 if(file.size>10*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Use a JPG, PNG or WebP under 10 MB.');
 const img=await createImageBitmap(file);
 const canvas=document.createElement('canvas');
 const [w,h]=field==='portrait'?[384,384]:[1440,320];
 canvas.width=w;canvas.height=h;
 const scale=Math.max(w/img.width,h/img.height);
 const ctx=canvas.getContext('2d');
 ctx.drawImage(img,(w-img.width*scale)/2,(h-img.height*scale)/2,img.width*scale,img.height*scale);
 img.close();
 return canvas.toDataURL('image/jpeg',.88).split(',')[1];
}
function editProfile(){
 const id=profileId,media=insights.profiles?.[id]||{};
 const dialog=$('profile-dialog'),form=$('profile-form'),pass=$('profile-password'),access=$('profile-access');
 const activating=invitation?.id===id;
 form.reset();
 $('profile-title').textContent='Edit '+catalogue.find(p=>p.id===id).name;
 $('shirt').value=media.shirt??'';
 access.disabled=activating;
 const submit=$('profile-submit');
 access.onchange=()=>{
   const invite=access.value==='invite',admin=access.value!=='owner';
   $('profile-fields').hidden=invite;
   $('profile-help').textContent=invite?'Share the new link privately. It replaces any unused invitation. Redeeming it sets a new player password.':
   (activating?'Choose a password of at least 12 characters. ':admin?'':'First time? Ask the organizer for a private invitation. ')+'Photos are public and cropped from the centre.';
   $('password-label').textContent=admin?'Management password':activating?'New player password':'Player password';
   pass.autocomplete=activating?'new-password':'off';
   pass.minLength=activating?12:1;
   pass.value='';$('profile-error').textContent='';
   $('link-wrap').hidden=true;$('invite-link').value='';
   submit.disabled=false;submit.textContent=invite?'Create private link':'Save profile';
 };
 access.onchange();
 dialog.onclose=()=>{form.reset();$('invite-link').value=''};
 form.onsubmit=async e=>{
   e.preventDefault();
   const invite=access.value==='invite';
   const payload={id,password:pass.value,admin:access.value==='admin',revision:media.revision??0,shirt:$('shirt').value?Number($('shirt').value):null};
   if(activating)payload.token=invitation.token;
   submit.disabled=true;access.disabled=true;
   $('profile-error').textContent='';
   try{
     if(invite){
       const data=await api('/api/profile/invite',{id,password:pass.value});
       $('link-wrap').hidden=false;
       $('invite-link').value=location.href.split('#')[0]+'#activate-'+id+'-'+data.token;
       $('invite-link').select();pass.value='';return;
     }
     for(const field of ['portrait','banner']){
       const file=$(field+'-file').files[0];
       if($(field+'-clear').checked)payload[field]=null;
       else if(file)payload[field]=await crop(file,field);
     }
     await api('/api/profile/save',payload);
     if(activating)invitation=null;
     dialog.close();await refresh();toast('Profile saved.');
   }catch(error){$('profile-error').textContent=error.message}
   finally{submit.disabled=false;access.disabled=activating}
 };
 dialog.showModal();
}
