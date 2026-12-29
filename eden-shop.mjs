import { basicItems, byId, categories, itemsFor } from './eden-catalog.mjs';

export const emptyEden = Object.freeze({balance:0, owned:{}, character:'adam', earnedToday:false});
const savedKey = userId => 'pfy-eden-outfit:' + userId;

export function loadEquipment(userId, eden) {
  const equipped = {animal:{}};
  try {
    const saved = eden.equipment ?? JSON.parse(localStorage.getItem(savedKey(userId))) ?? {};
    for (const [category] of categories) {
      if (category === 'animal') continue;
      if (itemsFor(category, eden.character).some(item => item.id === saved[category] && eden.owned[item.id])) {
        equipped[category] = saved[category];
      }
    }
    for (const item of itemsFor('animal', eden.character)) {
      const qty = Math.min(Number(saved.animal?.[item.id]) || 0, eden.owned[item.id] || 0);
      if (qty > 0) equipped.animal[item.id] = qty;
    }
  } catch { /* The basic outfit remains available. */ }
  return equipped;
}

export function roomAppearance(equipped, character) {
  const look = category => byId.get(equipped[category])?.look || basicItems[category].look;
  return {
    character,
    background:look('background'), top:look('top'), bottom:look('bottom'), shoes:look('shoes'),
    hat:look('hat'), hair:look('hair'), scenery:look('garden'),
    animals:Object.entries(equipped.animal).flatMap(([id,n])=>byId.has(id)?[[byId.get(id).look,n]]:[])
  };
}

export function mountShop(panel, {userId, eden, purchase, saveEquipment, preview, finish}) {
  const equipped = loadEquipment(userId, eden);
  let mode = 'equip', category = 'background', selected = null, busy = false, message = '', requestId = null;
  const current = category => category==='animal' ? equipped.animal : equipped[category];
  const owned = id => eden.owned[id] || 0;
  const locked = item => item.unlock && !owned(item.unlock);
  const status = id => category==='animal' ? (current(category)[id] || 0) : current(category)===id ? 1 : 0;

  function updatePreview() {
    const item=byId.get(selected);
    const scene={...equipped,animal:{...equipped.animal}};
    if (mode==='buy' && item && !locked(item)) {
      if(item.category==='animal') scene.animal[item.id]=(scene.animal[item.id]||0)+1;
      else scene[item.category]=item.id;
    }
    preview(roomAppearance(scene,eden.character));
  }

  function render() {
    const items = itemsFor(category, eden.character).filter(item => mode==='buy' || owned(item.id));
    const item = byId.get(selected);
    const basic = basicItems[category];
    const rows = items.map(it => {
      const equippedCount=status(it.id);
      const unavailable=mode==='buy'&&locked(it);
      const note=mode==='buy' ? (unavailable ? byId.get(it.unlock).name+' 구매 후' : owned(it.id) ? '보유 '+owned(it.id)+'개' : it.price+'씨앗')
        : category==='animal' ? '배치 '+equippedCount+' / '+owned(it.id) : equippedCount ? '장착 중' : '미장착';
      const state=unavailable?' data-locked':mode==='equip'&&equippedCount?' data-equipped':'';
      const pressed=mode==='equip'&&category!=='animal' ? !!equippedCount : selected===it.id;
      return '<button type="button" class="shop-item"'+state+' data-item="'+it.id+'" aria-pressed="'+pressed+'"><b>'+it.name+'</b><small>'+note+'</small></button>';
    }).join('');
    let action='';
    if(item && mode==='buy'){
      action=locked(item) ? '<p>'+byId.get(item.unlock).name+'을 먼저 구매해 주세요.</p>'
        : owned(item.id)&&item.category!=='animal' ? '<p>이미 보유한 아이템입니다.</p><button type="button" class="btn small" data-shop-action="equip-tab">장착 탭에서 보기</button>'
        : '<button type="button" class="btn" data-shop-action="buy" '+(busy||eden.balance<item.price?'disabled':'')+'>'+item.price+'씨앗으로 구매하기</button>'+(eden.balance<item.price?'<p>씨앗이 부족해요.</p>':'');
    }
    if(item && mode==='equip' && category==='animal'){
      const placed=status(item.id);
      action='<span>배치 '+placed+' / '+owned(item.id)+'</span> <button type="button" class="btn secondary small" data-shop-action="less" '+(placed?'':'disabled')+' aria-label="'+item.name+' 한 마리 빼기">−</button> <button type="button" class="btn secondary small" data-shop-action="more" '+(placed<owned(item.id)?'':'disabled')+' aria-label="'+item.name+' 한 마리 놓기">+</button>';
    }
    panel.innerHTML='<div class="shop-heading"><strong>'+eden.balance.toLocaleString('ko-KR')+'씨앗</strong><div role="group" aria-label="꾸미기 방식"><button type="button" data-mode="equip" aria-pressed="'+(mode==='equip')+'">장착</button><button type="button" data-mode="buy" aria-pressed="'+(mode==='buy')+'">구매</button></div></div>'+
      '<div class="shop-categories" role="group" aria-label="꾸미기 항목">'+categories.filter(([key])=>['background','garden','animal'].includes(key)).map(([key,label])=>'<button type="button" data-category="'+key+'" aria-pressed="'+(category===key)+'">'+label+'</button>').join('')+'</div>'+
      '<div class="shop-grid">'+(mode==='equip'&&basic?'<button type="button" class="shop-item" data-item="basic"'+(!current(category)?' data-equipped':'')+' aria-pressed="'+!current(category)+'"><b>'+basic.name+'</b><small>'+(!current(category)?'장착 중':'미장착')+'</small></button>':'')+rows+'</div>'+
      (!rows&&mode==='equip'&&category==='animal'?'<p class="hint">보유한 동물이 없어요.</p>':'')+
      '<div class="shop-action">'+action+'</div><p class="hint shop-status" role="status"></p>'+
      '<div class="room-editor-actions"><button class="btn secondary" type="button" data-do="room-cancel">취소</button><button class="btn" type="button" data-shop-action="save" '+(busy?'disabled':'')+'>장착 저장</button></div>';
    panel.querySelector('.shop-status').textContent=message;
    if (busy) for(const button of panel.querySelectorAll('button')) button.disabled=true;
  }

  function repaint(focusSelector) {
    updatePreview();
    render();
    if(focusSelector) panel.querySelector(focusSelector)?.focus({preventScroll:true});
  }

  panel.addEventListener('click', async event => {
    const button=event.target.closest('button');
    if(!button||busy)return;
    const {mode:nextMode,category:nextCategory,item:id,shopAction:act}=button.dataset;
    message='';
    if(nextMode){mode=nextMode;selected=null;requestId=null;repaint('[data-mode="'+mode+'"]');return;}
    if(nextCategory){category=nextCategory;selected=null;requestId=null;repaint('[data-category="'+category+'"]');return;}
    if(id){
      if(selected!==id)requestId=null;
      selected=id==='basic'?null:id;
      if(mode==='equip'&&category!=='animal'){
        if(selected)equipped[category]=selected;
        else delete equipped[category];
      }
      repaint('[data-item="'+id+'"]');return;
    }
    const item=byId.get(selected);
    if(act==='equip-tab'){mode='equip';repaint('[data-item="'+selected+'"]');return;}
    if((act==='less'||act==='more')&&item){
      const qty=Math.max(0,Math.min(owned(item.id),status(item.id)+(act==='more'?1:-1)));
      if(qty)equipped.animal[item.id]=qty;
      else delete equipped.animal[item.id];
      repaint('[data-shop-action="'+act+'"]');return;
    }
    if(act==='buy'&&item){
      busy=true;render();
      try {
        requestId ??= crypto.randomUUID();
        eden=await purchase(item.id,requestId);
        requestId=null;
        message=item.name+' 구매 완료';
      } catch {
        message='구매를 완료하지 못했어요. 다시 시도해 주세요.';
      } finally {
        busy=false;
        if(panel.isConnected) repaint('[data-shop-action="buy"]');
      }
    }
    if(act==='save'){
      busy=true;render();
      const config={animal:{...equipped.animal}};
      for(const key of ['background','garden']) if(equipped[key])config[key]=equipped[key];
      try {await saveEquipment(config);finish();}
      catch {message='장착 상태를 저장하지 못했어요. 다시 시도해 주세요.';}
      finally {busy=false;if(panel.isConnected)render();}
    }
  });

  repaint();
}
