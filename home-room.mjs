import { emptyEden, loadEquipment, roomAppearance, mountShop } from './eden-shop.mjs';
const backgrounds = {
  origin: {label:'처음의 언덕', sky:'#dce4db', ground:'#c3bd9a', far:'#a9b5a1', near:'#b7b49a', light:'#d0c8a8', water:'#8db6b6'},
  spring:{sky:'#cfe9e3',ground:'#a8c67d',far:'#8bb49d',near:'#91b27a',light:'#c8db9d',water:'#81bfc3'},
  dawn:{sky:'#f4d6ba',ground:'#a9b27d',far:'#c5a9a0',near:'#8ea57b',light:'#d5cd9a',water:'#95b7c3'},
  summer:{sky:'#bbe3e9',ground:'#8fbb68',far:'#80b4a4',near:'#75a670',light:'#b7d781',water:'#78c2c4'},
  dusk:{sky:'#f3c4a5',ground:'#b6ab70',far:'#cf9c94',near:'#8e996a',light:'#d4bd83',water:'#a7b5bc'},
  autumn:{sky:'#f0dbbd',ground:'#c6aa72',far:'#bb8f7d',near:'#b29260',light:'#d7bb83',water:'#9dbec3'},
  rain:{sky:'#abbccc',ground:'#83a18b',far:'#78929c',near:'#749589',light:'#a1b599',water:'#87abbf'},
  winter:{sky:'#dce8f2',ground:'#d4e0e8',far:'#a9b9cc',near:'#bacbd8',light:'#edf4f6',water:'#9dbccb'},
  night:{sky:'#798bb9',ground:'#6c9690',far:'#667b9e',near:'#5f8485',light:'#8cafa3',water:'#7399b9'},
  snow:{sky:'#aebdcc',ground:'#dde5ed',far:'#a0b3c5',near:'#b2c2d4',light:'#f4f7f8',water:'#a9c9d9'},
  rainbow:{sky:'#c6e2e8',ground:'#abc77d',far:'#8eb5a4',near:'#88ab77',light:'#cee0a4',water:'#83bed1'}
};
const daysPerTree = 30;
const pixelResolution = 2;
let roomObserver;

function growthText(days) {
  const mature = Math.floor(days / daysPerTree);
  const growing = days % daysPerTree;
  if (!mature) return growing ? '기도한 날 ' + growing + '일' : '자라기 시작한 작은 싹';
  return '다 자란 나무 ' + mature + '그루 · ' + (growing ? '다음 나무 ' + growing + ' / 30일' : '새 싹이 돋았어요');
}

export function roomMarkup(editing = false, prayerDays = 0, shopReady = false) {
  return '<section class="room-card" aria-label="나의 에덴동산">' +
    '<div class="room-scene"><canvas id="prayer-room" width="720" height="656" role="img" aria-label="나의 에덴동산과 기도나무"></canvas>' +
    (editing ? '' : '<button class="prayer-bubble" type="button" data-nav="groups">중보기도하기</button>') + '</div>' +
    '<div class="room-caption"><span>기도나무</span><span class="room-growth">' + growthText(prayerDays) + '</span></div>' +
    (editing ? (shopReady ? '<div class="room-custom"></div>' :
      '<p class="room-custom" role="status">씨앗과 꾸미기 아이템을 불러오지 못했어요. <button class="link" data-do="retry">다시 시도</button></p>') : '') +
    '</section>';
}

export function mountRoom(container, userId, onSave, prayerDays = 0, eden, purchase, saveEquipment) {
  const canvas = container.querySelector('#prayer-room');
  const scene = canvas.parentElement;
  let appearance = roomAppearance(loadEquipment(userId, eden || emptyEden), eden?.character || 'adam');
  const repaint = () => {
    if (!scene.clientWidth || !scene.clientHeight) return;
    const height = Math.round(canvas.width * scene.clientHeight / scene.clientWidth);
    if (canvas.height !== height) canvas.height = height;
    paintRoom(canvas, appearance, prayerDays);
  };
  repaint();
  roomObserver?.disconnect();
  roomObserver = new ResizeObserver(repaint);
  roomObserver.observe(scene);
  const panel=container.querySelector('div.room-custom');
  if(panel && eden) mountShop(panel,{
    userId,eden,purchase,saveEquipment,finish:onSave,
    preview(next){appearance=next;repaint();}
  });
}

function paintRoom(canvas, {background, scenery:decoration, animals}, prayerDays) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(pixelResolution,0,0,pixelResolution,0,0);
  const palette = backgrounds[background];
  canvas.style.setProperty('--room-sky', palette.sky);
  canvas.style.setProperty('--room-ground', palette.ground);
  const rect = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x,y,w,h); };
  const shape = (points, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fill();
  };
  const pixel = (x, y, w, h, color, corner=3) => {
    rect(x+corner,y,w-2*corner,h,color);
    rect(x,y+corner,w,h-2*corner,color);
  };
  const cloud = (x,y) => {
    rect(x,y+5,29,5,'#fff8e7b5');
    rect(x+5,y+2,19,8,'#fff8e7b5');
    rect(x+9,y,9,2,'#fff8e7b5');
  };

  const height = Math.floor(canvas.height / pixelResolution);
  const horizon = Math.round(height * 0.26);
  const characterY = Math.round(height * 0.54);
  const foreground = Math.round(height * 0.71);
  const width = canvas.width / pixelResolution;
  canvas.parentElement.style.setProperty('--prayer-anchor', (100 * (characterY - 53) / height) + '%');

  rect(0,0,width,height,palette.sky);
  rect(0,horizon-11,width,48,'#ffffff22');
  if (background!=='rain' && background!=='snow') pixel(106,horizon-45,22,22,background==='night'?'#f4efce':'#fff0ad',5);
  if (background==='night') {
    for (const [x,y] of [[48,-48],[93,-59],[148,-31],[190,-48],[229,-55],[276,-39],[303,-57],[328,-27]]) {
      rect(x,horizon+y,7,1,'#fff3ccb5'); rect(x+3,horizon+y-3,1,7,'#fff3ccb5');
    }
  } else if (background==='origin') {
    cloud(285,horizon-36);
  } else {
    cloud(42,horizon-41); cloud(172,horizon-54); cloud(286,horizon-30);
  }

  if(background==='rainbow'){
    for(const [index,color] of ['#e7a1a1','#ebc589','#d0d49e','#a9c9b5','#a1b5dc'].entries()){
      ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=2;
      ctx.arc(247,horizon+13,52-index*3,Math.PI,2*Math.PI);ctx.stroke();
    }
  }

  // The clearing stretches all the way from the grove to the foreground.
  const hill = (points, color) => shape(
    [...points.map(([x,y])=>[x,horizon+y]),[width,height],[0,height]], color
  );
  hill([[0,-1],[32,-12],[62,-9],[106,7],[136,3],[180,-8],[212,-16],[253,-8],[281,4],[331,-12],[360,-7]],palette.far);
  hill([[0,22],[47,9],[83,12],[129,25],[171,22],[205,7],[253,10],[286,22],[331,11],[360,16]],palette.near);
  hill([[0,40],[45,28],[93,25],[139,31],[195,25],[248,22],[301,25],[360,37]],palette.ground);
  shape([[0,foreground-8],[62,foreground-20],[129,foreground-17],[192,foreground-3],[251,foreground-15],[322,foreground-21],[360,foreground-13],[360,height],[0,height]],palette.light);
  if (background !== 'origin') {
    for (const [x,y] of [[32,-7],[58,19],[116,9],[153,33],[206,-12],[212,43],[291,26],[332,12]]) {
      rect(x,foreground+y,7,2,palette.near); rect(x+2,foreground+y-2,1,3,palette.near);
    }
  }

  const pond = decoration==='pond'||decoration==='waterfall';
  const river = decoration==='river'||decoration==='bridge';
  if (pond) {
    const y=foreground;
    shape([[25,y+1],[51,y-15],[105,y-20],[150,y-11],[168,y+5],[158,y+27],[130,y+39],[65,y+38],[27,y+24],[16,y+11]],palette.near);
    shape([[30,y+3],[55,y-11],[105,y-15],[148,y-7],[163,y+7],[154,y+25],[128,y+34],[66,y+33],[33,y+22],[21,y+12]],palette.water);
    for (const [x,offset,w] of [[34,12,30],[80,-1,32],[120,15,24],[69,27,17]]) rect(x,y+offset,w,2,'#ffffff63');
  } else if (river) {
    const y=foreground;
    shape([[0,y+4],[58,y-11],[107,y-10],[161,y+7],[200,y+11],[249,y],[291,y-15],[360,y-8],[360,y+13],[297,y+6],[246,y+27],[194,y+36],[147,y+28],[98,y+15],[61,y+13],[0,y+28]],palette.near);
    shape([[0,y+8],[58,y-7],[107,y-6],[161,y+11],[200,y+15],[249,y+4],[291,y-11],[360,y-4],[360,y+9],[297,y+2],[246,y+23],[194,y+32],[147,y+24],[98,y+11],[61,y+9],[0,y+24]],palette.water);
    for (const [x,offset,w] of [[15,14,29],[76,1,20],[162,19,34],[268,0,17],[310,-2,24]]) rect(x,y+offset,w,2,'#ffffff60');
  }
  if (['flowers','daisy','lavender'].includes(decoration) || (pond && background!=='origin')) {
    for (const [x,y,color] of [[72,14,'#fff1b9'],[102,24,'#f5d594'],[114,36,'#fff1b9'],[204,23,'#fff1b9'],[222,28,'#f0a9a4'],[324,18,'#fff1b9'],[332,35,'#f0a9a4']]) {
      if (pond && x<170) continue;
      rect(x+1,foreground+y+2,2,6,palette.near); rect(x,foreground+y,4,4,decoration==='daisy'?'#fff7dc':decoration==='lavender'?'#a98bc1':color);
    }
  }

  if(decoration==='stone'){
    for(let n=0;n<6;n++) pixel(158+n*7,foreground-15+n*8,13,7,'#afaa9b',2);
  } else if(decoration==='bench'){
    rect(63,foreground+6,40,6,'#ac7a50'); rect(63,foreground+16,40,5,'#bd8f61');
    rect(68,foreground+20,5,8,'#71503c'); rect(94,foreground+20,5,8,'#71503c');
  } else if(decoration==='lantern'){
    rect(89,foreground-1,4,32,'#725a45'); pixel(84,foreground-6,14,16,'#a97c4e'); pixel(87,foreground-3,8,10,'#ffdf91',2);
    rect(81,foreground+29,20,3,'#675c47');
  } else if(decoration==='bridge'){
    rect(161,foreground+2,39,26,'#a97b4e');
    for(let i=0;i<5;i++)rect(163+i*7,foreground+4,2,22,'#cfa86f');
    rect(159,foreground+1,43,3,'#77543c');rect(159,foreground+26,43,3,'#77543c');
  } else if(decoration==='waterfall'){
    rect(88,foreground-30,29,17,'#aab2a6');
    rect(95,foreground-28,14,29,'#d2ebed');rect(99,foreground-26,6,30,'#91c7ca');
  }

  const mature = Math.floor(prayerDays / daysPerTree);
  const stage = prayerDays % daysPerTree;
  const grove = [[254,0.47,.85],[87,0.46,.78],[312,0.40,.70],[42,0.38,.63],[145,0.39,.58],[221,0.35,.55],[275,0.33,.49],[111,0.34,.48]];
  // Distant trees form a visible woodland once the individual foreground plots fill up.
  if (mature >= grove.length) {
    const visibleTrees = Math.min(18, mature - grove.length + 1);
    for (let index=0;index<visibleTrees;index++) {
      const x=18+(index*61)%326;
      drawTree(x, horizon+10+(index*11)%21, .24+(index%4)*.035);
    }
  }
  const activePlot = Math.min(mature, grove.length-1);
  grove.slice(0,activePlot+1).map(([x,y,size],index)=>({x,y:Math.round(height*y),size,index}))
    .sort((first,second)=>first.y-second.y)
    .forEach(({x,y,size,index})=>{
      if (index !== activePlot) drawTree(x,y,size);
      else if (stage) drawTree(x,y,size*(.22+.78*stage/daysPerTree));
      else drawSprout(x,y);
    });

  function drawSprout(x,y) {
    pixel(x-10,y-2,20,5,'#394e4036',2);
    rect(x-1,y-12,2,12,'#507c62');
    pixel(x-8,y-15,7,5,'#6e9c67',2);
    pixel(x+1,y-19,7,7,'#83a967',2);
  }

  function drawTree(x, y, scale) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(scale,scale);
    ctx.translate(-254,-145);
    const bark='#735342';
    pixel(219,139,74,13,'#394e4036',5);
    shape([[250,84],[264,85],[262,132],[272,145],[237,145],[247,133]],bark);
    rect(253,88,5,49,'#a17852'); rect(247,136,7,5,'#a17852');
    shape([[249,117],[233,98],[235,90],[256,108]],bark);
    shape([[258,105],[279,85],[283,90],[262,117]],bark);
    pixel(214,77,77,32,'#507c62',8);
    pixel(217,66,71,32,'#6e9c67',8);
    pixel(231,50,49,37,'#88af71',8);
    pixel(232,52,28,15,'#a1c283',5);
    pixel(214,76,28,19,'#87ac6e',6);
    pixel(267,71,25,27,'#638e66',6);
    rect(238,58,8,3,'#bed093'); rect(259,66,5,3,'#b2c88a'); rect(225,80,6,3,'#b2c88a');
    rect(271,92,7,3,'#90b078'); rect(241,94,5,2,'#90b078');
    ctx.restore();
  }

  // Arrange every displayed animal in the foreground, including repeated purchases.
  let animalIndex=0;
  for (const [kind, quantity] of animals) {
    for(let i=0;i<quantity&&animalIndex<36;i++,animalIndex++){
      const step=animalIndex%6;
      const x=46+((step+4)%6)*50;
      const y=Math.round(height*.83)+Math.floor(animalIndex/6)*8+(step%2)*8;
      drawAnimal(kind,x,Math.min(height-8,y));
    }
  }

  function drawAnimal(kind,x,y) {
    const birds={sparrow:'#9a7656',dove:'#e2e4dd',duck:'#dabb55',kingfisher:'#55a5bd'};
    const coats={rabbit:'#f5ebd8',hedgehog:'#896751',frog:'#87a751',fox:'#d78658',deer:'#b99667',otter:'#997159'};
    const color=birds[kind]||coats[kind]||'#dfd9cb';
    pixel(x-12,y-2,24,5,'#394e4024',2);
    if(birds[kind]){
      pixel(x-10,y-12,20,10,color,3);pixel(x+1,y-17,10,10,color,3);
      pixel(x-9,y-12,11,6,kind==='kingfisher'?'#397b9b':'#49413929',2);
      rect(x+8,y-15,1,2,'#443f3d');rect(x+10,y-12,5,2,'#e5ac58');
      rect(x-3,y-2,1,3,'#ac7950');rect(x+3,y-2,1,3,'#ac7950');
      return;
    }
    pixel(x-11,y-12,20,11,color,3);
    if(kind==='rabbit'){
      pixel(x+1,y-17,12,12,color,3);rect(x+3,y-25,4,10,color);rect(x+9,y-24,3,9,color);rect(x+4,y-24,2,5,'#dca9aa');
      rect(x+10,y-13,2,2,'#584d4d');rect(x-13,y-10,4,5,'#fff3df');
    }else if(kind==='frog'){
      pixel(x-7,y-17,15,13,color,3);rect(x-6,y-18,4,4,'#b5c87b');rect(x+3,y-18,4,4,'#b5c87b');rect(x-4,y-17,1,2,'#454930');rect(x+5,y-17,1,2,'#454930');
    }else if(kind==='hedgehog'){
      for(let i=0;i<4;i++)rect(x-10+i*4,y-15+(i%2)*2,3,6,'#674c3d');
      pixel(x+4,y-11,11,8,'#dab48b',2);rect(x+11,y-9,2,2,'#524033');
    }else{
      pixel(x+2,y-16,12,11,color,3);rect(x+9,y-13,2,2,'#4e413a');
      rect(x-5,y-4,3,4,'#745247');rect(x+4,y-4,3,4,'#745247');
      rect(x-15,y-12,7,4,kind==='fox'?'#e2bb8f':color);
      if(kind==='deer'||kind==='fox'){rect(x+3,y-20,3,7,color);rect(x+10,y-20,3,7,color);}
      if(kind==='otter')pixel(x+7,y-10,7,5,'#dec3a0',2);
    }
  }

  if(background==='rain'||background==='snow'){
    for(let i=0;i<33;i++){
      const x=(i*101+17)%360, y=(i*59+13)%height;
      if(background==='snow')rect(x,y,2+i%2,2+i%2,'#ffffffb0');
      else {rect(x,y,1,7,'#e3f2ff7a');rect(x-1,y+6,1,3,'#e3f2ff7a');}
    }
  }

}
