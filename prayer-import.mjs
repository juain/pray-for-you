// Turns a pasted prayer list into name / prayer lines. The preview lets the user correct any guess.
const TITLE='(?:목사|전도사|강도사|사모|장로|권사|집사|안수집사|성도|선교사|간사|리더|셀장|순장|목자|교사|선생|형제|자매|청년|학생|어머니|아버지|언니|오빠|누나|형|님|씨)';
const NAME=new RegExp(`^[가-힣]{2,4}(?:\\s*${TITLE}님?)?(?:\\s*[(（][^)）]{1,12}[)）])?$`);
const TOPIC=/^(가족|가정|건강|직장|학업|진로|결혼|취업|자녀|부모님?|감사|회개|간구|교회|나라|민족|사업|재정|관계|신앙|기도|기도제목|개인|공동체|응답|시험|이사|출산|임신|치료|회복|수술|평안|지혜|믿음|전도|선교|예배|말씀|비전|배우자|공통|기타|긴급|승진|합격|유학|군대|연애|여행|안전)$/;
const SECTION=/^(개인|가족|가정|교회|나라|민족|나라와 민족|직장|일터|학교|학업|건강|신앙|영적|관계|자녀|부모님?|부부|사업|재정|진로|선교|전도|공동체|구역|셀|감사|회개|사역|이웃|친구|긴급|공통|기타)\s*(?:을 위한|를 위한|을 위해|를 위해)?\s*(?:기도\s*제목|기도|제목)?$/;
const ITEM=/^(?:\d{1,2}\s*[.)]|[-–—•·∙*▪‣◦●○]|[①-⑳]|[가나다라마바사아자차카타파하][.)])\s*/;
const MARK=/^[■□◆◇▶▷★☆♥♡#✔✅🙏📌]+\uFE0F?\s*/u;
const ENDING=/(도록|소서|세요|기를|기도|되길|하길|[.!?…])$/;
export const isName=s=>NAME.test(s)&&!TOPIC.test(s)&&!/(도록|소서|세요|기를|되길|하길)$/.test(s);
// '사랑부' above or beside people is a group of people, not a person: its lines share a new card without a name.
const GROUP='[가-힣]{2,6}(?:부|부서|팀|셀|구역|목장|교구|위원회|선교회|전도회)';
const GROUP_LINE=new RegExp(`^${GROUP}$`), GROUP_HEAD=new RegExp(`^${GROUP}\\s*(?:[:：\\/|]|\\s[-–—]\\s)\\s*(.+)$`);
const PERSON=new RegExp(`^(?![내제네그저두세새각]\\s)[가-힣]\\s*${TITLE}님?$`);
const isPerson=s=>isName(s)||PERSON.test(s);
const allPeople=s=>[/[,、·]\s*/,/\s+/].some(by=>{const list=s.split(by).filter(Boolean);return list.length>0&&list.every(isPerson)});
const number=s=>Number(s?.match(/^(\d{1,2})\s*[.)]/)?.[1]||0);

// Card title for prayers that belong to no one in particular; the name box shows it as empty.
export const NO_NAME='기도제목';

export function parseList(text) {
 const lines=[];let blank=true;
 for(const raw of String(text).replace(/\r\n?/g,'\n').split('\n')){
  const line=raw.replace(/[\u200b\ufeff]/g,'').trim();
  if(!line||/^[-=_~*─━]{3,}$/.test(line)){blank=true;continue}
  lines.push({line,blank});blank=false;
 }
 // Nothing but names, numbered or not: people to pray for who have no topic yet.
 const bare=lines.map(x=>x.line.replace(MARK,'').replace(ITEM,'').trim());
 if(bare.length>1&&bare.every(isName))return bare.map(text=>({kind:'name',text}));
 const out=[], section=s=>out.push({kind:'section',text:s.trim()}), inPerson=()=>{const last=out.findLast(x=>x.kind==='name');return !!last&&isName(last.text)}, name=s=>out.push({kind:'name',text:s.trim()}), prayer=s=>{
  s=s.trim();if(!s)return;
  const parts=/^1\s*[.)]\s*\S/.test(s)&&/\s2\s*[.)]\s*\S/.test(s)?s.split(/\s+(?=\d{1,2}\s*[.)]\s*\D)/):[s];
  for(const part of parts)out.push({kind:'prayer',text:part.replace(ITEM,'').trim()||part});
 };
 let people=false;
 lines.forEach(({line,blank},i)=>{
  const next=lines[i+1], nextItem=!!next&&!next.blank&&ITEM.test(next.line);
  let m=line.match(/^\[([^\]]{1,20})\]\s*\[(?:오전|오후)?\s*\d{1,2}:\d{2}\]\s*(.*)$/); // KakaoTalk export
  if(m){name(m[1]);prayer(m[2]);return}
  m=line.match(/^[[<【《〈(]\s*([^\]>】》〉)]{1,20}?)\s*[\]>】》〉)]\s*[:：-]?\s*(.*)$/);
  if(m&&SECTION.test(m[1])&&inPerson()){section(m[1]);prayer(m[2]);return}
  if(m&&(isName(m[1])||!m[2])){name(m[1]);prayer(m[2]);return}
  if(!out.some(x=>x.kind==='name')&&line.length<=30&&/(기도\s*(제목|리스트|목록|노트)|중보\s*기도)/.test(line)&&!/[:：]\s*\S/.test(line)&&!ITEM.test(line)){out.push({kind:'skip',text:line});return}
  const marked=MARK.test(line), item=!marked&&ITEM.test(line), body=line.replace(MARK,'').replace(item?ITEM:/^$/,'').trim();
  {
   // A topic heading inside one person's list, such as 가족 or 교회 기도.
   const title=body.replace(/\s*[:：]$/,''), under=!!next&&!next.blank&&ITEM.test(next.line);
   if(SECTION.test(title)&&inPerson()&&(marked||title!==body||(under&&(!item||(number(line)>0&&!number(next.line))))) ){section(title);return}
  }
  {
   const follows=x=>!!x&&!x.blank&&isPerson(x.line.replace(MARK,'').replace(ITEM,'').trim()), title=body.replace(/\s*[:：]$/,''), beside=body.match(GROUP_HEAD)?.[1];
   if(beside?allPeople(beside):GROUP_LINE.test(title)&&follows(next)){out.push({kind:'prayer',text:body,fresh:true});people=true;return}
   // A person in that group with topics of their own still gets a card.
   if(people&&!blank&&isPerson(body)&&!(nextItem&&!follows(next))){prayer(body);return}
   people=false;
  }
  m=body.match(/^(.{1,24}?)\s*(?:[:：\/|\t]|\s[-–—]\s)\s*(.*)$/);
  if(m&&isName(m[1].trim())){name(m[1]);prayer(m[2]);return}
  m=body.match(/^(\S{2,8}(?:\s\S{1,5})?)\s+(1\s*[.)]\s*.+)$/);
  if(m&&isName(m[1])){name(m[1]);prayer(m[2]);return}
  const wraps=!item&&!marked&&!blank&&next&&number(lines[i-1]?.line)>0&&number(next.line)===number(lines[i-1].line)+1;
  if(isName(body)&&!wraps){
   const inList=item&&number(line)>0&&next&&number(next.line)===number(line)+1&&!isName(next.line.replace(ITEM,''));
   if(!item||(next&&!inList&&(nextItem||!isName(next.line.replace(ITEM,'')))&&number(line)>0)){name(body);return}
  }
  if((marked||(!item&&nextItem&&!(number(next.line)>1)))&&body.length<=15&&!ENDING.test(body)){name(body.replace(/[:：]$/,''));return}
  const last=out.at(-1);
  // An unnumbered line right below a numbered prayer is that prayer wrapping onto the next line.
  if(!item&&!marked&&!blank&&last?.kind==='prayer'&&ITEM.test(lines[i-1].line)){last.text+=' '+body;return}
  prayer(marked?body:line);
 });
 return out;
}

// Splits the lines into the cards that will be made. A line marked `fresh` starts a new card without a name.
// Neighbouring names without a topic share one card, as a single prayer, and stay where they were in the list;
// a name marked `solo` gets a card of its own.
export function groupCards(items) {
 const cards=[];let card=null,section='';
 const open=name=>{cards.push(card={name,prayers:[],rows:[]});section=''};
 items.forEach((item,i)=>{
  if(item.kind==='skip'||!item.text.trim())return;
  if(item.kind==='name'){
   const next=items.slice(i+1).find(x=>x.kind!=='skip'), known=cards.find(c=>c.name===item.text);
   if((!next||next.kind==='name'||next.fresh)&&!known){if(item.solo){open(item.text);card.solo=true;card.rows.push({item,i});card.prayers=[item.text+(/님$/.test(item.text)?'을':' 님을')+' 위한 기도'];return}if(!card?.bare||item.fresh){open('');card.bare=true}card.rows.push({item,i});card.prayers=[card.rows.map(x=>x.item.text).join(', ')];return}
   if(known){card=known;section=''}else open(item.text);
  }else{
   if(!card||card.bare||card.solo||item.fresh)open('');
   if(item.kind==='section')section=item.text.replace(/[[\]]/g,'').trim().slice(0,20);
   else card.prayers.push(section?`[${section}] ${item.text}`:item.text);
  }
  card.rows.push({item,i});
 });
 return cards;
}
// The name line of a card with topics of its own; such a card can be marked as the user's own.
export const nameLine=card=>card.name&&!card.solo?card.rows.find(x=>x.item.kind==='name'):undefined;
export const isMine=card=>!!nameLine(card)&&card.rows.some(x=>x.item.kind==='name'&&x.item.mine);
// '[가족] 건강하도록' is shown under a '가족' heading.
export function splitSection(content) {
 const m=String(content).match(/^\[([^\]\n]{1,20})\]\s*([\s\S]+)$/);
 return m?{section:m[1],text:m[2]}:{section:'',text:content};
}
