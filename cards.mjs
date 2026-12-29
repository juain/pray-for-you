// Rows may come from several groups; the same registered person becomes one card.
export function makeCards(rows, myId, myPrayers, monthKey) {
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
 // Mine first, newest month next; people I entered keep the order in which I entered them.
 const cards=[...map.values()].sort((a,b)=>Number(b.id===myId)-Number(a.id===myId)||b.month.localeCompare(a.month)||Number(a.manual)-Number(b.manual)||(a.manual?a.since-b.since:0));
 for(const card of cards)card.prayers.sort((a,b)=>Number(b.urgent)-Number(a.urgent));
 return cards;
}
