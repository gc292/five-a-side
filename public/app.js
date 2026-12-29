'use strict';
function footballUrl(path) {
  const url = new URL('api.php', document.baseURI);
  const [route, query] = path.split('?', 2);
  url.searchParams.set('route', route);
  for (const [key, value] of new URLSearchParams(query || '')) url.searchParams.set(key, value);
  return url.href;
}
const $ = id => document.getElementById(id);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let comparisonOptions = [];
let editRatingTarget = null, editingRating = false;
let historyMatches = [], deleteGameTarget = null, deletingGame = false;
let players = [], selected = new Set(), view = 'matchday', division = null, generatedIds = '', busy = false, loading = false, historyPage = 0, teamSize = 5, votingConfigured = false, adminConfigured = false, removeTarget = null, toastTimer;
try { const ids = JSON.parse(localStorage.getItem('football-attendance') || '[]'); if (Array.isArray(ids)) selected = new Set(ids.map(String)); } catch {}
function remember() { try { localStorage.setItem('football-attendance', JSON.stringify([...selected])); } catch {} }
function toast(message) { $('toast').textContent = message; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 5000); }
function connection(message, error = false) { document.querySelector('.status-line').hidden=!error; $('connection').textContent = message; document.querySelector('.status-line').classList.toggle('error', error); }
async function api(path, body) {
  const response = await fetch(footballUrl(path), {method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', headers: body === undefined ? {} : {'Content-Type':'application/json'}, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(path.includes("rating-polls") || path.endsWith("/vote") ? 45000 : 20000)});
  const data = await response.json();
  if (!response.ok) { const error = new Error(data.error || 'The server could not complete the request.'); error.status = response.status; throw error; }
  return data;
}
let showForm=false;
$('form-toggle').onclick=()=>{
 showForm=!showForm;$('form-toggle').setAttribute('aria-pressed',showForm);
 $('form-toggle').textContent='Recent form '+(showForm?'✓':'+');renderRoster();
};
function renderRoster() {
  const focusedPlayer = document.activeElement?.dataset?.player;
  const list = sortedTeam(players);
  $('roster-count').textContent = players.length;
  $('player-grid').innerHTML =
    list
      .map((p) => {
        const playing = selected.has(p.id);
        const pending = p.ratingReady === false;
        const name = escapeHtml(p.name);
        const rating = pending ? 'Awaiting votes' : p.rating.toFixed(1) + ' <span>RATING</span>';
        return `<button class="player-card ${playing ? 'selected' : ''}" data-player="${p.id}"
        ${pending ? 'disabled' : ''} aria-pressed="${playing}"
        aria-label="${name}, rating ${p.rating}, ${playing ? 'playing' : 'not selected'}">
      <span class="selection-check" aria-hidden="true">✓</span>
      <span class="avatar" aria-hidden="true">${escapeHtml(p.name.slice(0, 2).toUpperCase())}</span>
      <span class="player-name">${name}</span>
      <span class="player-meta">
        <span class="rating">${rating}</span>
        <span>${p.allTimeGames} ${p.allTimeGames === 1 ? 'game' : 'games'}</span>
      </span>
      ${showForm ? recentForm(p) : ''}
    </button>`;
      })
      .join('') || '<p class="empty">No players found.</p>';
  renderSelection();
  if (focusedPlayer)
    $('player-grid').querySelector(`[data-player="${focusedPlayer}"]`)?.focus({ preventScroll: true });
}
let previewTimer,
  previewRevision = 0;
function renderSelection(force = false) {
  const count = selected.size;
  $('selection-hint').textContent = count < 10 ? `${10 - count} needed` : `5 v 5 · ${count - 10} subs`;
  const signature = JSON.stringify(
    players.filter((p) => selected.has(p.id)).map((p) => [p.id, p.rating, p.name]),
  );
  if (!force && generatedIds === signature) return;
  generatedIds = signature;
  clearTimeout(previewTimer);
  const revision = ++previewRevision;
  division = null;
  comparisonOptions = [];
  $('results').hidden = true;
  $('retry-teams').hidden = true;
  $('team-status').textContent =
    count < 10
      ? 'Select ten players to see teams.'
      : count > 32
        ? 'Choose up to 32 players.'
        : 'Balancing teams…';
  if (count < 10 || count > 32) return;
  const playerIds = [...selected];
  previewTimer = setTimeout(async () => {
    try {
      const data = await api('/api/teams/preview', { playerIds });
      if (revision !== previewRevision) return;
      comparisonOptions = data.options.map((o, index) => ({
        ...o,
        index,
        playerIds,
        label: 'Option ' + (index + 1),
      }));
      division = comparisonOptions[0];
      renderTeams();
    } catch (e) {
      if (revision !== previewRevision) return;
      $('team-status').textContent = e.message;
      $('retry-teams').hidden = false;
    }
  }, 150);
}
$('retry-teams').onclick = () => renderSelection(true);
function togglePlayer(id) {
  if (busy || players.find((p) => p.id === id)?.ratingReady === false) return;
  selected.has(id) ? selected.delete(id) : selected.add(id);
  remember();
  renderRoster();
}
function sortedTeam(team) {
  return [...team].sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
}
function averageRating(team) {
  return team.length ? team.reduce((sum, p) => sum + p.rating, 0) / team.length : 0;
}
function averageDifference(option) {
  return Math.abs(averageRating(option.teamA) - averageRating(option.teamB));
}
function renderTeams() {
  $('team-status').textContent = '';
  $('retry-teams').hidden = true;
  $('results').hidden = false;
  const option = division,
    base = comparisonOptions[0];
  $('division-label').textContent = option.id ? 'Saved teams #' + option.id : '';
  $('log-generated').disabled = !!option.logged;
  $('options').innerHTML = comparisonOptions
    .map((o) => `<button data-option="${o.index}" aria-pressed="${o === option}">${o.label}</button>`)
    .join('');
  const move = (id, side) => {
    if (!base || base === option) return '';
    const from = base.teamA.some((p) => p.id === id)
      ? 'A'
      : base.teamB.some((p) => p.id === id)
        ? 'B'
        : 'bench';
    return from === side ? '' : `<small>from ${from}</small>`;
  };
  const team = (
    side,
  ) => `<section class="lineup"><div class="team-heading"><h3>Team ${side}</h3><div class="mean">${averageRating(option['team' + side]).toFixed(3)}</div></div>
   ${sortedTeam(option['team' + side])
     .map(
       (p) =>
         `<a href="#player-${p.id}"><span>${escapeHtml(p.name)}${move(p.id, side)}</span><b>${ratingText(p.rating)}</b></a>`,
     )
     .join('')}</section>`;
  $('team-cards').innerHTML =
    `<div class="split">${team('A')}<span class="gap">Gap ${averageDifference(option).toFixed(3)}</span>${team('B')}</div>
  <div class="subs">Substitutes · ${option.substitutes.map(escapeHtml).join(' · ') || 'None'}</div>
  ${base && base !== option ? '<p class="roster-note">Moves relative to ' + escapeHtml(base.label) + '</p>' : ''}`;
}
$('options').onclick = (e) => {
  const id = e.target.closest('button')?.dataset.option;
  const next = comparisonOptions[id];
  if (!next || busy) return;
  division = next;
  renderTeams();
  $('options').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
};
async function logOption() {
  if (!division || busy) return;
  const option = division;
  busy = true;
  $('log-generated').disabled = true;
  try {
    if (!option.id) {
      const { playerIds, index, teamA, teamB } = option;
      const snapshot = (team) => team.map(({ id, rating }) => ({ id, rating }));
      const saved = await api('/api/teams/save', {
        playerIds,
        index,
        teamA: snapshot(teamA),
        teamB: snapshot(teamB),
      });
      option.id = saved.id;
    }
    if (division === option && view === 'matchday') await openGame(option.id);
    else toast('Saved teams #' + option.id);
  } catch (e) {
    toast(e.message);
    if (e.status === 409) await refresh();
  } finally {
    busy = false;
    if (division) renderTeams();
  }
}
let catalogue = [],
  currentSeason,
  remaining;
function periodQuery() {
  const year = $('season').value;
  return year ? 'season='+year+(year==='2026' && $('generation').value ? '&generation='+$('generation').value : '') : '';
}
function activePeriod() {
  return !currentSeason || (currentSeason === $('season').value && !$('generation').value);
}
function livePeriod() { return activePeriod() || $('season').value==='all'; }
function showPeriod() {
  $('period').hidden = view==='matchday';
  $('edition').textContent=currentSeason?'Season '+currentSeason:'';
  $('season').hidden=!currentSeason;
  $('profile-back').hidden=view!=='profile';
  $('page-title').hidden=view==='profile';
  $('page-title').textContent=view==='history'?'Games':view==='players'?'Players':'';

  $('generation').hidden = $('season').value!=='2026';
  const live=livePeriod();
  $('catalogue-add').hidden = !live;
  const progress=view==='players' && live && remaining!=null;

  $('cycle-progress').hidden=$('cycle-count').hidden=!progress;
  if(progress){
    const completed=10-remaining;
    $('cycle-progress').value=completed;
    $('cycle-count').textContent=completed+' / 10';
  }
  $('countdown').textContent = progress
    ? 'Next rating update in '+remaining+(remaining===1?' game':' games')
    : view==='players' && $('season').value==='2026' && $('generation').value!=='1'
      ? 'Rating changes include voting.' : '';
  $('rating-cycle').hidden=!$('countdown').textContent;
}
function ratingText(n) { return n == null ? '—' : n.toFixed(1); }
function ratingCell(p) {
  if (p.ratingReady === false && livePeriod()) return 'Awaiting votes';
  const n = ratingText(p.rating);
  if (!p.details || p.delta == null) return n;
  const delta = Number(p.delta.toFixed(1));
  return n+' <small class="delta '+(delta>0?'gain':delta<0?'loss':'')+'">'+(delta>0?'+':'')+delta.toFixed(1)+'</small>';
}
function historyTeam(m, side) {
  const values=m.ratings?.[side];
  return m['team'+side].map((name,i)=>{
    const id=m['ids'+side]?.[i];
    const label=escapeHtml(name);
    return `<div>${id&&catalogue.some(p=>p.id===id)?`<a href="#player-${id}">${label}</a>`:label} <small>${ratingText(values?.[i])}</small></div>`;
  }).join('');
}
function teamLabel(m, side) {
  return `Team ${side} <small>${ratingText(m.ratings?.['avg'+side])}</small>`;
}
let sortKey='rating',ascending=false, selectedMatch=null;
function renderCatalogue() {
  const cols=[['Player','name'],['Rating','rating'],['+/−','delta'],['GP','games'],['W / D / L'],['GD','goalDifference'],['Points','points'],['Win %','winRate'],['Recent form'],['']];
  const head='<tr>'+cols.map(([name,key])=>`<th scope="col" ${sortKey===key?'aria-sort="'+(ascending?'ascending':'descending')+'"':''}>${key?`<button data-sort="${key}">${name} <span aria-hidden="true">${sortKey!==key?'↕':ascending?'↑':'↓'}</span></button>`:name}</th>`).join('')+'</tr>';
  if($('standings-head').lastHead!==head){$('standings-head').innerHTML=head;$('standings-head').lastHead=head}
  const list=[...catalogue];
  list.sort((a,b)=>{
    if(sortKey==='winRate'){
      const group=Number(b.games>=6)-Number(a.games>=6);
      if(group)return group;
      if(a.winRate===b.winRate)return b.games-a.games;
    }
    const x=a[sortKey],y=b[sortKey];
    if(x==null||y==null)return (x==null)-(y==null);
    return (ascending?1:-1)*(sortKey==='name'?x.localeCompare(y):x-y);
  });
  const rows=list.map(p=>{
    const d=p.delta==null?null:Number(p.delta.toFixed(1));
    return `<tr><th scope="row"><a href="#player-${p.id}">${escapeHtml(p.name)}</a></th>
    <td>${p.ratingReady===false&&livePeriod()?'Awaiting votes':ratingText(p.rating)}</td>
    <td class="delta ${d>0?'gain':d<0?'loss':''}">${d>0?'+':''}${ratingText(d)}</td>
    <td>${p.games}</td><td>${p.wins} / ${p.draws} / ${p.losses}</td><td>${p.goalDifference}</td><td>${p.points}</td><td>${p.winRate==null?'—':p.winRate.toFixed(1)+'%'}</td>
    <td>${recentForm(p)}</td>
    <td>${livePeriod()&&adminConfigured&&players.some(active=>active.id===p.id)?`<button class="text-button" data-edit-rating="${p.id}">Edit rating</button> <button class="text-button remove-player" data-delete-player="${p.id}">Remove</button>`:''}</td></tr>`;
  }).join('');
  if($('catalogue').lastRows!==rows){$('catalogue').innerHTML=rows;$('catalogue').lastRows=rows}
  $('player-admin-note').hidden=adminConfigured;
  $('catalogue-empty').hidden=!!list.length;
}
$('standings-head').onclick=e=>{
 const key=e.target.closest('button')?.dataset.sort;
 if(!key)return;
 ascending=key===sortKey?!ascending:key==='name';sortKey=key;renderCatalogue();
 document.querySelector('[aria-sort] button').focus({preventScroll:true});
};
function selectMatch(id){
 selectedMatch=id;
 document.querySelectorAll('[data-match]').forEach(card=>card.hidden=card.dataset.match!==id);
 document.querySelectorAll('[data-game]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.game===id));
}
$('archive').onclick=e=>{
 const id=e.target.closest('button')?.dataset.game;
 if(!id)return;
 selectMatch(id);
 if(matchMedia('(max-width:950px)').matches||$('history-list').getBoundingClientRect().top<0)$('history-list').scrollIntoView();
};
async function refreshHistory() {
  const requestedPage = historyPage, period = periodQuery();
  try {
    const data = await api(`/api/history?page=${requestedPage}&${period}`);
    if (requestedPage !== historyPage || period !== periodQuery()) return;
    if (!data.matches.length && historyPage > 0) { historyPage--; return await refreshHistory(); }
    $("game-count").textContent=insights.games.length+(insights.games.length===1?" game":" games");
    if(historyMatches.length&&$('history-page').textContent==='Page '+(historyPage+1)&&$('next').disabled===!data.hasMore&&JSON.stringify(data.matches)===JSON.stringify(historyMatches)){selectMatch(data.matches.some(m=>m.id===selectedMatch)?selectedMatch:data.matches[0]?.id);return}
    historyMatches = data.matches;

    document.querySelector('.pagination').hidden=!historyPage&&!data.hasMore;
    $('history-list').innerHTML = data.matches.length ? data.matches.map(m => `<article class="history-card" data-match="${m.id}"><div class="history-top"><span>Match № ${String(m.id).padStart(2,'0')}</span><time datetime="${escapeHtml(m.playedAt)}" title="${escapeHtml(new Date(m.playedAt).toLocaleString('en-GB',{timeZone:'Europe/Lisbon'}))}">${dateLabel(m.playedAt)}</time><span>Full time</span></div><div class="history-score"><span>${teamLabel(m,'A')}</span><strong>${m.goalsA} – ${m.goalsB}</strong><span>${teamLabel(m,'B')}</span></div><div class="history-teams"><div>${historyTeam(m,'A')}</div><div>${historyTeam(m,'B')}</div></div><div class="report-foot">Ratings at kick-off <button type="button" class="text-button" data-delete-game="${m.id}" ${!adminConfigured?'disabled':''}>Delete game</button><a href="#matchday">Make teams →</a></div></article>`).join('') : '<p class="empty">No games logged yet. Use Log a game to enter the teams and score.</p>';
    $('archive').innerHTML=data.matches.map(m=>`<button data-game="${m.id}"><small>№ ${String(m.id).padStart(2,'0')}</small>${dateLabel(m.playedAt).slice(0,$('season').value==='all'?11:6)}<b>${m.goalsA} – ${m.goalsB}</b></button>`).join('');
    selectMatch(data.matches.some(m=>m.id===selectedMatch)?selectedMatch:data.matches[0]?.id);
    $('history-page').textContent = `Page ${historyPage+1}`; $('previous').disabled = historyPage === 0; $('next').disabled = !data.hasMore;
  } catch(e) { connection('Could not load match history. Use Refresh to retry.', true); toast(e.message); }
}
async function refresh(manual = false) {
  if (loading) return;
  $('season').disabled = $('generation').disabled = true;
  loading = true; $('refresh').disabled = true;
  try {
    const data = await api('/api/players?insights=1'); players = data.players; teamSize = data.teamSize; votingConfigured = data.votingConfigured; adminConfigured = data.adminConfigured;
    if (data.seasons) {
      const selectedYear = $('season').value;
      const followCurrent = selectedYear===currentSeason;
      currentSeason = String(data.currentSeason);
      remaining = data.remaining;
      $('season').replaceChildren(...data.seasons.map(y=>new Option('Season '+y,y)),new Option('All Time','all'));
      $('season').value = followCurrent ? currentSeason : selectedYear || 'all';
    }
    insights = activePeriod()?data:await api('/api/players?insights=1&'+periodQuery());
    catalogue=insights.players;
    if(view==='profile')renderProfile();
    showPeriod();
    const available = new Set(players.filter(p => p.ratingReady !== false).map(p => p.id)); selected = new Set([...selected].filter(id => available.has(id))); remember();
    renderRoster(); renderCatalogue(); renderPolls();
    connection('');
    if (view === 'history') await refreshHistory();
    if (manual) toast('Updated.');
  } catch(e) { connection('Connection interrupted · your selection is kept. Refresh to retry.', true); if (manual) toast(e.message); }
  finally { $('season').disabled = $('generation').disabled = false; loading = false; $('refresh').disabled = false; renderSelection(); }
}
function setView(next) {
  view = next; showPeriod();
  document.querySelectorAll('.view').forEach(el => el.hidden = el.id !== `view-${view}`);
  document.querySelectorAll('[data-view]').forEach(el => { el.classList.toggle('active', el.dataset.view === (view==='profile'?'players':view)); if (el.dataset.view === (view==='profile'?'players':view)) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current'); });
  if(view==='profile'){renderProfile();return}
  if (view === 'history') refreshHistory();
  if (view === 'players') renderCatalogue();
}
let addingPlayer = false;
function updateAddMode() {
  const voting = $('new-rating-mode').value === 'vote';
  $('new-score-field').hidden = voting;
  $('new-score').disabled = voting;
  $('new-score').required = !voting;
  $('new-vote-note').hidden = !voting;
  $('forms-setup-note').hidden = adminConfigured && (!voting || votingConfigured);
  $('forms-setup-note').textContent = !adminConfigured ? 'Set the management password on the server to enable player management.' : 'Voting is ready.';
  $('add-submit').disabled = addingPlayer || !adminConfigured || (voting && !votingConfigured);
  $('add-submit').textContent = addingPlayer ? 'Adding player…' : voting ? 'Start voting' : 'Add player';
  $('new-rating-mode').disabled = addingPlayer;
}
function openAdd() {
  $('add-form').reset(); $('add-error').textContent = ''; $('add-password').value = '';
  updateAddMode();
  $('add-dialog').showModal(); $('new-name').focus();
}
$('new-rating-mode').addEventListener('change', updateAddMode);
$('player-grid').addEventListener('click', e => { const card = e.target.closest('[data-player]'); if (card) togglePlayer(card.dataset.player); });
$('select-all').onclick = () => { if (!busy) { selected = new Set(players.filter(p => p.ratingReady !== false).map(p => p.id)); remember(); renderRoster(); } };
$('clear').onclick = () => { if (!busy) { selected.clear(); remember(); renderRoster(); } };
$('season').onchange = () => { $('generation').value=''; historyPage=0; refresh(); };
$('generation').onchange = () => { historyPage=0; refresh(); };
$('refresh').onclick = () => refresh(true);
document.querySelectorAll('[data-view]').forEach(el => el.onclick = () => {history.pushState(null,'','#'+el.dataset.view);route()});
$('add-open').onclick = openAdd; $('catalogue-add').onclick = openAdd; $('add-close').onclick = () => $('add-dialog').close();
$('add-form').onsubmit = async e => {
  e.preventDefault(); if (addingPlayer) return;
  const voting = $('new-rating-mode').value === 'vote';
  addingPlayer = true; updateAddMode(); $('add-error').textContent = '';
  try {
    const payload = {name:$('new-name').value.trim(), password:$('add-password').value};
    if (!voting) {
      payload.rating = Number($('new-score').value);
      if ($('new-score').value.trim() === '' || !Number.isFinite(payload.rating) || payload.rating < 0 || payload.rating > 100) throw new Error('Enter a score between 0 and 100.');
    }
    const data = await api(voting ? '/api/players/vote' : '/api/players', payload);
    $('add-dialog').close(); $('add-form').reset(); await refresh();
    if (!voting) toast('Player added with the score you entered.');
    else if (data.poll.url) showRatingForm(data.poll);
    else toast('Player added.');
  } catch(e) { $('add-error').textContent = e.message; }
  finally { addingPlayer = false; $('add-password').value = ''; updateAddMode(); }
};
$('add-dialog').addEventListener('close', () => { $('add-password').value = ''; });
$('catalogue').addEventListener('click', e => {
  const button = e.target.closest('[data-delete-player]'); if (!button || button.disabled) return;
  removeTarget = players.find(p => p.id === button.dataset.deletePlayer); if (!removeTarget) return;
  $('remove-title').textContent = `Remove ${removeTarget.name}?`;
  $('remove-password').value = ''; $('remove-error').textContent = ''; $('remove-submit').disabled = false;
  $('remove-dialog').showModal(); $('remove-password').focus();
});
$('catalogue').addEventListener('click', e => {
  const button = e.target.closest('[data-edit-rating]');
  if (!button || button.disabled || editingRating) return;
  editRatingTarget = players.find(p => p.id === button.dataset.editRating);
  if (!editRatingTarget) return;
  $('edit-rating-form').reset(); $('edit-rating-error').textContent = '';
  $('edit-rating-title').textContent = `Edit ${editRatingTarget.name}'s rating`;
  $('edit-rating-score').value = editRatingTarget.rating;
  $('edit-rating-dialog').showModal(); $('edit-rating-score').focus();
});
$('edit-rating-close').onclick = () => { if (!editingRating) $('edit-rating-dialog').close(); };
$('edit-rating-dialog').addEventListener('cancel', e => { if (editingRating) e.preventDefault(); });
$('edit-rating-dialog').addEventListener('close', () => { $('edit-rating-password').value = ''; });
$('edit-rating-form').onsubmit = async e => {
  e.preventDefault(); if (editingRating || !editRatingTarget) return;
  const rating = Number($('edit-rating-score').value);
  $('edit-rating-error').textContent = '';
  if ($('edit-rating-score').value.trim() === '' || !Number.isFinite(rating) || rating<0 || rating>100) {
    $('edit-rating-error').textContent = 'Enter a score between 0 and 100.'; return;
  }
  editingRating = true; $('edit-rating-submit').disabled = true;
  try {
    await api('/api/players/rating', {id:editRatingTarget.id,rating,password:$('edit-rating-password').value});
    $('edit-rating-dialog').close(); await refresh();
    toast('Rating saved. Make the teams again to use the updated score.');
  } catch(e) { $('edit-rating-error').textContent = e.message; }
  finally { editingRating = false; $('edit-rating-submit').disabled = false; $('edit-rating-password').value = ''; }
};
$('remove-close').onclick = () => $('remove-dialog').close();
$('remove-dialog').addEventListener('close', () => { $('remove-password').value = ''; });
$('remove-form').onsubmit = async e => {
  e.preventDefault(); if (!removeTarget) return;
  $('remove-submit').disabled = true; $('remove-error').textContent = '';
  try {
    await api('/api/players/remove',{id:removeTarget.id,password:$('remove-password').value});
    selected.delete(removeTarget.id); remember();
    if (division && [...division.teamA,...division.teamB].some(p => p.id === removeTarget.id)) {
      division = null; $('results').hidden = true;
    }
    $('remove-dialog').close(); await refresh(); toast(`${removeTarget.name} removed. Past games are kept.`);
  } catch(e) { $('remove-error').textContent = e.message; }
  finally { $('remove-password').value = ''; $('remove-submit').disabled = false; }
};

$('previous').onclick = () => { if (historyPage > 0) { historyPage--; refreshHistory(); } };
$('next').onclick = () => { historyPage++; refreshHistory(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
setInterval(() => { if (!document.hidden && !$('add-dialog').open && !$('remove-dialog').open && !$('edit-rating-dialog').open && !$('game-dialog').open && !$('rating-dialog').open && !$('finish-vote-dialog').open) refresh(); }, 15000);
function route(){
 const key=location.hash.slice(1);
 if(/^player-[0-9]+$/.test(key)){
   profileId=key.slice(7);partner=null;versionIndex=null;
   setView('profile');
 }else setView(['players','history'].includes(key)?key:'matchday');
 window.scrollTo(0,0);
}
window.addEventListener('hashchange',route);
refresh().then(route);
let gameDivisions = [], manualTeams = new Map(), resultDraft = null, savingGame = false;
function localDateValue(date = new Date()) { return new Date(date.getTime() - date.getTimezoneOffset()*60000).toISOString().slice(0,16); }
function renderManualTeams() {
  const count = team => [...manualTeams.values()].filter(value => value === team).length;
  $('manual-hint').textContent = `Select ${teamSize} per team. Team A: ${count('A')}/${teamSize} · Team B: ${count('B')}/${teamSize}`;
  const query = $('game-search').value.toLocaleLowerCase().trim();
  $('game-player-list').innerHTML = [...players].sort((a,b) => a.name.localeCompare(b.name)).filter(p => p.name.toLocaleLowerCase().includes(query)).map(p => `<div class="game-player-row"><span>${escapeHtml(p.name)}</span><div>${['A','B'].map(team => `<button type="button" class="assign-team ${manualTeams.get(p.id) === team ? 'assigned' : ''}" data-assign="${p.id}" data-team="${team}" aria-pressed="${manualTeams.get(p.id) === team}" aria-label="${escapeHtml(p.name)}, Team ${team}">${team}</button>`).join('')}</div></div>`).join('') || '<p class="empty">No players found.</p>';
}
function renderGameSource() {
  const source = $('game-source').value;
  $('manual-teams').hidden = source !== 'manual'; $('saved-teams').hidden = source === 'manual';
  if (source === 'manual') { renderManualTeams(); return; }
  const saved = gameDivisions.find(d => d.id === source);
  $('saved-teams').innerHTML = saved ? ['A','B'].map(team => `<p><strong>Team ${team}</strong><br>${saved[`team${team}`].map(p => escapeHtml(p.name)).join(' · ')}</p>`).join('') : '';
}
async function openGame(divisionId = null) {
  $('game-form').reset(); manualTeams.clear(); resultDraft = null; savingGame = false;
  $('game-error').textContent = ''; $('game-review').hidden = true; $('game-inputs').hidden = false; $('game-back').hidden = true;
  $('game-submit').textContent = 'Review game'; $('game-submit').disabled = true;
  $('game-date').value = localDateValue(); $('game-date').max = localDateValue();
  $('game-source').innerHTML = '<option value="manual">Choose the players manually</option>';
  renderManualTeams(); $('manual-teams').hidden = false; $('saved-teams').hidden = true;
  if (!adminConfigured) { toast('Set the management password on the server to log games.'); return; }
  $('game-dialog').showModal();
  try {
    const data = await api('/api/divisions'); gameDivisions = data.divisions;
    $('game-source').innerHTML += gameDivisions.map(d => `<option value="${d.id}">Saved teams #${d.id} · ${escapeHtml(new Date(d.createdAt).toLocaleDateString())}</option>`).join('');
    if (divisionId && gameDivisions.some(d => d.id === divisionId)) $('game-source').value = divisionId;
    else if (divisionId) $('game-error').textContent = 'This lineup already has a result. Choose another lineup or enter different teams.';
    renderGameSource();
  } catch(e) { $('game-error').textContent = e.message; }
  finally { $('game-submit').disabled = false; }
}
$('log-open').onclick = () => openGame();
$('log-generated').onclick = logOption;
$('game-close').onclick = () => { if (!savingGame) $('game-dialog').close(); };
$('game-dialog').addEventListener('cancel', e => { if (savingGame) e.preventDefault(); });
$('game-search').addEventListener('input', renderManualTeams);
$('game-source').addEventListener('change', renderGameSource);
$('game-player-list').addEventListener('click', e => {
  const button = e.target.closest('[data-assign]'); if (!button) return;
  const id = button.dataset.assign, team = button.dataset.team;
  if (manualTeams.get(id) === team) manualTeams.delete(id);
  else {
    if ([...manualTeams.values()].filter(value => value === team).length >= teamSize) { toast(`Team ${team} already has ${teamSize} players.`); return; }
    manualTeams.set(id, team);
  }
  renderManualTeams();
  $('game-player-list').querySelector(`[data-assign="${id}"][data-team="${team}"]`)?.focus({preventScroll:true});
});
$('game-back').onclick = () => {
  resultDraft = null; $('game-review').hidden = true; $('game-inputs').hidden = false; $('game-back').hidden = true; $('game-submit').textContent = 'Review game'; $('game-error').textContent = '';
};
$('game-form').onsubmit = async e => {
  e.preventDefault(); if (savingGame) return;
  $('game-error').textContent = '';
  savingGame = true; $('game-submit').disabled = true; $('game-back').disabled = true;
  try {
    if (!resultDraft) {
      const source = $('game-source').value;
      const payload = {password:$('game-password').value, goalsA:$('goals-a').value, goalsB:$('goals-b').value, playedAt:new Date($('game-date').value).toISOString()};
      if (source === 'manual') {
        payload.teamA = [...manualTeams].filter(([,t]) => t === 'A').map(([id]) => id);
        payload.teamB = [...manualTeams].filter(([,t]) => t === 'B').map(([id]) => id);
        if (payload.teamA.length !== teamSize || payload.teamB.length !== teamSize) throw new Error(`Select exactly ${teamSize} players for each team.`);
      } else payload.divisionId = source;
      resultDraft = await api('/api/results/review', payload);
      $('game-inputs').hidden = true; $('game-review').hidden = false; $('game-back').hidden = false;
      $('game-review').innerHTML = `<p class="review-score">${resultDraft.goalsA} – ${resultDraft.goalsB}</p><p class="muted">${escapeHtml(new Date(resultDraft.playedAt).toLocaleString())}</p>${['A','B'].map(team => `<p><strong>Team ${team}</strong><br>${resultDraft[`team${team}`].map(p => escapeHtml(p.name)).join(' · ')}</p>`).join('')}<p class="roster-note">Confirm to add this game to everyone's stats.</p>`;
      $('game-submit').textContent = 'Confirm and save';
    } else {
      const saved = await api('/api/results/confirm',{draftId:resultDraft.draftId,revision:resultDraft.revision,password:$('game-password').value});
      if (division && $('game-source').value === division.id) division.logged=$('log-generated').disabled=true;
      $('game-password').value = ''; $('game-dialog').close(); historyPage = 0; selectedMatch=String(saved.id); location.hash='history'; await refresh(); toast(`Game #${saved.id} saved.`);
    }
  } catch(e) { $('game-error').textContent = e.message; }
  finally { savingGame = false; $('game-submit').disabled = false; $('game-back').disabled = false; }
};
function renderPolls() {
  const polls = players.filter(p => p.ratingPoll).map(p => p.ratingPoll);
  $('rating-polls-panel').hidden = !polls.length || !livePeriod();
  $('rating-sync-note').textContent = 'Share a voting link. Friends open the link and enter a score. They can update their vote until you finish voting.';
  $('rating-polls').innerHTML = polls.length ? polls.map(p => `<article class="rating-poll"><div><strong>${escapeHtml(p.name)}</strong><p>${p.count} ${p.count === 1 ? 'vote' : 'votes'} · ${p.average == null ? 'Awaiting votes' : 'Average '+p.average.toFixed(1)} · ${p.status === 'CLOSED' ? 'Final rating' : p.native ? 'Voting open' : 'Archived poll — last saved score'}</p></div><div class="poll-actions">${p.native ? `<button class="button secondary" data-poll-share="${p.id}">Voting link</button>` : ''}${p.status !== 'CLOSED' ? `<button class="button secondary" data-poll-action="close" data-poll-id="${p.id}" ${!adminConfigured || p.count === 0 ? 'disabled' : ''}>${p.native ? 'Finish voting' : 'Use saved average'}</button>` : ''}</div></article>`).join('') : '<p class="roster-note">No rating votes yet.</p>';
}
function showRatingForm(poll) {
  $('rating-dialog-title').textContent = `Rate ${poll.name}`;
  $('rating-dialog-note').textContent = `${poll.count} ${poll.count === 1 ? 'vote' : 'votes'}. ${poll.average == null ? 'Waiting for the first vote.' : 'Average rating: '+poll.average.toFixed(1)+'.'}`;
  $('rating-form-link').href = poll.url; $('rating-form-link').textContent = 'Open voting page ↗';
  $('rating-copy').dataset.url = new URL(poll.url, location.href).href;
  $('rating-dialog').showModal();
}
$('rating-close').onclick = () => $('rating-dialog').close();
$('rating-copy').onclick = async () => {
  const url = $('rating-copy').dataset.url;
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(url);
    else { const field = document.createElement('textarea'); field.value = url; document.body.appendChild(field); field.select(); const ok = document.execCommand('copy'); field.remove(); if (!ok) throw new Error('Copy unavailable'); }
    toast('Voting link copied.');
  } catch { toast('Open the voting page and copy its URL to share it.'); }
};
$('rating-polls').addEventListener('click', async e => {
  const share = e.target.closest('[data-poll-share]');
  if (share) { const poll = players.find(p => p.ratingPoll?.id === share.dataset.pollShare)?.ratingPoll; if (poll?.url) showRatingForm(poll); return; }
  const button = e.target.closest('[data-poll-action]'); if (!button || button.disabled) return;
  $('finish-vote-form').dataset.poll = button.dataset.pollId;
  const native = players.find(p => p.ratingPoll?.id === button.dataset.pollId)?.ratingPoll.native;
  $('finish-vote-form').dataset.native = String(native);
  $('finish-vote-note').textContent = native ? 'The final average and vote count will be kept. Individual votes will be deleted and voting cannot reopen.' : 'Keep the last average already saved in this database. New responses will not be imported.';
  $('finish-vote-password').value = ''; $('finish-vote-error').textContent = '';
  $('finish-vote-dialog').showModal();
});
$('finish-vote-cancel').onclick = () => $('finish-vote-dialog').close();
$('finish-vote-dialog').addEventListener('close', () => { $('finish-vote-password').value = ''; });
$('finish-vote-form').onsubmit = async e => {
  e.preventDefault(); if ($('finish-vote-submit').disabled) return;
  $('finish-vote-submit').disabled = true; $('finish-vote-error').textContent = '';
  const password = $('finish-vote-password').value; $('finish-vote-password').value = '';
  try {
    await api('/api/rating-polls/close', {id: $('finish-vote-form').dataset.poll, password});
    $('finish-vote-dialog').close(); await refresh(); toast($('finish-vote-form').dataset.native === 'true' ? 'Final rating saved. Individual votes deleted.' : 'Saved average kept as the final rating.');
  } catch(e) { $('finish-vote-error').textContent = e.message; }
  finally { $('finish-vote-submit').disabled = false; }
};

$('history-list').addEventListener('click', e => {
  const button=e.target.closest('[data-delete-game]'); if (!button || deletingGame) return;
  deleteGameTarget=historyMatches.find(m=>m.id===button.dataset.deleteGame); if (!deleteGameTarget) return;
  $('delete-game-form').reset(); $('delete-game-error').textContent='';
  $('delete-game-summary').textContent=`Game #${deleteGameTarget.id} · ${deleteGameTarget.goalsA} – ${deleteGameTarget.goalsB} · ${new Date(deleteGameTarget.playedAt).toLocaleString()}`;
  $('delete-game-dialog').showModal();
});
$('delete-game-cancel').onclick=()=>{if (!deletingGame) $('delete-game-dialog').close();};
$('delete-game-dialog').addEventListener('close',()=>{$('delete-game-password').value='';});
$('game-dialog').addEventListener('close',()=>{$('game-password').value='';});
$('delete-game-dialog').addEventListener('cancel',e=>{if(deletingGame)e.preventDefault();});
$('delete-game-form').onsubmit=async e=>{
  e.preventDefault(); if(deletingGame || !deleteGameTarget)return;
  deletingGame=true; $('delete-game-submit').disabled=true; $('delete-game-error').textContent='';
  try {
    await api('/api/results/delete',{id:deleteGameTarget.id,version:deleteGameTarget.version,password:$('delete-game-password').value});
    $('delete-game-dialog').close(); await refresh(); toast('Game deleted. Stats updated.');
  } catch(e){$('delete-game-error').textContent=e.message;}
  finally{deletingGame=false;$('delete-game-submit').disabled=false;}
};
