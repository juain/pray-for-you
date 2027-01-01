// Moves, merges and hands over cards the user entered. Copies are written before anything is removed.
const need=({data,error})=>{if(error||!data?.length)throw error||new Error('not saved');return data};
const same=(a,b)=>a.trim()===b.trim();
const removeCard=async(client,id)=>need(await client.from('manual_members').delete().eq('id',id).select('id'));

const link=async(client,id,groups)=>{if(groups.length)need(await client.from('manual_member_groups').insert(groups.map(group_id=>({member_id:id,group_id}))).select('member_id'))};

export async function moveCard(client,card,target,links=[]){
 if(card.home===target)return;
 const id=need(await client.from('manual_members').insert({group_id:target,name:card.name}).select('id'))[0].id;
 try{
  const rows=need(await client.from('manual_prayers').insert(card.prayers.map(p=>({group_id:target,member_id:id,content:p.content,urgent:!!p.urgent,updated_at:p.updated_at}))).select('id,content'));
  await link(client,id,links);
  await removeCard(client,card.id);
  // Which copy took the place of which topic, for an edit that is still to be saved.
  const left=[...rows];card.copied=new Map(card.prayers.map(p=>{const at=left.findIndex(x=>x.content===p.content);return [p.prayer_id,at<0?null:left.splice(at,1)[0].id]}));
 }catch(error){await client.from('manual_members').delete().eq('id',id).select('id');throw error}
 return id;
}
// Puts one card in more groups or takes it out of some. Leaving its home group moves it to my own list.
export async function placeCard(client,card,add,drop,mine){
 const more=add.filter(id=>!card.groupIds.includes(id)), out=drop.filter(id=>card.groupIds.includes(id));
 if(out.includes(card.home))return moveCard(client,card,mine,[...card.groupIds.filter(id=>id!==mine&&!out.includes(id)),...more]);
 await link(client,card.id,more);
 for(const id of out)need(await client.from('manual_member_groups').delete().eq('member_id',card.id).eq('group_id',id).select('member_id'));
}
// Topics the kept card does not have yet, each once.
export function missing(have,cards){
 const out=[];
 for(const p of cards.flatMap(c=>c.prayers))if(![...have,...out].some(x=>same(x.content,p.content)))out.push(p);
 return out;
}
// Groups that will see the merged card, when that is more than saw each card before.
export function widerAudience(cards,mine){
 const seen=c=>c.groupIds.filter(id=>id!==mine), all=[...new Set(cards.flatMap(seen))];
 return cards.some(c=>seen(c).length<all.length)?all:[];
}
// `shown` holds the groups the user was told about; topics never reach a group that was not named.
export async function mergeCards(client,keep,others,mine,shown=[]){
 if(widerAudience([keep,...others],mine).some(id=>!shown.includes(id)))throw new Error('audience not confirmed');
 const add=missing(keep.prayers,others);
 if(add.length)need(await client.from('manual_prayers').insert(add.map(p=>({group_id:keep.home,member_id:keep.id,content:p.content,urgent:!!p.urgent,updated_at:p.updated_at}))).select('id'));
 await link(client,keep.id,[...new Set(others.flatMap(c=>c.groupIds))].filter(id=>id!==mine&&!keep.groupIds.includes(id)));
 for(const card of others)await removeCard(client,card.id);
}
export async function takeCards(client,cards,own,save){
 for(const p of missing(own,cards))await save(client,{text:p.content,scope:'private',urgent:!!p.urgent});
 for(const card of cards)await removeCard(client,card.id);
}
// The card that pasted topics may join: only one whose readers are exactly the chosen group's.
export function sameAudience(rows,target,homes,links){
 return rows.find(x=>homes.get(x.member_id)===target&&!links.has(x.member_id))?.member_id;
}
// What can be taken out of a card: whole topics, or single names of a topic that is only a list of names.
export function pieces(card,isName,noName){
 return card.prayers.flatMap(p=>{
  const names=card.name===noName?p.content.split(/[,\n]/).map(x=>x.trim()).filter(Boolean):[];
  return names.length>1&&names.every(isName)?names.map((text,n)=>({p,text,n})):[{p,text:p.content}];
 });
}
export async function splitCard(client,card,all,taken,{name,groups,mine}){
 const left=all.filter(x=>!taken.includes(x)), text=list=>list.map(x=>x.text).join(', '), of=(list,p)=>list.filter(x=>x.p===p);
 const from=card.prayers.filter(p=>of(taken,p).length);
 const id=need(await client.from('manual_members').insert({group_id:mine,name}).select('id'))[0].id;
 try{
  need(await client.from('manual_prayers').insert(from.map(p=>({group_id:mine,member_id:id,content:text(of(taken,p)),urgent:!!p.urgent,updated_at:p.updated_at}))).select('id'));
  await link(client,id,groups.filter(g=>g!==mine));
 }catch(error){await client.from('manual_members').delete().eq('id',id).select('id');throw error}
 for(const p of from){
  const rest=of(left,p), table=client.from('manual_prayers');
  need(await(rest.length?table.update({content:text(rest)}):table.delete()).eq('id',p.prayer_id).select('id'));
 }
}
const plain=name=>name.replace(/\s*[(（].*$/,'').trim().replace(/\s*(목사|전도사|강도사|사모|장로|권사|안수집사|집사|성도|선교사|간사|리더|셀장|순장|목자|형제|자매|청년|선생)?님?$/,'').trim();
// '길동' and '홍길동' may or may not be one person; this only suggests a pair for the user to judge.
export function alike(a,b){
 const [x,y]=[plain(a),plain(b)].sort((p,q)=>p.length-q.length);
 return x.length>=2&&(x===y||(/^[가-힣]{2}$/.test(x)&&/^[가-힣]{3}$/.test(y)&&y.endsWith(x)));
}
