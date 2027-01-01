// Rows may come from several groups; the same registered person becomes one card.
export function makeCards(rows, myId, myPrayers, monthKey, rank=()=>0) {
 const map=new Map();
 for(const row of rows){
  const key=(row.is_manual?'m:':'u:')+row.member_id;
  if(!map.has(key))map.set(key,{key,id:row.member_id,name:row.member_name,manual:row.is_manual,groupIds:[],prayers:[],month:'',since:Infinity});
  const card=map.get(key), own=row.member_id===myId ? myPrayers.find(p=>p.id===row.prayer_id) : null;
  if(row.group_id&&!card.groupIds.includes(row.group_id))card.groupIds.push(row.group_id);
  card.month=[card.month,monthKey(row.updated_at)].sort().at(-1);
  card.since=Math.min(card.since,Date.parse(row.updated_at));
  if(!card.prayers.some(p=>p.prayer_id===row.prayer_id))card.prayers.push({...row,...(own||{}),owner_id:row.member_id});
 }
 // Mine first, then in the order the user gave the groups, newest month next; people I entered keep the order in which I entered them.
 const cards=[...map.values()].sort((a,b)=>Number(b.id===myId)-Number(a.id===myId)||rank(a)-rank(b)||b.month.localeCompare(a.month)||Number(a.manual)-Number(b.manual)||(a.manual?a.since-b.since:0));
 // Mine keeps the order I gave it, as on the edit screen; for others the urgent ones come first.
 const place=new Map(myPrayers.map((p,i)=>[p.id,i]));
 for(const card of cards)card.prayers.sort(card.id===myId?(a,b)=>place.get(a.prayer_id)-place.get(b.prayer_id):(a,b)=>Number(b.urgent)-Number(a.urgent));
 return cards;
}
// A card I wrote and the same person's own card are shown as one. Nothing stored is mixed: my card only sits inside the friend's.
export function linkCards(cards, links, me) {
 // Without a topic of my own I have no card yet; one is needed to hold the card that is me.
 const mine=me&&!cards.some(c=>!c.manual&&c.id===me.id)&&cards.find(c=>c.manual&&links.get(c.id)===me.id);
 if(mine)cards=[{key:'u:'+me.id,id:me.id,name:me.name,manual:false,groupIds:[],prayers:[],month:mine.month,since:mine.since},...cards];
 const friends=new Map(cards.filter(c=>!c.manual).map(c=>[c.id,Object.assign(c,{written:[]})]));
 return cards.filter(c=>{const friend=c.manual&&friends.get(links.get(c.id));if(friend)friend.written.push(c);return !friend});
}
// The saved order holds groups and single cards that are in no group. A group not placed yet goes last, but before the private list when that closes the order.
export function fullOrder(groups, saved, listId) {
 const rest=groups.map(g=>g.id).filter(id=>id!==listId&&!saved.includes(id)), list=groups.some(g=>g.id===listId);
 if(!list)return [...saved,...rest];
 if(!saved.includes(listId))return [...saved,...rest,listId];
 return saved.at(-1)===listId?[...saved.slice(0,-1),...rest,listId]:[...saved,...rest];
}
export function sortGroups(groups, saved, listId) {
 return fullOrder(groups,saved,listId).map(id=>groups.find(g=>g.id===id)).filter(Boolean);
}
// A card in several groups belongs to the first of them. A card in no group has its own place, or the private list's until the user gives it one.
export function cardRank(order, listId) {
 return card=>{
  const ids=card.groupIds.filter(id=>id!==listId), at=ids.map(id=>order.indexOf(id)).filter(i=>i>=0);
  if(ids.length)return at.length?Math.min(...at):order.length;
  const own=order.indexOf(card.id);return own>=0?own:order.indexOf(listId);
 };
}
