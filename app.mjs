import { verseOf } from './verses.mjs?v=2';
import {growth, mountTree} from './prayer-tree.mjs?v=full-1';
let unmountTree;
import { roomMarkup, mountRoom } from './home-room.mjs';
import { byId } from './eden-catalog.mjs';
import { savePrayer } from './prayer-api.mjs';
import { createGroup, joinGroup, inviteGroup } from './groups.mjs';
import { makeCards } from './cards.mjs?v=pray-2';
import { parseList, groupPeople } from './prayer-import.mjs';
import { music, startMusic, stopMusic, setVolume, setLink, parseLink } from './prayer-music.mjs?v=file-1';
import { ensureProfile } from './profile.mjs';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const monthKey = value => { const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit'}).formatToParts(new Date(value)); return parts.find(p=>p.type==='year').value + parts.find(p=>p.type==='month').value; };
let user=null, profile=null, prayers=[], groups=[], shares=[], historyRows=[], page='home', selected=null, cards=[], cardIndex=0, menuOpen=false, progress={}, prayerDays=0, calendarOffset=0, loadError=false;
let mySection='', groupOpenedFromMy=false;
// ALL is my own prayer order: my list and everyone in my groups, one card per person.
const ALL='all', MY_LIST='내 기도 리스트';
let listKey=null, showGroups=false, openTicket=0, importItems=[];
const myList=()=>groups.find(g=>g.leader_id===user.id&&g.name===MY_LIST);
const canEditCard=c=>c.manual&&c.groupIds.some(id=>groups.some(g=>g.id===id&&g.leader_id===user.id));
let roomEditing=false, prayerEditor=null;
let eden=null, seedHistory=null, lightCount=null;
const invite = new URL(location.href).searchParams.get('invite');
if (invite) { sessionStorage.setItem('pfy-invite', invite); history.replaceState(null,'',location.pathname); }
const client = window.supabase?.createClient('https://xpxhvxifdnlcbroqbmxx.supabase.co','sb_publishable_2bKdMkgVeYzCfx4rKNxkDA_v86jNlSG');
const notice = m => { $('#notice').textContent = m || ''; };
const modal = body => { $('#modal').innerHTML=`<div class="modal-back"><div class="modal" role="dialog" aria-modal="true">${body}</div></div>`; $('#modal input:not([type=checkbox]),#modal textarea')?.focus(); };
const close = () => { $('#modal').innerHTML=''; };
const head = title => `<div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="close" data-do="close" aria-label="닫기">×</button></div>`;
const err = () => notice('처리하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
const musicLabel=()=>music.playing?'❚❚ 음악 끄기':'▶ 기도 음악';
music.onchange=()=>{const b=document.querySelector('[data-do=music]');if(b){b.textContent=musicLabel();b.setAttribute('aria-pressed',music.playing)}};
music.onerror=notice;
const TEXT_SIZES=[['1','보통'],['1.15','크게'],['1.3','아주 크게']];
let textSize='1';
function setTextSize(value){
 textSize=TEXT_SIZES.some(([size])=>size===value)?value:'1';
 document.documentElement.style.setProperty('--text-size',textSize);
 try{localStorage.setItem('pfy-text-size',textSize)}catch{}
}
try{setTextSize(localStorage.getItem('pfy-text-size'))}catch{}
function pickTextSize(){
 modal(`${head('글씨 크기')}<div class="size-pick">${TEXT_SIZES.map(([size,label])=>`<button type="button" data-do="text-size-set" data-size="${size}" aria-pressed="${size===textSize}">${label}</button>`).join('')}</div><p>기도제목이 이 크기로 보여요.</p>`);
}
function pickMusic(){
 modal(`${head('기도 음악 바꾸기')}<form id="music-form"><label class="field" for="music-link">유튜브 또는 유튜브 뮤직 링크</label><input class="input" id="music-link" inputmode="url" autocomplete="off" required maxlength="500" placeholder="https://music.youtube.com/watch?v=…" value="${esc(music.link)}"><p class="hint">곡이나 재생목록의 공유 링크를 붙여넣어 주세요. 이 기기에 저장돼요.</p><p class="hint" id="form-error" role="alert"></p><div class="form-actions">${music.link?'<button type="button" class="btn secondary" data-do="music-default">기본 음악으로</button>':'<button type="button" class="btn secondary" data-do="close">취소</button>'}<button class="btn">저장하고 재생</button></div></form>`);
}
function navigation(){
 document.body.classList.toggle('group-detail',page==='groups'&&!!selected);
 document.body.classList.toggle('groups-page',page==='groups');
 const roomPage=!!profile&&!loadError&&page==='home'&&prayerEditor===null;
 document.body.classList.toggle('room-page',roomPage);
 document.body.classList.toggle('home-brand',roomPage&&!roomEditing);
 document.body.classList.toggle('home-fixed',roomPage&&!roomEditing);
}
function labelPrayer(p){return p.scope==='common'?'공개':p.scope==='private'?'비공개':groups.filter(g=>shares.some(s=>s.prayer_id===p.id&&s.group_id===g.id)).map(g=>g.name).join(', ')||'그룹 선택'}
function cardDone(card){return card.groupIds.length>0&&card.groupIds.every(id=>(progress[id]||[]).some(x=>x.member_id===card.id&&x.is_manual===card.manual&&x.completed))}
function todayCount(){const people=new Map();for(const x of Object.values(progress).flat()){const key=x.is_manual+x.member_id;people.set(key,(people.get(key)??true)&&x.completed)}return {total:people.size,done:[...people.values()].filter(Boolean).length}}
function completion(g){const list=progress[g.id]||[];return {total:list.length,done:list.filter(x=>x.completed).length}}
function historyView(){const months=[...new Set(historyRows.map(x=>x.month.slice(0,7)))].sort().reverse();return months.map(month=>{const latest=new Map();for(const h of historyRows.filter(x=>x.month.slice(0,7)<=month).sort((a,b)=>a.month.localeCompare(b.month)))latest.set(h.prayer_id,h);const entries=[...latest.values()];return `<section class="history-day"><h3>${esc(month.slice(0,4))}년 ${Number(month.slice(5))}월</h3><ol>${entries.map(x=>`<li>${x.urgent?'⚑ ':''}${esc(x.content)}</li>`).join('')}</ol></section>`}).join('')||'<p class="hint">아직 월별 기록이 없어요.</p>'}
function prayerList(items, manageAnswers=false){return `<ol class="prayer-lines">${items.map(p=>`<li><div class="prayer-line"><span>${p.urgent?'<span class="urgent-icon">⚑ 긴급</span>':''}${esc(p.content)}</span>${manageAnswers ? `<button class="answer-toggle" aria-pressed="${!!p.answered}" data-do="answer" data-id="${esc(p.id)}">${p.answered ? '✓ 응답됨' : '응답 표시'}</button>` : ''}${p.owner_id===user.id?`<span class="line-controls"><span class="scope-label">${esc(labelPrayer(p))}</span></span>`:''}</div></li>`).join('')}</ol>`}
function renderMy() {
 const provider = user.app_metadata?.provider || user.identities?.[0]?.provider;
 const providerLabel = provider === 'kakao' ? '카카오' : provider === 'google' ? 'Google' : '확인할 수 없음';
 const menus = [
  ['account', '내 계정'], ['prayers', '나의 기도제목'], ['seeds','씨앗 내역'],
  ['calendar', '기도 달력'], ['groups', '내 그룹'],
  ['pick-invite', '친구 초대'], ['join', '초대 링크·코드 등록'], ['text-size', '글씨 크기'], ['decorate', '에덴동산 꾸미기'], ['help', '도움말'], ['policies', '이용 안내']
 ];
 const title = menus.find(([key]) => key === mySection)?.[1] || '마이';
 const heading = mySection
  ? `<div class="overview-head my-heading"><button class="header-icon" data-do="my-menu" aria-label="마이로 돌아가기">‹</button><h1>${title}</h1></div>`
  : `<div class="detail-header pray-header my-top"><button class="header-link" data-nav="home">‹ 홈</button><h1>${title}</h1><button class="header-link end" data-nav="groups">중보기도 ›</button></div>`;
 if (mySection === 'account') {
  return `${heading}<section class="card"><dl class="account-info">
   <div><dt>이름</dt><dd>${esc(profile.display_name)}</dd><button class="btn secondary small" data-do="edit-profile">이름 수정</button></div>
   <div><dt>로그인 방식</dt><dd>${providerLabel}</dd></div>
   ${user.email ? `<div><dt>이메일</dt><dd>${esc(user.email)}</dd></div>` : ''}
  </dl></section>`;
 }
 if (mySection === 'seeds') {
  const date = value => new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeZone:'Asia/Seoul'}).format(new Date(value));
  return `${heading}<section class="card"><h2>보유 씨앗 ${eden ? eden.balance.toLocaleString('ko-KR') : '—'}</h2><p class="sub">기도 도장이 찍히면 하루 한 번 10씨앗을 받아요.</p>
   ${seedHistory===null ? '<p class="hint">내역을 불러오고 있어요.</p>' : seedHistory===false ? '<p class="hint">내역을 불러오지 못했어요.</p><button class="btn small" data-do="seed-history">다시 시도</button>' : seedHistory.length ? `<ul class="seed-history">${seedHistory.map(row=>`<li><span><b>${row.delta>0?'오늘의 기도 출석':esc(byId.get(row.item_id)?.name||'꾸미기 아이템')+' 구매'}</b><small>${date(row.occurred_at)}</small></span><strong class="${row.delta>0?'seed-credit':''}">${row.delta>0?'+':''}${row.delta}씨앗</strong></li>`).join('')}</ul>` : '<p class="hint">아직 씨앗 내역이 없어요.</p>'}
  </section>`;
 }
 if (mySection === 'prayers') {
  return `${heading}<section class="overview-current">
   <div class="overview-subhead"><h2>현재 기도제목</h2>${prayers.length ? '<button class="link" data-do="edit-prayers">수정</button>' : ''}</div>
   ${prayers.length ? prayerList(prayers,true) : '<p class="hint">아직 기도제목이 없어요.</p>'}
   <button class="btn small" data-do="new">+ 추가</button>
  </section><div class="overview-history-head"><h2>기도 히스토리</h2><span class="scope-label">월간</span></div><div class="card">${historyView()}</div>`;
 }
 if (mySection === 'groups') {
  return `${heading}<div class="live-group-list">${groups.map(group => `<button class="group-box" data-do="open-group" data-id="${esc(group.id)}"><span class="group-copy"><strong>${esc(group.name)}</strong><small>${group.leader_id === user.id ? '그룹장' : '그룹원'}</small></span><span aria-hidden="true">›</span></button>`).join('') || '<div class="card"><p>아직 참여한 그룹이 없어요.</p><div class="form-actions"><button class="btn" data-do="new-group">그룹 만들기</button><button class="btn secondary" data-do="join">그룹 코드 입력</button></div></div>'}</div>`;
 }
 if (mySection === 'help') {
  return `${heading}<section class="card my-help">
   <details><summary>기도제목은 누가 볼 수 있나요?</summary><p>공개는 내가 속한 모든 그룹, 그룹 선택은 선택한 그룹에만 공유돼요. 비공개는 나만 볼 수 있어요.</p></details>
   <details><summary>그룹에 어떻게 참여하나요?</summary><p>그룹장의 초대 링크를 열고 로그인한 다음 참여를 눌러 주세요. 마이의 ‘초대 링크·코드 등록’에서도 입력할 수 있어요.</p></details>
   <details><summary>붙여넣은 기도 리스트는 누가 보나요?</summary><p>‘내 기도 리스트’에 넣은 이름과 기도제목은 나만 볼 수 있어요. 다른 그룹을 골라 넣으면 그 그룹원도 함께 봐요.</p></details>
   <details><summary>초대 링크는 어떻게 보내나요?</summary><p>마이의 ‘친구 초대’에서 내가 그룹장인 그룹을 고르고, 링크를 만들어 카카오톡으로 보내세요.</p></details>
  </section>`;
 }
 if (mySection === 'policies') {
  return `${heading}<section class="card my-help"><p>운영자 주안 · 문의 <a href="mailto:lyel@naver.com">lyel@naver.com</a> · 0507-1478-0946</p><p class="hint">아래 문서는 검토 중인 초안입니다.</p><p><a href="./policy-draft.html">개인정보 처리방침 및 이용약관 초안 보기</a></p></section>`;
 }
 return `${heading}<button class="card my-profile" data-do="my-section" data-section="account" aria-label="내 계정"><span class="avatar" aria-hidden="true">${esc(profile.display_name.slice(0,1))}</span><span><strong>${esc(profile.display_name)}</strong><small>로그인 방식 · ${providerLabel}</small></span><span aria-hidden="true">›</span></button>
 <div class="my-menu card">${menus.slice(1).map(([key, label]) => `<button ${key === 'decorate' ? 'data-nav="decorate"' : key === 'calendar' || key === 'pick-invite' || key === 'join' || key === 'text-size' ? `data-do="${key}"` : `data-do="my-section" data-section="${key}"`}>${label}<span aria-hidden="true">›</span></button>`).join('')}</div>
 <button class="link my-logout" data-do="logout">로그아웃</button>`;
}
function render(){
 unmountTree?.(); unmountTree=null;
 navigation(); const app=$('#app');
 if(!client){app.innerHTML='<p>로그인 모듈을 불러오지 못했어요. 새로고침해 주세요.</p>';return}
 if(!user){app.innerHTML=`<div class="auth-wrap"><div class="card"><h1>프레이포유</h1><p class="sub">함께 기도하는 작은 시작</p><button class="btn" data-do="login" data-provider="google">Google로 로그인 · 가입</button><button class="btn secondary" data-do="login" data-provider="kakao">카카오로 로그인 · 가입</button></div></div>`;return}
 if(loadError){app.innerHTML='<div class="card"><p>정보를 불러오지 못했어요.</p><button class="btn" data-do="retry">다시 시도</button></div>';return}
 if(!profile){app.innerHTML='<p>계정을 준비하고 있어요.</p>';return}
 if (prayerEditor !== null) {
  // Re-rendering must never replace a form the user is typing in.
  if (!app.querySelector('[data-editor]')) app.innerHTML = prayerEditor;
  return;
 }
 if (page === 'home') {
  if (!roomEditing) {
   const level = lightCount === null ? 0 : lightCount >= 6 ? 5 : lightCount >= 4 ? 4 : Math.min(lightCount, 3);
   const fruitCount=prayers.filter(p=>p.answered).length;
   const tree=growth(prayerDays);
   const [verse,verseRef]=verseOf();
   app.innerHTML = `<div class="tree-home">
    <figure class="day-verse"><blockquote>${esc(verse)}</blockquote><figcaption>${esc(verseRef)}</figcaption></figure>
    <div class="tree-illustration"><canvas role="img" aria-label="${tree.name}, 다 자란 나무 ${tree.mature}그루, 응답 ${fruitCount}개"></canvas></div>
    ${tree.mature>7 ? `<small>다 자란 나무 ${tree.mature}그루</small>` : ''}
    <button class="tree-start" data-nav="groups">중보기도 시작</button>
   </div>`;
   unmountTree=mountTree(app.querySelector("canvas"),prayerDays,fruitCount,level,true);
   return;
  }
  app.innerHTML = `<div class="room-home">
   <header class="room-title">
    <h1 tabindex="-1">${roomEditing ? '동산 꾸미기' : esc(profile.display_name) + '님의 에덴동산'}</h1>
    ${roomEditing ? '' : '<button class="room-palette" type="button" data-nav="decorate" aria-label="에덴동산 꾸미기" title="에덴동산 꾸미기"><span aria-hidden="true">🎨</span></button>'}
   </header>
   ${roomMarkup(roomEditing, prayerDays, !!eden)}
   ${roomEditing ? '' : `<section class="home-prayers room-prayers">
    <div class="section-head"><h2>나의 기도제목</h2><button class="link" data-do="${prayers.length ? 'mine' : 'new'}">${prayers.length ? '전체 보기' : '기도제목 쓰기'}</button></div>
    ${prayers.length ? `<div class="card">${prayerList(prayers)}</div>` : ''}
   </section>`}
  </div>`;
  mountRoom(app, user.id, () => {
   roomEditing=false; page='my'; mySection=''; render();
  }, prayerDays, eden, async (item, request) => {
   const {data,error}=await client.rpc('buy_eden_item',{item,request});
   if(error) throw error;
   eden={...data,equipment:eden.equipment};
   return eden;
  }, async config => {
   const {error}=await client.rpc('save_eden_equipment',{config});
   if(error) throw error;
   eden={...eden,equipment:config};
  });
  return;
 }
 if(page==='groups'&&!selected){
  if(!showGroups){app.innerHTML='<p class="hint">기도 카드를 불러오고 있어요.</p>';return}
  const today=todayCount();
  app.innerHTML=`<div class="detail-header pray-header"><button class="header-link" data-do="list-back">‹ 이전</button><h1>기도 그룹</h1><button class="header-link end" data-do="new-group">+ 만들기</button></div><button class="today-line" data-do="calendar"><strong>오늘의 기도</strong><span>${today.done} / ${today.total}명 ›</span></button><button class="btn pray-all" data-do="pray-all">전체 이어서 기도하기</button><div class="live-group-list" style="margin-top:16px">${groups.map(g=>`<button class="group-box" data-do="open-group" data-id="${esc(g.id)}"><div class="group-copy"><strong>${esc(g.name)}</strong><small>${g.id===myList()?.id?'나만 보는 리스트':g.leader_id===user.id?'그룹장':'그룹원'}</small></div><span>${completion(g).total?(completion(g).done===completion(g).total?'✓ 기도 완료':`${completion(g).done} / ${completion(g).total}명`):'—'}</span><span>›</span></button>`).join('')||'<p class="hint">아직 그룹이 없어요. 초대받은 링크나 코드는 마이에서 등록할 수 있어요.</p>'}</div>`;return}
 if(page==='groups'&&selected){
 const all=selected===ALL, g=all?null:groups.find(x=>x.id===selected); if(!all&&!g){selected=null;showGroups=true;return render()}
 const card=cards[cardIndex], today=todayCount(), leader=!all&&g.leader_id===user.id, mine=card?.id===user.id;
 app.innerHTML=`<div class="detail-header ${all?'pray-header':''}">${all?'<button class="header-link" data-do="back">‹ 홈</button>':'<button class="header-icon" data-do="back" aria-label="이전 화면으로">‹</button>'}<h1>${all?'중보기도':esc(g.name)}</h1><div class="header-actions">${all?'<button class="link" data-do="show-groups">그룹 보기</button>':''}<button class="header-icon" data-do="menu" aria-label="메뉴" aria-expanded="${menuOpen}">☰</button></div>${menuOpen?`<div class="group-menu">${all||leader?'<button data-do="import">기도 리스트 붙여넣기</button><button data-do="manual-add">기도할 사람 추가</button>':''}<button data-do="new">내 기도제목 추가</button><button data-do="text-size">글씨 크기</button>${leader&&g.id!==myList()?.id?'<button data-do="invite">그룹원 초대</button>':''}</div>`:''}</div>
 <div class="card-progress"><button class="today-mini" data-do="calendar" aria-label="오늘의 기도 ${today.done} / ${today.total}명, 기도 달력 보기">오늘의 기도 <b>${today.done} / ${today.total}명</b> ›</button><span>${card?`${cardIndex+1} / ${cards.length}`:''}</span></div>
 ${card?`<article class="person-card pray-card" id="personCard"><div class="person-card-head"><div class="avatar">${esc(card.name.slice(0,1))}</div><div><strong>${mine?'나의 기도제목':esc(card.name)}</strong><small class="card-month">${Number(card.month.slice(4))}월 기도제목${all&&!mine&&card.groupIds.some(id=>id!==myList()?.id)?' · '+esc(card.groupIds.map(id=>groups.find(x=>x.id===id)?.name).filter(Boolean).join(', ')):''}</small></div>${cardDone(card)?'<span class="done-badge">✓ 기도 완료</span>':''}${mine?'<button class="my-settings" data-do="edit-prayers" aria-label="나의 기도제목 수정">수정</button>':canEditCard(card)?'<button class="my-settings" data-do="edit-manual" aria-label="이 카드 수정">수정</button>':''}</div>${prayerList(card.prayers)}</article>`:`<section class="card pray-empty"><h2>${all?'기도 리스트를 넣어 보세요':'아직 기도제목이 없어요'}</h2>${all||leader?'<p class="sub">가지고 있는 리스트를 붙여넣으면 사람별 카드로 나눠 드려요.</p><button class="btn" data-do="import">기도 리스트 붙여넣기</button>':''}</section>`}
 <div class="pray-dock">${card?`<div class="card-controls"><button class="btn secondary" data-do="previous" ${cardIndex===0?'disabled':''}>이전</button><button class="btn" data-do="next">${cardIndex===cards.length-1?'기도 마치기':'다음 기도'} →</button></div>`:''}<div class="music-bar"><button data-do="music" aria-pressed="${music.playing}">${musicLabel()}</button><input id="music-volume" type="range" min="0" max="100" value="${Math.round(music.volume*100)}" aria-label="음악 크기"><button data-do="music-pick">음악 바꾸기</button></div></div>`;return}
 if(page==='my') app.innerHTML=renderMy();
}
async function load(){
 const actor=user.id;
 const [pr,gs,ps,sh,hist] = await Promise.all([client.from('profiles').select('display_name').eq('id',user.id).maybeSingle(),client.from('groups').select('id,name,leader_id').order('name'),client.from('prayers').select('id,owner_id,content,scope,urgent,updated_at,answered').eq('owner_id',user.id).order('urgent',{ascending:false}).order('updated_at',{ascending:false}),client.from('prayer_shares').select('prayer_id,group_id'),client.from('prayer_monthly_history').select('prayer_id,month,content,urgent,scope').eq('owner_id',user.id).order('month',{ascending:false})]);
 if(pr.error||gs.error||ps.error||sh.error||hist.error) throw new Error('load failed');
 const loadedProfile=await ensureProfile(client,actor,pr.data);
 if(user?.id!==actor)return;
 profile=loadedProfile;groups=gs.data;prayers=ps.data;shares=sh.data;historyRows=hist.data;await loadProgress();
}
async function loadProgress() {
 const [results, stampCount, garden, light, equipment] = await Promise.all([
  Promise.all(groups.map(async g => {
   const {data,error} = await client.rpc('group_completion_view',{target:g.id});
   if(error) throw error;
   return [g.id,data];
  })),
  client.from('prayer_day_stamps').select('day',{count:'exact',head:true}).eq('user_id',user.id),
  client.rpc('get_eden'),
  client.rpc('prayer_light_count'),
  client.rpc('get_eden_equipment')
 ]);
 progress=Object.fromEntries(results);
 if (!stampCount.error && Number.isInteger(stampCount.count)) prayerDays=stampCount.count;
 if (!garden.error && garden.data) eden={...garden.data,equipment:equipment.error?null:equipment.data};
 lightCount = light.error ? null : light.data;
}
async function loadSeedHistory() {
 const actor=user.id;
 const {data,error}=await client.rpc('eden_seed_history');
 if(user?.id!==actor)return;
 seedHistory=error?false:data;
 if(page==='my'&&mySection==='seeds')render();
}
async function loadCards(target=selected,keep=null){
 const list=myList(), from=target===ALL?[...groups].sort((a,b)=>Number(b.id===list?.id)-Number(a.id===list?.id)):groups.filter(g=>g.id===target);
 const rows=await Promise.all(from.map(async g=>{const {data,error}=await client.rpc('group_prayer_view',{target:g.id});if(error)throw error;return data.map(x=>({...x,group_id:g.id}))}));
 cards=makeCards(rows.flat(),user.id,prayers,monthKey);
 const kept=cards.findIndex(c=>c.key===keep), others=cards.filter(c=>c.id!==user.id);
 // Resume at the first person not yet prayed for today.
 const resume=others.some(cardDone)?cards.findIndex(c=>c.id!==user.id&&!cardDone(c)):0;
 cardIndex=Math.max(0,kept>=0?kept:resume);
}
async function openPrayer(target=ALL,keep=null){
 const ticket=++openTicket;
 page='groups';selected=null;showGroups=false;menuOpen=false;render();
 if(music.on&&!music.playing)startMusic().catch(()=>{});
 try{await loadCards(target,keep)}catch{if(ticket===openTicket){if(target===ALL){page='home';stopMusic(true)}else showGroups=true;render();err()}return}
 if(ticket!==openTicket||page!=='groups')return;
 selected=target;render();
}
async function ensureMyList(){
 if(!myList()){await createGroup(client,user.id,MY_LIST);await load()}
 const list=myList();if(!list)throw new Error('list unavailable');
 return list.id;
}
// What was last saved for a row; unchanged rows are skipped so their month and completions stay intact.
const rowState=r=>JSON.stringify([r.text.replace(/\r\n?/g,'\n').trim(),r.scope,!!r.urgent,r.scope==='groups'?[...r.groups].sort():[]]);
const savedState=p=>rowState({text:p.content,scope:p.scope,urgent:p.urgent,groups:groups.filter(g=>shares.some(s=>s.prayer_id===p.id&&s.group_id===g.id)).map(g=>g.id)});
function row(p=null){return `<div class="batch-row" data-id="${esc(p?.id||'')}" data-saved="${p?esc(savedState(p)):''}"><div class="batch-main"><textarea class="batch-text" maxlength="4000" aria-label="기도제목" placeholder="기도제목을 입력하세요">${esc(p?.content||'')}</textarea><select class="batch-scope" aria-label="공유 범위"><option value="common" ${p?.scope==='common'?'selected':''}>공개</option><option value="private" ${p?.scope==='private'?'selected':''}>비공개</option><option value="groups" ${p?.scope==='groups'?'selected':''}>그룹 선택</option></select></div><label class="urgent-choice"><input class="batch-urgent" type="checkbox" ${p?.urgent?'checked':''}> 긴급</label><button type="button" class="row-remove" data-do="remove-row">삭제</button><div class="batch-groups" ${p?.scope==='groups'?'':'hidden'}>${groups.map(g=>`<label><input type="checkbox" value="${esc(g.id)}" ${p&&shares.some(s=>s.prayer_id===p.id&&s.group_id===g.id)?'checked':''}> ${esc(g.name)}</label>`).join('')}</div></div>`}
function addRowAfter(old){old.insertAdjacentHTML('afterend',row());let next=old.nextElementSibling;next.querySelector('.batch-scope').value=old.querySelector('.batch-scope').value;next.querySelector('.batch-groups').hidden=next.querySelector('.batch-scope').value!=='groups';const selected=new Set([...old.querySelectorAll('.batch-groups input:checked')].map(x=>x.value));for(const box of next.querySelectorAll('.batch-groups input'))box.checked=selected.has(box.value);return next}
function editPrayers(all) {
 menuOpen=false;
 prayerEditor = `<section class="prayer-edit-screen">
  <h1 tabindex="-1">${all ? '기도제목 수정' : '기도제목 쓰기'}</h1>
  <form id="prayer-form" data-editor class="card live-prayers">
   <div id="rows">${all && prayers.length ? prayers.map(row).join('') : row()}</div>
   <button type="button" class="batch-add" data-do="add-row">+ 항목 추가</button>
   <p class="hint">공개는 모든 소속 그룹, 비공개는 나만 볼 수 있어요.</p>
   <p id="form-error" class="app-notice" role="alert"></p>
   <div class="form-actions"><button class="btn secondary" type="button" data-do="prayer-cancel">취소</button><button class="btn">저장</button></div>
  </form>
 </section>`;
 render();
 $('#app h1').focus();
}
function openEditor(html){menuOpen=false;prayerEditor=html;render();$('#app h1').focus()}
function editManual(card){
 openEditor(`<section class="prayer-edit-screen"><h1 tabindex="-1">기도 카드 수정</h1><form id="manualPrayerForm" data-editor data-member="${esc(card.id)}" data-group="${esc(card.groupIds[0])}" data-name="${esc(card.name)}" data-removed="[]" class="card live-prayers"><label class="field" for="member-name">이름</label><input class="input" id="member-name" maxlength="80" required value="${esc(card.name)}"><div id="rows">${card.prayers.map(p=>row({id:p.prayer_id,content:p.content,urgent:p.urgent,scope:'common'})).join('')}</div><button type="button" class="batch-add" data-do="add-row">+ 항목 추가</button><p id="form-error" class="app-notice" role="alert"></p><div class="form-actions"><button class="btn secondary" type="button" data-do="prayer-cancel">취소</button><button class="btn">저장</button></div><button type="button" class="link remove-person" data-do="remove-person">이 사람 카드 삭제</button></form></section>`);
}
function openImport(){
 const target=groups.some(g=>g.id===selected&&g.leader_id===user.id)?selected:'', list=myList();
 importItems=[];
 openEditor(`<section class="prayer-edit-screen"><h1 tabindex="-1">기도 리스트 붙여넣기</h1><form id="import-form" data-editor class="card"><label class="field" for="import-text">이름과 기도제목이 있는 리스트</label><textarea class="input" id="import-text" placeholder="김철수&#10;1. 새 직장에 잘 적응하도록&#10;2. 가족의 건강&#10;&#10;이영희: 시험을 평안히 치르도록"></textarea><label class="field" for="import-target">넣을 곳</label><select class="input" id="import-target"><option value="">내 기도 리스트 (나만 보기)</option>${groups.filter(g=>g.leader_id===user.id&&g.id!==list?.id).map(g=>`<option value="${esc(g.id)}" ${g.id===target?'selected':''}>${esc(g.name)} (그룹원도 함께 봐요)</option>`).join('')}</select><div id="import-preview" aria-live="polite"></div><p id="form-error" class="app-notice" role="alert"></p><div class="form-actions"><button class="btn secondary" type="button" data-do="prayer-cancel">취소</button><button class="btn" id="import-save" disabled>카드 만들기</button></div></form></section>`);
}
function showImport(){
 const {people,loose}=groupPeople(importItems), ready=people.filter(p=>p.prayers.length), empty=people.filter(p=>!p.prayers.length);
 let count=0;
 const pick=(item,i,kind,label)=>`<button type="button" data-do="import-kind" data-index="${i}" data-kind="${kind}" aria-pressed="${item.kind===kind}">${label}</button>`;
 const line=(item,i)=>{if(item.kind==='name')count=0;return `<li class="import-${item.kind}">${item.kind==='prayer'?`<b>${++count}.</b>`:''}<span>${esc(item.text)}</span><div class="kind-pick" role="group" aria-label="이 줄의 종류">${pick(item,i,'name','이름')}${pick(item,i,'prayer','기도제목')}</div></li>`};
 $('#import-preview').innerHTML=importItems.length?`<p class="import-count"><strong>${ready.length}명, 기도제목 ${ready.reduce((n,p)=>n+p.prayers.length,0)}개</strong>로 나눴어요. 잘못 나뉜 줄은 오른쪽에서 <b>이름</b>인지 <b>기도제목</b>인지 눌러 주세요.</p>${loose.length?`<p class="import-warn">이름 없이 시작한 줄 ${loose.length}개가 있어요. 이름이 적힌 줄을 찾아 ‘이름’을 눌러 주세요.</p>`:''}${empty.length?`<p class="import-warn">기도제목이 없어 빠지는 이름: ${esc(empty.map(p=>p.name).join(', '))}</p>`:''}<ul class="import-lines">${importItems.map(line).join('')}</ul>`:'';
 const save=$('#import-save');save.disabled=!ready.length||!!loose.length;save.textContent=ready.length?`${ready.length}명 카드 만들기`:'카드 만들기';
}
async function saveImport(){
 const people=groupPeople(importItems).people.filter(p=>p.prayers.length);
 if(people.some(p=>p.name.length>80||p.prayers.length>50||p.prayers.some(x=>x.length>4000)))throw new Error('이름은 80자, 한 사람의 기도제목은 50개까지예요. 내용을 확인해 주세요.');
 const target=$('#import-target').value||await ensureMyList();
 const {data,error}=await client.rpc('group_prayer_view',{target});if(error)throw error;
 const existing=data.filter(x=>x.is_manual);
 // Same name goes to the same card and repeats are skipped, so retrying after a failure is safe.
 for(const person of people){
  const rows=existing.filter(x=>x.member_name===person.name), lines=[...new Set(person.prayers)].filter(x=>!rows.some(y=>y.content===x));
  if(!lines.length)continue;
  const result=rows.length?await client.from('manual_prayers').insert(lines.map(content=>({group_id:target,member_id:rows[0].member_id,content}))):await client.rpc('add_manual_member',{target,member_name:person.name,prayer_lines:lines});
  if(result.error)throw result.error;
 }
 await load();prayerEditor=null;importItems=[];await openPrayer(ALL);
}
async function saveManual(f){
 const name=$('#member-name').value.trim(), group=f.dataset.group, member=f.dataset.member;
 const rows=[...f.querySelectorAll('.batch-row')].map(el=>({el,id:el.dataset.id||null,text:el.querySelector('.batch-text').value.trim(),scope:'common',urgent:el.querySelector('.batch-urgent').checked,groups:[]}));
 if(!name||!rows.some(r=>r.text)||rows.some(r=>r.id&&!r.text))throw new Error('이름과 기도제목을 입력해 주세요.');
 const check=({data,error})=>{if(error||!data?.length)throw error||new Error('not saved');return data[0]};
 if(name!==f.dataset.name){check(await client.from('manual_members').update({name}).eq('id',member).select('id'));f.dataset.name=name}
 for(const r of rows){
  const state=rowState(r);if(!r.text||(r.id&&r.el.dataset.saved===state))continue;
  const value={content:r.text,urgent:r.urgent,updated_at:new Date().toISOString()}, table=client.from('manual_prayers');
  r.el.dataset.id=check(await(r.id?table.update(value).eq('id',r.id):table.insert({...value,group_id:group,member_id:member})).select('id')).id;r.el.dataset.saved=state;
 }
 const removed=JSON.parse(f.dataset.removed);
 if(removed.length){const {error}=await client.from('manual_prayers').delete().in('id',removed);if(error)throw error;f.dataset.removed='[]'}
 await loadProgress();await loadCards(selected,'m:'+member);prayerEditor=null;render();
}
async function openCalendar(){const now=new Date(),date=new Date(now.getFullYear(),now.getMonth()+calendarOffset,1),year=date.getFullYear(),month=date.getMonth(),days=new Date(year,month+1,0).getDate(),start=new Date(year,month,1).getDay(),first=`${year}-${String(month+1).padStart(2,'0')}-01`,last=`${year}-${String(month+1).padStart(2,'0')}-${String(days).padStart(2,'0')}`;const {data,error}=await client.from('prayer_day_stamps').select('day').gte('day',first).lte('day',last);if(error)throw error;const marked=new Set(data.map(x=>x.day));let cells=Array(start).fill('<td></td>');for(let d=1;d<=days;d++){let key=`${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;cells.push(`<td>${d}${marked.has(key)?'<br>🌿':''}</td>`)}while(cells.length%7)cells.push('<td></td>');let weeks='';for(let i=0;i<cells.length;i+=7)weeks+=`<tr>${cells.slice(i,i+7).join('')}</tr>`;modal(`${head('기도 달력')}<div class="calendar-heading"><button class="btn secondary small" data-do="calendar-month" data-step="-1">‹</button><h3>${year}년 ${month+1}월</h3><button class="btn secondary small" data-do="calendar-month" data-step="1" ${calendarOffset===0?'disabled':''}>›</button></div><table class="activity-calendar"><thead><tr>${['일','월','화','수','목','금','토'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${weeks}</tbody></table>`)}
function simpleForm(kind){const isGroup=kind==='group', isName=kind==='name';modal(`${head(isName?'이름 수정':isGroup?'그룹 만들기':'그룹 참여')}<form id="simple-form" data-kind="${kind}"><label class="field" for="value">${isName?'이름':isGroup?'그룹 이름':'초대 코드 또는 링크'}</label><input class="input" id="value" required maxlength="${isName?'80':isGroup?'100':'500'}" value="${isName?esc(profile.display_name):esc(sessionStorage.getItem('pfy-invite')||'')}"><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button type="button" class="btn secondary" data-do="close">취소</button><button class="btn">${isGroup?'만들기':isName?'저장':'참여'}</button></div></form>`)}
function pickInviteGroup() {
 const choices = groups.filter(group => group.leader_id === user.id && group.id !== myList()?.id);
 modal(`${head('친구 초대')}${choices.length ? `<label class="field" for="invite-group">초대할 그룹</label>
  <select class="input" id="invite-group"><option value="">그룹을 선택하세요</option>${choices.map(group => `<option value="${esc(group.id)}">${esc(group.name)}</option>`).join('')}</select>
  <div class="form-actions"><button class="btn" data-do="invite" disabled>초대 링크 만들기</button></div><p class="hint" id="invite-error" role="alert"></p>` : '<p>내가 그룹장인 그룹에서 초대 링크를 만들 수 있어요.</p>'}`);
 ($('#invite-group') || $('#modal .close'))?.focus();
}
const isIdle=()=>prayerEditor===null&&!selected&&!roomEditing&&!$('#modal').innerHTML;
// Supabase repeats SIGNED_IN whenever the tab regains focus. Keep the current screen for the same account.
async function refreshQuietly(){
 if(!isIdle())return;
 const actor=user.id;
 try{await load()}catch{return}
 if(user?.id===actor&&isIdle())render();
}
let sessionLoading=null;
async function sessionChanged(session){const nextUser=session?.user||null;
 if(!nextUser)stopMusic(true);
 if(nextUser&&user?.id===nextUser.id&&!loadError){
  if(sessionLoading===nextUser.id){user=nextUser;return}
  if(profile){user=nextUser;return refreshQuietly()}
 }
 if(user?.id!==nextUser?.id){close();page='home';mySection='';groupOpenedFromMy=false;showGroups=false;openTicket++;cards=[];importItems=[];roomEditing=false;prayerEditor=null;prayerDays=0;eden=null;seedHistory=null;lightCount=null}user=nextUser;profile=null;selected=null;loadError=false;notice('');if(user){const actor=user.id;sessionLoading=actor;try{await load()}catch{if(user?.id===actor){loadError=true;err()}}finally{if(sessionLoading===actor)sessionLoading=null}if(user?.id!==actor)return}render();if(user&&profile&&sessionStorage.getItem('pfy-invite'))simpleForm('join')}
async function refreshPrayerLight() {
 if (!user || page !== 'home' || roomEditing || prayerEditor !== null || document.hidden) return;
 const actor = user.id;
 const {data,error} = await client.rpc('prayer_light_count');
 if (!error && user?.id === actor && page === 'home' && !roomEditing && prayerEditor === null && data !== lightCount) {
  lightCount = data;
  render();
 }
}
setInterval(refreshPrayerLight, 60000);
document.addEventListener('visibilitychange', refreshPrayerLight);
if(client)client.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>sessionChanged(session),0)});else render();
document.addEventListener('click',async e=>{
 if(menuOpen&&!e.target.closest('.group-menu')&&!e.target.closest('[data-do=menu]')){menuOpen=false;document.querySelector('.group-menu')?.remove();document.querySelector('[data-do=menu]')?.setAttribute('aria-expanded','false')}
 const n=e.target.closest('[data-nav]');
 if(n){
  const target=n.dataset.nav;
  if (target==='decorate' && roomEditing) return;
  roomEditing=target==='decorate';
  page=roomEditing?'home':target;
  selected=null;menuOpen=false;mySection='';groupOpenedFromMy=false;prayerEditor=null;openTicket++;
  if(target==='groups'){await openPrayer();return}
  stopMusic(true);
  render();
  if (roomEditing) $('#app h1')?.focus();
  return;
 }
 const b=e.target.closest('[data-do]');if(!b)return;let act=b.dataset.do;notice('');
 try{
 if(act==='close')close();else if(act==='retry'){await load();loadError=false;render()}else if(act==='login'){
  b.disabled=true;
  const provider=b.dataset.provider;
  const options={redirectTo:location.origin+location.pathname};
  // Supabase defaults to Kakao profile and email scopes. This app only needs the account ID.
  if(provider==='kakao') options.queryParams={scope:''};
  const {error}=await client.auth.signInWithOAuth({provider,options});
  if(error)throw error;
 }
 else if(act==='logout'){const {error}=await client.auth.signOut();if(error)throw error}
 else if(act==='room-cancel'){roomEditing=false;page='my';mySection='';render()}
 else if(act==='prayer-cancel'){prayerEditor=null;render();$('[data-do=edit-prayers], [data-do=new]')?.focus()}
 else if(act==='mine'){page='my';mySection='prayers';render()}else if(act==='new'||act==='edit-prayers')editPrayers(act==='edit-prayers');else if(act==='new-group')simpleForm('group');else if(act==='join')simpleForm('join');else if(act==='edit-profile')simpleForm('name');
 else if(act==='my-section'||act==='my-menu'){mySection=b.dataset.section||'';if(mySection==='seeds')seedHistory=null;render();$('#app h1')?.setAttribute('tabindex','-1');$('#app h1')?.focus();if(mySection==='seeds')await loadSeedHistory()}
 else if(act==='answer'){
  const prayer=prayers.find(p=>p.id===b.dataset.id && p.owner_id===user.id);
  if(!prayer)return;
  b.disabled=true;
  try{
   const {data,error}=await client.rpc('set_prayer_answer',{target:prayer.id,value:!prayer.answered});
   if(error)throw error;
   prayer.answered=data;
   if(b.isConnected){b.setAttribute('aria-pressed',String(data));b.textContent=data?'✓ 응답됨':'응답 표시'}
  }finally{b.disabled=false}
 }
 else if(act==='seed-history'){seedHistory=null;render();await loadSeedHistory()}
 else if(act==='pick-invite')pickInviteGroup();
 else if(act==='add-row')addRowAfter($('#rows').lastElementChild).querySelector('.batch-text').focus();
 else if(act==='open-group'){groupOpenedFromMy=page==='my';await openPrayer(b.dataset.id)}
 else if(act==='pray-all')await openPrayer();
 else if(act==='list-back')await openPrayer(ALL,listKey);
 else if(act==='show-groups'){listKey=cards[cardIndex]?.key;selected=null;showGroups=true;menuOpen=false;render()}
 else if(act==='import')openImport();
 else if(act==='import-kind'){importItems[Number(b.dataset.index)].kind=b.dataset.kind;showImport();$(`[data-do=import-kind][data-index="${b.dataset.index}"][data-kind="${b.dataset.kind}"]`)?.focus()}
 else if(act==='text-size'){menuOpen=false;render();pickTextSize()}
 else if(act==='text-size-set'){setTextSize(b.dataset.size);pickTextSize()}
 else if(act==='edit-manual'){const card=cards[cardIndex];if(card&&canEditCard(card))editManual(card)}
 else if(act==='remove-row'){const old=b.closest('.batch-row'),f=b.closest('form');if(old.dataset.id)f.dataset.removed=JSON.stringify([...JSON.parse(f.dataset.removed),old.dataset.id]);if($('#rows').children.length===1)addRowAfter(old);old.remove()}
 else if(act==='remove-person')modal(`${head('카드 삭제')}<p><strong>${esc($('#manualPrayerForm').dataset.name)}</strong>님의 카드와 기도제목을 모두 삭제할까요? 되돌릴 수 없어요.</p><div class="form-actions"><button class="btn secondary" data-do="close">취소</button><button class="btn" data-do="remove-person-yes">삭제</button></div>`);
 else if(act==='remove-person-yes'){b.disabled=true;const {data,error}=await client.from('manual_members').delete().eq('id',$('#manualPrayerForm').dataset.member).select('id');if(error||!data?.length)throw error||new Error('not deleted');close();prayerEditor=null;await loadProgress();const at=cardIndex;await loadCards();cardIndex=Math.min(at,Math.max(0,cards.length-1));render()}
 else if(act==='music-pick')pickMusic();
 else if(act==='music-default'){setLink('');close();await startMusic()}
 else if(act==='music'){if(music.playing)stopMusic();else await startMusic();render()}
 else if(act==='back'){const home=selected===ALL;selected=null;showGroups=true;if(home||groupOpenedFromMy){page=home?'home':'my';groupOpenedFromMy=false;stopMusic(true)}render()}
 else if(act==='menu'){menuOpen=!menuOpen;render()}
 else if(act==='invite'){
  const picker=$('#invite-group');
  const groupId=picker?.value ?? selected;
  const group=groups.find(group=>group.id===groupId&&group.leader_id===user.id);
  if(!group)return;
  b.disabled=true;
  if(picker){picker.disabled=true;$('#invite-error').textContent=''}
  let invitation;
  try {
   invitation=await inviteGroup(client,group.id);
  } catch (error) {
   if(!picker)throw error;
   if(picker.isConnected)$('#invite-error').textContent='초대 링크를 만들지 못했어요. 다시 시도해 주세요.';
   return;
  } finally {
   b.disabled=false;
   if(picker)picker.disabled=false;
  }
  if(!b.isConnected)return;
  const url=new URL(location.pathname,location.origin);
  url.searchParams.set('invite',invitation.token);
  const canShare=typeof navigator.share==='function';
  modal(`${head('그룹 초대')}<p><strong>${esc(group.name)}</strong> · 7일 동안 유효</p><label class="field" for="invite-code">초대 코드</label><input id="invite-code" class="input invite-code" readonly value="${esc(invitation.code)}"><div class="form-actions"><button class="btn secondary" type="button" data-do="copy-code">코드 복사</button></div><label class="field" for="invite-link">초대 링크</label><input id="invite-link" class="input invite-field" readonly value="${esc(url.href)}"><div class="form-actions">${canShare?'<button class="btn" type="button" data-do="share-invite">공유하기</button>':''}<button class="btn secondary" type="button" data-do="copy">링크 복사</button></div><p class="hint" id="invite-status" role="status"></p>`);
 }
 else if(act==='share-invite'){
  b.disabled=true;
  const status=$('#invite-status');
  try{
   await navigator.share({title:'프레이포유 그룹 초대',url:$('.invite-field').value});
  }catch(error){
   if(error.name!=='AbortError') status.textContent='공유 창을 열지 못했어요. 링크를 복사해 카카오톡에서 보내세요.';
  }finally{b.disabled=false}
 }
 else if(act==='manual-add'){menuOpen=false;render();modal(`${head('기도할 사람 추가')}<form id="manual-form"><label class="field" for="manual-name">이름</label><input class="input" id="manual-name" maxlength="80" required><label class="field" for="manual-prayers">기도제목</label><textarea class="input" id="manual-prayers" required placeholder="한 줄에 하나씩 입력하거나 붙여넣기"></textarea><div class="form-actions"><button type="button" class="btn secondary" data-do="close">취소</button><button class="btn">저장</button></div></form>`)}
 else if(act==='copy'||act==='copy-code'){
  const field=$(act==='copy-code'?'.invite-code':'.invite-field');
  try{
   await navigator.clipboard.writeText(field.value);
   $('#invite-status').textContent=act==='copy-code'?'코드를 복사했어요.':'링크를 복사했어요.';
  }catch{
   field.focus();field.select();
   $('#invite-status').textContent='선택한 링크를 복사해 주세요.';
  }
 }
 else if(act==='calendar'){calendarOffset=0;await openCalendar()}
 else if(act==='calendar-month'){calendarOffset=Math.min(0,calendarOffset+Number(b.dataset.step));await openCalendar()}
 else if(act==='previous'&&cardIndex>0){cardIndex--;render()}
 else if(act==='next'){const card=cards[cardIndex];b.disabled=true;if(card&&(card.manual||card.id!==user.id)){for(const target of card.groupIds){const {error}=await client.rpc('complete_prayer_card',{target,person:card.id,manual:card.manual});if(error)throw error}await loadProgress()}if(cardIndex<cards.length-1){cardIndex++;render()}else if(selected===ALL){render();const left=todayCount();modal(`${head('기도를 마쳤어요')}<p>${left.total===left.done?`오늘 ${left.total}명을 위해 모두 기도했어요.`:`아직 기도하지 않은 사람이 ${left.total-left.done}명 있어요.`}</p><div class="form-actions"><button class="btn secondary" data-do="calendar">기도 달력</button><button class="btn" data-do="pray-home">홈으로</button></div>`)}else{render();const next=groups[groups.findIndex(g=>g.id===selected)+1];modal(`${head('이 그룹의 기도가 끝났어요')}<p>${next?'다음 그룹으로 넘어갈까요?':'그룹 목록으로 돌아갈까요?'}</p><div class="form-actions"><button class="btn secondary" data-do="close">여기서 마치기</button><button class="btn" data-do="${next?'next-group':'finish'}">${next?'다음 그룹':'그룹 목록'}</button></div>`)}}
 else if(act==='pray-home'){close();selected=null;page='home';stopMusic(true);render()}
 else if(act==='next-group'){const next=groups[groups.findIndex(g=>g.id===selected)+1];close();if(next)await openPrayer(next.id)}
 else if(act==='finish'){close();selected=null;showGroups=true;render()}
 }catch{b.disabled=false;err()}
});
document.addEventListener('change',e=>{if(e.target.matches('.batch-scope'))e.target.closest('.batch-row').querySelector('.batch-groups').hidden=e.target.value!=='groups';if(e.target.id==='invite-group')$('#modal [data-do=invite]').disabled=!e.target.value});
document.addEventListener('submit',async e=>{
 e.preventDefault();let f=e.target,button=f.querySelector('button:not([type=button])');if(button)button.disabled=true;notice('');
 try{
 if(f.id==='simple-form'&&f.dataset.kind==='name'){
  const name=$('#value').value.trim();if(!name)throw new Error('이름을 입력해 주세요.');const {error}=await client.from('profiles').upsert({id:user.id,display_name:name});if(error)throw error;profile={display_name:name};close();render();if(sessionStorage.getItem('pfy-invite'))simpleForm('join');
 }else if(f.id==='simple-form'&&f.dataset.kind==='group'){await createGroup(client,user.id,$('#value').value);await load();close();render()}
 else if(f.id==='simple-form'&&f.dataset.kind==='join'){let value=$('#value').value.trim();try{value=new URL(value).searchParams.get('invite')||value}catch{}await joinGroup(client,value);sessionStorage.removeItem('pfy-invite');await load();close();await openPrayer()}
 else if(f.id==='manual-form'){let lines=$('#manual-prayers').value.split(/\r?\n/).map(x=>x.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);if(!lines.length)throw new Error('기도제목을 입력해 주세요.');const target=selected===ALL?await ensureMyList():selected;const {data:added,error}=await client.rpc('add_manual_member',{target,member_name:$('#manual-name').value.trim(),prayer_lines:lines});if(error)throw error;await loadProgress();await loadCards(selected,'m:'+added);close();menuOpen=false;render()}
 else if(f.id==='music-form'){const link=$('#music-link').value.trim();if(!parseLink(link))throw new Error('유튜브 링크를 확인해 주세요.');setLink(link);close();await startMusic()}
 else if(f.id==='import-form')await saveImport();
 else if(f.id==='manualPrayerForm')await saveManual(f);
 else if(f.id==='prayer-form'){
  const rows=[...f.querySelectorAll('.batch-row')].map(x=>({el:x,id:x.dataset.id||null,text:x.querySelector('.batch-text').value.trim(),scope:x.querySelector('.batch-scope').value,urgent:x.querySelector('.batch-urgent').checked,groups:[...x.querySelectorAll('.batch-groups input:checked')].map(y=>y.value)}));
  if(!rows.some(r=>r.text))throw new Error('기도제목을 입력해 주세요.');
  if(rows.some(r=>r.id&&!r.text)||rows.some(r=>r.text&&r.scope==='groups'&&!r.groups.length))throw new Error('기도제목과 공유할 그룹을 확인해 주세요.');
  for(const r of rows){if(!r.text)continue;const state=rowState(r);if(r.id&&r.el.dataset.saved===state)continue;r.el.dataset.id=await savePrayer(client,{...r,groups:r.scope==='groups'?r.groups:[]});r.el.dataset.saved=state}
  await load();if(selected)await loadCards(selected,cards[cardIndex]?.key);prayerEditor=null;render();
 }
 }catch(error){const message=error.message?.includes('확인')||error.message?.includes('입력')?error.message:'저장하지 못했어요. 다시 시도해 주세요.';const formError=f.querySelector('#form-error');if(formError)formError.textContent=message;else notice(message)}finally{if(button)button.disabled=false}
});
document.addEventListener('input',e=>{if(e.target.id==='import-text'){importItems=parseList(e.target.value);showImport()}if(e.target.id==='music-volume')setVolume(e.target.value/100)});
let start=null;document.addEventListener('touchstart',e=>{if(e.target.closest('#personCard'))start=[e.changedTouches[0].clientX,e.changedTouches[0].clientY]},{passive:true});document.addEventListener('touchend',e=>{if(!start)return;let dx=e.changedTouches[0].clientX-start[0],dy=e.changedTouches[0].clientY-start[1];start=null;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.3)document.querySelector(dx<0?'[data-do=next]':'[data-do=previous]')?.click()},{passive:true});

document.addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Enter'&&e.target.matches('.batch-text')&&!e.shiftKey){e.preventDefault();if(e.target.value.trim())addRowAfter(e.target.closest('.batch-row')).querySelector('.batch-text').focus()}});
document.addEventListener('paste',e=>{if(!e.target.matches('.batch-text'))return;let text=e.clipboardData.getData('text');let lines=text.split(/\r?\n/).map(x=>x.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);if(lines.length<2)return;e.preventDefault();let old=e.target.closest('.batch-row');e.target.value=lines.shift();for(const line of lines){old=addRowAfter(old);old.querySelector('.batch-text').value=line}});
