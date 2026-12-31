import { verseOf } from './verses.mjs?v=2';
import {growth, mountTree, verseLimit} from './prayer-tree.mjs?v=full-3';
let unmountTree;
import { roomMarkup, mountRoom } from './home-room.mjs';
import { byId } from './eden-catalog.mjs';
import { savePrayer } from './prayer-api.mjs';
import { createGroup, joinGroup, inviteGroup } from './groups.mjs';
import { makeCards , sortGroups, groupRank } from './cards.mjs?v=4';
import { parseList, groupCards, splitSection, NO_NAME, isName } from './prayer-import.mjs?v=7';
import { music, startMusic, stopMusic, setVolume, setLink, parseLink, isYouTube } from './prayer-music.mjs?v=title-1';
import {profileOf} from './profile.mjs?v=3';
import { placeCard, mergeCards, takeCards, missing, alike, pieces, splitCard, widerAudience, sameAudience } from './card-organize.mjs?v=4';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const monthKey = value => { const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit'}).formatToParts(new Date(value)); return parts.find(p=>p.type==='year').value + parts.find(p=>p.type==='month').value; };
let user=null, profile=null, prayers=[], groups=[], shares=[], historyRows=[], page='home', selected=null, cards=[], cardIndex=0, menuOpen=false, progress={}, prayerDays=0, calendarOffset=0, loadError=false;
let mySection='', groupOpenedFromMy=false;
// ALL is my own prayer order: my list and everyone in my groups, one card per person.
const ALL='all', MY_LIST='내 기도 리스트';
let orderDraft=null; // group ids while the user is changing the group order
let listKey=null, showGroups=false, openTicket=0, importItems=[];
const myList=()=>groups.find(g=>g.leader_id===user.id&&g.name===MY_LIST);
// A card I entered lives in one group (home) and may also be shown in others.
const canEditCard=c=>c.manual&&groups.some(g=>g.id===c.home&&g.leader_id===user.id);
let roomEditing=false, prayerEditor=null;
let eden=null, seedHistory=null, lightCount=null;
let nicknames=new Map(); // Names I gave to joined members; only I see them.
const invite = new URL(location.href).searchParams.get('invite');
if (invite) { sessionStorage.setItem('pfy-invite', invite); history.replaceState(null,'',location.pathname); }
const client = window.supabase?.createClient('https://xpxhvxifdnlcbroqbmxx.supabase.co','sb_publishable_2bKdMkgVeYzCfx4rKNxkDA_v86jNlSG');
const notice = m => { $('#notice').textContent = m || ''; };
const modal = body => { $('#modal').innerHTML=`<div class="modal-back"><div class="modal" role="dialog" aria-modal="true">${body}</div></div>`; $('#modal input:not([type=checkbox]),#modal textarea')?.focus(); };
const close = () => { $('#modal').innerHTML=''; };
const head = title => `<div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="close" data-do="close" aria-label="닫기">×</button></div>`;
const err = () => notice('처리하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
const musicLabel=()=>isYouTube()?`${music.playing?'❚❚':'▶'} ${music.title||'유튜브 음악'}`:music.playing?'❚❚ 음악 끄기':'▶ 기도 음악';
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
 modal(`${head('글씨 크기')}<div class="size-pick">${TEXT_SIZES.map(([size,label])=>`<button type="button" data-do="text-size-set" data-size="${size}" aria-pressed="${size===textSize}">${label}</button>`).join('')}</div><p>말씀과 기도제목이 이 크기로 보여요.</p>`);
}
function pickMusic(){
 modal(`${head('기도 음악 바꾸기')}<form id="music-form"><label class="field" for="music-link">유튜브 또는 유튜브 뮤직 링크</label><input class="input" id="music-link" inputmode="url" autocomplete="off" required maxlength="500" placeholder="https://music.youtube.com/watch?v=…" value="${esc(music.link)}"><p class="hint">곡이나 재생목록의 공유 링크를 붙여넣어 주세요. 이 기기에 저장돼요.</p><p class="hint" id="form-error" role="alert"></p><div class="form-actions">${music.link?'<button type="button" class="btn secondary" data-do="music-default">기본 음악으로</button>':'<button type="button" class="btn secondary" data-do="close">취소</button>'}<button class="btn">저장하고 재생</button></div></form>`);
}
function navigation(){
 document.body.classList.toggle('group-detail',page==='groups'&&!!selected);
 document.body.classList.toggle('groups-page',page==='groups');
 const roomPage=(!!profile||(!user&&!!client))&&!needsName()&&!loadError&&page==='home'&&prayerEditor===null;
 document.body.classList.toggle('room-page',roomPage);
 document.body.classList.toggle('home-brand',roomPage&&!roomEditing);
 const fixed=roomPage&&!roomEditing;
 // The home screen cannot be scrolled, so an offset left by a longer page would stay.
 if(fixed&&!document.body.classList.contains('home-fixed'))scrollTo(0,0);
 document.body.classList.toggle('home-fixed',fixed);
}
function labelPrayer(p){return p.scope==='common'?'전체 공개':p.scope==='private'?'비공개':groups.filter(g=>shares.some(s=>s.prayer_id===p.id&&s.group_id===g.id)).map(g=>g.name).join(', ')||'그룹 공개'}
// One card in several groups is prayed for once a day, wherever it is first shown.
const prayed=x=>x.is_manual?Object.values(progress).flat().some(y=>y.is_manual&&y.member_id===x.member_id&&y.completed):x.completed;
const cardGroups=card=>card.manual?groups.filter(g=>(progress[g.id]||[]).some(x=>x.is_manual&&x.member_id===card.id)).map(g=>g.id):card.groupIds;
function cardDone(card){const has=id=>(progress[id]||[]).some(x=>x.member_id===card.id&&x.is_manual===card.manual&&x.completed);return card.manual?cardGroups(card).some(has):card.groupIds.length>0&&card.groupIds.every(has)}
// Inside one group, people already prayed for in another group are skipped; going through a finished group again shows everyone.
function nextCard(again){
 const ahead=selected===ALL?-1:cards.findIndex((c,i)=>i>cardIndex&&c.id!==user.id&&!cardDone(c));
 return ahead>=0?ahead:(selected===ALL||again)&&cardIndex<cards.length-1?cardIndex+1:-1;
}
function todayCount(){const people=new Map();for(const x of Object.values(progress).flat()){const key=x.is_manual+x.member_id;people.set(key,(people.get(key)??true)&&prayed(x))}return {total:people.size,done:[...people.values()].filter(Boolean).length}}
function completion(g){const list=progress[g.id]||[];return {total:list.length,done:list.filter(prayed).length}}
function historyView(){const months=[...new Set(historyRows.map(x=>x.month.slice(0,7)))].sort().reverse();return months.map(month=>{const latest=new Map();for(const h of historyRows.filter(x=>x.month.slice(0,7)<=month).sort((a,b)=>a.month.localeCompare(b.month)))latest.set(h.prayer_id,h);const entries=[...latest.values()];return `<section class="history-day"><h3>${esc(month.slice(0,4))}년 ${Number(month.slice(5))}월</h3><ol>${entries.map(x=>`<li>${x.urgent?'⚑ ':''}${esc(x.content)}</li>`).join('')}</ol></section>`}).join('')||'<p class="hint">아직 월별 기록이 없어요.</p>'}
function prayerList(items, manageAnswers=false){
 const parts=new Map();for(const p of items){const {section}=splitSection(p.content);parts.set(section,[...(parts.get(section)||[]),p])}
 return `<ol class="prayer-lines">${[...parts].map(([section,list])=>(section?`<li class="prayer-section">${esc(section)}</li>`:'')+list.map(p=>`<li><div class="prayer-line"><span>${p.urgent?'<span class="urgent-icon">⚑ 긴급</span>':''}${esc(splitSection(p.content).text)}</span>${manageAnswers ? `<button class="answer-toggle" aria-pressed="${!!p.answered}" data-do="answer" data-id="${esc(p.id)}">${p.answered ? '✓ 응답됨' : '응답 표시'}</button>` : ''}${p.owner_id===user.id?`<span class="line-controls"><span class="scope-label">${esc(labelPrayer(p))}</span></span>`:''}</div></li>`).join('')).join('')}</ol>`;
}
function renderMy() {
 const provider = user.app_metadata?.provider || user.identities?.[0]?.provider;
 const providerLabel = provider === 'kakao' ? '카카오' : provider === 'google' ? 'Google' : '확인할 수 없음';
 const menus = [
  ['account', '내 계정'], ['prayers', '나의 기도제목'], ['seeds','씨앗 내역'],
  ['calendar', '기도 달력'], ['groups', '내 그룹'],
  ['pick-invite', '친구 초대'], ['join', '초대 링크·코드 등록'], ['text-size', '글씨 크기'], ['help', '도움말'], ['policies', '이용 안내']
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
   <details><summary>기도제목은 누가 볼 수 있나요?</summary><p>전체 공개는 내가 속한 모든 그룹, 그룹 공개는 선택한 그룹에만 공유돼요. 비공개는 나만 볼 수 있어요.</p></details>
   <details><summary>그룹에 어떻게 참여하나요?</summary><p>그룹장의 초대 링크를 열고 로그인한 다음 참여를 눌러 주세요. 마이의 ‘초대 링크·코드 등록’에서도 입력할 수 있어요.</p></details>
   <details><summary>붙여넣은 기도 리스트는 누가 보나요?</summary><p>‘내 기도 리스트’에 넣은 이름과 기도제목은 나만 볼 수 있어요. 다른 그룹을 골라 넣으면 그 그룹원도 함께 봐요.</p></details>
   <details><summary>초대 링크는 어떻게 보내나요?</summary><p>마이의 ‘친구 초대’에서 내가 그룹장인 그룹을 고르고, 링크를 만들어 카카오톡으로 보내세요.</p></details>
  </section>`;
 }
 if (mySection === 'policies') {
  return `${heading}<section class="card my-help"><p>운영자 주안 · 문의 <a href="mailto:lyel@naver.com">lyel@naver.com</a> · 0507-1478-0946</p><p class="hint">아래 문서는 검토 중인 초안입니다.</p><p><a href="./policy-draft.html">개인정보 처리방침 및 이용약관 초안 보기</a></p></section>`;
 }
 return `${heading}<button class="card my-profile" data-do="my-section" data-section="account" aria-label="내 계정"><span class="avatar" aria-hidden="true">${esc(profile.display_name.slice(0,1))}</span><span><strong>${esc(profile.display_name)}</strong><small>로그인 방식 · ${providerLabel}</small></span><span aria-hidden="true">›</span></button>
 <div class="my-menu card">${menus.slice(1).map(([key, label]) => `<button ${key === 'calendar' || key === 'pick-invite' || key === 'join' || key === 'text-size' ? `data-do="${key}"` : `data-do="my-section" data-section="${key}"`}>${label}<span aria-hidden="true">›</span></button>`).join('')}</div>
 <button class="link my-logout" data-do="logout">로그아웃</button>`;
}
// The tree makes room for the verse; the letters shrink only if even the smallest tree would be touched.
function fitVerse(){
 const box=$('.day-verse'), text=box?.querySelector('blockquote');if(!text)return;
 text.style.fontSize='';
 let size=parseFloat(getComputedStyle(text).fontSize);
 while(size>15&&box.getBoundingClientRect().bottom>verseLimit(innerWidth,innerHeight,user?prayerDays:SAMPLE_DAYS))text.style.fontSize=--size+'px';
}
addEventListener('resize',fitVerse);document.fonts?.ready.then(fitVerse);
// Visitors see the same first screen, with a sample tree; signing up is asked only when they start.
const SAMPLE_DAYS=18;
function showHome(app){
 const days=user?prayerDays:SAMPLE_DAYS;
 const level = lightCount === null ? 0 : lightCount >= 6 ? 5 : lightCount >= 4 ? 4 : Math.min(lightCount, 3);
 const fruitCount=user?prayers.filter(p=>p.answered).length:1;
 const tree=growth(days);
 const [verse,verseRef]=verseOf();
 app.innerHTML = `<div class="tree-home">
  <figure class="day-verse"><blockquote>${esc(verse)}</blockquote><figcaption>${esc(verseRef)}</figcaption></figure>
  <div class="tree-illustration"><canvas role="img" aria-label="${tree.name}, 다 자란 나무 ${tree.mature}그루, 응답 ${fruitCount}개"></canvas></div>
  ${tree.mature>7 ? `<small>다 자란 나무 ${tree.mature}그루</small>` : ''}
  <button class="tree-start" data-nav="groups">중보기도 시작</button>
 </div>`;
 fitVerse();
 unmountTree=mountTree(app.querySelector("canvas"),days,fruitCount,level,true,app.querySelector(".day-verse"));
}
// Groups show each member by name, so a new member enters it once before anything else.
const needsName=()=>!!user&&!!profile?.isNew;
function showNameStep(app){
 if(app.querySelector('#profile-form'))return;
 const known=user.user_metadata||{};
 app.innerHTML=`<div class="auth-wrap"><div class="card"><h1>반가워요</h1><p class="sub">이름은 그룹에서 함께 사용할 때 표기됩니다.</p><form id="profile-form"><label class="field" for="display-name">이름</label><input class="input" id="display-name" name="name" maxlength="80" required autocomplete="name" value="${esc(known.full_name||known.name||'')}"><p class="hint" id="form-error" role="alert"></p><button class="btn">시작하기</button></form></div><button class="link my-logout" data-do="logout">로그아웃</button></div>`;
}
function askLogin(){
 modal(`${head('가입하고 시작하기')}<p>기도제목을 저장하려면 가입이 필요해요. 이미 가입했다면 같은 버튼으로 로그인돼요.</p><div class="login-pick"><button class="btn" data-do="login" data-provider="google">Google로 계속하기</button><button class="btn secondary" data-do="login" data-provider="kakao">카카오로 계속하기</button></div>`);
}
function render(){
 unmountTree?.(); unmountTree=null;
 navigation(); const app=$('#app');
 if(!client){app.innerHTML='<p>로그인 모듈을 불러오지 못했어요. 새로고침해 주세요.</p>';return}
 if(!user){showHome(app);return}
 if(loadError){app.innerHTML='<div class="card"><p>정보를 불러오지 못했어요.</p><button class="btn" data-do="retry">다시 시도</button></div>';return}
 if(!profile){app.innerHTML='<p>계정을 준비하고 있어요.</p>';return}
 if(needsName()){showNameStep(app);return}
 if (prayerEditor !== null) {
  // Re-rendering must never replace a form the user is typing in.
  if (!app.querySelector('[data-editor]')) app.innerHTML = prayerEditor;
  return;
 }
 if (page === 'home') {
  if (!roomEditing) {
   showHome(app);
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
  app.innerHTML=`<div class="detail-header pray-header"><button class="header-link" data-do="list-back">‹ 이전</button><h1>기도 그룹</h1><button class="header-link end" data-do="new-group">+ 만들기</button></div><button class="today-line" data-do="calendar"><strong>오늘의 기도</strong><span>${today.done} / ${today.total}명 ›</span></button>${orderDraft?orderView():`<button class="btn pray-all" data-do="pray-all">전체 이어서 기도하기</button>${groups.length>1?'<div class="order-line"><span>위에 있는 그룹부터 기도해요</span><button data-do="order">순서 바꾸기</button></div>':''}<div class="live-group-list">${groups.map(g=>`<button class="group-box" data-do="open-group" data-id="${esc(g.id)}"><div class="group-copy"><strong>${esc(g.name)}</strong><small>${g.id===myList()?.id?'나만 보는 리스트':g.leader_id===user.id?'그룹장':'그룹원'}</small></div><span>${completion(g).total?(completion(g).done===completion(g).total?'✓ 기도 완료':`${completion(g).done} / ${completion(g).total}명`):'—'}</span><span>›</span></button>`).join('')||'<p class="hint">아직 그룹이 없어요. 초대받은 링크나 코드는 마이에서 등록할 수 있어요.</p>'}</div>`}`;return}
 if(page==='groups'&&selected){
 const all=selected===ALL, g=all?null:groups.find(x=>x.id===selected); if(!all&&!g){selected=null;showGroups=true;return render()}
 const card=cards[cardIndex], today=todayCount(), leader=!all&&g.leader_id===user.id, mine=card?.id===user.id;
 app.innerHTML=`<div class="detail-header ${all?'pray-header':''}">${all?'<button class="header-link" data-do="back">‹ 홈</button>':'<button class="header-icon" data-do="back" aria-label="이전 화면으로">‹</button>'}<h1>${all?'중보기도':esc(g.name)}</h1><div class="header-actions">${all?'<button class="link" data-do="show-groups">그룹 보기</button>':''}<button class="header-icon" data-do="menu" aria-label="메뉴" aria-expanded="${menuOpen}">☰</button></div>${menuOpen?`<div class="group-menu">${all||leader?'<button data-do="import">기도 리스트 붙여넣기</button><button data-do="manual-add">기도할 사람 추가</button><button data-do="organize">카드 정리 (묶기·합치기)</button>':''}<button data-do="new">내 기도제목 추가</button>${leader&&g.id!==myList()?.id?'<button data-do="invite">그룹원 초대</button>':''}</div>`:''}</div>
 <div class="card-progress"><button class="today-mini" data-do="calendar" aria-label="오늘의 기도 ${today.done} / ${today.total}명, 기도 달력 보기">오늘의 기도 <b>${today.done} / ${today.total}명</b> ›</button><span>${card?`${cardIndex+1} / ${cards.length}`:''}</span></div>
 ${card?`<article class="person-card pray-card ${cardDone(card)?'prayed':''}" id="personCard"><div class="person-card-head"><div class="avatar">${esc(card.name.slice(0,1))}</div><div><strong>${mine?'나의 기도제목':esc(card.name)}</strong><small class="card-month">${Number(card.month.slice(4))}월 기도제목${all&&!mine&&card.groupIds.some(id=>id!==myList()?.id)?' · '+esc(cardLabel(card)):''}</small></div>${cardDone(card)?'<span class="done-badge">✓ 기도 완료</span>':''}${mine?'<button class="my-settings" data-do="edit-prayers" aria-label="나의 기도제목 수정">수정</button>':canEditCard(card)?'<button class="my-settings" data-do="edit-manual" aria-label="이 카드 수정">수정</button>':!card.manual?'<button class="my-settings" data-do="rename-member" aria-label="이 친구 이름 바꾸기">이름 수정</button>':''}</div>${prayerList(card.prayers)}</article>`:`<section class="card pray-empty"><h2>${all?'기도 리스트를 넣어 보세요':'아직 기도제목이 없어요'}</h2>${all||leader?'<p class="sub">가지고 있는 리스트를 붙여넣으면 사람별 카드로 나눠 드려요.</p><button class="btn" data-do="import">기도 리스트 붙여넣기</button>':''}</section>`}
 <div class="pray-dock">${card?`<div class="card-controls"><button class="btn secondary" data-do="previous" ${cardIndex===0?'disabled':''}>이전</button><button class="btn" data-do="next">${cardIndex===cards.length-1?'기도 마치기':'다음 기도'} →</button></div>`:''}<div class="music-bar ${isYouTube()?'music-title':''}"><button data-do="music" aria-pressed="${music.playing}">${esc(musicLabel())}</button>${isYouTube()?'':`<input id="music-volume" type="range" min="0" max="100" value="${Math.round(music.volume*100)}" aria-label="음악 크기">`}<button data-do="music-pick">음악 바꾸기</button></div></div>`;return}
 if(page==='my') app.innerHTML=renderMy();
}
async function load(){
 const actor=user.id;
 const [nicks,order,pr,gs,ps,sh,hist] = await Promise.all([client.from('member_nicknames').select('member_id,name').eq('owner_id',user.id),client.from('prayer_group_order').select('group_ids').eq('user_id',user.id).maybeSingle(),client.from('profiles').select('display_name').eq('id',user.id).maybeSingle(),client.from('groups').select('id,name,leader_id').order('name'),client.from('prayers').select('id,owner_id,content,scope,urgent,updated_at,answered').eq('owner_id',user.id).order('urgent',{ascending:false}).order('updated_at',{ascending:false}),client.from('prayer_shares').select('prayer_id,group_id'),client.from('prayer_monthly_history').select('prayer_id,month,content,urgent,scope').eq('owner_id',user.id).order('month',{ascending:false})]);
 if(pr.error||gs.error||ps.error||sh.error||hist.error) throw new Error('load failed');
 if(user?.id!==actor)return;
 profile=profileOf(pr.data);nicknames=new Map((nicks.data||[]).map(x=>[x.member_id,x.name]));groups=gs.data;groups=sortGroups(groups,order.data?.group_ids||[],myList()?.id);prayers=ps.data;shares=sh.data;historyRows=hist.data;await loadProgress();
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
async function loadHomes(ids){
 if(!ids.length)return new Map();
 const {data,error}=await client.from('manual_members').select('id,group_id').in('id',ids);if(error)throw error;
 return new Map(data.map(x=>[x.id,x.group_id]));
}
const withNickname=row=>row.is_manual||row.member_id===user.id?row:{...row,own_name:row.member_name,member_name:nicknames.get(row.member_id)||row.member_name};
function renameMember(card){
 const own=card.prayers[0].own_name;
 modal(`${head('이름 바꾸기')}<form id="nick-form" data-member="${esc(card.id)}"><label class="field" for="nick-name">나에게 보일 이름</label><input class="input" id="nick-name" maxlength="80" value="${esc(card.name)}"><p class="hint">바꾼 이름은 나에게만 보여요. 비우면 친구가 정한 이름(${esc(own)})으로 돌아가요.</p><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button type="button" class="btn secondary" data-do="close">취소</button><button class="btn">저장</button></div></form>`);
}
async function saveNickname(member,name){
 const card=cards.find(c=>!c.manual&&c.id===member), own=card.prayers[0].own_name, table=client.from('member_nicknames');
 const {error}=await (name&&name!==own?table.upsert({owner_id:user.id,member_id:member,name}):table.delete().eq('owner_id',user.id).eq('member_id',member));
 if(error)throw error;
 if(name&&name!==own)nicknames.set(member,name);else nicknames.delete(member);
 card.name=nicknames.get(member)||own;
}
async function loadCards(target=selected,keep=null){
 const from=target===ALL?groups:groups.filter(g=>g.id===target);
 const rows=await Promise.all(from.map(async g=>{const {data,error}=await client.rpc('group_prayer_view',{target:g.id});if(error)throw error;return data.map(x=>({...x,group_id:g.id}))}));
 cards=makeCards(rows.flat().map(withNickname),user.id,prayers,monthKey,target===ALL?groupRank(groups,myList()?.id):undefined);
 const homes=await loadHomes(cards.filter(c=>c.manual).map(c=>c.id));for(const c of cards)if(c.manual)c.home=homes.get(c.id);
 const kept=cards.findIndex(c=>c.key===keep), others=cards.filter(c=>c.id!==user.id);
 // Resume at the first person not yet prayed for today.
 const resume=others.some(cardDone)?cards.findIndex(c=>c.id!==user.id&&!cardDone(c)):0;
 cardIndex=Math.max(0,kept>=0?kept:resume);
}
async function openPrayer(target=ALL,keep=null){
 const ticket=++openTicket;
 page='groups';selected=null;showGroups=false;orderDraft=null;menuOpen=false;render();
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
function row(p=null){return `<div class="batch-row" data-id="${esc(p?.id||'')}" data-saved="${p?esc(savedState(p)):''}"><div class="batch-main"><textarea class="batch-text" maxlength="4000" aria-label="기도제목" placeholder="기도제목을 입력하세요">${esc(p?.content||'')}</textarea><select class="batch-scope" aria-label="공유 범위"><option value="common" ${p?.scope==='common'?'selected':''}>전체 공개</option><option value="groups" ${p?.scope==='groups'?'selected':''}>그룹 공개</option><option value="private" ${p?.scope==='private'?'selected':''}>비공개</option></select></div><label class="urgent-choice"><input class="batch-urgent" type="checkbox" ${p?.urgent?'checked':''}> 긴급</label><button type="button" class="row-remove" data-do="remove-row">삭제</button><div class="batch-groups" ${p?.scope==='groups'?'':'hidden'}>${groups.map(g=>`<label><input type="checkbox" value="${esc(g.id)}" ${p&&shares.some(s=>s.prayer_id===p.id&&s.group_id===g.id)?'checked':''}> ${esc(g.name)}</label>`).join('')}</div></div>`}
function addRowAfter(old){old.insertAdjacentHTML('afterend',row());let next=old.nextElementSibling;next.querySelector('.batch-scope').value=old.querySelector('.batch-scope').value;next.querySelector('.batch-groups').hidden=next.querySelector('.batch-scope').value!=='groups';const selected=new Set([...old.querySelectorAll('.batch-groups input:checked')].map(x=>x.value));for(const box of next.querySelectorAll('.batch-groups input'))box.checked=selected.has(box.value);return next}
function editPrayers(all) {
 menuOpen=false;
 prayerEditor = `<section class="prayer-edit-screen">
  <h1 tabindex="-1">${all ? '기도제목 수정' : '기도제목 쓰기'}</h1>
  <form id="prayer-form" data-editor class="card live-prayers">
   <div id="rows">${all && prayers.length ? prayers.map(row).join('') : row()}</div>
   <button type="button" class="batch-add" data-do="add-row">+ 항목 추가</button>
   <p class="hint">전체 공개는 내가 속한 모든 그룹, 그룹 공개는 고른 그룹, 비공개는 나만 볼 수 있어요.</p>
   <p id="form-error" class="app-notice" role="alert"></p>
   <div class="form-actions"><button class="btn secondary" type="button" data-do="prayer-cancel">취소</button><button class="btn">저장</button></div>
  </form>
 </section>`;
 render();
 $('#app h1').focus();
}
function openEditor(html){menuOpen=false;prayerEditor=html;render();$('#app h1').focus()}
function editManual(card){
 openEditor(`<section class="prayer-edit-screen"><h1 tabindex="-1">기도 카드 수정</h1><form id="manualPrayerForm" data-editor data-member="${esc(card.id)}" data-group="${esc(card.home)}" data-name="${esc(card.name)}" data-removed="[]" class="card live-prayers"><label class="field" for="member-name">이름 (비워도 돼요)</label><input class="input" id="member-name" maxlength="80" value="${card.name===NO_NAME?'':esc(card.name)}"><div id="rows">${card.prayers.map(p=>row({id:p.prayer_id,content:p.content,urgent:p.urgent,scope:'common'})).join('')}</div><button type="button" class="batch-add" data-do="add-row">+ 항목 추가</button><p id="form-error" class="app-notice" role="alert"></p><div class="form-actions"><button class="btn secondary" type="button" data-do="prayer-cancel">취소</button><button class="btn">저장</button></div><button type="button" class="link remove-person" data-do="remove-person">이 카드 삭제</button></form></section>`);
}
const cardLabel=c=>c.groupIds.filter(id=>id!==myList()?.id).map(id=>groups.find(g=>g.id===id)?.name).filter(Boolean).join(', ')||'안 묶은 카드';
const groupLabel=g=>g?.id===myList()?.id?'내 기도 리스트':g?.name||'';
const pairKey=(a,b)=>[a,b].sort().join('/');
let notSame=[];try{notSame=JSON.parse(localStorage.getItem('pfy-not-same'))||[]}catch{}
const picked=()=>{const ids=[...document.querySelectorAll('.organize-list input:checked')].map(x=>x.value);return cards.filter(c=>c.manual&&ids.includes(c.id))};
async function openOrganize(){
 if(selected!==ALL)await openPrayer(ALL);
 showOrganize();
}
function showOrganize(done=''){
 const own=cards.filter(canEditCard), twins=c=>c.name===NO_NAME?[]:own.filter(x=>x!==c&&x.name!==NO_NAME&&alike(x.name,c.name)&&!notSame.includes(pairKey(x.id,c.id)));
 const row=(c,here)=>`<label><input type="checkbox" value="${esc(c.id)}"><span><strong>${esc(c.name)}</strong><small>${esc(c.prayers[0].content)}${c.prayers.length>1?` 외 ${c.prayers.length-1}개`:''}</small>${also(c,here)}</span></label>${twins(c).map(x=>`<button type="button" class="twin" data-do="twin" data-a="${esc(c.id)}" data-b="${esc(x.id)}">‘${esc(x.name)}’ 카드와 같은 사람인가요? ›</button>`).join('')}`;
 const also=(c,here)=>{const rest=c.groupIds.filter(id=>id!==here&&id!==myList()?.id).map(id=>groups.find(g=>g.id===id)?.name).filter(Boolean);return here&&rest.length?`<small class="also">${esc(rest.join(', '))}에도 있어요</small>`:''};
 // A card sits in the box of every group it belongs to; the private list holds the ones not grouped yet.
 const box=(title,list,cls,here='')=>list.length?`<section class="organize-box ${cls}"><h2>${esc(title)} <small>${list.length}장</small></h2>${list.map(c=>row(c,here)).join('')}</section>`:'';
 const mine=myList()?.id, inGroup=id=>own.filter(c=>c.groupIds.includes(id));
 const boxes=groups.filter(g=>g.id!==mine).map(g=>box(g.name,inGroup(g.id),'grouped',g.id)).join('')+box('아직 안 묶은 카드',own.filter(c=>c.groupIds.every(id=>id===mine)),'loose');
 $('#app').innerHTML='';
 openEditor(`<section class="prayer-edit-screen organize"><header class="organize-head"><div><h1 tabindex="-1">카드 정리</h1><button type="button" data-do="prayer-cancel">닫기</button></div><p class="sub" role="status">${done?esc(done):'정리할 카드를 고르고 아래 버튼을 눌러 주세요.'}</p></header><form id="organize-form" data-editor><div class="organize-list">${boxes||'<p class="hint">정리할 카드가 없어요.</p>'}</div></form><div class="organize-dock"><p>카드를 골라 주세요</p><div><button class="btn" type="button" data-do="organize-group" disabled>그룹으로<br>묶기</button><button class="btn secondary" type="button" data-do="organize-merge" disabled>한 장으로<br>합치기</button><button class="btn secondary" type="button" data-do="organize-split" disabled>카드<br>나누기</button><button class="btn secondary" type="button" data-do="organize-mine" disabled>내 기도<br>제목으로</button></div></div></section>`);
}
function askTwin(a,b){
 const pair=[a,b].map(id=>cards.find(c=>c.id===id));if(!pair.every(Boolean))return;
 modal(`${head('같은 사람인가요?')}${pair.map(c=>`<div class="twin-card"><strong>${esc(c.name)}</strong> <small>${esc(cardLabel(c))}</small>${c.prayers.map(p=>`<p>${esc(p.content)}</p>`).join('')}</div>`).join('')}<div class="form-actions"><button type="button" class="btn secondary" data-do="twin-no" data-a="${esc(a)}" data-b="${esc(b)}">다른 사람</button><button type="button" class="btn" data-do="twin-yes" data-a="${esc(a)}" data-b="${esc(b)}">같은 사람 · 합치기</button></div>`);
}
function countPicked(){
 const n=picked().length;
 $('.organize-dock p').textContent=n?`${n}장 골랐어요`:'카드를 골라 주세요';
 $('[data-do=organize-group]').disabled=$('[data-do=organize-mine]').disabled=!n;$('[data-do=organize-merge]').disabled=n<2;$('[data-do=organize-split]').disabled=n!==1||parts(picked()[0]).length<2;
}
const parts=card=>pieces(card,isName,NO_NAME);
function orderView(){
 return `<ol class="order-list">${orderDraft.map((id,i)=>{const g=groups.find(x=>x.id===id), move=(step,label,off)=>`<button data-do="order-move" data-index="${i}" data-step="${step}" aria-label="${esc(g.name)} ${label}" ${off?'disabled':''}>${step<0?'▲':'▼'}</button>`;return `<li><strong>${i+1}. ${esc(g.name)}${id===myList()?.id?' <small>안 묶은 카드</small>':''}</strong>${move(-1,'위로',i===0)}${move(1,'아래로',i===orderDraft.length-1)}</li>`}).join('')}</ol><div class="form-actions"><button class="btn secondary" data-do="order-cancel">취소</button><button class="btn" data-do="order-save">저장</button></div>`;
}
function groupPick(list){
 return groups.filter(g=>g.leader_id===user.id&&g.id!==myList()?.id).map(g=>{const n=list.filter(c=>c.groupIds.includes(g.id)).length, all=n===list.length;return `<label><input type="checkbox" value="${esc(g.id)}" data-was="${all}" ${all?'checked':''}><span>${esc(g.name)}${n&&!all?` <small>${n}장은 이미 있어요</small>`:''}</span></label>`}).join('');
}
function askOrganize(kind){
 const list=picked(), names=esc(list.map(c=>c.name).join(', ')), foot=label=>`<p id="form-error" class="app-notice" role="alert"></p><div class="form-actions"><button type="button" class="btn secondary" data-do="close">취소</button><button class="btn">${label}</button></div></form>`;
 if(!list.length)return;
 if(kind==='group'){
  const options=groupPick(list);
  modal(`${head('그룹으로 묶기')}<form id="organize-group"><p>${names}</p>${options?`<p class="field">어느 그룹에 넣을까요? <small>여러 개 골라도 돼요</small></p><div class="group-pick">${options}</div>`:''}<label class="field" for="organize-name">새 그룹 만들기</label><input class="input" id="organize-name" maxlength="100" placeholder="예: 청년부"><p class="hint">여러 그룹에 넣어도 카드는 한 장이고, 기도할 때도 한 번만 나와요. 초대한 그룹원이 있는 그룹이면 그분들도 함께 봐요.</p>${foot('저장')}`);
 }
 else if(kind==='merge'){
  const wider=widerAudience(list,myList()?.id), names=wider.map(id=>`‘${esc(groupLabel(groups.find(g=>g.id===id)))}’`).join(', ');
  modal(`${head('한 장으로 합치기')}<form id="organize-merge" data-shown="${esc(wider.join(','))}"><label class="field" for="organize-keep">남길 카드</label><select class="input" id="organize-keep">${list.map(c=>`<option value="${esc(c.id)}">${esc(c.name)} · ${esc(cardLabel(c))}</option>`).join('')}</select><p>기도제목 ${missing([],list).length}개가 한 장에 모여요. 똑같은 기도제목은 하나만 남아요.</p>${wider.length?`<p class="who-sees">합치면 이 카드의 기도제목을 ${names} 그룹 사람들이 모두 볼 수 있어요.</p>`:''}<p class="hint">나중에 ‘카드 나누기’로 다시 나눌 수 있어요.</p>${foot('합치기')}`);
 }
 else if(kind==='split'){
  const options=groupPick(list);
  modal(`${head('카드 나누기')}<form id="organize-split"><p class="field">새 카드로 뺄 것을 골라 주세요</p><div class="group-pick split-pick">${parts(list[0]).map((x,n)=>`<label><input type="checkbox" value="${n}"><span>${esc(x.text)}</span></label>`).join('')}</div>${options?`<p class="field">새 카드를 넣을 그룹 <small>안 골라도 돼요</small></p><div class="group-pick" id="split-groups">${options}</div>`:''}<label class="field" for="split-name">새 카드 이름 (비워도 돼요)</label><input class="input" id="split-name" maxlength="80">${foot('나누기')}`);
 }
 else modal(`${head('내 기도제목으로 옮기기')}<form id="organize-mine"><p><strong>${names}</strong> 카드의 기도제목 ${missing([],list).length}개를 내 기도제목으로 옮겨요.</p><p class="hint">옮긴 기도제목은 ‘비공개’로 들어가고, 원래 카드는 없어져요.</p>${foot('옮기기')}`);
}
async function saveOrganize(kind){
 const list=picked();let done;
 try{
  if(kind==='organize-group'){
   const boxes=[...document.querySelectorAll('.group-pick input')], add=boxes.filter(x=>x.checked&&x.dataset.was!=='true').map(x=>x.value), drop=boxes.filter(x=>!x.checked&&x.dataset.was==='true').map(x=>x.value), name=$('#organize-name').value.trim();
   if(!add.length&&!drop.length&&!name)throw new Error('그룹을 고르거나 새 그룹 이름을 입력해 주세요.');
   if(name&&(name===MY_LIST||groups.some(g=>g.leader_id===user.id&&g.name===name)))throw new Error('이미 있는 이름이에요. 그룹 이름을 확인해 주세요.');
   if(name){await createGroup(client,user.id,name);await load();const made=groups.find(g=>g.leader_id===user.id&&g.name===name)?.id;if(!made)throw new Error('group unavailable');add.push(made)}
   const mine=await ensureMyList(), label=ids=>ids.map(id=>groupLabel(groups.find(g=>g.id===id))).join(', ');
   for(const card of list)await placeCard(client,card,add,drop,mine);
   done=add.length?`${list.length}장을 ‘${label(add)}’에 넣었어요.`:`${list.length}장을 ‘${label(drop)}’에서 뺐어요.`;
  }else if(kind==='organize-merge'){
   const keep=list.find(c=>c.id===$('#organize-keep').value);
   await mergeCards(client,keep,list.filter(c=>c!==keep),myList()?.id,($('#organize-merge').dataset.shown||'').split(',').filter(Boolean));done=`‘${keep.name}’ 카드 한 장으로 합쳤어요.`;
  }else if(kind==='organize-split'){
   const card=list[0], all=parts(card), taken=[...document.querySelectorAll('.split-pick input:checked')].map(x=>all[Number(x.value)]);
   if(!taken.length||taken.length===all.length)throw new Error('새 카드로 뺄 것과 남길 것이 하나씩은 있어야 해요. 확인해 주세요.');
   const name=$('#split-name').value.trim()||NO_NAME, into=[...document.querySelectorAll('#split-groups input:checked')].map(x=>x.value), mine=await ensureMyList();
   await splitCard(client,card,all,taken,{name,groups:into,mine});done='카드를 둘로 나눴어요.';
  }else{await takeCards(client,list,prayers,savePrayer);done='내 기도제목으로 옮겼어요.'}
 }catch(error){
  // Some cards may already be done; show what is really stored before the user tries again.
  if(/입력|확인/.test(error.message||''))throw error;
  await load();await loadCards(ALL);close();showOrganize('일부를 처리하지 못했어요. 남은 카드를 다시 골라 주세요.');return;
 }
 await load();await loadCards(ALL);close();showOrganize(done);
}
function openImport(){
 const target=groups.some(g=>g.id===selected&&g.leader_id===user.id)?selected:'', list=myList();
 importItems=[];importPast=[];importNext=[];importNow=JSON.stringify(['',[]]);
 openEditor(`<section class="prayer-edit-screen"><header class="organize-head import-head"><div><h1 tabindex="-1">기도 리스트 붙여넣기</h1><button type="button" data-do="import-undo" aria-label="되돌리기" disabled><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button><button type="button" data-do="import-redo" aria-label="다시 돌리기" disabled><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"/></svg></button></div></header><form id="import-form" data-editor class="card"><label class="field" for="import-text">이름과 기도제목이 있는 리스트</label><textarea class="input" id="import-text" placeholder="김철수&#10;1. 새 직장에 잘 적응하도록&#10;2. 가족의 건강&#10;&#10;이영희: 시험을 평안히 치르도록"></textarea><label class="field" for="import-target">넣을 곳</label><select class="input" id="import-target"><option value="">내 기도 리스트 (나만 보기)</option>${groups.filter(g=>g.leader_id===user.id&&g.id!==list?.id).map(g=>`<option value="${esc(g.id)}" ${g.id===target?'selected':''}>${esc(g.name)} (그룹원도 함께 봐요)</option>`).join('')}</select><div id="import-preview" aria-live="polite"></div><p id="form-error" class="app-notice" role="alert"></p><div class="form-actions"><button class="btn secondary" type="button" data-do="prayer-cancel">취소</button><button class="btn" id="import-save" disabled>카드 만들기</button></div></form></section>`);
}
// Undo and redo for the paste screen. Quick typing in one box counts as one step.
let importPast=[], importNext=[], importNow='', typed={};
function remember(box=''){
 const now=JSON.stringify([$('#import-text').value,importItems]);if(now===importNow)return;
 if(!(box&&typed.box===box&&Date.now()-typed.at<1200))importPast.push(importNow);
 typed={box,at:Date.now()};importNow=now;importNext=[];showSteps();
}
function showSteps(){$('[data-do=import-undo]').disabled=!importPast.length;$('[data-do=import-redo]').disabled=!importNext.length}
function stepImport(from,to){
 if(!from.length)return;
 to.push(importNow);importNow=from.pop();typed={};
 const [text,items]=JSON.parse(importNow);$('#import-text').value=text;importItems=items;showImport();showSteps();
}
const fitLine=el=>{el.style.height='auto';el.style.height=el.scrollHeight+'px'};
// Without its name, a card stays a card of its own.
function dropLine(i){
 const item=importItems[i], next=importItems.slice(i+1).find(x=>x.kind!=='skip');
 if((item.kind==='name'||item.fresh)&&next&&next.kind!=='name')next.fresh=true;
 item.kind='skip';
}
function showImport(){
 const parts=groupCards(importItems), total=parts.filter(c=>c.prayers.length).length;
 const kind=(item,value,label)=>`<option value="${value}" ${item.kind===value?'selected':''}>${label}</option>`;
 // The menu is a native select laid over the label, so a phone opens its own picker with one tap.
 const line=({item,i},first,bare,solo)=>`<li class="import-${item.kind}"><textarea class="import-line" rows="1" data-index="${i}" maxlength="4000" aria-label="내용 고치기">${esc(item.text)}</textarea><label class="import-kind"><i aria-hidden="true">${{name:'이름',prayer:'기도제목',section:'구분'}[item.kind]||'제외'}</i><select data-index="${i}" aria-label="${esc(item.text)} 바꾸기">${kind(item,'name','이름')}${kind(item,'prayer','기도제목')}${kind(item,'section','구분 제목')}${(item.kind==='name'&&!bare)||(first&&!item.fresh)?'':`<option value="fresh">${item.fresh?'앞 카드에 다시 붙이기':'새 카드로 하기'}</option>`}${item.kind==='name'&&(bare||solo)?`<option value="solo">${solo?'이웃 이름과 다시 묶기':'이 이름만 카드 한 장으로'}</option>`:''}<option value="skip">이 줄 빼기</option></select></label></li>`;
 $('#import-preview').innerHTML=parts.length?`<p class="import-count"><strong>카드 ${total}장</strong>으로 나눴어요</p>${parts.map(c=>`<section class="import-card">${c.name||c.bare&&c.rows.length<2?'':c.bare?'<h3><small>카드 한 장으로 묶여요</small></h3>':`<input class="import-title" data-index="${c.rows[0].i}" maxlength="80" placeholder="이름 없음 (눌러서 넣기)" aria-label="카드 이름">`}<ul>${c.rows.map((x,n)=>line(x,n===0,c.bare,c.solo)).join('')}</ul>${c.solo?`<input class="import-title import-topic" data-index="${c.rows[0].i}" maxlength="4000" placeholder="기도제목 넣기 (비워도 돼요)" aria-label="${esc(c.name)} 기도제목">`:''}</section>`).join('')}`:'';
 document.querySelectorAll('.import-line').forEach(fitLine);
 const save=$('#import-save');save.disabled=!total;save.textContent=total?`카드 ${total}장 만들기`:'카드 만들기';
}
async function saveImport(){
 const people=groupCards(importItems).filter(c=>c.prayers.length).map(c=>({name:c.name||NO_NAME,prayers:[...new Set(c.prayers)]}));
 if(people.some(p=>p.name.length>80||p.prayers.length>50||p.prayers.some(x=>x.length>4000)))throw new Error('이름은 80자, 한 사람의 기도제목은 50개까지예요. 내용을 확인해 주세요.');
 const target=$('#import-target').value||await ensureMyList();
 const {data,error}=await client.rpc('group_prayer_view',{target});if(error)throw error;
 const homes=await loadHomes([...new Set(data.filter(x=>x.is_manual).map(x=>x.member_id))]);
 const {data:linked,error:linkError}=homes.size?await client.from('manual_member_groups').select('member_id').in('member_id',[...homes.keys()]):{data:[]};if(linkError)throw linkError;
 const links=new Set(linked.map(x=>x.member_id));
 const existing=data.filter(x=>x.is_manual&&groups.some(g=>g.id===homes.get(x.member_id)&&g.leader_id===user.id));
 // Repeats are skipped, so retrying after a failure is safe. A name goes to its card; a card without a name stays separate.
 for(const person of people){
  const has=id=>person.prayers.every(x=>existing.some(y=>y.member_id===id&&y.content===x));
  if(person.name===NO_NAME&&existing.some(x=>x.member_name===NO_NAME&&has(x.member_id)))continue;
  const rows=person.name===NO_NAME?[]:existing.filter(x=>x.member_name===person.name), lines=person.prayers.filter(x=>!rows.some(y=>y.content===x));
  if(!lines.length)continue;
  // A card that other groups also read is left alone; the new topics get their own card.
  const joins=sameAudience(rows,target,homes,links);
  const result=joins?await client.from('manual_prayers').insert(lines.map(content=>({group_id:target,member_id:joins,content}))):await client.rpc('add_manual_member',{target,member_name:person.name,prayer_lines:lines});
  if(result.error)throw result.error;
 }
 await load();prayerEditor=null;importItems=[];await openPrayer(ALL);
}
async function saveManual(f){
 const name=$('#member-name').value.trim()||NO_NAME, group=f.dataset.group, member=f.dataset.member;
 const rows=[...f.querySelectorAll('.batch-row')].map(el=>({el,id:el.dataset.id||null,text:el.querySelector('.batch-text').value.trim(),scope:'common',urgent:el.querySelector('.batch-urgent').checked,groups:[]}));
 if(!rows.some(r=>r.text)||rows.some(r=>r.id&&!r.text))throw new Error('기도제목을 입력해 주세요.');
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
 if(user?.id!==nextUser?.id){close();page='home';mySection='';groupOpenedFromMy=false;showGroups=false;openTicket++;cards=[];importItems=[];roomEditing=false;prayerEditor=null;prayerDays=0;eden=null;seedHistory=null;lightCount=null}user=nextUser;profile=null;selected=null;loadError=false;notice('');if(user){const actor=user.id;sessionLoading=actor;try{await load()}catch{if(user?.id===actor){loadError=true;err()}}finally{if(sessionLoading===actor)sessionLoading=null}if(user?.id!==actor)return}render();if(!user){if(sessionStorage.getItem('pfy-invite'))askLogin();return}
 if(profile&&!needsName())await afterLogin()}
// Go on to what the visitor had pressed before signing in.
async function afterLogin(){
 const start=sessionStorage.getItem('pfy-start');sessionStorage.removeItem('pfy-start');
 if(sessionStorage.getItem('pfy-invite'))simpleForm('join');else if(start==='groups')await openPrayer();else if(start==='my'){page='my';render()}}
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
 if(n&&!user){if(client){sessionStorage.setItem('pfy-start',n.dataset.nav);askLogin()}return}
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
 else if(act==='import-undo')stepImport(importPast,importNext);
 else if(act==='import-redo')stepImport(importNext,importPast);
 else if(act==='order'){orderDraft=groups.map(g=>g.id);render()}
 else if(act==='order-cancel'){orderDraft=null;render()}
 else if(act==='order-move'){const i=Number(b.dataset.index),j=i+Number(b.dataset.step);[orderDraft[i],orderDraft[j]]=[orderDraft[j],orderDraft[i]];render();const same=$(`[data-do=order-move][data-index="${j}"][data-step="${b.dataset.step}"]`);(same?.disabled?$(`[data-do=order-move][data-index="${j}"]:not(:disabled)`):same)?.focus()}
 else if(act==='order-save'){b.disabled=true;const {error}=await client.from('prayer_group_order').upsert({user_id:user.id,group_ids:orderDraft});if(error){b.disabled=false;throw error}groups=sortGroups(groups,orderDraft,myList()?.id);orderDraft=null;render()}
 else if(act==='list-back')await openPrayer(ALL,listKey);
 else if(act==='show-groups'){listKey=cards[cardIndex]?.key;selected=null;showGroups=true;menuOpen=false;render()}
 else if(act==='import')openImport();
 else if(act==='organize')await openOrganize();
 else if(act==='twin')askTwin(b.dataset.a,b.dataset.b);
 else if(act==='twin-no'){notSame.push(pairKey(b.dataset.a,b.dataset.b));try{localStorage.setItem('pfy-not-same',JSON.stringify(notSame))}catch{}close();showOrganize('다른 사람으로 표시했어요.')}
 else if(act==='twin-yes'){document.querySelectorAll('.organize-list input').forEach(x=>{x.checked=[b.dataset.a,b.dataset.b].includes(x.value)});countPicked();askOrganize('merge')}
 else if(/^organize-(group|merge|split|mine)$/.test(act))askOrganize(act.slice(9));
 else if(act==='text-size'){if(menuOpen){menuOpen=false;render()}pickTextSize()}
 else if(act==='text-size-set'){setTextSize(b.dataset.size);pickTextSize()}
 else if(act==='edit-manual'){const card=cards[cardIndex];if(card&&canEditCard(card))editManual(card)}
 else if(act==='remove-row'){const old=b.closest('.batch-row'),f=b.closest('form');if(old.dataset.id)f.dataset.removed=JSON.stringify([...JSON.parse(f.dataset.removed),old.dataset.id]);if($('#rows').children.length===1)addRowAfter(old);old.remove()}
 else if(act==='remove-person')modal(`${head('카드 삭제')}<p><strong>${esc($('#manualPrayerForm').dataset.name)}</strong> 카드와 그 안의 기도제목을 모두 삭제할까요? 되돌릴 수 없어요.</p><div class="form-actions"><button class="btn secondary" data-do="close">취소</button><button class="btn" data-do="remove-person-yes">삭제</button></div>`);
 else if(act==='remove-person-yes'){b.disabled=true;const {data,error}=await client.from('manual_members').delete().eq('id',$('#manualPrayerForm').dataset.member).select('id');if(error||!data?.length)throw error||new Error('not deleted');close();prayerEditor=null;await loadProgress();const at=cardIndex;await loadCards();cardIndex=Math.min(at,Math.max(0,cards.length-1));render()}
 else if(act==='music-pick')pickMusic();
 else if(act==='music-default'){setLink('');close();render();await startMusic()}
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
 else if(act==='rename-member')renameMember(cards[cardIndex]);
 else if(act==='manual-add'){menuOpen=false;render();modal(`${head('기도할 사람 추가')}<form id="manual-form"><label class="field" for="manual-name">이름 (비워도 돼요)</label><input class="input" id="manual-name" maxlength="80"><label class="field" for="manual-prayers">기도제목</label><textarea class="input" id="manual-prayers" required placeholder="한 줄에 하나씩 입력하거나 붙여넣기"></textarea><div class="form-actions"><button type="button" class="btn secondary" data-do="close">취소</button><button class="btn">저장</button></div></form>`)}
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
 else if(act==='next'){const card=cards[cardIndex], again=!card||card.id===user.id||cardDone(card);b.disabled=true;if(card&&(card.manual||card.id!==user.id)){for(const target of cardGroups(card)){const {error}=await client.rpc('complete_prayer_card',{target,person:card.id,manual:card.manual});if(error)throw error}await loadProgress()}const step=nextCard(again);if(step>=0){cardIndex=step;render()}else if(selected===ALL){render();const left=todayCount();modal(`${head('기도를 마쳤어요')}<p>${left.total===left.done?`오늘 ${left.total}명을 위해 모두 기도했어요.`:`아직 기도하지 않은 사람이 ${left.total-left.done}명 있어요.`}</p><div class="form-actions"><button class="btn secondary" data-do="calendar">기도 달력</button><button class="btn" data-do="pray-home">홈으로</button></div>`)}else{render();const next=groups[groups.findIndex(g=>g.id===selected)+1];modal(`${head('이 그룹의 기도가 끝났어요')}<p>${next?'다음 그룹으로 넘어갈까요?':'그룹 목록으로 돌아갈까요?'}</p><div class="form-actions"><button class="btn secondary" data-do="close">여기서 마치기</button><button class="btn" data-do="${next?'next-group':'finish'}">${next?'다음 그룹':'그룹 목록'}</button></div>`)}}
 else if(act==='pray-home'){close();selected=null;page='home';stopMusic(true);render()}
 else if(act==='next-group'){const next=groups[groups.findIndex(g=>g.id===selected)+1];close();if(next)await openPrayer(next.id)}
 else if(act==='finish'){close();selected=null;showGroups=true;render()}
 }catch{b.disabled=false;err()}
});
document.addEventListener('change',e=>{if(e.target.closest('.organize-list')){document.querySelectorAll('.organize-list input').forEach(x=>{if(x.value===e.target.value)x.checked=e.target.checked});countPicked()}if(e.target.matches('.batch-scope'))e.target.closest('.batch-row').querySelector('.batch-groups').hidden=e.target.value!=='groups';if(e.target.id==='invite-group')$('#modal [data-do=invite]').disabled=!e.target.value});
document.addEventListener('submit',async e=>{
 e.preventDefault();let f=e.target,button=f.querySelector('button:not([type=button])');if(button)button.disabled=true;notice('');
 try{
 if(f.id==='profile-form'){
  const name=$('#display-name').value.trim();if(!name)throw new Error('이름을 입력해 주세요.');
  const {error}=await client.from('profiles').upsert({id:user.id,display_name:name});if(error)throw error;
  profile={display_name:name};page='home';render();await afterLogin();
 }else if(f.id==='simple-form'&&f.dataset.kind==='name'){
  const name=$('#value').value.trim();if(!name)throw new Error('이름을 입력해 주세요.');const {error}=await client.from('profiles').upsert({id:user.id,display_name:name});if(error)throw error;profile={display_name:name};close();render();if(sessionStorage.getItem('pfy-invite'))simpleForm('join');
 }else if(f.id==='simple-form'&&f.dataset.kind==='group'){await createGroup(client,user.id,$('#value').value);await load();close();render()}
 else if(f.id==='simple-form'&&f.dataset.kind==='join'){let value=$('#value').value.trim();try{value=new URL(value).searchParams.get('invite')||value}catch{}await joinGroup(client,value);sessionStorage.removeItem('pfy-invite');await load();close();await openPrayer()}
 else if(f.id==='nick-form'){await saveNickname(f.dataset.member,$('#nick-name').value.trim());close();render()}
 else if(f.id==='manual-form'){let lines=$('#manual-prayers').value.split(/\r?\n/).map(x=>x.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);if(!lines.length)throw new Error('기도제목을 입력해 주세요.');const target=selected===ALL?await ensureMyList():selected;const {data:added,error}=await client.rpc('add_manual_member',{target,member_name:$('#manual-name').value.trim()||NO_NAME,prayer_lines:lines});if(error)throw error;await loadProgress();await loadCards(selected,'m:'+added);close();menuOpen=false;render()}
 else if(f.id==='music-form'){const link=$('#music-link').value.trim();if(!parseLink(link))throw new Error('유튜브 링크를 확인해 주세요.');setLink(link);close();render();await startMusic()}
 else if(f.id==='import-form')await saveImport();
 else if(/^organize-(group|merge|split|mine)$/.test(f.id))await saveOrganize(f.id);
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
addEventListener('resize',()=>document.querySelectorAll('.import-line').forEach(fitLine));
// The lines of the preview are edited in place. Redrawing waits, so a tap on another button is not lost.
document.addEventListener('input',e=>{if(e.target.matches('.import-line')){importItems[Number(e.target.dataset.index)].text=e.target.value.replace(/\s*\n\s*/g,' ');fitLine(e.target);remember('line'+e.target.dataset.index)}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.matches('.import-line,.import-title')){e.preventDefault();e.target.blur()}});
document.addEventListener('change',e=>{
 const i=Number(e.target.dataset?.index), value=e.target.value?.trim();
 if(e.target.matches('.import-line')&&!value){dropLine(i);remember('line'+i);setTimeout(()=>{if($('#import-preview'))showImport()},250)}
 if(e.target.matches('.import-topic')){if(value){importItems.splice(i+1,0,{kind:'prayer',text:value});showImport();remember()}}
 else if(e.target.matches('.import-title')&&value){importItems[i].fresh=false;importItems.splice(i,0,{kind:'name',text:value});showImport();remember()}
});
document.addEventListener('change',e=>{const menu=e.target.closest?.('.import-kind select');if(!menu)return;const i=Number(menu.dataset.index),item=importItems[i];if(menu.value==='fresh')item.fresh=!item.fresh;else if(menu.value==='solo')item.solo=!item.solo;else if(menu.value==='skip')dropLine(i);else item.kind=menu.value;showImport();remember();$(`.import-kind select[data-index="${i}"]`)?.focus({preventScroll:true})});
document.addEventListener('input',e=>{if(e.target.id==='import-text'){importItems=parseList(e.target.value);showImport();remember('text')}if(e.target.id==='music-volume')setVolume(e.target.value/100)});
let start=null;document.addEventListener('touchstart',e=>{if(e.target.closest('#personCard'))start=[e.changedTouches[0].clientX,e.changedTouches[0].clientY]},{passive:true});document.addEventListener('touchend',e=>{if(!start)return;let dx=e.changedTouches[0].clientX-start[0],dy=e.changedTouches[0].clientY-start[1];start=null;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.3)document.querySelector(dx<0?'[data-do=next]':'[data-do=previous]')?.click()},{passive:true});

document.addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Enter'&&e.target.matches('.batch-text')&&!e.shiftKey){e.preventDefault();if(e.target.value.trim())addRowAfter(e.target.closest('.batch-row')).querySelector('.batch-text').focus()}});
document.addEventListener('paste',e=>{if(!e.target.matches('.batch-text'))return;let text=e.clipboardData.getData('text');let lines=text.split(/\r?\n/).map(x=>x.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);if(lines.length<2)return;e.preventDefault();let old=e.target.closest('.batch-row');e.target.value=lines.shift();for(const line of lines){old=addRowAfter(old);old.querySelector('.batch-text').value=line}});
