import { verseOf } from './verses.mjs?v=2';
import {growth, mountTree, shineLevel, verseLimit} from './prayer-tree.mjs?v=pour-4';
let unmountTree;
import { roomMarkup, mountRoom } from './home-room.mjs';
import { byId } from './eden-catalog.mjs';
import { savePrayer } from './prayer-api.mjs';
import { createGroup, joinGroup, inviteGroup, renameGroup } from './groups.mjs?v=join-2';
import { makeCards, linkCards, sortGroups, fullOrder, cardRank, personRank, orderToSave } from './cards.mjs?v=9';
import { parseList, groupCards, splitSection, NO_NAME, isName, nameLine, isMine } from './prayer-import.mjs?v=8';
import { guidePage, guideSeen, markGuideSeen, PAGES } from './guide.mjs?v=3';
import { music, startMusic, stopMusic, setLink, parseLink, isYouTube } from './prayer-music.mjs?v=no-volume-1';
import {profileOf} from './profile.mjs?v=3';
import { placeCard, mergeCards, takeCards, missing, alike, pieces, splitCard, widerAudience, sameAudience } from './card-organize.mjs?v=6';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const monthKey = value => { const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit'}).formatToParts(new Date(value)); return parts.find(p=>p.type==='year').value + parts.find(p=>p.type==='month').value; };
let user=null, profile=null, prayers=[], groups=[], shares=[], historyRows=[], page='home', selected=null, cards=[], cardIndex=0, menuOpen=false, progress={}, prayerDays=0, calendarOffset=0, loadError=false;
let mySection='', groupOpenedFromMy=false;
// ALL is my own prayer order: my list and everyone in my groups, one card per person.
const ALL='all', MY_LIST='내 기도 리스트';
let archived=[]; // My topics that a newly written set replaced; kept for the history only.
let savedOrder=[]; // The user's own order: groups and cards that are in no group, then the people inside groups.
let listKey=null, showGroups=false, openTicket=0, importItems=[];
const myList=()=>groups.find(g=>g.leader_id===user.id&&g.name===MY_LIST);
// My own topics are always on my screen, so my private list is no group to show them to: a topic shared with it alone is private.
function dropListShares(){
 const list=myList()?.id, had=new Set(shares.filter(s=>s.group_id===list).map(s=>s.prayer_id));if(!had.size)return;
 shares=shares.filter(s=>s.group_id!==list);
 for(const p of prayers)if(p.scope==='groups'&&had.has(p.id)&&!shares.some(s=>s.prayer_id===p.id))p.scope='private';
}
const canInvite=g=>g.name!==MY_LIST; // Any member may invite; the private list is for me alone.
const canRename=g=>g.leader_id===user.id&&g.name!==MY_LIST; // The private list is found by its name, so that name stays.
// A card I entered lives in one group (home) and may also be shown in others.
const canEditCard=c=>c.manual&&groups.some(g=>g.id===c.home&&g.leader_id===user.id);
// Features kept for later. Only the preview sets this flag, so the real app never lists them.
const LATER=window.PFY_PREVIEW===true;
let roomEditing=false, prayerEditor=null;
let fromOrganize=false, organizeAt=0; // An editor opened from the card list goes back to it.
let eden=null, seedHistory=null, lightCount=null;
let nicknames=new Map(); // Names I gave to joined members; only I see them.
let placed=new Map(); // Cards only I see, and the groups in which I keep them.
let offers=new Map(); // The leader says a written card and a member are the same person; the member answers.
let claims=new Map(); // Written cards that someone linked as themselves; the name is known only to that card's leader.
let links=new Map(), allCards=[]; // Cards I wrote -> the joined friend they belong to; allCards also holds the ones shown inside a friend's card.
const invite = new URL(location.href).searchParams.get('invite');
if (invite) { sessionStorage.setItem('pfy-invite', invite); history.replaceState(null,'',location.pathname); }
const client = window.supabase?.createClient('https://xpxhvxifdnlcbroqbmxx.supabase.co','sb_publishable_2bKdMkgVeYzCfx4rKNxkDA_v86jNlSG');
const notice = m => { $('#notice').textContent = m || ''; };
// Every screen goes back the same way: '‹ 이전' at the top left. Saving is at the bottom; small windows close with ×.
const backButton=act=>`<button type="button" class="header-link" ${act}>‹ 이전</button>`;
// Screens one step from the main screen say so; deeper screens say '이전'.
const homeButton=act=>`<button type="button" class="header-link home-link" ${act}><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11.5 12 4l8 7.5M6.5 10v9.5h11V10"/></svg>홈</button>`;
const editBar=(title,side='',sub='')=>`<header class="organize-head"><div class="edit-bar">${backButton('data-do="prayer-cancel"')}<h1 tabindex="-1">${title}</h1><span class="edit-side">${side}</span></div>${sub}</header>`;
let unsaved=false; // Something was typed on the open editing screen and not saved yet.
const modal = body => { $('#modal').innerHTML=`<div class="modal-back"><div class="modal" role="dialog" aria-modal="true">${body}</div></div>`; $('#modal input:not([type=checkbox]),#modal textarea')?.focus(); };
const close = () => { $('#modal').innerHTML=''; };
const head = title => `<div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="close" data-do="close" aria-label="닫기">×</button></div>`;
// With a window open, the page behind it is covered, so the message goes into the window.
const err = () => {const text='처리하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',inside=document.querySelector('#modal #form-error');if(inside)inside.textContent=text;else notice(text)};
const musicLabel=()=>`<svg class="music-sign" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">${music.playing?'<rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/>':'<path d="M7 4.6c0-1 1.1-1.6 2-1.1l11 7.4c.8.5.8 1.7 0 2.2L9 20.5c-.9.5-2-.1-2-1.1z"/>'}</svg><span class="music-name">${esc(isYouTube()?music.title||'유튜브 음악':'기도 음악')}</span>`;
const musicHint=()=>music.playing?'음악 일시정지':'음악 재생';
music.onchange=()=>{const b=document.querySelector('[data-do=music]');if(b){b.innerHTML=musicLabel();b.setAttribute('aria-pressed',music.playing);b.setAttribute('aria-label',musicHint())}};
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
 modal(`${head('기도 음악 바꾸기')}<form id="music-form"><label class="field" for="music-link">유튜브 또는 유튜브 뮤직 링크</label><input class="input" id="music-link" inputmode="url" autocomplete="off" required maxlength="500" placeholder="https://music.youtube.com/watch?v=…" value="${esc(music.link)}"><p class="hint">곡이나 재생목록의 공유 링크를 붙여넣어 주세요. 이 기기에 저장돼요.</p><p class="hint" id="form-error" role="alert"></p><div class="form-actions">${music.link?'<button type="button" class="btn secondary" data-do="music-default">기본 음악으로</button>':''}<button class="btn">저장하고 재생</button></div></form>`);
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
const LINKED='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" role="img" aria-label="연결된 친구"><path d="M10 14a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.2 1.2M14 10a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.2-1.2"/></svg>';
const cardGroups=card=>card.manual?groups.filter(g=>(progress[g.id]||[]).some(x=>x.is_manual&&x.member_id===card.id)).map(g=>g.id):card.groupIds;
function cardDone(card){return ownDone(card)&&(card.written||[]).every(ownDone)}
function ownDone(card){const has=id=>(progress[id]||[]).some(x=>x.member_id===card.id&&x.is_manual===card.manual&&x.completed);return card.manual?cardGroups(card).some(has):card.groupIds.length>0&&card.groupIds.every(has)}
// Inside one group, people already prayed for in another group are skipped; going through a finished group again shows everyone.
function nextCard(again){
 const ahead=selected===ALL?-1:cards.findIndex((c,i)=>i>cardIndex&&c.id!==user.id&&!cardDone(c));
 return ahead>=0?ahead:(selected===ALL||again)&&cardIndex<cards.length-1?cardIndex+1:-1;
}
// A linked friend and the card I wrote for them count as one person.
function personKeys(list){const friends=new Set(list.filter(x=>!x.is_manual).map(x=>x.member_id));return x=>x.is_manual&&friends.has(links.get(x.member_id))?'false'+links.get(x.member_id):x.is_manual+x.member_id}
function countPeople(list){const people=new Map(), keyOf=personKeys(list);for(const x of list){if(x.is_manual&&links.get(x.member_id)===user.id)continue;const key=keyOf(x);people.set(key,(people.get(key)??true)&&prayed(x))}return {total:people.size,done:[...people.values()].filter(Boolean).length}}
const todayCount=()=>countPeople(Object.values(progress).flat());
function historyView(){
 const list=entries=>`<ol>${entries.map(x=>`<li>${x.urgent?'⚑ ':''}${esc(x.content)}</li>`).join('')}</ol>`, day=value=>new Intl.DateTimeFormat('ko-KR',{dateStyle:'long',timeZone:'Asia/Seoul'}).format(new Date(value));
 const until=new Map(archived.map(p=>[p.id,monthKey(p.archived_at)])), sets=archived.reduce((m,p)=>m.set(p.archived_at,[...(m.get(p.archived_at)||[]),p]),new Map());
 // Topics replaced as a set are listed once with the day they were replaced; they leave the monthly list from that month on.
 const old=[...sets].sort((x,y)=>y[0].localeCompare(x[0])).map(([at,entries])=>`<section class="history-day"><h3>${day(at)}까지의 기도제목</h3>${list(entries)}</section>`).join('');
 const months=[...new Set(historyRows.map(x=>x.month.slice(0,7)))].sort().reverse();
 const monthly=months.map(month=>{const latest=new Map();for(const h of historyRows.filter(x=>x.month.slice(0,7)<=month&&!(until.get(x.prayer_id)<=month.replace('-',''))).sort((a,b)=>a.month.localeCompare(b.month)))latest.set(h.prayer_id,h);return latest.size?`<section class="history-day"><h3>${esc(month.slice(0,4))}년 ${Number(month.slice(5))}월</h3>${list([...latest.values()])}</section>`:''}).join('');
 return old+monthly||'<p class="hint">아직 월별 기록이 없어요.</p>';
}
const claimHint=c=>`<button class="same-hint" data-do="claim-ask" data-id="${esc(c.id)}">‘${esc(c.name)}’ 카드가 나인가요? ›</button>`;
function writtenView(card){
 if(card.id===user.id)return '';
 if(card.manual)return maybeMe().includes(card)?claimHint(card):'';
 // What the person wrote is the one version to pray with; what I wrote before stays in my card, under 기도 카드 정리.
 return lookalikes(card).map(c=>`<button class="same-hint" data-do="link-ask" data-a="${esc(c.id)}" data-b="${esc(card.id)}">내가 적은 ‘${esc(c.name)}’ 카드와 같은 사람인가요? ›</button>`).join('');
}
const scopeIcon=path=>`<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const SCOPE_ICONS={common:scopeIcon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),groups:scopeIcon('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.4c2.200 .8 3.5 2.700 3.5 5.600"/>'),private:scopeIcon('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>')};
const ONLY_ME=`<span class="scope-pill private">${SCOPE_ICONS.private}나만 보기</span>`;
const scopePill=p=>`<span class="scope-pill ${p.scope}">${SCOPE_ICONS[p.scope]||''}${esc(labelPrayer(p))}</span>`;
// When every topic of mine has the same visibility it is said once beside the title, not on each line.
const oneScope=()=>prayers.length>0&&new Set(prayers.map(labelPrayer)).size===1;
// Topics under the same heading stand together, on the card and on the edit screen alike.
function bySection(items){const parts=new Map();for(const p of items){const {section}=splitSection(p.content);parts.set(section,[...(parts.get(section)||[]),p])}return parts}
function prayerList(items, manageAnswers=false){
 const parts=bySection(items);
 return `<ol class="prayer-lines">${[...parts].map(([section,list])=>(section?`<li class="prayer-section">${esc(section)}</li>`:'')+list.map(p=>`<li><div class="prayer-line"><span>${p.urgent?'<span class="urgent-icon">⚑ 긴급</span>':''}${esc(splitSection(p.content).text)}</span>${manageAnswers ? `<button class="answer-toggle" aria-pressed="${!!p.answered}" data-do="answer" data-id="${esc(p.id)}">${p.answered ? '✓ 응답됨' : '응답 표시'}</button>` : ''}${p.owner_id===user.id&&!oneScope()?`<span class="line-controls">${scopePill(p)}</span>`:''}</div></li>`).join('')).join('')}</ol>`;
}
function renderMy() {
 const provider = user.app_metadata?.provider || user.identities?.[0]?.provider;
 const providerLabel = provider === 'kakao' ? '카카오' : provider === 'google' ? 'Google' : '확인할 수 없음';
 const menus = [
  ['account', '내 계정'], ['prayers', '나의 기도제목'], ...(LATER ? [['seeds','씨앗 내역'], ['decorate','에덴동산 꾸미기']] : []),
  ['calendar', '기도 달력'], ['groups', '내 그룹'],
  ['pick-invite', '친구 초대'], ['join', '초대 링크·코드 등록'], ['text-size', '글씨 크기'], ['help', '도움말'], ['policies', '이용 안내']
 ];
 const title = menus.find(([key]) => key === mySection)?.[1] || '마이';
 const heading = mySection
  ? `<div class="detail-header pray-header my-top">${backButton('data-do="my-menu"')}<h1>${title}</h1></div>`
  : `<div class="detail-header pray-header my-top">${homeButton('data-nav="home"')}<h1>${title}</h1></div>`;
 if (mySection === 'account') {
  return `<div class="account-page">${heading}<section class="card"><dl class="account-info">
   <div><dt>이름</dt><dd>${esc(profile.display_name)}</dd><button class="btn secondary small" data-do="edit-profile">이름 수정</button></div>
   <div><dt>로그인 방식</dt><dd>${providerLabel}</dd></div>
   ${user.email ? `<div><dt>이메일</dt><dd>${esc(user.email)}</dd></div>` : ''}
  </dl></section><button class="link leave-link" data-do="leave">회원 탈퇴</button></div>`;
 }
 if (mySection === 'seeds') {
  const date = value => new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeZone:'Asia/Seoul'}).format(new Date(value));
  return `${heading}<section class="card"><h2>보유 씨앗 ${eden ? eden.balance.toLocaleString('ko-KR') : '—'}</h2><p class="sub">기도 도장이 찍히면 하루 한 번 10씨앗을 받아요.</p>
   ${seedHistory===null ? '<p class="hint">내역을 불러오고 있어요.</p>' : seedHistory===false ? '<p class="hint">내역을 불러오지 못했어요.</p><button class="btn small" data-do="seed-history">다시 시도</button>' : seedHistory.length ? `<ul class="seed-history">${seedHistory.map(row=>`<li><span><b>${row.delta>0?'오늘의 기도 출석':esc(byId.get(row.item_id)?.name||'꾸미기 아이템')+' 구매'}</b><small>${date(row.occurred_at)}</small></span><strong class="${row.delta>0?'seed-credit':''}">${row.delta>0?'+':''}${row.delta}씨앗</strong></li>`).join('')}</ul>` : '<p class="hint">아직 씨앗 내역이 없어요.</p>'}
  </section>`;
 }
 if (mySection === 'prayers') {
  return `${heading}<section class="overview-current">
   <div class="overview-subhead"><h2>현재 기도제목 ${oneScope()?scopePill(prayers[0]):''}</h2>${prayers.length ? '<button class="link" data-do="edit-prayers">수정</button>' : ''}</div>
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
   <details><summary>그룹에 어떻게 참여하나요?</summary><p>그룹 사람이 보낸 초대 링크를 열고 로그인한 다음 참여를 눌러 주세요. 마이의 ‘초대 링크·코드 등록’에서도 입력할 수 있어요.</p></details>
   <details><summary>붙여넣은 기도 리스트는 누가 보나요?</summary><p>‘내 기도 리스트’에 넣은 이름과 기도제목은 나만 볼 수 있어요. 다른 그룹을 골라 넣으면 그 그룹원도 함께 봐요.</p></details>
   <details><summary>초대 링크는 어떻게 보내나요?</summary><p>마이의 ‘친구 초대’에서 그룹을 고르고, 링크를 만들어 카카오톡으로 보내세요.</p></details>
  </section>`;
 }
 if (mySection === 'policies') {
  return `${heading}<section class="card my-help"><p>운영자 주안 · 문의 <a href="mailto:lyel@naver.com">lyel@naver.com</a> · 0507-1478-0946</p><p class="hint">아래 문서는 검토 중인 초안입니다.</p><p><a href="./policy-draft.html">개인정보 처리방침 및 이용약관 초안 보기</a></p></section>`;
 }
 return `${heading}<button class="card my-profile" data-do="my-section" data-section="account" aria-label="내 계정"><span class="avatar" aria-hidden="true">${esc(profile.display_name.slice(0,1))}</span><span><strong>${esc(profile.display_name)}</strong><small>로그인 방식 · ${providerLabel}</small></span><span aria-hidden="true">›</span></button>
 <div class="my-menu card">${menus.slice(1).map(([key, label]) => `<button ${key === 'decorate' ? 'data-nav="decorate"' : key === 'calendar' || key === 'pick-invite' || key === 'join' || key === 'text-size' ? `data-do="${key}"` : `data-do="my-section" data-section="${key}"`}>${label}${key === 'seeds' || key === 'decorate' ? ' <small class="later">(배포 시 생략)</small>' : ''}<span aria-hidden="true">›</span></button>`).join('')}</div>
 <button class="link my-logout" data-do="logout">로그아웃</button>`;
}
// Leaving for good: say what goes, and wait for a clear yes.
async function askLeave(){
 const led=groups.filter(g=>g.leader_id===user.id&&g.id!==myList()?.id);
 const others=await Promise.all(led.map(async g=>{const {data,error}=await client.rpc('group_member_names',{target:g.id});if(error)throw error;return data.some(x=>x.member_id!==user.id)}));
 const passed=led.filter((_,i)=>others[i]).map(g=>`‘${esc(g.name)}’`).join(', ');
 modal(`${head('정말 탈퇴할까요?')}<div class="leave-warn"><strong>모든 데이터가 삭제되고 되돌릴 수 없어요.</strong><ul><li>그룹 연결이 모두 끊겨요</li><li>나의 기도제목과 기도 히스토리</li><li>내 기도 리스트와 기도 달력</li></ul></div>${passed?`<p class="hint">${passed} 그룹과 거기 적힌 카드는 남고, 먼저 들어온 그룹원이 그룹장이 돼요.</p>`:''}<label class="leave-check"><input type="checkbox" id="leave-ok"> 모두 삭제되는 것을 확인했어요</label><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button type="button" class="btn secondary" data-do="close">취소</button><button type="button" class="btn leave-yes" id="leave-yes" data-do="leave-yes" disabled>탈퇴하기</button></div>`);
}
async function leaveForGood(){
 const id=user.id,{error}=await client.rpc('delete_my_account');if(error)throw error;
 try{for(const key of ['pfy-from-'+id,'pfy-eden-outfit:'+id,'pfy-not-same'])localStorage.removeItem(key);sessionStorage.removeItem('pfy-invite')}catch{}
 const out=await client.auth.signOut({scope:'local'}).catch(error=>({error}));
 // The account is gone either way, so this phone must not keep its sign-in.
 if(out.error)try{for(const key of Object.keys(localStorage))if(/^sb-.*-auth-token/.test(key))localStorage.removeItem(key)}catch{}
 await sessionChanged(null);
 modal(`${head('탈퇴했어요')}<p>계정과 데이터를 모두 삭제했어요.</p><div class="form-actions"><button type="button" class="btn" data-do="close">확인</button></div>`);
}
// The tree makes room for the verse; the letters shrink only if even the smallest tree would be touched.
function fitVerse(){
 const box=$('.day-verse'), text=box?.querySelector('blockquote');if(!text)return;
 text.style.fontSize='';
 let size=parseFloat(getComputedStyle(text).fontSize);
 while(size>15&&box.getBoundingClientRect().bottom>verseLimit(innerWidth,innerHeight,user?prayerDays:SAMPLE_DAYS))text.style.fontSize=--size+'px';
}
// When every topic is already in view above the buttons, the prayer screen does not move at all.
// With YouTube playing it still does: its player is below and must stay reachable.
let shownCard='', topTimer=0;
// A phone page that is still gliding from a swipe would move on after one scrollTo, so the glide is stopped first.
function toTop(){
 const root=document.documentElement;clearInterval(topTimer);
 root.classList.add('hold-top');scrollTo(0,0);
 const until=Date.now()+220;topTimer=setInterval(()=>{root.classList.remove('hold-top');if(Date.now()>until)clearInterval(topTimer);else scrollTo(0,0)},50);
}
for(const kind of ['touchstart','wheel','keydown'])document.addEventListener(kind,()=>{clearInterval(topTimer);document.documentElement.classList.remove('hold-top')},{passive:true});
function fitPrayer(){
 const dock=$('.pray-dock'), card=dock&&($('#personCard')||$('.pray-empty')), root=document.documentElement;
 if(dock)document.body.style.setProperty('--dock',dock.offsetHeight+'px');
 const fits=!!card&&!menuOpen&&!document.body.classList.contains('yt-on')&&card.getBoundingClientRect().bottom+scrollY<=innerHeight-dock.offsetHeight;
 if(fits&&!root.classList.contains('no-scroll'))scrollTo(0,0);
 root.classList.toggle('no-scroll',fits);
}
addEventListener('resize',fitPrayer);document.fonts?.ready.then(fitPrayer);
new MutationObserver(fitPrayer).observe($('#app'),{childList:true});
new MutationObserver(fitPrayer).observe(document.body,{attributes:true,attributeFilter:['class']});
addEventListener('resize',fitVerse);document.fonts?.ready.then(fitVerse);
// Visitors see the same first screen, with a sample tree; signing up is asked only when they start.
const SAMPLE_DAYS=18;
function showHome(app){
 const days=user?prayerDays:SAMPLE_DAYS;
 const level=user?shineLevel(lightCount):0;
 const fruitCount=user?prayers.filter(p=>p.answered).length:1;
 const tree=growth(days);
 const [verse,verseRef]=verseOf();
 app.innerHTML = `<div class="tree-home">
  <figure class="day-verse"><blockquote>${esc(verse)}</blockquote><figcaption>${esc(verseRef)}</figcaption></figure>
  <div class="tree-illustration"><canvas role="img" aria-label="${tree.name}, 다 자란 나무 ${tree.mature}그루, 응답 ${fruitCount}개${level?`, 하루 동안 ${lightCount}명이 나를 위해 기도함`:''}"></canvas></div>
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
 app.innerHTML=`<div class="auth-wrap"><div class="card"><h1>반가워요</h1><p class="sub">이름은 그룹에서 함께 사용할 때 표기됩니다.${sessionStorage.getItem('pfy-invite')?'<br>시작하면 초대받은 그룹으로 바로 들어가요.':''}</p><form id="profile-form"><label class="field" for="display-name">이름</label><input class="input" id="display-name" name="name" maxlength="80" required autocomplete="name" value="${esc(known.full_name||known.name||'')}"><p class="hint" id="form-error" role="alert"></p><button class="btn">시작하기</button></form></div></div>`;
}
// A first visitor sees how the app works before signing up; someone who has seen it goes straight on.
function showGuide(n){modal(guidePage(n));$('#guide h2').focus({preventScroll:true})}
function startLogin(){if(guideSeen())askLogin();else showGuide(0)}
function turnGuide(step){const n=Number($('#guide').dataset.page)+step;if(n>=0&&n<PAGES.length)showGuide(n)}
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
  app.innerHTML=`<div class="detail-header pray-header">${backButton('data-do="list-back"')}<h1>기도 그룹</h1><button class="header-link end" data-do="new-group">+ 만들기</button></div><div class="live-group-list">${groups.map(g=>`<div class="group-row"><button class="group-box" data-do="open-group" data-id="${esc(g.id)}"><div class="group-copy"><strong>${esc(g.name)}<i class="go" aria-hidden="true"></i></strong><small>${g.id===myList()?.id?'나만 보는 리스트':g.leader_id===user.id?'그룹장':'그룹원'}</small></div></button><button class="group-more" data-do="group-more" data-id="${esc(g.id)}" aria-label="${esc(g.name)} 더보기">더보기</button></div>`).join('')||'<p class="hint">아직 그룹이 없어요. 초대받은 링크나 코드는 마이에서 등록할 수 있어요.</p>'}</div>`;return}
 if(page==='groups'&&selected){
 const all=selected===ALL, g=all?null:groups.find(x=>x.id===selected); if(!all&&!g){selected=null;showGroups=true;return render()}
 const card=cards[cardIndex], leader=!all&&g.leader_id===user.id, mine=card?.id===user.id;
 // Everything above the first topic stays in place; only the topics scroll.
 app.innerHTML=`<div class="pray-top"><div class="detail-header pray-header">${(all?homeButton:backButton)('data-do="back"')}<h1>${all?'중보기도':esc(g.name)}</h1><div class="header-actions"><button class="link" data-do="calendar">기도 달력</button><button class="header-icon" data-do="menu" aria-label="메뉴" aria-expanded="${menuOpen}">☰</button></div>${menuOpen?`<div class="group-menu"><button data-do="import">기도 리스트 붙여넣기</button>${all?'<button data-do="show-groups">기도 그룹 보기</button>':'<button data-do="manual-add">기도할 사람 추가</button>'}<button data-do="organize">기도 카드 정리</button></div>`:''}</div>
 <div class="card-progress"><span class="today-mini">오늘의 기도</span>${card?`<b class="today-mini">${cardIndex+1} / ${cards.length}명</b>`:''}</div>
 ${card?`<div class="person-card pray-card card-top ${mine?'mine':''}"><div class="person-card-head"><div><strong ${!mine&&!card.manual?'class="joined" title="연결된 친구"':''}>${mine?'나의 기도제목':esc(card.name)}${!mine&&!card.manual?LINKED:''}</strong><div class="card-sub">${all&&!mine&&(card.mineIn?.length||card.groupIds.some(id=>id!==myList()?.id))?`<span class="card-group">${esc(cardLabel(card))}</span>`:''}<small class="card-month">${Number(card.month.slice(4))}월 기도제목</small>${mine&&oneScope()?scopePill(prayers[0]):''}${!all&&card.mineIn?.includes(g.id)?card.sharedWith.length?`<span class="scope-pill groups">${SCOPE_ICONS.groups}${esc(groupNames(card.sharedWith))}에서 함께 봐요</span>`:ONLY_ME:''}</div></div>${cardDone(card)?'<span class="done-mark" role="img" aria-label="오늘 기도함" title="오늘 기도함"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5.5 12.5 4.3 4.3 8.7-9.3"/></svg></span>':''}${mine?'<button class="my-settings" data-do="edit-prayers" aria-label="나의 기도제목 수정">수정</button>':canEditCard(card)?'<button class="my-settings" data-do="edit-manual" aria-label="이 카드 수정">수정</button>':'<button class="my-settings" data-do="rename-member" aria-label="이름 바꾸기">수정</button>'}</div></div>`:''}</div>
 ${card?`<article class="person-card pray-card card-body ${cardDone(card)?'prayed':''}" id="personCard">${prayerList(mine&&!card.prayers.length?missing([],card.written||[]):card.prayers)}${writtenView(card)}</article>`:`<section class="card pray-empty"><h2>${all?'기도 리스트를 넣어 보세요':'아직 기도제목이 없어요'}</h2>${all||leader?'<p class="sub">가지고 있는 리스트를 붙여넣으면 사람별 카드로 나눠 드려요.</p><button class="btn" data-do="import">기도 리스트 붙여넣기</button>':''}</section>`}
 <div class="pray-dock">${card?`<div class="card-controls"><button class="btn secondary" data-do="previous" ${cardIndex===0?'disabled':''}>이전</button><button class="btn" data-do="next">${cardIndex===cards.length-1?'기도 마치기':'다음 기도'} →</button></div>`:''}<div class="music-bar ${isYouTube()?'music-title':''}"><button data-do="music" aria-pressed="${music.playing}" aria-label="${musicHint()}">${musicLabel()}</button><button data-do="music-pick">음악 바꾸기</button></div></div>`;
 // Another card always starts at its top, however it was reached.
 const now=selected+' '+(card?.key||'');if(now!==shownCard){shownCard=now;toTop()}
 return}
 if(page==='my') app.innerHTML=renderMy();
}
async function load(){
 const actor=user.id;
 const [kept,offered,claimed,cardNicks,linked,nicks,order,pr,gs,ps,sh,hist] = await Promise.all([client.from('my_card_groups').select('manual_id,group_id').eq('owner_id',user.id),client.rpc('card_offers_seen'),client.rpc('card_claims_seen'),client.from('manual_nicknames').select('manual_id,name').eq('owner_id',user.id),client.from('member_links').select('manual_id,member_id').eq('owner_id',user.id),client.from('member_nicknames').select('member_id,name').eq('owner_id',user.id),client.from('prayer_group_order').select('group_ids').eq('user_id',user.id).maybeSingle(),client.from('profiles').select('display_name').eq('id',user.id).maybeSingle(),client.from('groups').select('id,name,leader_id').order('name'),client.from('prayers').select('id,owner_id,content,scope,urgent,updated_at,answered,archived_at,position').eq('owner_id',user.id).order('position',{ascending:true,nullsFirst:false}).order('urgent',{ascending:false}).order('updated_at',{ascending:false}),client.from('prayer_shares').select('prayer_id,group_id'),client.from('prayer_monthly_history').select('prayer_id,month,content,urgent,scope').eq('owner_id',user.id).order('month',{ascending:false})]);
 if(pr.error||gs.error||ps.error||sh.error||hist.error) throw new Error('load failed');
 if(user?.id!==actor)return;
 profile=profileOf(pr.data);nicknames=new Map([...(nicks.data||[]).map(x=>[x.member_id,x.name]),...(cardNicks.data||[]).map(x=>[x.manual_id,x.name])]);links=new Map((linked.data||[]).map(x=>[x.manual_id,x.member_id]));setClaims(claimed.data||[]);setOffers(offered.data);setPlaced(kept.data||[]);groups=gs.data;savedOrder=order.data?.group_ids||[];groups=sortGroups(groups,savedOrder,myList()?.id);prayers=ps.data.filter(p=>!p.archived_at);archived=ps.data.filter(p=>p.archived_at);shares=sh.data;dropListShares();historyRows=hist.data;await loadProgress();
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
function setPlaced(rows){placed=new Map();for(const x of rows)placed.set(x.manual_id,[...new Set([...(placed.get(x.manual_id)||[]),x.group_id])])}
let byClaim=new Map(); // Links that come only from the person's own yes; the group leader sees one card for them too.
function setClaims(rows){
 for(const [id,member] of byClaim)if(links.get(id)===member)links.delete(id);byClaim=new Map();
 for(const [id,c] of claims)if(c.mine&&links.get(id)===user.id)links.delete(id);
 claims=new Map(rows.map(x=>[x.manual_id,x]));for(const [id,c] of claims)if(c.mine)links.set(id,user.id);else if(c.claimer_id&&!links.has(id)&&!notSame.includes(pairKey(id,c.claimer_id))){links.set(id,c.claimer_id);byClaim.set(id,c.claimer_id)}
}
const setOffers=rows=>{offers=new Map((rows||[]).map(x=>[x.manual_id,x]))};
// What I call someone comes first: the name I changed, then the name on the card I wrote, and only then the name that person chose.
const cardName=card=>card?.name&&card.name!==NO_NAME?card.name:'';
const nameFor=(member,own,card)=>nicknames.get(member)||cardName(card)||own;
// The same for a card that is not on this screen, or that the person picked without my link. Names only; without them the person's own name stays.
async function namesOfConnected(){
 const pairs=new Map([...claims].filter(([,c])=>c.claimer_id&&!c.mine).map(([id,c])=>[id,c.claimer_id]));for(const [id,member] of links)pairs.set(id,member);
 if(!pairs.size)return new Map();
 const {data}=await client.from('manual_members').select('id,name').in('id',[...pairs.keys()]);
 return new Map((data||[]).map(m=>[pairs.get(m.id),{name:nicknames.get(m.id)||m.name}]));
}
const withNickname=row=>row.member_id===user.id?row:{...row,own_name:row.member_name,member_name:nicknames.get(row.member_id)||row.member_name};
async function keepPrivate(id,group){const {error}=await client.from('my_card_groups').insert({owner_id:user.id,manual_id:id,group_id:group});if(error&&error.code!=='23505')throw error}
async function unkeep(id,group){const {error}=await client.from('my_card_groups').delete().eq('owner_id',user.id).eq('manual_id',id).eq('group_id',group);if(error)throw error}
// A card only I see is stored in my own list, so the group cannot read it; the place in the group is a note for me.
async function setViewers(card,group,share){
 const mine=await ensureMyList(), friend=links.get(card.id);
 const moved=await placeCard(client,card,share?[group]:[],share?[]:[group],mine), id=moved||card.id;
 if(share)await unkeep(id,group);else{for(const g of new Set([...(moved?card.mineIn:[]),group]))await keepPrivate(id,g)}
 if(moved&&friend)await saveLink(moved,friend);
 return id;
}
const sharesGroup=(a,b)=>a.groupIds.some(id=>b.groupIds.includes(id));
const myClaimNear=card=>allCards.find(c=>c.id!==card.id&&claims.get(c.id)?.mine&&sharesGroup(c,card));
// One card belongs to one person, and a person has one card in a group.
const claimable=card=>card.manual&&!claims.has(card.id)&&!links.has(card.id)&&!myClaimNear(card);
const exactly=(a,b)=>a.replace(/\s/g,'')===b.replace(/\s/g,'');
const maybeMe=()=>allCards.filter(c=>claimable(c)&&c.name!==NO_NAME&&looksMine(c.prayers[0].own_name||c.name)&&!notSame.includes(pairKey(c.id,user.id))).sort((a,b)=>Number(canEditCard(a))-Number(canEditCard(b))||Number(exactly(b.name,profile.display_name))-Number(exactly(a.name,profile.display_name)));
function askClaim(id){
 const card=allCards.find(c=>c.manual&&c.id===id);if(!card)return;
 modal(`${head('이 카드가 나인가요?')}<div class="twin-card"><strong>${esc(card.name)}</strong> <small>${esc(cardLabel(card))}</small>${card.prayers.map(p=>`<p>${esc(p.content)}</p>`).join('')}</div><p class="hint">연결하면 내 화면에서 ‘나의 기도제목’과 한 장으로 보여요. 그룹에 적힌 내용은 그대로이고, 잘못 연결했으면 나중에 풀 수 있어요. 그룹장은 누가 연결했는지 볼 수 있어요.</p><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button type="button" class="btn secondary" data-do="claim-no" data-id="${esc(id)}">아니에요</button><button type="button" class="btn" data-do="claim-yes" data-id="${esc(id)}">네, 나예요</button></div>`);
}
let askedAt=0; // A second quick tap on the button before must not choose a name.
async function enterGroup(code){const joined=await joinGroup(client,code);sessionStorage.removeItem('pfy-invite');await load();close();await openPrayer(groups.some(g=>g.id===joined)?joined:ALL);askWhichIsMe(joined)}
// Right after joining: the names already written in the group, the likely one first.
function askWhichIsMe(id){
 const g=groups.find(x=>x.id===id);if(!g||g.leader_id===user.id||selected!==id)return;
 const likely=maybeMe(), rest=allCards.filter(c=>claimable(c)&&c.name!==NO_NAME&&!canEditCard(c)&&!likely.includes(c)), list=[...likely,...rest];
 if(!list.length)return;
 modal(`<p class="ask-hello">${esc(profile.display_name)}님, 반가워요</p><h2>이 중에 내가 있나요?</h2><p>${esc(g.name)}에 적혀 있는 이름이에요.</p><div class="link-list pick-one">${list.map(c=>nameChoice({id:c.id,name:c.name,texts:c.prayers.map(p=>p.content),likely:likely.includes(c)})).join('')}</div><p class="hint">내 이름을 고르면 나와 연결돼요. 그룹장도 알 수 있어요.</p><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button type="button" class="btn" id="which-next" data-do="close" disabled>다음</button><button type="button" class="btn secondary" data-do="add-me">없어요, 새로 추가할게요</button></div>`);
 $('#modal .modal-back').classList.add('ask-me');askedAt=Date.now();
}
// Not written there yet: my own topic is added, open to all my groups; this group is already ticked if I choose groups instead.
function addMe(group){
 close();
 editPrayers(prayers.length>0,[{content:'',scope:'common',pick:[group]}]);unsaved=false;
 scrollTo(0,0);[...document.querySelectorAll('.batch-text')].at(-1)?.focus();
}
// The leader linked a written card with me: asked as soon as the app opens, over whichever screen is there.
async function askOffer(){
 const actor=user.id, o=[...offers.values()].find(x=>x.mine&&!x.declined);if(!o)return;
 const {data,error}=await client.rpc('group_prayer_view',{target:o.group_id});
 const lines=error?[]:data.filter(x=>x.is_manual&&x.member_id===o.manual_id);
 if(!lines.length||user?.id!==actor||$('#modal').innerHTML||prayerEditor!==null)return;
 const name=lines[0].member_name, where=groups.find(g=>g.id===o.group_id)?.name||'';
 modal(`<h2 class="must-head">그룹장이 연결했어요</h2><p><b>‘${esc(name)}’</b> 카드를 <b>${esc(profile.display_name)}</b>님으로 연결했어요.</p><div class="twin-card"><strong>${esc(name)}</strong> <small>${esc(where)}</small>${lines.map(p=>`<p>${esc(p.content)}</p>`).join('')}</div><p class="hint">본인이 아니면 그룹장에게 알려 주세요.</p><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button type="button" class="btn" data-do="claim-yes" data-offer="1" data-id="${esc(o.manual_id)}" data-group="${esc(o.group_id)}">확인</button></div>`);
 $('#modal .modal-back').classList.add('must'); // Read first, so no × and no closing from outside.
}
async function offerCard(manual,member){
 const {error}=await client.rpc('offer_card',{manual,member});if(error)throw error;
 const {data,error:failed}=await client.rpc('card_offers_seen');if(!failed)setOffers(data);
}
const offerNote=c=>claims.has(c.id)?'본인이 확인했어요':!offers.has(c.id)?'':offers.get(c.id).declined?'본인이 아니라고 했어요':'아직 확인 안 했어요';
// Topics written for me that are not among my own yet, as lines for the edit screen.
function writtenForMe(id){
 const card=allCards.find(c=>c.manual&&c.id===id);if(!card)return [];
 const pick=card.groupIds.filter(x=>x!==myList()?.id);
 return missing(prayers,[card]).map(p=>({content:p.content,urgent:p.urgent,scope:pick.length?'groups':'private',pick,from:pick.map(x=>groups.find(g=>g.id===x)?.name).filter(Boolean).join(', ')||'내 기도 리스트'}));
}
// Cards of every group, whichever screen is open; what the screen itself shows stays as it is.
async function withEveryCard(read){
 const was=[allCards,cards,cardIndex];
 try{await loadCards(ALL);return read()}finally{[allCards,cards,cardIndex]=was}
}
const openCard=()=>allCards.find(c=>c.id===user.id)?'u:'+user.id:null;
// One line for each group: who I am there, and the one thing that can be done about it.
async function showMyLinks(){
 const list=myList()?.id, groupOf=c=>[...c.sharedWith,...c.mineIn][0]||list;
 const rows=await withEveryCard(()=>{
  const linked=allCards.filter(c=>claims.get(c.id)?.mine), likely=maybeMe(), taken=new Set(linked.flatMap(c=>[...c.sharedWith,...c.mineIn,...(c.sharedWith.length?[]:[list])]));
  const open=groups.filter(g=>!taken.has(g.id)&&(likely.some(c=>groupOf(c)===g.id)||(g.leader_id!==user.id&&allCards.some(c=>claimable(c)&&c.name!==NO_NAME&&c.groupIds.includes(g.id)))));
  return [...linked.map(c=>({id:c.id,name:c.name,group:groups.find(g=>g.id===groupOf(c))?.name||''})),...open.map(g=>({group:g.name,to:g.id}))];
 });
 modal(`${head('연결된 카드')}<div class="my-links">${rows.map(x=>x.id?`<div><p><b>${esc(profile.display_name)}</b>${LINKED}<span>${esc(x.group)} (${esc(x.name)})</span></p><button type="button" data-do="claim-off" data-id="${esc(x.id)}">연결 풀기</button></div>`:`<div><p class="off"><span>${esc(x.group)}</span><small>연결 안 됨</small></p><button type="button" data-do="my-link-pick" data-id="${esc(x.to)}">연결하기</button></div>`).join('')||'<p class="hint">연결할 카드가 없어요.</p>'}</div>`);
}
async function pickMyCard(group){
 const list=await withEveryCard(()=>{const here=c=>c.groupIds.includes(group)||c.mineIn.includes(group), likely=maybeMe().filter(here);return [...likely,...allCards.filter(c=>claimable(c)&&c.name!==NO_NAME&&here(c)&&!likely.includes(c)&&group!==myList()?.id)].map(c=>({id:c.id,name:c.name,texts:c.prayers.map(p=>p.content),likely:likely.includes(c)}))});
 modal(`${head('어느 카드가 나인가요?')}<div class="link-list pick-one">${list.map(nameChoice).join('')}</div><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button type="button" class="btn" id="which-next" data-do="close" disabled>연결하기</button></div>`);
}
const nameChoice=c=>`<label ${c.likely?'class="likely"':''}><input type="radio" name="which" value="${esc(c.id)}"><span><strong>${esc(c.name)}${c.likely?` <em>${esc(profile.display_name)}님인가요?</em>`:''}</strong>${c.texts.map(t=>`<small>${esc(t)}</small>`).join('')}</span></label>`;
// Linked means brought: the topics written for me become mine at once. Unlinked means none of them is left in my list.
let broughtFrom=new Map();
const sumOf=t=>{let h=5381;for(const c of t.trim())h=(h*33^c.codePointAt(0))>>>0;return h};
const sources=()=>{try{return JSON.parse(localStorage.getItem('pfy-from-'+user.id))||{}}catch{return {}}};
function noteSource(id,card,text){try{localStorage.setItem('pfy-from-'+user.id,JSON.stringify({...sources(),[id]:[card,sumOf(text)]}))}catch{}}
async function bring(extra,card){
 for(const p of extra){const id=await savePrayer(client,{text:p.content,scope:p.scope,urgent:p.urgent,groups:p.pick});broughtFrom.set(id,p.from);noteSource(id,card,p.content)}
 if(extra.length){await load();if(selected)await loadCards(selected,openCard()||cards[cardIndex]?.key)}
}
async function bringIntoForm(id){
 const have=new Set(prayers.map(p=>p.id));await bring(await withEveryCard(()=>writtenForMe(id)),id);
 close();const add=prayers.filter(p=>!have.has(p.id));if(!add.length)return;
 const rows=$('#rows');for(const x of [...rows.children])if(!x.dataset.id&&!rowText(x))x.remove();
 rows.insertAdjacentHTML('beforeend',add.map(p=>row(p)).join(''));
 rows.children[rows.children.length-add.length].scrollIntoView({block:'center'});
}
// Mine that came from this card and I did not change since, even if the card itself was changed; shown only where the card is.
function broughtBy(card){
 const where=new Set([...card.sharedWith,...card.mineIn]), to=p=>shares.filter(x=>x.prayer_id===p.id), only=p=>p.scope==='groups'?to(p).length>0&&to(p).every(x=>where.has(x.group_id)):!card.sharedWith.length&&p.scope==='private';
 const from=sources(), came=p=>from[p.id]?.[0]===card.id&&from[p.id][1]===sumOf(p.content);
 return prayers.filter(p=>only(p)&&(came(p)||card.prayers.some(x=>x.content.trim()===p.content.trim()))).map(p=>p.id);
}
async function askUnlink(id){
 const x=await withEveryCard(()=>{const c=allCards.find(c=>c.manual&&c.id===id);return c&&{name:c.name,ids:broughtBy(c)}});if(!x)return showMyLinks();
 modal(`${head('연결을 풀까요?')}<p>${x.ids.length?`‘${esc(x.name)}’ 카드에서 가져온 기도제목 ${x.ids.length}개가 내 목록에서 빠져요.`:`‘${esc(x.name)}’ 카드가 나와 따로 보여요.`}</p>${x.ids.length?'<p class="hint">기도 히스토리에는 남아요.</p>':''}<p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button type="button" class="btn secondary" data-do="my-links">취소</button><button type="button" class="btn" data-do="claim-off-yes" data-id="${esc(id)}" data-ids="${esc(x.ids.join(','))}">연결 풀기</button></div>`);
}
async function unlinkMe(id,ids){
 const {error}=await client.rpc('release_card',{manual:id});if(error)throw error;
 if(ids.length){
  await putAway(ids);await load();
  for(const el of document.querySelectorAll('#prayer-form .batch-row'))if(ids.includes(el.dataset.id)){if($('#rows').children.length===1)addRowAfter(el);el.remove()}
 }
 await refreshClaims();await showMyLinks();
}
async function refreshClaims(){const {data,error}=await client.rpc('card_claims_seen');if(error)throw error;setClaims(data);if(selected)await loadCards(selected,openCard()||cards[cardIndex]?.key)}
async function afterClaim(key){const {data,error}=await client.rpc('card_claims_seen');if(error)throw error;setClaims(data);await loadCards(selected,key);close();render();scrollTo(0,0)}
function renameWritten(card){
 const own=card.prayers[0].own_name, near=myClaimNear(card);
 modal(`${head('카드 수정')}<form id="nick-form" data-member="${esc(card.id)}"><label class="field" for="nick-name">나에게 보일 이름</label><input class="input" id="nick-name" maxlength="80" value="${esc(card.name)}"><p class="hint">바꾼 이름은 나에게만 보여요. 비우면 원래 이름(${esc(own)})으로 돌아가요.</p><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button class="btn">저장</button></div></form><details class="more"><summary>더보기</summary><section class="link-box first"><h3>이 카드가 나인가요?</h3>${claimable(card)?`<button type="button" class="link-add" data-do="claim-ask" data-id="${esc(card.id)}">${LINKED} 나와 연결하기</button>`:`<p class="hint">${claims.has(card.id)?'다른 분이 이미 본인으로 연결한 카드예요.':near?`이 그룹에서는 이미 ‘${esc(near.name)}’ 카드가 나로 연결돼 있어요. 바꾸려면 나의 기도제목 ‘수정’의 ☰에서 먼저 연결을 풀어 주세요.`:'이미 다른 친구와 연결한 카드예요.'}</p>`}</section></details>`);
}
function renameMember(card){
 if(card.manual)return renameWritten(card);
 const own=card.prayers[0].own_name;
 modal(`${head('친구 카드 수정')}<form id="nick-form" data-member="${esc(card.id)}"><label class="field" for="nick-name">나에게 보일 이름</label><input class="input" id="nick-name" maxlength="80" value="${esc(card.name)}"><p class="hint">바꾼 이름은 나에게만 보여요. 비우면 ${card.mineName?`내가 카드에 적은 이름(${esc(card.mineName)})`:`친구가 정한 이름(${esc(own)})`}으로 돌아가요.</p><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button class="btn">저장</button></div></form><details class="more"><summary>더보기</summary><section class="link-box first"><h3>내가 적은 카드</h3>${card.written.map(c=>`<div><strong>${esc(c.name)}${offerNote(c)?`<small>${offerNote(c)}</small>`:''}</strong>${canEditCard(c)?`<button type="button" data-do="written-edit" data-id="${esc(c.id)}">기도제목 수정</button>`:''}<button type="button" data-do="link-off" data-id="${esc(c.id)}" data-member="${esc(card.id)}">연결 풀기</button></div>`).join('')}<button type="button" class="link-add" data-do="link-pick" data-member="${esc(card.id)}">${LINKED} 연결하기</button></section></details>`);
}
async function saveNickname(member,name){
 const card=cards.find(c=>c.id===member), own=card.mineName||card.prayers[0].own_name, table=client.from(card.manual?'manual_nicknames':'member_nicknames'), key=card.manual?'manual_id':'member_id';
 const {error}=await (name&&name!==own?table.upsert({owner_id:user.id,[key]:member,name}):table.delete().eq('owner_id',user.id).eq(key,member));
 if(error)throw error;
 if(name&&name!==own)nicknames.set(member,name);else nicknames.delete(member);
 card.name=nicknames.get(member)||own;
}
const friendName=id=>cards.find(c=>!c.manual&&c.id===id)?.name||'친구';
// Cards I wrote that look like this friend's, not linked yet and not judged to be someone else.
const lookalikes=friend=>allCards.filter(c=>canEditCard(c)&&!links.has(c.id)&&c.name!==NO_NAME&&(claims.get(c.id)?.claimer_id===friend.id||[friend.name,friend.prayers[0].own_name].some(n=>n&&alike(n,c.name)))&&!notSame.includes(pairKey(c.id,friend.id)));
async function saveLink(manual,member){
 if(member===user.id){const {data,error}=await client.rpc('claim_card',{manual});if(error)throw error;if(data!=='ok')throw new Error(data);return}
 const table=client.from('member_links');
 const {error}=await (member?table.upsert({owner_id:user.id,manual_id:manual,member_id:member}):table.delete().eq('owner_id',user.id).eq('manual_id',manual));
 if(error)throw error;
 if(member)links.set(manual,member);else links.delete(manual);
}
// The leader takes the link back altogether, also when the person had already said yes. What that person wrote stays.
async function unlinkCard(manual){
 await saveLink(manual,null);
 if(claims.get(manual)?.claimer_id){const {error}=await client.rpc('release_card',{manual});if(error)throw error;claims.delete(manual)}
 await offerCard(manual,null);
}
async function afterLink(member,done){
 await loadCards(selected,'u:'+member);close();
 if($('#organize-form')){const at=scrollY;showOrganize(done);scrollTo(0,at)}else render();
}
function pickLink(member){
 const friend=cards.find(c=>!c.manual&&c.id===member);if(!friend)return;
 const near=lookalikes(friend), rest=allCards.filter(c=>canEditCard(c)&&!links.has(c.id)&&c.name!==NO_NAME&&!near.includes(c));
 modal(`${head('내가 적은 카드와 연결')}<p class="hint">‘${esc(friend.name)}’님을 적어 둔 카드를 골라 주세요.</p><div class="link-list">${[...near,...rest].map(c=>`<button type="button" data-do="link-ask" data-a="${esc(c.id)}" data-b="${esc(member)}"><strong>${esc(c.name)}</strong><small>${esc(c.prayers[0].content)}</small></button>`).join('')||'<p>연결할 카드가 없어요.</p>'}</div>`);
}
function askLink(manual,member){
 const mine=allCards.find(c=>c.manual&&c.id===manual), friend=cards.find(c=>!c.manual&&c.id===member);if(!mine||!friend)return;
 const box=(title,c)=>`<div class="twin-card"><strong>${esc(c.name)}</strong> <small>${title}</small>${c.prayers.map(p=>`<p>${esc(p.content)}</p>`).join('')}</div>`;
 modal(`${head('같은 사람인가요?')}${box('가입한 친구',friend)}${box('내가 적은 카드',mine)}<p class="hint">연결하면 나에게 한 장으로 보여요.${!claims.has(manual)&&mine.groupIds.some(g=>g!==myList()?.id&&friend.groupIds.includes(g))?` ${esc(friend.name)}님이 들어오면 연결했다고 알려 줘요.`:''} 언제든 다시 풀 수 있어요.</p><div class="form-actions"><button type="button" class="btn secondary" data-do="link-no" data-a="${esc(manual)}" data-b="${esc(member)}">다른 사람</button><button type="button" class="btn" data-do="link-yes" data-a="${esc(manual)}" data-b="${esc(member)}">한 장으로 연결</button></div>`);
}
const onlyMe=id=>(placed.get(id)||[]).filter(g=>groups.some(x=>x.id===g));
async function loadCards(target=selected,keep=null){
 const list=myList()?.id, from=target===ALL?groups:groups.filter(g=>g.id===target||g.id===list);
 const rows=await Promise.all(from.map(async g=>{const {data,error}=await client.rpc('group_prayer_view',{target:g.id});if(error)throw error;return (target===ALL||g.id===target?data:data.filter(x=>placed.get(x.member_id)?.includes(target))).map(x=>({...x,group_id:g.id}))}));
 const order=fullOrder(groups,savedOrder,list), rank=cardRank(order,list);
 allCards=makeCards(rows.flat().filter(r=>!archived.some(p=>p.id===r.prayer_id)).map(withNickname),user.id,prayers,monthKey,target===ALL?c=>rank({id:c.id,groupIds:[...c.groupIds,...onlyMe(c.id)]}):personRank(order));
 const written=allCards.filter(c=>c.manual).map(c=>c.id);
 const [connected,homes,linkedTo]=await Promise.all([namesOfConnected(),loadHomes(written),written.length?client.from('manual_member_groups').select('member_id,group_id').in('member_id',written):{data:[]}]);if(linkedTo.error)throw linkedTo.error;
 // Every group that can read the card, also one that is not on this screen.
 for(const c of allCards)if(c.manual){c.home=homes.get(c.id);c.mineIn=onlyMe(c.id);c.sharedWith=[...new Set([c.home,...linkedTo.data.filter(x=>x.member_id===c.id).map(x=>x.group_id)])].filter(id=>id!==list&&groups.some(g=>g.id===id))}
 cards=linkCards(allCards,links,{id:user.id,name:profile.display_name});
 for(const c of cards)if(!c.manual&&c.id!==user.id){c.mineName=cardName(c.written[0])||cardName(connected.get(c.id));c.name=nameFor(c.id,c.prayers[0]?.own_name||c.name,{name:c.mineName})}
 const kept=cards.findIndex(c=>c.key===keep||c.written?.some(w=>w.key===keep)), others=cards.filter(c=>c.id!==user.id);
 // Resume at the first person not yet prayed for today.
 const resume=others.some(cardDone)?cards.findIndex(c=>c.id!==user.id&&!cardDone(c)):0;
 cardIndex=Math.max(0,kept>=0?kept:resume);
}
async function openPrayer(target=ALL,keep=null){
 const ticket=++openTicket;
 page='groups';selected=null;showGroups=false;fromOrganize=false;menuOpen=false;render();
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
// A heading is typed apart from the topic and stored in front of it as '[heading] '.
const rowText=x=>{const text=x.querySelector('.batch-text').value.trim(), section=x.querySelector('.batch-section')?.value.replace(/[\[\]\n]/g,'').trim();return section&&text?`[${section}] ${text}`:text};
async function savePrayerOrder(ids){if(ids.length){const {error}=await client.rpc('order_my_prayers',{ids});if(error)throw error}}
function row(p=null){return `<div class="batch-row" data-id="${esc(p?.id||'')}" data-saved="${p?.id?esc(savedState(p)):''}">${p?.from||broughtFrom.get(p?.id)?`<small class="row-from">${esc(p.from||broughtFrom.get(p.id))}에서 가져옴</small>`:''}${splitSection(p?.content||'').section?`<input class="batch-section" maxlength="20" aria-label="소제목" placeholder="소제목 없음" value="${esc(splitSection(p.content).section)}">`:''}<div class="batch-main"><textarea class="batch-text" maxlength="4000" aria-label="기도제목" placeholder="기도제목을 입력하세요">${esc(splitSection(p?.content||'').text)}</textarea><button type="button" class="row-drop" data-do="remove-row" aria-label="이 기도제목 빼기">×</button></div><div class="batch-foot"><select class="batch-scope" aria-label="공유 범위"><option value="common" ${p?.scope==='common'?'selected':''}>전체 공개</option><option value="groups" ${p?.scope==='groups'?'selected':''}>그룹 공개</option><option value="private" ${p?.scope==='private'?'selected':''}>비공개</option></select><label class="urgent-choice"><input class="batch-urgent" type="checkbox" ${p?.urgent?'checked':''}> 긴급</label><button type="button" class="row-remove" data-do="remove-row">삭제</button><span class="row-moves"><button type="button" data-do="row-move" data-step="-1" aria-label="위로">▲</button><button type="button" data-do="row-move" data-step="1" aria-label="아래로">▼</button></span></div><div class="batch-groups" ${p?.scope==='groups'?'':'hidden'}>${groups.filter(g=>g.id!==myList()?.id).map(g=>`<label><input type="checkbox" value="${esc(g.id)}" ${p&&(p.pick?.includes(g.id)||shares.some(s=>s.prayer_id===p.id&&s.group_id===g.id))?'checked':''}> ${esc(g.name)}</label>`).join('')||'<small>아직 들어간 그룹이 없어요.</small>'}</div></div>`}
// A new topic starts open to all my groups; lines pasted at once keep what was chosen for the first.
function openToAll(el){el.querySelector('.batch-scope').value='common';el.querySelector('.batch-groups').hidden=true}
function addRowAfter(old){old.insertAdjacentHTML('afterend',row());let next=old.nextElementSibling;next.querySelector('.batch-scope').value=old.querySelector('.batch-scope').value;next.querySelector('.batch-groups').hidden=next.querySelector('.batch-scope').value!=='groups';const selected=new Set([...old.querySelectorAll('.batch-groups input:checked')].map(x=>x.value));for(const box of next.querySelectorAll('.batch-groups input'))box.checked=selected.has(box.value);return next}
// Two ways to write: one box for each topic, or a whole list at once that is then put into those boxes.
const WRITE_TABS=`<div class="write-tabs" role="tablist"><button type="button" role="tab" aria-selected="true" data-do="write-one">하나씩 쓰기</button><button type="button" role="tab" aria-selected="false" data-do="write-many">한꺼번에 붙여넣기</button></div><div class="paste-all"><p>메모장에 적어 둔 내 기도제목을<br>한 번에 넣어도 하나씩 정리돼요.</p><textarea class="input" id="paste-text" rows="8" aria-label="기도제목 리스트" placeholder="1. 가족의 건강&#10;2. 직장에서 지혜롭게&#10;3. 자녀의 진로"></textarea><button type="button" class="btn" data-do="write-one" id="paste-go" disabled>기도제목 나누기</button></div>`;
function writeMode(many){
 const form=$('#prayer-form'), box=$('#paste-text');
 if(!many){
  // Nothing typed there is lost: going back puts it into the boxes.
  const topics=topicsIn(box.value,form);
  if(topics.length){
   const last=$('#rows').lastElementChild, free=!last.dataset.id&&!last.querySelector('.batch-text').value.trim();
   putTopics(last,topics,free,free?undefined:'common');box.value='';countPasted();
  }
 }
 form.classList.toggle('many',many);
 for(const b of form.querySelectorAll('[role=tab]'))b.setAttribute('aria-selected',String((b.dataset.do==='write-many')===many));
 growAll();if(many)box.focus();
}
function countPasted(){const n=topicsIn($('#paste-text').value,$('#prayer-form')).length, go=$('#paste-go');go.disabled=!n;go.textContent=n?`기도제목 ${n}개로 나누기`:'기도제목 나누기'}
// extra: topics someone wrote for me in a group, put in as new lines; nothing is stored until I save.
function editPrayers(all,extra=[]) {
 unsaved=extra.length>0;menuOpen=false;
 prayerEditor = `<section class="prayer-edit-screen">
  ${all?editBar('나의 기도제목 수정','<button type="button" class="header-icon" data-do="my-links" aria-label="연결된 카드">☰</button>'):editBar('기도제목 쓰기')}
  <form id="prayer-form" data-editor class="card live-prayers">
   ${WRITE_TABS}${all&&prayers.length?'<div class="start-over"><p>고치거나 더 써도 되고,<br>모두 새로 써도 돼요.</p><button type="button" data-do="rewrite">새로 쓰기</button></div>':''}<div id="rows">${[...(all?[...bySection(prayers).values()].flat():[]),...extra].map(p=>row(p)).join('')||row()}</div>
   <button type="button" class="batch-add" data-do="add-row">+ 항목 추가</button>
   <p class="hint">전체 공개는 내가 속한 모든 그룹, 그룹 공개는 고른 그룹, 비공개는 나만 볼 수 있어요. ×로 뺀 기도제목은 기도 히스토리에 남아요.</p>
   <p id="form-error" class="app-notice" role="alert"></p>
   <div class="form-actions"><button class="btn">저장</button></div>
  </form>
 </section>`;
 render();
 $('#app h1').focus();
}
// A new set of topics. The old ones are put away only after every new one is saved.
function rewritePrayers(){
 const first=prayers[0];
 $('#app').innerHTML='';
 openEditor(`<section class="prayer-edit-screen">${editBar('새 기도제목 쓰기')}<form id="prayer-form" data-editor data-mode="replace" class="card live-prayers"><p class="who-sees">업데이트하면 지금 기도제목 ${prayers.length}개는 기도 히스토리로 옮겨지고, 여기 쓴 것만 보여요.</p>${WRITE_TABS}<div id="rows">${row()}</div><button type="button" class="batch-add" data-do="add-row">+ 항목 추가</button><p id="form-error" class="app-notice" role="alert"></p><div class="form-actions"><button class="btn">업데이트</button></div></form></section>`);
 // Open to all my groups; the groups used so far are ticked in case I choose groups instead.
 const el=$('.batch-row');openToAll(el);
 for(const box of el.querySelectorAll('.batch-groups input'))box.checked=shares.some(s=>s.prayer_id===first.id&&s.group_id===box.value);
 scrollTo(0,0);
}
async function putAway(ids){
 const {data,error}=await client.from('prayers').update({archived_at:new Date().toISOString(),scope:'private'}).in('id',ids).select('id');
 if(error||data?.length!==ids.length)throw error||new Error('not archived');
}
function openEditor(html){unsaved=false;menuOpen=false;prayerEditor=html;render();$('#app h1').focus()}
const groupNames=ids=>ids.map(id=>groups.find(g=>g.id===id)?.name).filter(Boolean).join(', ');
function viewerPick(card){
 const ids=[...new Set([...card.sharedWith,...card.mineIn])];
 return ids.length?`<section class="viewers"><h2>누가 볼 수 있나요?</h2>${ids.map(id=>{const g=groups.find(x=>x.id===id), shared=card.sharedWith.includes(id);
  return g.leader_id===user.id?`<fieldset data-group="${esc(id)}" data-was="${shared}"><legend>${esc(g.name)}</legend><label><input type="radio" name="see-${esc(id)}" value="1" ${shared?'checked':''}><span>함께 보기</span></label><label><input type="radio" name="see-${esc(id)}" value="" ${shared?'':'checked'}><span>나만 보기</span></label></fieldset>`:`<p class="hint">${esc(g.name)}에 넣어 둔 카드예요. 이 그룹 사람들에게는 보이지 않아요.</p>`}).join('')}</section>`:'';
}
function editManual(card){
 openEditor(`<section class="prayer-edit-screen">${editBar('기도 카드 수정')}<form id="manualPrayerForm" data-editor data-member="${esc(card.id)}" data-group="${esc(card.home)}" data-name="${esc(card.name)}" data-removed="[]" class="card live-prayers"><label class="field" for="member-name">이름 (비워도 돼요)</label><input class="input" id="member-name" maxlength="80" value="${card.name===NO_NAME?'':esc(card.name)}"><div id="rows">${card.prayers.map(p=>row({id:p.prayer_id,content:p.content,urgent:p.urgent,scope:'common'})).join('')}</div><button type="button" class="batch-add" data-do="add-row">+ 항목 추가</button>${viewerPick(card)}<p id="form-error" class="app-notice" role="alert"></p><div class="form-actions"><button class="btn">저장</button></div>${claims.get(card.id)?.claimer_id&&!claims.get(card.id).mine?`<details class="more"><summary>더보기</summary><p class="hint claimed-by">‘${esc(nicknames.get(claims.get(card.id).claimer_id)||claims.get(card.id).claimer_name)}’님이 본인 카드로 연결했어요. <button type="button" class="link" data-do="claim-release" data-id="${esc(card.id)}">연결 풀기</button></p></details>`:''}<button type="button" class="link remove-person" data-do="remove-person">이 카드 삭제</button></form></section>`);
}
const cardLabel=c=>[...[...new Set([...c.groupIds,...(c.written||[]).flatMap(w=>w.groupIds)])].filter(id=>id!==myList()?.id).map(id=>groups.find(g=>g.id===id)?.name).filter(Boolean),...(c.mineIn||[]).map(id=>`${groups.find(g=>g.id===id).name} (나만 보기)`)].join(', ')||'안 묶은 카드';
const groupLabel=g=>g?.id===myList()?.id?'내 기도 리스트':g?.name||'';
const pairKey=(a,b)=>[a,b].sort().join('/');
let notSame=[];try{notSame=JSON.parse(localStorage.getItem('pfy-not-same'))||[]}catch{}
const picked=()=>{const ids=[...document.querySelectorAll('.organize-list input:checked')].map(x=>x.value);return allCards.filter(c=>c.manual&&ids.includes(c.id))};
// Every edit started in the card list: remember the place, then open the editor from its top.
function editFromOrganize(open){fromOrganize=true;organizeAt=scrollY;$('#app').innerHTML='';open();scrollTo(0,0)}
function closeEditor(done=''){
 broughtFrom=new Map();
 unsaved=false;
 if(fromOrganize){fromOrganize=false;showOrganize(done);scrollTo(0,organizeAt)}else{prayerEditor=null;render()}
}
async function openOrganize(){
 if(selected!==ALL)await openPrayer(ALL);
 showOrganize();
}
function showOrganize(done=''){
 const own=allCards.filter(canEditCard), twins=c=>c.name===NO_NAME?[]:own.filter(x=>x!==c&&x.name!==NO_NAME&&alike(x.name,c.name)&&!notSame.includes(pairKey(x.id,c.id)));
 const row=(c,here)=>`<div class="organize-row"><label><input type="checkbox" value="${esc(c.id)}"><span><strong>${esc(c.name)}</strong><small>${esc(c.prayers[0].content)}${c.prayers.length>1?` 외 ${c.prayers.length-1}개`:''}</small>${here&&c.mineIn.includes(here)?'<small class="also">나만 보기</small>':''}${also(c,here)}${links.has(c.id)&&!cards.includes(c)?`<small class="also">‘${esc(friendName(links.get(c.id)))}’님과 연결됨</small>`:''}</span></label><button type="button" class="organize-edit" data-do="organize-edit" data-id="${esc(c.id)}" aria-label="${esc(c.name)} 카드 수정">수정</button></div>${twins(c).map(x=>`<button type="button" class="twin" data-do="twin" data-a="${esc(c.id)}" data-b="${esc(x.id)}">‘${esc(x.name)}’ 카드와 같은 사람인가요? ›</button>`).join('')}${friends.filter(f=>lookalikes(f).includes(c)).map(f=>`<button type="button" class="twin" data-do="link-ask" data-a="${esc(c.id)}" data-b="${esc(f.id)}">가입한 ‘${esc(f.name)}’님과 같은 사람인가요? ›</button>`).join('')}`, friends=cards.filter(f=>!f.manual&&f.id!==user.id);
 const also=(c,here)=>{const rest=c.groupIds.filter(id=>id!==here&&id!==myList()?.id).map(id=>groups.find(g=>g.id===id)?.name).filter(Boolean);return here&&rest.length?`<small class="also">${esc(rest.join(', '))}에도 있어요</small>`:''};
 // A card sits in the box of every group it belongs to; the private list holds the ones not grouped yet.
 const box=(title,list,cls,here='')=>list.length?`<section class="organize-box ${cls}"><h2>${esc(title)} <small>${list.length}장</small></h2>${list.map(c=>row(c,here)).join('')}</section>`:'';
 const mine=myList()?.id, inGroup=id=>own.filter(c=>c.groupIds.includes(id)||c.mineIn.includes(id));
 const boxes=groups.map(g=>g.id===mine?box('아직 안 묶은 카드',own.filter(loose),'loose'):box(g.name,inGroup(g.id),'grouped',g.id)).join('');
 const me=`<section class="organize-box me"><div class="organize-row"><span><strong>나의 기도제목</strong><small>${prayers.length?esc(prayers[0].content)+(prayers.length>1?` 외 ${prayers.length-1}개`:''):'아직 없어요. 수정을 눌러 써 보세요.'}</small></span><button type="button" class="organize-edit" data-do="organize-me" aria-label="나의 기도제목 수정">수정</button></div></section>`;
 $('#app').innerHTML='';
 openEditor(`<section class="prayer-edit-screen organize">${editBar('기도 카드 정리','',`<p class="sub" role="status">${done?esc(done):'‘수정’을 누르거나, 카드를 고르고 아래 버튼을 눌러 주세요.'}</p>`)}<div class="organize-add"><button type="button" data-do="manual-add">+ 기도할 사람 추가</button>${orderUnits().length>1||groups.some(g=>membersOf(g.id).length>1)?'<button type="button" data-do="order">↑↓ 순서 바꾸기</button>':''}</div><form id="organize-form" data-editor><div class="organize-list">${me}${boxes||'<p class="hint">정리할 카드가 없어요.</p>'}</div></form><div class="organize-dock"><p>카드를 골라 주세요</p><div><button class="btn" type="button" data-do="organize-group" disabled>그룹으로<br>묶기</button><button class="btn secondary" type="button" data-do="organize-merge" disabled>한 장으로<br>합치기</button><button class="btn secondary" type="button" data-do="organize-split" disabled>카드<br>나누기</button><button class="btn secondary" type="button" data-do="organize-mine" disabled>내 기도<br>제목으로</button></div></div></section>`);
}
function askTwin(a,b){
 const pair=[a,b].map(id=>allCards.find(c=>c.id===id));if(!pair.every(Boolean))return;
 modal(`${head('같은 사람인가요?')}${pair.map(c=>`<div class="twin-card"><strong>${esc(c.name)}</strong> <small>${esc(cardLabel(c))}</small>${c.prayers.map(p=>`<p>${esc(p.content)}</p>`).join('')}</div>`).join('')}<div class="form-actions"><button type="button" class="btn secondary" data-do="twin-no" data-a="${esc(a)}" data-b="${esc(b)}">다른 사람</button><button type="button" class="btn" data-do="twin-yes" data-a="${esc(a)}" data-b="${esc(b)}">같은 사람 · 합치기</button></div>`);
}
function countPicked(){
 const n=picked().length;
 $('.organize-dock p').textContent=n?`${n}장 골랐어요`:'카드를 골라 주세요';
 $('[data-do=organize-group]').disabled=$('[data-do=organize-mine]').disabled=!n;$('[data-do=organize-merge]').disabled=n<2;$('[data-do=organize-split]').disabled=n!==1||parts(picked()[0]).length<2;
}
const parts=card=>pieces(card,isName,NO_NAME);
const loose=c=>c.manual&&!c.mineIn?.length&&c.groupIds.every(id=>id===myList()?.id);
// Every group and every card in no group, in the order in which they come up for prayer.
function orderUnits(){
 const mine=myList()?.id, order=fullOrder(groups,savedOrder,mine), single=cards.filter(loose);
 return order.flatMap(id=>id===mine?single.filter(c=>!order.includes(c.id)).map(c=>c.id):groups.some(g=>g.id===id)||single.some(c=>c.id===id)?[id]:[]);
}
// The people of a group as they come up for prayer, without me.
const membersOf=id=>id===myList()?.id?[]:cards.filter(c=>c.id!==user.id&&[c,...(c.written||[])].some(x=>x.groupIds.includes(id)||x.mineIn?.includes(id)));
function showOrder(){
 const moves=name=>`<button type="button" data-do="order-move" data-step="-1" aria-label="${name} 위로">▲</button><button type="button" data-do="order-move" data-step="1" aria-label="${name} 아래로">▼</button>`, grip='<span class="order-grip" aria-hidden="true">≡</span>';
 const person=c=>{const name=esc(c.name), first=c.prayers[0]||c.written?.[0]?.prayers[0];return `<li data-id="${esc(c.id)}" data-also="${esc((c.written||[]).map(w=>w.id).join(','))}">${grip}<span class="order-name"><strong>${name}</strong><small>${esc(splitSection(first?.content||'').text)}</small></span>${moves(name)}</li>`};
 const row=id=>{const g=groups.find(x=>x.id===id);if(!g)return person(cards.find(x=>x.manual&&x.id===id));
  const people=membersOf(id), name=esc(g.name);
  return `<li data-id="${esc(id)}" class="is-group">${grip}<span class="order-name"><strong>${name}</strong>${people.length>1?`<button type="button" class="order-open" data-do="order-open" aria-expanded="false">${people.length}명 순서</button>`:`<small>그룹 · ${people.length}명</small>`}</span>${moves(name)}${people.length>1?`<ol class="order-people" hidden>${people.map(person).join('')}</ol>`:''}</li>`};
 openEditor(`<section class="prayer-edit-screen">${editBar('순서 바꾸기','','<p class="sub">위에 있는 것부터 기도해요. ≡를 잡고 끌어도 돼요.</p>')}<ol class="order-list">${orderUnits().map(row).join('')}</ol><div class="organize-dock save-dock"><button class="btn" type="button" data-do="order-save">저장</button></div></section>`);
 document.querySelectorAll('.order-people').forEach(ol=>{ol.dataset.was=peopleIn(ol).join()});
 markEnds();
}
const peopleIn=ol=>[...ol.children].flatMap(li=>[li.dataset.id,...li.dataset.also.split(',').filter(Boolean)]);
function markEnds(){document.querySelectorAll('.order-list li').forEach(li=>{li.querySelector('[data-step="-1"]').disabled=!li.previousElementSibling;li.querySelector('[data-step="1"]').disabled=!li.nextElementSibling})}
// Dragging moves the neighbours past the held row, so the held row never leaves the page and the touch is not lost.
function dragOrder(e){
 const li=e.target.closest?.('.order-grip')?.closest('li');if(!li)return;
 e.preventDefault();unsaved=true;li.classList.add('held');
 const list=li.parentElement;let y=e.clientY, timer=0;
 const settle=()=>{
  const mid=x=>{const r=x.getBoundingClientRect();return r.top+r.height/2};let near;
  while((near=li.nextElementSibling)&&y>mid(near))list.insertBefore(near,li);
  while((near=li.previousElementSibling)&&y<mid(near))list.insertBefore(near,li.nextElementSibling);
 };
 const roll=()=>{const edge=y<190?-9:y>innerHeight-80?9:0;if(edge){scrollBy(0,edge);settle()}timer=requestAnimationFrame(roll)};
 const move=ev=>{if(ev.pointerId===e.pointerId){y=ev.clientY;settle()}};
 const stop=ev=>{if(ev.pointerId!==e.pointerId)return;cancelAnimationFrame(timer);li.classList.remove('held');document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',stop);document.removeEventListener('pointercancel',stop);markEnds()};
 document.addEventListener('pointermove',move);document.addEventListener('pointerup',stop);document.addEventListener('pointercancel',stop);timer=requestAnimationFrame(roll);
}
document.addEventListener('pointerdown',dragOrder);
// Tapping the dark area closes a small window, unless something typed in it would be lost.
let pressedOutside=false;
const outside=e=>e.target.classList?.contains('modal-back')&&!e.target.matches('.ask-me,.must');
const typedInWindow=()=>[...document.querySelectorAll('#modal textarea,#modal input:not([type=checkbox]):not([type=radio]):not([readonly])')].some(x=>x.value.trim()!==x.defaultValue.trim());
document.addEventListener('pointerdown',e=>{pressedOutside=outside(e)});
document.addEventListener('click',e=>{if(pressedOutside&&outside(e)&&!typedInWindow())close()});
document.addEventListener('input',e=>{if(e.target.closest('[data-editor]:not(#organize-form)'))unsaved=true});
function groupPick(list){
 return groups.filter(g=>g.leader_id===user.id&&g.id!==myList()?.id).map(g=>{const n=list.filter(c=>c.groupIds.includes(g.id)).length, all=n===list.length;return `<label><input type="checkbox" value="${esc(g.id)}" data-was="${all}" ${all?'checked':''}><span>${esc(g.name)}${n&&!all?` <small>${n}장은 이미 있어요</small>`:''}</span></label>`}).join('');
}
function askOrganize(kind){
 const list=picked(), names=esc(list.map(c=>c.name).join(', ')), foot=label=>`<p id="form-error" class="app-notice" role="alert"></p><div class="form-actions"><button class="btn">${label}</button></div></form>`;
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
 else modal(`${head('내 기도제목으로 옮기기')}<form id="organize-mine"><p><strong>${names}</strong> 카드의 기도제목 ${missing([],list).length}개를 내 기도제목으로 옮겨요.</p><p class="hint">옮긴 기도제목은 ‘비공개’로 들어가고, 원래 카드는 없어져요.</p>${list.length===1&&list[0].name!==NO_NAME&&list[0].name!==profile.display_name?`<label class="rename-too"><input type="checkbox" id="organize-rename" value="${esc(list[0].name)}"><span>내 이름도 ‘${esc(list[0].name)}’${ro(list[0].name)} 수정하기<small>지금 이름: ${esc(profile.display_name)}</small></span></label>`:''}${foot('옮기기')}`);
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
   for(const card of list){const friend=links.get(card.id), moved=await placeCard(client,card,add,drop,mine);for(const g of card.mineIn)if(add.includes(g))await unkeep(moved||card.id,g);else if(moved)await keepPrivate(moved,g);if(moved&&friend)await saveLink(moved,friend)}
   done=add.length?`${list.length}장을 ‘${label(add)}’에 넣었어요.`:`${list.length}장을 ‘${label(drop)}’에서 뺐어요.`;
  }else if(kind==='organize-merge'){
   const keep=list.find(c=>c.id===$('#organize-keep').value);
   await mergeCards(client,keep,list.filter(c=>c!==keep),myList()?.id,($('#organize-merge').dataset.shown||'').split(',').filter(Boolean));
   for(const g of new Set(list.filter(c=>c!==keep).flatMap(c=>c.mineIn)))if(!keep.mineIn.includes(g)&&!list.some(c=>c.groupIds.includes(g)))await keepPrivate(keep.id,g);
   const friend=links.has(keep.id)?null:list.map(c=>links.get(c.id)).find(Boolean);if(friend)await saveLink(keep.id,friend);done=`‘${keep.name}’ 카드 한 장으로 합쳤어요.`;
  }else if(kind==='organize-split'){
   const card=list[0], all=parts(card), taken=[...document.querySelectorAll('.split-pick input:checked')].map(x=>all[Number(x.value)]);
   if(!taken.length||taken.length===all.length)throw new Error('새 카드로 뺄 것과 남길 것이 하나씩은 있어야 해요. 확인해 주세요.');
   const name=$('#split-name').value.trim()||NO_NAME, into=[...document.querySelectorAll('#split-groups input:checked')].map(x=>x.value), mine=await ensureMyList();
   await splitCard(client,card,all,taken,{name,groups:into,mine});done='카드를 둘로 나눴어요.';
  }else{const renamed=$('#organize-rename:checked')?.value;await takeCards(client,list,prayers,savePrayer);if(renamed)await saveMyName(renamed);done='내 기도제목으로 옮겼어요.'}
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
 openEditor(`<section class="prayer-edit-screen">${editBar('기도 리스트 붙여넣기','<button type="button" data-do="import-undo" aria-label="되돌리기" disabled><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button><button type="button" data-do="import-redo" aria-label="다시 돌리기" disabled><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"/></svg></button>')}<form id="import-form" data-editor class="card"><label class="field" for="import-text">이름과 기도제목이 있는 리스트</label><textarea class="input" id="import-text" placeholder="김철수&#10;1. 새 직장에 잘 적응하도록&#10;2. 가족의 건강&#10;&#10;이영희: 시험을 평안히 치르도록"></textarea><label class="field" for="import-target">넣을 곳</label><select class="input" id="import-target"><option value="">내 기도 리스트 (나만 보기)</option>${groups.filter(g=>g.leader_id===user.id&&g.id!==list?.id).map(g=>`<option value="${esc(g.id)}" ${g.id===target?'selected':''}>${esc(g.name)} (그룹원도 함께 봐요)</option>`).join('')}${groups.filter(g=>g.leader_id!==user.id).map(g=>`<option value="mine:${esc(g.id)}" ${g.id===selected?'selected':''}>${esc(g.name)} (나만 보기)</option>`).join('')}</select><div id="import-preview" aria-live="polite"></div><p id="form-error" class="app-notice" role="alert"></p><div class="form-actions"><button class="btn" id="import-save" disabled>카드 만들기</button></div></form></section>`);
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
 const [text,items]=JSON.parse(importNow);$('#import-text').value=text;const changed=items.findIndex((x,i)=>JSON.stringify(x)!==JSON.stringify(importItems[i]));importItems=items;showImport(changed);showSteps();
}
const fitLine=el=>{el.style.height='auto';el.style.height=el.scrollHeight+'px'};
// Without its name, a card stays a card of its own.
function dropLine(i){
 const item=importItems[i], next=importItems.slice(i+1).find(x=>x.kind!=='skip');
 if((item.kind==='name'||item.fresh)&&next&&next.kind!=='name')next.fresh=true;
 item.kind='skip';
}
// Regrouping can move cards about; the line in use (or the first one in view) stays where it was on the screen.
function holdPlace(redraw,changed=-1){
 const rows=[...document.querySelectorAll('.import-line')].map(el=>({item:el.item,index:Number(el.dataset.index),top:el.closest('li').getBoundingClientRect().top,used:el.closest('li').contains(document.activeElement)}));
 // Undo replaces every line, so it names the line it changed; a removed one is stood in for by the line before it.
 const near=changed<0?null:rows.filter(r=>r.index<=changed&&r.top>0&&r.top<innerHeight).sort((a,b)=>b.index-a.index)[0];
 if(near)rows.forEach(r=>r.used=r===near);
 const at=Math.max(0,rows.some(r=>r.used)?rows.findIndex(r=>r.used):rows.findIndex(r=>r.top>70));
 const watching=rows.length&&$('#import-preview').getBoundingClientRect().top<70||rows.some(r=>r.used);
 redraw();
 if(!watching)return;
 const now=[...document.querySelectorAll('.import-line')], find=r=>now.find(el=>el.item===r.item)||(rows.some(x=>now.some(el=>el.item===x.item))?null:now.find(el=>Number(el.dataset.index)===r.index));
 for(const row of [...rows.slice(at),...rows.slice(0,at).reverse()]){
  const same=find(row);
  if(same){scrollBy(0,same.closest('li').getBoundingClientRect().top-row.top);break}
 }
 const back=near&&now.find(el=>Number(el.dataset.index)===changed)?.closest('li'), box=back?.getBoundingClientRect();
 if(box&&(box.top<70||box.bottom>innerHeight))back.scrollIntoView({block:'center'});
}
const showImport=changed=>holdPlace(drawImport,changed);
// Topics marked as mine are seen by no one else unless the list goes to a group.
const mineScope=()=>{const id=$('#import-target').value;return id&&!id.startsWith('mine:')?{scope:'groups',groups:[id]}:{scope:'private',groups:[]}};
const looksMine=name=>[profile.display_name,user.user_metadata?.full_name,user.user_metadata?.name].some(own=>own&&alike(own,name));
function mineBox(card){
 const row=nameLine(card);if(!row||!card.prayers.length)return '';
 if(!isMine(card))return looksMine(card.name)&&!row.item.notMine?`<div class="import-mine"><span>내 기도제목인가요?</span><button type="button" data-do="mine-yes" data-index="${row.i}">네</button><button type="button" data-do="mine-no" data-index="${row.i}">아니요</button></div>`:'';
 const {groups:[id]}=mineScope(), renamed=card.rows.some(x=>x.item.rename);
 return `<div class="import-mine on"><span><b>내 기도제목으로 가져와요</b><small>${id?`‘${esc(groups.find(g=>g.id===id)?.name||'')}’ 그룹 공개`:'비공개'}${renamed?` · 내 이름도 ‘${esc(card.name)}’`:''}</small></span><button type="button" data-do="mine-off" data-index="${row.i}">취소</button></div>`;
}
const ro=word=>{const end=(word.charCodeAt(word.length-1)-0xAC00)%28;return end>0&&end!==8?'으로':'로'};
function markMine(i,on){
 const card=groupCards(importItems).find(c=>c.rows.some(x=>x.i===i));if(!card)return;
 for(const {item} of card.rows)if(item.kind==='name'){item.mine=on;item.notMine=!on;item.rename=false}
 showImport();remember();
 if(on&&card.name!==profile.display_name)modal(`${head('이름이 달라요')}<p>리스트의 이름은 <strong>${esc(card.name)}</strong>, 지금 내 이름은 <strong>${esc(profile.display_name)}</strong>이에요.</p><p>내 이름을 ‘${esc(card.name)}’${ro(card.name)} 수정할까요?</p><p class="hint">그룹에서도 수정한 이름으로 보여요. 카드를 만들 때 함께 바뀌어요.</p><div class="form-actions"><button type="button" class="btn secondary" data-do="close">그대로 두기</button><button type="button" class="btn" data-do="mine-rename" data-index="${i}">수정하기</button></div>`);
}
async function saveMyName(name){
 const {error}=await client.from('profiles').upsert({id:user.id,display_name:name});if(error)throw error;
 profile={display_name:name};
}
function drawImport(){
 const parts=groupCards(importItems), total=parts.filter(c=>c.prayers.length&&!isMine(c)).length, own=parts.filter(isMine).reduce((n,c)=>n+c.prayers.length,0);
 const kind=(item,value,label)=>`<option value="${value}" ${item.kind===value?'selected':''}>${label}</option>`;
 // The menu is a native select laid over the label, so a phone opens its own picker with one tap.
 const line=({item,i},first,bare,solo)=>`<li class="import-${item.kind}"><textarea class="import-line" rows="1" data-index="${i}" maxlength="4000" aria-label="내용 고치기">${esc(item.text)}</textarea><label class="import-kind"><i aria-hidden="true">${{name:'이름',prayer:'기도제목',section:'구분'}[item.kind]||'제외'}</i><select data-index="${i}" aria-label="${esc(item.text)} 바꾸기">${kind(item,'name','이름')}${kind(item,'prayer','기도제목')}${kind(item,'section','구분 제목')}${(item.kind==='name'&&!bare)||(first&&!item.fresh)?'':`<option value="fresh">${item.fresh?'앞 카드에 다시 붙이기':'새 카드로 하기'}</option>`}${item.kind==='name'&&(bare||solo)?`<option value="solo">${solo?'이웃 이름과 다시 묶기':'이 이름만 카드 한 장으로'}</option>`:''}${item.kind==='name'&&!bare&&!solo?`<option value="mine">${item.mine?'내 기도제목 아니에요':'내 기도제목이에요'}</option>`:''}<option value="skip">이 줄 빼기</option></select></label></li>`;
 $('#import-preview').innerHTML=parts.length?`<p class="import-count"><strong>카드 ${total}장</strong>${own?` · 내 기도제목 ${own}개`:'으로 나눴어요'}</p>${parts.map(c=>`<section class="import-card">${c.name||c.bare&&c.rows.length<2?'':c.bare?'<h3><small>카드 한 장으로 묶여요</small></h3>':`<input class="import-title" data-index="${c.rows[0].i}" maxlength="80" placeholder="이름 없음 (눌러서 넣기)" aria-label="카드 이름">`}<ul>${c.rows.map((x,n)=>line(x,n===0,c.bare,c.solo)).join('')}</ul>${c.solo?`<input class="import-title import-topic" data-index="${c.rows[0].i}" maxlength="4000" placeholder="기도제목 넣기 (비워도 돼요)" aria-label="${esc(c.name)} 기도제목">`:''}${mineBox(c)}</section>`).join('')}`:'';
 document.querySelectorAll('.import-line').forEach(el=>{el.item=importItems[Number(el.dataset.index)];fitLine(el)});
 const save=$('#import-save');save.disabled=!total&&!own;save.textContent=total?`카드 ${total}장 만들기`:own?'내 기도제목 가져오기':'카드 만들기';
}
async function saveImport(){
 const parts=groupCards(importItems), my=parts.filter(isMine);
 const people=parts.filter(c=>c.prayers.length&&!isMine(c)).map(c=>({name:c.name||NO_NAME,prayers:[...new Set(c.prayers)]}));
 if(people.some(p=>p.name.length>80||p.prayers.length>50||p.prayers.some(x=>x.length>4000)))throw new Error('이름은 80자, 한 사람의 기도제목은 50개까지예요. 내용을 확인해 주세요.');
 if(my.some(c=>c.name.length>80||c.prayers.some(x=>x.length>4000)))throw new Error('이름은 80자까지예요. 내용을 확인해 주세요.');
 if(my.length){
  const {data:have,error}=await client.from('prayers').select('content').eq('owner_id',user.id).is('archived_at',null);if(error)throw error;
  const seen=new Set(have.map(p=>p.content.trim()));
  const added=[];for(const text of my.flatMap(c=>c.prayers))if(!seen.has(text.trim())){added.push(await savePrayer(client,{text,...mineScope()}));seen.add(text.trim())}
  if(added.length)await savePrayerOrder([...prayers.map(p=>p.id),...added]);
  const renamed=my.find(c=>c.rows.some(x=>x.item.rename));if(renamed)await saveMyName(renamed.name);
 }
 const chosen=$('#import-target').value, place=chosen.startsWith('mine:')?chosen.slice(5):'', target=chosen&&!place?chosen:await ensureMyList();
 const {data,error}=await client.rpc('group_prayer_view',{target});if(error)throw error;
 const homes=await loadHomes([...new Set(data.filter(x=>x.is_manual).map(x=>x.member_id))]);
 const {data:linked,error:linkError}=homes.size?await client.from('manual_member_groups').select('member_id').in('member_id',[...homes.keys()]):{data:[]};if(linkError)throw linkError;
 const links=new Set(linked.map(x=>x.member_id));
 const existing=data.filter(x=>x.is_manual&&groups.some(g=>g.id===homes.get(x.member_id)&&g.leader_id===user.id));
 // Repeats are skipped, so retrying after a failure is safe. A name goes to its card; a card without a name stays separate.
 for(const person of people){
  const has=id=>person.prayers.every(x=>existing.some(y=>y.member_id===id&&y.content===x));
  const again=person.name===NO_NAME&&existing.find(x=>x.member_name===NO_NAME&&has(x.member_id));
  if(again){if(place)await keepPrivate(again.member_id,place);continue}
  const rows=person.name===NO_NAME?[]:existing.filter(x=>x.member_name===person.name), lines=person.prayers.filter(x=>!rows.some(y=>y.content===x));
  if(!lines.length){if(place)await keepPrivate(rows[0].member_id,place);continue}
  // A card that other groups also read is left alone; the new topics get their own card.
  const joins=sameAudience(rows,target,homes,links);
  const result=joins?await client.from('manual_prayers').insert(lines.map(content=>({group_id:target,member_id:joins,content}))):await client.rpc('add_manual_member',{target,member_name:person.name,prayer_lines:lines});
  if(result.error)throw result.error;
  if(place)await keepPrivate(joins||result.data,place);
 }
 await load();prayerEditor=null;importItems=[];await openPrayer(ALL);
}
async function saveManual(f){
 const name=$('#member-name').value.trim()||NO_NAME;
 const rows=[...f.querySelectorAll('.batch-row')].map(el=>({el,id:el.dataset.id||null,text:rowText(el),scope:'common',urgent:el.querySelector('.batch-urgent').checked,groups:[]}));
 if(!rows.some(r=>r.text)||rows.some(r=>r.id&&!r.text))throw new Error('기도제목을 입력해 주세요.');
 const check=({data,error})=>{if(error||!data?.length)throw error||new Error('not saved');return data[0]};
 const turned=[...f.querySelectorAll('.viewers fieldset')].map(x=>({id:x.dataset.group,share:!!x.querySelector('input:checked').value,was:x.dataset.was==='true'})).filter(x=>x.share!==x.was);
 // What is newly written must never be readable by a group the card is being taken from, so that is done first; a group that is added comes last.
 const turn=async want=>{for(const x of turned.filter(want)){
  await load();await loadCards(ALL);const card=allCards.find(c=>c.manual&&c.id===f.dataset.member);if(!card)throw new Error('card unavailable');
  f.dataset.member=await setViewers(card,x.id,x.share);f.querySelector(`fieldset[data-group="${x.id}"]`).dataset.was=String(x.share);
  if(!card.copied)continue;
  // Leaving its home group stored the card anew in my own list: the lines on screen now stand for the copies.
  f.dataset.group=myList().id;for(const r of rows)if(r.id)r.el.dataset.id=r.id=card.copied.get(r.id);
  f.dataset.removed=JSON.stringify(JSON.parse(f.dataset.removed).map(id=>card.copied.get(id)).filter(Boolean));
 }};
 await turn(x=>!x.share);
 const group=f.dataset.group, member=f.dataset.member;
 if(name!==f.dataset.name){check(await client.from('manual_members').update({name}).eq('id',member).select('id'));f.dataset.name=name}
 for(const r of rows){
  const state=rowState(r);if(!r.text||(r.id&&r.el.dataset.saved===state))continue;
  const value={content:r.text,urgent:r.urgent,updated_at:new Date().toISOString()}, table=client.from('manual_prayers');
  r.el.dataset.id=check(await(r.id?table.update(value).eq('id',r.id):table.insert({...value,group_id:group,member_id:member})).select('id')).id;r.el.dataset.saved=state;
 }
 const removed=JSON.parse(f.dataset.removed);
 if(removed.length){const {error}=await client.from('manual_prayers').delete().in('id',removed);if(error)throw error;f.dataset.removed='[]'}
 await turn(x=>x.share);
 if(turned.length)await load();else await loadProgress();
 await loadCards(selected,'m:'+f.dataset.member);closeEditor('카드를 수정했어요.');
}
async function openCalendar(){const now=new Date(),date=new Date(now.getFullYear(),now.getMonth()+calendarOffset,1),year=date.getFullYear(),month=date.getMonth(),days=new Date(year,month+1,0).getDate(),start=new Date(year,month,1).getDay(),first=`${year}-${String(month+1).padStart(2,'0')}-01`,last=`${year}-${String(month+1).padStart(2,'0')}-${String(days).padStart(2,'0')}`;const {data,error}=await client.from('prayer_day_stamps').select('day').gte('day',first).lte('day',last);if(error)throw error;const marked=new Set(data.map(x=>x.day));let cells=Array(start).fill('<td></td>');for(let d=1;d<=days;d++){let key=`${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;cells.push(`<td>${d}${marked.has(key)?'<br>🌿':''}</td>`)}while(cells.length%7)cells.push('<td></td>');let weeks='';for(let i=0;i<cells.length;i+=7)weeks+=`<tr>${cells.slice(i,i+7).join('')}</tr>`;modal(`${head('기도 달력')}<div class="calendar-heading"><button class="btn secondary small" data-do="calendar-month" data-step="-1">‹</button><h3>${year}년 ${month+1}월</h3><button class="btn secondary small" data-do="calendar-month" data-step="1" ${calendarOffset===0?'disabled':''}>›</button></div><table class="activity-calendar"><thead><tr>${['일','월','화','수','목','금','토'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${weeks}</tbody></table>`)}
function simpleForm(kind){const isGroup=kind==='group', isName=kind==='name';modal(`${head(isName?'이름 수정':isGroup?'그룹 만들기':'그룹 참여')}<form id="simple-form" data-kind="${kind}"><label class="field" for="value">${isName?'이름':isGroup?'그룹 이름':'초대 코드 또는 링크'}</label><input class="input" id="value" required maxlength="${isName?'80':isGroup?'100':'500'}" value="${isName?esc(profile.display_name):esc(sessionStorage.getItem('pfy-invite')||'')}"><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button class="btn">${isGroup?'만들기':isName?'저장':'참여'}</button></div></form>`)}
function groupMenu(g){
 const item=(act,label)=>`<button type="button" data-do="${act}" data-id="${esc(g.id)}">${label}<span aria-hidden="true">›</span></button>`;
 modal(`${head(g.name)}<div class="group-actions">${item('group-people','그룹 리스트 보기')}${canInvite(g)?item('invite','초대하기'):''}${canRename(g)?item('group-rename','이름 바꾸기'):''}</div>${canRename(g)?'':`<p class="hint">${g.name===MY_LIST?'나만 보는 리스트라 초대하거나 이름을 바꿀 수 없어요.':'이름 바꾸기는 그룹장만 할 수 있어요.'}</p>`}`);
}
// Everyone in one group: who has joined, and who is still only a card someone wrote.
// Who is in the group and what each one shows here, as far as I can see it. Only a card I wrote in a group I lead can be changed.
let peopleCards=new Map();
const SEE={groups:'함께 보기',private:'나만 보기'};
function mySharing(g){
 if(!prayers.length)return ['private','기도제목 쓰기'];
 const here=prayers.filter(p=>p.scope==='common'||(p.scope==='groups'&&shares.some(s=>s.prayer_id===p.id&&s.group_id===g.id)));
 if(!here.length)return ['private','나만 보기'];
 if(here.length<prayers.length)return ['groups',`${prayers.length}개 중 ${here.length}개 공개`];
 return here.every(p=>p.scope==='common')?['common','전체 공개']:['groups','그룹 공개'];
}
async function showPeople(g){
 const [names,found]=await Promise.all([client.rpc('group_member_names',{target:g.id}),withEveryCard(()=>allCards)]);
 if(names.error)throw names.error;
 const own=g.id===myList()?.id, here=found.filter(c=>c.groupIds.includes(g.id)||c.mineIn?.includes(g.id)), cardsHere=here.filter(c=>c.manual&&links.get(c.id)!==user.id);
 const joined=names.data.filter(x=>x.member_id!==user.id), ids=new Set(joined.map(x=>x.member_id));
 const leads=g.leader_id===user.id, label=(scope,text)=>`<span class="scope-pill ${scope}">${SCOPE_ICONS[scope]}${esc(text)}</span>`;
 const see=c=>{
  if(own)return c.sharedWith.length?label('groups',groupNames(c.sharedWith)):label('private',SEE.private);
  const scope=c.sharedWith.includes(g.id)?'groups':'private';
  if(!leads||!canEditCard(c))return label(scope,SEE[scope]);
  return `<select class="see" data-card="${esc(c.id)}" data-group="${esc(g.id)}" aria-label="${esc(c.name)} 카드를 볼 사람">${Object.entries(SEE).map(([k,t])=>`<option value="${k}" ${k===scope?'selected':''}>${t}</option>`).join('')}</select>`;
 };
 peopleCards=new Map(cardsHere.map(c=>[c.id,c]));
 // Cards I may still connect with someone, this group's first.
 const free=[...new Set([...cardsHere,...found])].filter(c=>c.manual&&canEditCard(c)&&!links.has(c.id)&&c.name!==NO_NAME);
 peopleFree=member=>free.filter(c=>!claims.has(c.id)||claims.get(c.id).claimer_id===member);
 const on=[...joined.map(x=>{const mine=found.find(c=>c.manual&&links.get(c.id)===x.member_id)||cardsHere.find(c=>!links.has(c.id)&&claims.get(c.id)?.claimer_id===x.member_id), name=nameFor(x.member_id,x.member_name,mine);
  return [name,here.some(c=>!c.manual&&c.id===x.member_id)?label('groups',SEE.groups):mine?see(mine):'<small>기도제목 없음</small>',x.member_id,mine]}),
  ...cardsHere.filter(c=>links.has(c.id)&&!ids.has(links.get(c.id))).map(c=>[c.name,see(c),null,c])];
 const off=cardsHere.filter(c=>!links.has(c.id)&&!ids.has(claims.get(c.id)?.claimer_id)&&c.name!==NO_NAME).map(c=>[c.name,see(c)]);
 const part=(title,list)=>list.length?`<h3>${title} <small>${list.length}명</small></h3><ul>${list.map(([name,right,member,mine])=>{
  const who=`${esc(name)}${mine?LINKED:''}`, data=member?`data-id="${esc(member)}" data-group="${esc(g.id)}" data-name="${esc(name)}"`:'';
  const join=!member?'':mine?canEditCard(mine)?`<button type="button" class="put-on" data-do="people-unlink" data-card="${esc(mine.id)}" ${data}>연결 풀기</button>`:'':peopleFree(member).length?`<button type="button" class="put-on" data-do="people-link" ${data}>연결하기</button>`:'';
  return leads&&member?`<li><div class="who"><span>${who}</span><div class="sees">${right}</div></div><div class="acts">${mine&&offerNote(mine)?`<small>${offerNote(mine)}</small>`:''}${join}<button type="button" class="put-out" data-do="put-out" ${data}>내보내기</button></div></li>`:`<li><span class="who">${who}</span>${right}</li>`}).join('')}</ul>`:'';
 const [scope,text]=mySharing(g);
 modal(`${head(g.name)}<div class="people">${own?'':`<ul><li><span class="who">나</span><button type="button" class="see-me" data-do="people-me" data-id="${esc(g.id)}">${label(scope,text)}</button></li></ul>`}${part('들어온 친구',on)}${part('아직 연결 안 됨',off)}${on.length||off.length?'':'<p>아직 아무도 없어요.</p>'}</div><p class="hint" id="form-error" role="alert"></p>${canInvite(g)?`<div class="form-actions"><button class="btn" type="button" data-do="invite" data-id="${esc(g.id)}">초대하기</button></div>`:''}`);
}
// Connects someone who joined with the card I wrote for them, also when they have shared no topic yet.
let peopleFree=()=>[];
function askWho(member,group,name){
 modal(`${head('누구인가요?')}<p><b>${esc(name)}</b>님을 적어 둔 카드를 골라 주세요.</p><div class="link-list pick-one who-list">${peopleFree(member).map(c=>`<label><input type="radio" name="who" value="${esc(c.id)}"><span><strong>${esc(c.name)}</strong><small>${esc(splitSection(c.prayers[0].content).text)}</small></span></label>`).join('')}</div><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button type="button" class="btn secondary" data-do="group-people" data-id="${esc(group)}">취소</button><button type="button" class="btn" id="who-yes" data-do="people-link-yes" data-id="${esc(member)}" data-group="${esc(group)}" disabled>연결하기</button></div>`);
}
document.addEventListener('change',e=>{if(e.target.name==='who')$('#who-yes').disabled=false});
async function peopleLink(card,member,group){
 if(member){await saveLink(card,member);await offerCard(card,member)}else await unlinkCard(card);
 if(selected){await loadCards(selected,cards[cardIndex]?.key);render()}
 await showPeople(groups.find(x=>x.id===group));
}
// Only the leader; the person leaves this group, and nothing that person wrote is deleted.
function askPutOut(g,id,name){
 modal(`${head('그룹에서 내보낼까요?')}<p><b>${esc(name)}</b>님이 <b>${esc(g.name)}</b>에서 빠지고, 이 그룹의 기도제목을 볼 수 없어요.</p><p class="hint">계정과 기도제목은 지워지지 않아요. 초대 링크나 코드가 있으면 다시 들어올 수 있어요.</p><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button type="button" class="btn secondary" data-do="group-people" data-id="${esc(g.id)}">취소</button><button type="button" class="btn leave-yes" data-do="put-out-yes" data-id="${esc(id)}" data-group="${esc(g.id)}">내보내기</button></div>`);
}
async function changeSee(menu){
 const g=groups.find(x=>x.id===menu.dataset.group), card=peopleCards.get(menu.dataset.card), was=menu.value==='groups'?'private':'groups', at=$('.people').scrollTop;
 document.querySelectorAll('.people .see').forEach(x=>x.disabled=true);$('#form-error').textContent='';
 const open=()=>menu.isConnected;
 try{await setViewers(card,g.id,menu.value==='groups');await load();if(!open())return;await showPeople(g);$('.people').scrollTop=at}
 catch{if(!open())return;menu.value=was;document.querySelectorAll('.people .see').forEach(x=>x.disabled=false);$('#form-error').textContent='바꾸지 못했어요. 다시 시도해 주세요.'}
}
function askGroupName(g){modal(`${head('그룹 이름 바꾸기')}<form id="group-name-form" data-id="${esc(g.id)}"><label class="field" for="group-name">그룹 이름</label><input class="input" id="group-name" required maxlength="100" value="${esc(g.name)}"><p class="hint">그룹원에게도 바뀐 이름으로 보여요.</p><p class="hint" id="form-error" role="alert"></p><div class="form-actions"><button class="btn">저장</button></div></form>`)}
function pickInviteGroup() {
 const choices = groups.filter(canInvite);
 modal(`${head('친구 초대')}${choices.length ? `<label class="field" for="invite-group">초대할 그룹</label>
  <select class="input" id="invite-group"><option value="">그룹을 선택하세요</option>${choices.map(group => `<option value="${esc(group.id)}">${esc(group.name)}</option>`).join('')}</select>
  <div class="form-actions"><button class="btn" data-do="invite" disabled>초대 링크 만들기</button></div><p class="hint" id="invite-error" role="alert"></p>` : '<p>아직 그룹이 없어요. 그룹을 먼저 만들어 주세요.</p>'}`);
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
 if(user?.id!==nextUser?.id){close();page='home';mySection='';groupOpenedFromMy=false;showGroups=false;openTicket++;cards=[];importItems=[];roomEditing=false;prayerEditor=null;fromOrganize=false;prayerDays=0;eden=null;seedHistory=null;lightCount=null}user=nextUser;profile=null;selected=null;loadError=false;notice('');if(user){const actor=user.id;sessionLoading=actor;try{await load()}catch{if(user?.id===actor){loadError=true;err()}}finally{if(sessionLoading===actor)sessionLoading=null}if(user?.id!==actor)return}render();if(!user)return;
 if(profile&&!needsName())await afterLogin()}
// Go on to what the visitor had pressed before signing in.
async function afterLogin(named=false){
 const start=sessionStorage.getItem('pfy-start');sessionStorage.removeItem('pfy-start');
 const code=sessionStorage.getItem('pfy-invite');
 // The name step already said that the group comes next; someone who was a member before is asked first.
 if(code&&named){try{await enterGroup(code)}catch{simpleForm('join');$('#form-error').textContent='그룹에 들어가지 못했어요. 초대 링크를 확인하고 다시 눌러 주세요.'}return}
 if(code)simpleForm('join');else if(start==='groups')await openPrayer();else if(start==='my'){page='my';render()}
 if(!sessionStorage.getItem('pfy-invite'))await askOffer()}
async function refreshPrayerLight(quiet) {
 if (quiet===true && user) {const actor=user.id,{data,error}=await client.rpc('prayer_light_count');if(!error&&user?.id===actor&&data!==lightCount){lightCount=data;if(page==='home')render()}return}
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
 if(n&&!user){if(client){sessionStorage.setItem('pfy-start',n.dataset.nav);startLogin()}return}
 if(n){
  const target=n.dataset.nav;
  if (target==='decorate' && roomEditing) return;
  roomEditing=target==='decorate';
  page=roomEditing?'home':target;
  selected=null;menuOpen=false;mySection='';groupOpenedFromMy=false;prayerEditor=null;fromOrganize=false;openTicket++;
  if(target==='groups'){await openPrayer();return}
  stopMusic(true);
  render();
  if (roomEditing) $('#app h1')?.focus();
  return;
 }
 const b=e.target.closest('[data-do]');if(!b||(b.closest('.ask-me')&&Date.now()-askedAt<700))return;let act=b.dataset.do;notice('');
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
 else if(act==='leave'){b.disabled=true;try{await askLeave()}finally{b.disabled=false}}
 else if(act==='leave-yes'){b.disabled=true;await leaveForGood()}
 else if(act==='logout'){const {error}=await client.auth.signOut();if(error)throw error}
 else if(act==='room-cancel'){roomEditing=false;page='my';mySection='';render()}
 else if(act==='prayer-cancel'&&unsaved)modal(`${head('저장하지 않고 나갈까요?')}<p>지금 고친 내용은 저장되지 않아요.</p><div class="form-actions"><button type="button" class="btn secondary" data-do="discard">나가기</button><button type="button" class="btn" data-do="close">계속 쓰기</button></div>`);
 else if(act==='prayer-cancel'||act==='discard'){close();closeEditor();$('[data-do=edit-prayers], [data-do=new]')?.focus()}
 else if(act==='mine'){page='my';mySection='prayers';render()}else if(act==='new'||act==='edit-prayers')editPrayers(act==='edit-prayers',act==='edit-prayers'&&!prayers.length?(cards.find(c=>c.id===user.id)?.written||[]).flatMap(c=>writtenForMe(c.id)):[]);else if(act==='new-group')simpleForm('group');else if(act==='join')simpleForm('join');else if(act==='edit-profile')simpleForm('name');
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
 else if(act==='rewrite'&&unsaved)modal(`${head('새로 쓸까요?')}<p>지금 고친 내용은 저장되지 않아요.</p><div class="form-actions"><button type="button" class="btn secondary" data-do="rewrite-yes">새로 쓰기</button><button type="button" class="btn" data-do="close">계속 쓰기</button></div>`);
 else if(act==='rewrite'||act==='rewrite-yes'){close();rewritePrayers()}
 else if(act==='add-row'){const next=addRowAfter($('#rows').lastElementChild);openToAll(next);next.querySelector('.batch-text').focus()}
 else if(act==='group-more'){const g=groups.find(x=>x.id===b.dataset.id);if(g)groupMenu(g)}
 else if(act==='group-people'){const g=groups.find(x=>x.id===b.dataset.id);if(g){b.disabled=true;await showPeople(g)}}
 else if(act==='group-rename'){const g=groups.find(x=>x.id===b.dataset.id);if(g&&canRename(g))askGroupName(g)}
 else if(act==='open-group'){groupOpenedFromMy=page==='my';await openPrayer(b.dataset.id)}
 else if(act==='import-undo')stepImport(importPast,importNext);
 else if(act==='import-redo')stepImport(importNext,importPast);
 else if(act==='order')editFromOrganize(showOrder);
 else if(act==='order-move'){const li=b.closest('li'), up=b.dataset.step==='-1', near=up?li.previousElementSibling:li.nextElementSibling;if(near){unsaved=true;li.parentElement.insertBefore(near,up?li.nextElementSibling:li);markEnds();(b.disabled?li.querySelector('[data-step]:not(:disabled)'):b)?.focus();li.scrollIntoView({block:'nearest'})}}
 else if(act==='order-open'){const open=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',String(open));b.closest('li').querySelector('.order-people').hidden=!open}
 else if(act==='order-save'){
  b.disabled=true;const units=[...document.querySelectorAll('.order-list>li')].map(li=>li.dataset.id), mine=myList()?.id, changed=[...document.querySelectorAll('.order-people')].filter(ol=>peopleIn(ol).join()!==ol.dataset.was).map(peopleIn);
  // Nobody has a place of their own until the order inside a group is changed once.
  const kept=savedOrder.filter(id=>!groups.some(g=>g.id===id)), all=changed.length?cards.filter(c=>c.id!==user.id).flatMap(c=>[c.id,...(c.written||[]).map(w=>w.id)]):[];
  const order=orderToSave(units,[...(changed.length?all:kept),...kept],changed,mine);
  const {error}=await client.from('prayer_group_order').upsert({user_id:user.id,group_ids:order});if(error){b.disabled=false;throw error}
  savedOrder=order;groups=sortGroups(groups,savedOrder,mine);await loadCards(selected,cards[cardIndex]?.key);closeEditor('순서를 바꿨어요. 위에 있는 것부터 기도해요.')}
 else if(act==='list-back')await openPrayer(ALL,listKey);
 else if(act==='show-groups'){listKey=cards[cardIndex]?.key;selected=null;showGroups=true;menuOpen=false;render()}
 else if(act==='import')openImport();
 else if(act==='organize')await openOrganize();
 else if(act==='twin')askTwin(b.dataset.a,b.dataset.b);
 else if(act==='twin-no'){notSame.push(pairKey(b.dataset.a,b.dataset.b));try{localStorage.setItem('pfy-not-same',JSON.stringify(notSame))}catch{}close();showOrganize('다른 사람으로 표시했어요.')}
 else if(act==='twin-yes'){document.querySelectorAll('.organize-list input').forEach(x=>{x.checked=[b.dataset.a,b.dataset.b].includes(x.value)});countPicked();askOrganize('merge')}
 else if(/^organize-(group|merge|split|mine)$/.test(act))askOrganize(act.slice(9));
 else if(act==='text-size'){if(menuOpen){menuOpen=false;render()}pickTextSize()}
 else if(act==='text-size-set'){setTextSize(b.dataset.size);growAll();pickTextSize()}
 else if(act==='edit-manual'){const card=cards[cardIndex];if(card&&canEditCard(card))editManual(card)}
 else if(act==='row-move'){
  // The page moves along, so the same button stays under the finger.
  const el=b.closest('.batch-row'), up=b.dataset.step==='-1', near=up?el.previousElementSibling:el.nextElementSibling;
  if(near){unsaved=true;const was=b.getBoundingClientRect().top;up?near.before(el):near.after(el);scrollBy(0,b.getBoundingClientRect().top-was);b.focus({preventScroll:true})}
 }
 else if(act==='remove-row'){unsaved=true;const old=b.closest('.batch-row'),f=b.closest('form');if(old.dataset.id)f.dataset.removed=JSON.stringify([...JSON.parse(f.dataset.removed||'[]'),old.dataset.id]);if($('#rows').children.length===1)addRowAfter(old);old.remove()}
 else if(act==='remove-person')modal(`${head('카드 삭제')}<p><strong>${esc($('#manualPrayerForm').dataset.name)}</strong> 카드와 그 안의 기도제목을 모두 삭제할까요? 되돌릴 수 없어요.</p><div class="form-actions"><button class="btn secondary" data-do="close">취소</button><button class="btn" data-do="remove-person-yes">삭제</button></div>`);
 else if(act==='remove-person-yes'){b.disabled=true;const {data,error}=await client.from('manual_members').delete().eq('id',$('#manualPrayerForm').dataset.member).select('id');if(error||!data?.length)throw error||new Error('not deleted');close();await loadProgress();const at=cardIndex;await loadCards();cardIndex=Math.min(at,Math.max(0,cards.length-1));closeEditor('카드를 삭제했어요.')}
 else if(act==='music-pick')pickMusic();
 else if(act==='music-default'){setLink('');close();render();await startMusic()}
 else if(act==='music'){if(music.playing)stopMusic();else await startMusic();render()}
 else if(act==='back'){const home=selected===ALL;selected=null;showGroups=true;if(home||groupOpenedFromMy){page=home?'home':'my';groupOpenedFromMy=false;stopMusic(true)}render()}
 else if(act==='menu'){menuOpen=!menuOpen;render()}
 else if(act==='invite'){
  const picker=$('#invite-group');
  const groupId=b.dataset.id ?? picker?.value ?? selected;
  const group=groups.find(group=>group.id===groupId&&canInvite(group));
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
  modal(`${head('그룹 초대')}<p><strong>${esc(group.name)}</strong> · 7일 동안 유효</p><p class="hint">들어온 사람은 이 그룹에 공개된 기도제목을 볼 수 있어요.</p><label class="field" for="invite-link">초대 링크</label><input id="invite-link" class="input invite-field" readonly value="${esc(url.href)}"><div class="form-actions"><button class="btn ${canShare?'secondary':''}" type="button" data-do="copy">링크 복사</button>${canShare?'<button class="btn" type="button" data-do="share-invite">링크 보내기</button>':''}</div><div class="code-line"><label for="invite-code">링크가 안 열리면 초대 코드</label><div><input id="invite-code" class="invite-code" readonly value="${esc(invitation.code)}"><button class="link" type="button" data-do="copy-code">코드 복사</button></div><p class="hint">받은 사람이 앱에서 MY › 초대 링크·코드 등록에 넣어요.</p></div><p class="hint" id="invite-status" role="status"></p>`);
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
 else if(act==='mine-yes'||act==='mine-no'||act==='mine-off')markMine(Number(b.dataset.index),act==='mine-yes');
 else if(act==='mine-rename'){const own=groupCards(importItems).find(c=>c.rows.some(x=>x.i===Number(b.dataset.index)));importItems.forEach(x=>x.rename=false);own.rows.filter(x=>x.item.kind==='name').forEach(x=>x.item.rename=true);close();showImport();remember()}
 else if(act==='link-pick'){const member=b.dataset.member;if(selected!==ALL)await openPrayer(ALL,'u:'+member);pickLink(member)}
 else if(act==='link-ask')askLink(b.dataset.a,b.dataset.b);
 else if(act==='link-yes'){b.disabled=true;await saveLink(b.dataset.a,b.dataset.b);await offerCard(b.dataset.a,b.dataset.b);await afterLink(b.dataset.b,'한 장으로 연결했어요.')}
 else if(act==='link-no'){notSame.push(pairKey(b.dataset.a,b.dataset.b));try{localStorage.setItem('pfy-not-same',JSON.stringify(notSame))}catch{}await afterLink(b.dataset.b,'다른 사람으로 표시했어요.')}
 else if(act==='link-off'){b.disabled=true;await unlinkCard(b.dataset.id);await afterLink(b.dataset.member,'연결을 풀었어요.')}
 else if(act==='written-edit'){const card=allCards.find(c=>c.manual&&c.id===b.dataset.id);if(card&&canEditCard(card)){close();editManual(card)}}
 else if(act==='claim-ask')askClaim(b.dataset.id);
 else if(act==='claim-no'){notSame.push(pairKey(b.dataset.id,user.id));try{localStorage.setItem('pfy-not-same',JSON.stringify(notSame))}catch{}close();render()}
 else if(act==='people-link')askWho(b.dataset.id,b.dataset.group,b.dataset.name);
 else if(act==='people-link-yes'){b.disabled=true;await peopleLink(document.querySelector('[name=who]:checked').value,b.dataset.id,b.dataset.group)}
 else if(act==='people-unlink'){b.disabled=true;await peopleLink(b.dataset.card,null,b.dataset.group)}
 else if(act==='put-out'){const g=groups.find(x=>x.id===b.dataset.group);if(g)askPutOut(g,b.dataset.id,b.dataset.name)}
 else if(act==='put-out-yes'){b.disabled=true;const {error}=await client.rpc('remove_group_member',{target:b.dataset.group,person:b.dataset.id});if(error)throw error;await load();await showPeople(groups.find(x=>x.id===b.dataset.group))}
 else if(act==='write-one'||act==='write-many')writeMode(act==='write-many');
 else if(act==='add-me')addMe(selected);
 else if(act==='people-me'){if(prayers.length){close();editPrayers(true);scrollTo(0,0)}else addMe(b.dataset.id)}
 else if(act==='claim-yes'){b.disabled=true;if(b.dataset.group&&selected!==b.dataset.group)await openPrayer(b.dataset.group);const {data,error}=await client.rpc('claim_card',{manual:b.dataset.id});if(error)throw error;if(data==='ok'&&$('#prayer-form')){await refreshClaims();await bringIntoForm(b.dataset.id)}else if(data==='ok'){await afterClaim('u:'+user.id);const extra=writtenForMe(b.dataset.id);if(extra.length){await bring(extra,b.dataset.id);editPrayers(true);scrollTo(0,0)}}else if(b.dataset.offer){offers.delete(b.dataset.id);close()}else{b.disabled=false;$('#form-error').textContent=data==='taken'?'다른 분이 이미 본인으로 연결한 카드예요.':'이 그룹에서는 이미 다른 카드가 나로 연결돼 있어요.'}}
 else if(act==='guide-go')turnGuide(Number(b.dataset.step));
 else if(act==='guide-skip'){markGuideSeen();askLogin()}
 else if(act==='my-links'){b.disabled=true;try{await showMyLinks()}finally{b.disabled=false}}
 else if(act==='my-link-pick'){b.disabled=true;await pickMyCard(b.dataset.id)}
 else if(act==='claim-off'){b.disabled=true;await askUnlink(b.dataset.id)}
 else if(act==='claim-off-yes'){b.disabled=true;await unlinkMe(b.dataset.id,b.dataset.ids.split(',').filter(Boolean))}
 else if(act==='claim-release'){b.disabled=true;const {error}=await client.rpc('release_card',{manual:b.dataset.id});if(error)throw error;claims.delete(b.dataset.id);b.closest('.claimed-by').textContent='연결을 풀었어요.'}
 else if(act==='rename-member')renameMember(cards[cardIndex]);
 else if(act==='organize-edit'){const card=allCards.find(c=>c.manual&&c.id===b.dataset.id);if(card&&canEditCard(card))editFromOrganize(()=>editManual(card))}
 else if(act==='organize-me')editFromOrganize(()=>editPrayers(true));
 else if(act==='manual-add'){const g=groups.find(x=>x.id===selected), list=g&&g.id===myList()?.id;organizeAt=scrollY;if(menuOpen){menuOpen=false;render()}modal(`${head('기도할 사람 추가')}<form id="manual-form"><label class="field" for="manual-name">이름 (비워도 돼요)</label><input class="input" id="manual-name" maxlength="80"><label class="field" for="manual-prayers">기도제목</label><textarea class="input" id="manual-prayers" required placeholder="한 줄에 하나씩 입력하거나 붙여넣기"></textarea>${!g||list?'':g.leader_id===user.id?`<div class="viewers"><fieldset><legend>누가 볼 수 있나요?</legend><label><input type="radio" name="see" value="1" checked><span>함께 보기</span></label><label><input type="radio" name="see" value=""><span>나만 보기</span></label></fieldset></div>`:`<p class="hint">${esc(g.name)}에서 나만 볼 수 있어요. 다른 그룹원에게는 보이지 않아요.</p>`}<div class="form-actions"><button class="btn">저장</button></div></form>`)}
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
 else if(act==='previous'&&cardIndex>0){cardIndex--;render();toTop()}
 else if(act==='next'){const card=cards[cardIndex], again=!card||card.id===user.id||cardDone(card);b.disabled=true;if(card&&(card.manual||card.id!==user.id)){for(const one of [card,...(card.written||[])])for(const target of cardGroups(one)){const {error}=await client.rpc('complete_prayer_card',{target,person:one.id,manual:one.manual});if(error)throw error}await loadProgress()}
  // My own prayer lights my tree too. Moving on does not wait for it or fail with it.
  else if(card)client.rpc('pray_for_myself').then(({error})=>error||refreshPrayerLight(true),()=>{});
  const step=nextCard(again);toTop();if(step>=0){cardIndex=step;render()}else if(selected===ALL){render();const left=todayCount();modal(`${head('기도를 마쳤어요')}<p>${left.total===left.done?`오늘 ${left.total}명을 위해 모두 기도했어요.`:`아직 기도하지 않은 사람이 ${left.total-left.done}명 있어요.`}</p><div class="form-actions"><button class="btn secondary" data-do="calendar">기도 달력</button><button class="btn" data-do="pray-home">홈으로</button></div>`)}else{render();const next=groups[groups.findIndex(g=>g.id===selected)+1];modal(`${head('이 그룹의 기도가 끝났어요')}<p>${next?'다음 그룹으로 넘어갈까요?':'그룹 목록으로 돌아갈까요?'}</p><div class="form-actions"><button class="btn secondary" data-do="close">여기서 마치기</button><button class="btn" data-do="${next?'next-group':'finish'}">${next?'다음 그룹':'그룹 목록'}</button></div>`)}}
 else if(act==='pray-home'){close();selected=null;page='home';stopMusic(true);render()}
 else if(act==='next-group'){const next=groups[groups.findIndex(g=>g.id===selected)+1];close();if(next)await openPrayer(next.id)}
 else if(act==='finish'){close();selected=null;showGroups=true;render()}
 }catch{b.disabled=false;err()}
});
document.addEventListener('change',e=>{if(e.target.closest('.organize-list')){document.querySelectorAll('.organize-list input').forEach(x=>{if(x.value===e.target.value)x.checked=e.target.checked});countPicked()}if(e.target.matches('.batch-scope'))e.target.closest('.batch-row').querySelector('.batch-groups').hidden=e.target.value!=='groups';if(e.target.id==='import-target')showImport();if(e.target.id==='invite-group')$('#modal [data-do=invite]').disabled=!e.target.value});
document.addEventListener('submit',async e=>{
 e.preventDefault();let f=e.target,button=f.querySelector('button:not([type=button])');if(button)button.disabled=true;notice('');
 try{
 if(f.id==='profile-form'){
  const name=$('#display-name').value.trim();if(!name)throw new Error('이름을 입력해 주세요.');
  const {error}=await client.from('profiles').upsert({id:user.id,display_name:name});if(error)throw error;
  profile={display_name:name};page='home';render();await afterLogin(true);
 }else if(f.id==='simple-form'&&f.dataset.kind==='name'){
  const name=$('#value').value.trim();if(!name)throw new Error('이름을 입력해 주세요.');const {error}=await client.from('profiles').upsert({id:user.id,display_name:name});if(error)throw error;profile={display_name:name};close();render();if(sessionStorage.getItem('pfy-invite'))simpleForm('join');
 }else if(f.id==='simple-form'&&f.dataset.kind==='group'){await createGroup(client,user.id,$('#value').value);await load();close();render()}
 else if(f.id==='simple-form'&&f.dataset.kind==='join'){let value=$('#value').value.trim();try{value=new URL(value).searchParams.get('invite')||value}catch{}await enterGroup(value)}
 else if(f.id==='group-name-form'){
  const id=f.dataset.id, name=$('#group-name').value.trim();
  if(name===MY_LIST||groups.some(g=>g.id!==id&&g.leader_id===user.id&&g.name===name))throw new Error('이미 있는 이름이에요. 그룹 이름을 확인해 주세요.');
  await renameGroup(client,id,name);const g=groups.find(x=>x.id===id);if(g)g.name=name;close();render();
 }
 else if(f.id==='nick-form'){await saveNickname(f.dataset.member,$('#nick-name').value.trim());close();render()}
 else if(f.id==='manual-form'){let lines=$('#manual-prayers').value.split(/\r?\n/).map(x=>x.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);if(!lines.length)throw new Error('기도제목을 입력해 주세요.');const g=groups.find(x=>x.id===selected), own=!g||g.leader_id!==user.id||document.querySelector('#manual-form [name=see]:checked')?.value==='', target=own?await ensureMyList():selected;const {data:added,error}=await client.rpc('add_manual_member',{target,member_name:$('#manual-name').value.trim()||NO_NAME,prayer_lines:lines});if(error)throw error;if(g&&target!==g.id){await keepPrivate(added,g.id);await load()}else await loadProgress();await loadCards(selected,'m:'+added);close();menuOpen=false;if($('#organize-form')){showOrganize('카드를 추가했어요.');scrollTo(0,organizeAt)}else render()}
 else if(f.id==='music-form'){const link=$('#music-link').value.trim();if(!parseLink(link))throw new Error('유튜브 링크를 확인해 주세요.');setLink(link);close();render();await startMusic()}
 else if(f.id==='import-form')await saveImport();
 else if(/^organize-(group|merge|split|mine)$/.test(f.id))await saveOrganize(f.id);
 else if(f.id==='manualPrayerForm')await saveManual(f);
 else if(f.id==='prayer-form'){
  const rows=[...f.querySelectorAll('.batch-row')].map(x=>({el:x,id:x.dataset.id||null,text:rowText(x),scope:x.querySelector('.batch-scope').value,urgent:x.querySelector('.batch-urgent').checked,groups:[...x.querySelectorAll('.batch-groups input:checked')].map(y=>y.value)}));
  const dropped=JSON.parse(f.dataset.removed||'[]');
  if(!dropped.length&&!rows.some(r=>r.text))throw new Error('기도제목을 입력해 주세요.');
  if(rows.some(r=>r.id&&!r.text)||rows.some(r=>r.text&&r.scope==='groups'&&!r.groups.length))throw new Error('기도제목과 공유할 그룹을 확인해 주세요.');
  for(const r of rows){if(!r.text)continue;const state=rowState(r);if(r.id&&r.el.dataset.saved===state)continue;r.el.dataset.id=await savePrayer(client,{...r,groups:r.scope==='groups'?r.groups:[]});r.el.dataset.saved=state}
  await savePrayerOrder(rows.filter(r=>r.text).map(r=>r.el.dataset.id));
  // A topic taken out leaves every card and stays in my history.
  if(dropped.length){await putAway(dropped);f.dataset.removed='[]'}
  const replace=f.dataset.mode==='replace';if(replace&&prayers.length)await putAway(prayers.map(p=>p.id));
  const had=cards.some(c=>c.id===user.id);await load();if(selected)await loadCards(selected,had?cards[cardIndex]?.key:'u:'+user.id);closeEditor(replace?'새 기도제목으로 업데이트했어요.':'내 기도제목을 저장했어요.');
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
document.addEventListener('change',e=>{const menu=e.target.closest?.('.import-kind select');if(!menu)return;const i=Number(menu.dataset.index),item=importItems[i];if(menu.value==='mine'){markMine(i,!item.mine);return}if(menu.value==='fresh')item.fresh=!item.fresh;else if(menu.value==='solo')item.solo=!item.solo;else if(menu.value==='skip')dropLine(i);else item.kind=menu.value;showImport();remember();$(`.import-kind select[data-index="${i}"]`)?.focus({preventScroll:true})});
document.addEventListener('input',e=>{if(e.target.id==='import-text'){importItems=parseList(e.target.value);showImport();remember('text')}});
let start=null;// Anywhere on the prayer screen, the empty space too; not on the buttons, the player or a window.
document.addEventListener('touchstart',e=>{start=null;if($('#personCard')&&e.touches.length===1&&!$('#modal').innerHTML&&!e.target.closest('button,a,input,select,textarea,iframe,.pray-dock,.group-menu'))start=[e.changedTouches[0].clientX,e.changedTouches[0].clientY]},{passive:true});document.addEventListener('touchend',e=>{if(!start)return;let dx=e.changedTouches[0].clientX-start[0],dy=e.changedTouches[0].clientY-start[1];start=null;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.3)document.querySelector(dx<0?'[data-do=next]':'[data-do=previous]')?.click()},{passive:true});

// The box of a topic grows with what is written, so all of it stays in sight.
const GROWS='.batch-text,#manual-prayers,#paste-text,#import-text';
function grow(el){if(!el.offsetParent)return;const at=scrollY;el.style.height='auto';el.style.height=el.scrollHeight+el.offsetHeight-el.clientHeight+1+'px';if(scrollY!==at)scrollTo(0,at)}
const growAll=()=>document.querySelectorAll(GROWS).forEach(grow);
document.addEventListener('input',e=>{
 if(!e.target.matches(GROWS))return;grow(e.target);
 // Writing at the end: keep the last line above the keyboard.
 const view=window.visualViewport, under=e.target.getBoundingClientRect().bottom-(view?view.offsetTop+view.height:innerHeight);
 if(under>0&&e.target.selectionEnd===e.target.value.length&&!e.target.closest('#modal'))scrollBy(0,under+14);
});
new MutationObserver(growAll).observe($('#app'),{childList:true,subtree:true});
addEventListener('resize',growAll);document.fonts?.ready.then(growAll);
// Korean letters arrive in parts, after the text is already drawn, and can make it longer.
document.fonts?.addEventListener?.('loadingdone',growAll);
document.addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Enter'&&e.target.matches('.batch-text')&&!e.shiftKey){e.preventDefault();if(e.target.value.trim())addRowAfter(e.target.closest('.batch-row')).querySelector('.batch-text').focus()}});
// The numbers are drawn by the page, so a copy would lose them: two or more topics are copied as "1. …", under the name if it is selected too.
document.addEventListener('copy',e=>{
 const sel=getSelection();if(!sel.rangeCount||sel.isCollapsed||e.target.closest?.('textarea,input'))return;
 const all=sel.getRangeAt(0), part=el=>{if(!el||!all.intersectsNode(el))return '';const r=document.createRange();r.selectNodeContents(el);
  if(all.compareBoundaryPoints(Range.START_TO_START,r)>0)r.setStart(all.startContainer,all.startOffset);
  if(all.compareBoundaryPoints(Range.END_TO_END,r)<0)r.setEnd(all.endContainer,all.endOffset);return r.toString().trim()};
 const lines=[];let topics=0;
 for(const list of document.querySelectorAll('.prayer-lines')){let n=0;for(const li of list.children){
  const topic=!li.matches('.prayer-section');if(topic)n++;
  const text=part(topic?li.querySelector('.prayer-line>span'):li);if(!text)continue;
  if(topic)topics++;lines.push(topic?`${n}. ${text}`:text);
 }}
 if(topics<2)return;
 const name=part(document.querySelector('.card-top strong'));if(name)lines.unshift(name);
 e.clipboardData.setData('text/plain',lines.join('\n'));e.preventDefault();
});
// A whole list put into one box becomes one line for each topic. My own name on top is left out; any other name stays, so nothing is lost unseen.
function topicsIn(text,form){
 const own=form.id==='manualPrayerForm'?x=>exactly(x,$('#member-name').value):looksMine, out=[];let section='';
 const list=parseList(text);
 for(const [i,{kind:was,text:line}] of list.entries()){
  // '[가정]' above topics is a heading here, not a person.
  const kind=was==='name'&&!own(line)&&!isName(line)&&list[i+1]?.kind==='prayer'?'section':was;
  if(kind==='skip'||(kind==='name'&&own(line)))continue;
  if(kind==='section')section=line.replace(/[[\]]/g,'').slice(0,20);else{if(kind==='name')section='';out.push(section?`[${section}] ${line}`:line)}
 }
 return out;
}
const before=new WeakMap(); // What a box held before the last input.
// Puts topics below a row; with `fill` the first one goes into that row itself. Returns the last box.
function putTopics(at,topics,fill,scope=at.querySelector('.batch-scope').value){
 const start=at, box=at.querySelector('.batch-text'), pick=[...at.querySelectorAll('.batch-groups input:checked')].map(x=>x.value), rest=[...topics];
 // A topic with a heading needs a row of its own kind.
 const swap=fill&&!!splitSection(rest[0]).section;
 if(fill)box.value=swap?'':rest.shift();
 for(const content of rest){at.insertAdjacentHTML('afterend',row({content,scope,pick}));at=at.nextElementSibling}
 if(swap&&!start.dataset.id)start.remove();
 before.set(box,box.value);return at.querySelector('.batch-text');
}
function spread(box,text,replace=false){
 const topics=topicsIn(text,box.form);if(topics.length<2)return false;
 const last=putTopics(box.closest('.batch-row'),topics,replace||!box.value.trim());
 last.focus();last.setSelectionRange(last.value.length,last.value.length);
 last.dispatchEvent(new Event('input',{bubbles:true}));
 return true;
}
document.addEventListener('input',e=>{if(e.target.id==='paste-text')countPasted()});
document.addEventListener('paste',e=>{const box=e.target;if(box.matches('.batch-text')&&spread(box,e.clipboardData.getData('text'),box.selectionStart===0&&box.selectionEnd===box.value.length))e.preventDefault()});
// Some phone keyboards put in the clipboard as typing, without a paste.
document.addEventListener('focusin',e=>{if(e.target.matches('.batch-text'))before.set(e.target,e.target.value)});
document.addEventListener('input',e=>{
 const box=e.target;if(!box.matches('.batch-text'))return;
 const was=before.get(box)??'', now=box.value;before.set(box,now);
 if(!/^insert(?!LineBreak)/.test(e.inputType||'')||now.length<=was.length)return;
 let a=0;while(a<was.length&&was[a]===now[a])a++;let z=0;while(z<was.length-a&&was.at(-1-z)===now.at(-1-z))z++;
 const added=now.slice(a,now.length-z);if(!/\S\s*\n\s*\S/.test(added))return;
 box.value=was;if(!spread(box,added))box.value=now;before.set(box,box.value);
});
let guideFrom=null;
document.addEventListener('touchstart',e=>{guideFrom=e.target.closest('#guide')?[e.changedTouches[0].clientX,e.changedTouches[0].clientY]:null},{passive:true});
document.addEventListener('touchend',e=>{if(!guideFrom||!$('#guide'))return;const dx=e.changedTouches[0].clientX-guideFrom[0], dy=e.changedTouches[0].clientY-guideFrom[1];guideFrom=null;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.3)turnGuide(dx<0?1:-1)},{passive:true});
// Choosing a name only marks it; the button below goes on.
document.addEventListener('change',e=>{if(e.target.name!=='which')return;const next=$('#which-next');next.disabled=false;next.dataset.do=e.target.value?'claim-yes':'close';next.dataset.id=e.target.value;$('#form-error').textContent=''});
document.addEventListener('change',e=>{if(e.target.matches('.people .see'))changeSee(e.target)});
document.addEventListener('change',e=>{if(e.target.id==='leave-ok')$('#leave-yes').disabled=!e.target.checked});
