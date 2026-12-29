// Turns a pasted prayer list into name / prayer lines. The preview lets the user correct any guess.
const TITLE='(?:목사|전도사|강도사|사모|장로|권사|집사|안수집사|성도|선교사|간사|리더|셀장|순장|목자|교사|선생|형제|자매|청년|학생|어머니|아버지|언니|오빠|누나|형|님|씨)';
const NAME=new RegExp(`^[가-힣]{2,4}(?:\\s*${TITLE}님?)?(?:\\s*[(（][^)）]{1,12}[)）])?$`);
const TOPIC=/^(가족|가정|건강|직장|학업|진로|결혼|취업|자녀|부모님?|감사|회개|간구|교회|나라|민족|사업|재정|관계|신앙|기도|기도제목|개인|공동체|응답|시험|이사|출산|임신|치료|회복|수술|평안|지혜|믿음|전도|선교|예배|말씀|비전|배우자|공통|기타|긴급|승진|합격|유학|군대|연애|여행|안전)$/;
const ITEM=/^(?:\d{1,2}\s*[.)]|[-–—•·∙*▪‣◦●○]|[①-⑳]|[가나다라마바사아자차카타파하][.)])\s*/;
const MARK=/^[■□◆◇▶▷★☆♥♡#✔✅🙏📌]+\uFE0F?\s*/u;
const ENDING=/(도록|소서|세요|기를|기도|되길|하길|[.!?…])$/;
const isName=s=>NAME.test(s)&&!TOPIC.test(s)&&!/(도록|소서|세요|기를|되길|하길)$/.test(s);
const number=s=>Number(s?.match(/^(\d{1,2})\s*[.)]/)?.[1]||0);

export function parseList(text) {
 const lines=[];let blank=true;
 for(const raw of String(text).replace(/\r\n?/g,'\n').split('\n')){
  const line=raw.replace(/[\u200b\ufeff]/g,'').trim();
  if(!line||/^[-=_~*─━]{3,}$/.test(line)){blank=true;continue}
  lines.push({line,blank});blank=false;
 }
 const out=[], name=s=>out.push({kind:'name',text:s.trim()}), prayer=s=>{
  s=s.trim();if(!s)return;
  const parts=/^1\s*[.)]\s*\S/.test(s)&&/\s2\s*[.)]\s*\S/.test(s)?s.split(/\s+(?=\d{1,2}\s*[.)]\s*\D)/):[s];
  for(const part of parts)out.push({kind:'prayer',text:part.replace(ITEM,'').trim()||part});
 };
 lines.forEach(({line,blank},i)=>{
  const next=lines[i+1], nextItem=!!next&&!next.blank&&ITEM.test(next.line);
  let m=line.match(/^\[([^\]]{1,20})\]\s*\[(?:오전|오후)?\s*\d{1,2}:\d{2}\]\s*(.*)$/); // KakaoTalk export
  if(m){name(m[1]);prayer(m[2]);return}
  m=line.match(/^[[<【《〈(]\s*([^\]>】》〉)]{1,20}?)\s*[\]>】》〉)]\s*[:：-]?\s*(.*)$/);
  if(m&&(isName(m[1])||!m[2])){name(m[1]);prayer(m[2]);return}
  if(!out.some(x=>x.kind==='name')&&line.length<=30&&/(기도\s*(제목|리스트|목록|노트)|중보\s*기도)/.test(line)&&!/[:：]\s*\S/.test(line)&&!ITEM.test(line)){out.push({kind:'skip',text:line});return}
  const marked=MARK.test(line), item=!marked&&ITEM.test(line), body=line.replace(MARK,'').replace(item?ITEM:/^$/,'').trim();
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

export function groupPeople(items) {
 const people=[];let current=null;
 const loose=[];
 for(const item of items){
  if(item.kind==='name'){
   current=people.find(p=>p.name===item.text);
   if(!current)people.push(current={name:item.text,prayers:[]});
  }else if(item.kind==='prayer')(current?current.prayers:loose).push(item.text);
 }
 return {people,loose};
}
