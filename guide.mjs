// Three pages shown once before signing up. The little screens are drawn with the app's own look; every name is made up.
const line=(n,text,mark='')=>`<p><i>${n}.</i><span>${text}</span>${mark}</p>`;
const card=(name,lines,cls='')=>`<div class="g-card ${cls}"><b>${name}</b>${lines}</div>`;
export const PAGES=[
 {title:'중보기도 하기',text:'기도하고 <b>다음 기도</b>를 누르세요.',
  art:`<div class="g-screen"><div class="g-bar"><span>‹ 이전</span><b>사랑셀</b><span>☰</span></div><div class="g-count"><span>오늘의 기도</span><span>2 / 12명</span></div>${card('김하늘',line(1,'면접을 평안히 치르도록')+line(2,'부모님이 건강하시도록'))}<div class="g-dock"><span>이전</span><span class="g-next">다음 기도 →</span></div></div>`},
 {title:'기도제목 넣기',text:'<b>기존</b> 리스트를 <b>그대로</b> 붙여넣으면 카드가 돼요.',
  art:`<div class="g-paste"><div>김하늘<br>1. 면접 준비<br>2. 부모님 건강</div><div>박바다<br>1. 허리 회복<br>2. 새 직장</div></div><div class="g-arrow" aria-hidden="true">↓</div><div class="g-two">${card('김하늘',line(1,'면접 준비')+line(2,'부모님 건강'))}${card('박바다',line(1,'허리 회복')+line(2,'새 직장'))}</div>`},
 {title:'그룹과 함께 기도하기',text:'친구가 고치면 내 카드도 <b>최신</b>으로 바뀌어요.',
  art:`<div class="g-share"><div><small>친구가 고치면</small>${card('나의 기도제목',line(1,'수술이 잘 되었어요. 회복을 위해')) }</div><div class="g-link" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M10 14a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.2 1.2M14 10a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.2-1.2"/></svg></div><div><small>내 카드에도</small>${card('박바다 <em>최신</em>',line(1,'수술이 잘 되었어요. 회복을 위해'))}</div></div>`},
];
const KEY='pfy-guide';
export const guideSeen=()=>{try{return localStorage.getItem(KEY)==='1'}catch{return false}};
export const markGuideSeen=()=>{try{localStorage.setItem(KEY,'1')}catch{}};
export function guidePage(n){
 const p=PAGES[n], last=n===PAGES.length-1;
 return `<section class="guide" id="guide" data-page="${n}"><div class="guide-top"><span aria-label="${PAGES.length}장 중 ${n+1}번째">${PAGES.map((_,i)=>`<i class="${i===n?'on':''}"></i>`).join('')}</span><button type="button" class="link" data-do="guide-skip">건너뛰기</button></div><div class="guide-art art-${n+1}" aria-hidden="true">${p.art}</div><h2 tabindex="-1">${p.title}</h2><p>${p.text}</p><div class="guide-foot">${n?'<button type="button" class="btn secondary" data-do="guide-go" data-step="-1">이전</button>':''}<button type="button" class="btn" data-do="${last?'guide-skip':'guide-go'}" data-step="1">${last?'가입하고 시작하기':'다음'}</button></div></section>`;
}
