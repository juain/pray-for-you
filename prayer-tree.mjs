// Coordinates are in a 400 × 400 watercolor scene.
export const stages = [[0,'새싹'],[3,'어린 모종'],[7,'묘목'],[12,'가지가 자라는 나무'],[18,'잎이 무성한 나무'],[24,'큰 나무'],[30,'다 자란 나무']];
export function growth(days) {
  const age = Math.min(30, days);
  return { age, name: stages.filter(([from]) => age >= from).at(-1)[1],
    mature: Math.floor(days / 30), nextAge: days % 30 };
}

function paintPlant(ctx, x, y, age, size, fruits, light) {
  let seed = 8713;
  const random = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  const leaves = [], tips = [];
  const greens = ['#99a95c','#829752','#adc476','#768d55','#c0c984','#a6b16e'];
  const depth = age < 3 ? 0 : age < 7 ? 1 : age < 12 ? 2 : age < 18 ? 3 : age < 24 ? 4 : 5;
  const height = 25 + 7.3 * age;
  ctx.save(); ctx.translate(x,y); ctx.scale(size,size);
  if(light) {
    const center=-height*.72, r=Math.max(36,height*.72);
    const glow=ctx.createRadialGradient(0,center,2,0,center,r);
    glow.addColorStop(0,'rgba(250,208,93,'+(.13+light*.07)+')');
    glow.addColorStop(.55,'rgba(251,211,107,'+(.07+light*.047)+')');
    glow.addColorStop(1,'rgba(255,220,140,0)');ctx.fillStyle=glow;
    ctx.fillRect(-r,center-r,2*r,2*r);
  }
  function shoot(px,py,len,angle,width,d) {
    const ex=px+len*Math.sin(angle), ey=py-len*Math.cos(angle);
    ctx.beginPath();ctx.moveTo(px,py);
    ctx.quadraticCurveTo(px+(ex-px)*.38-1,py+(ey-py)*.58,ex,ey);
    ctx.strokeStyle=d===0?'#87905c':'#8e7858';ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke();
    if(d) {
      const bend=.40+random()*.31;
      shoot(ex,ey,len*(.66+.11*random()),angle-bend,width*.67,d-1);
      shoot(ex,ey,len*(.67+.10*random()),angle+bend,width*.68,d-1);
      if(d>=2)shoot(px+(ex-px)*.69,py+(ey-py)*.69,len*.61,angle+(random()>.5?1:-1)*.96,width*.55,d-2);
    } else {
      tips.push([ex,ey]);
      for(let i=0;i<(depth?5:2);i++){
        const f=depth?.28+random()*.72:1;
        leaves.push({x:px+(ex-px)*f,y:py+(ey-py)*f,
          a:angle+(i%2?1:-1)*(.74+random()*.38),length:(depth?8:16)+random()*5,
          color:greens[Math.floor(random()*greens.length)],phase:random()*2.4});
      }
    }
  }
  const sum=Array.from({length:depth+1},(_,i)=>.71**i).reduce((a,b)=>a+b);
  shoot(0,0,height/sum,0,1.7+age*.24,depth);
  ctx.restore();
  return (surface,time) => {
    surface.save();surface.translate(x,y);surface.scale(size,size);
    for(const leaf of leaves){
      surface.save();surface.translate(leaf.x,leaf.y);
      surface.rotate(leaf.a+Math.sin(time*1.7+leaf.phase+leaf.x*.013)*.21);
      const l=leaf.length;
      surface.beginPath();surface.moveTo(0,0);surface.quadraticCurveTo(-l*.45,-l*.60,0,-l);
      surface.quadraticCurveTo(l*.37,-l*.52,0,0);surface.fillStyle=leaf.color;surface.globalAlpha=.87;surface.fill();
      surface.beginPath();surface.moveTo(0,-1);surface.lineTo(0,-l*.84);
      surface.strokeStyle='#e0e0a8';surface.lineWidth=.55;surface.stroke();surface.restore();
    }
    // Select evenly spaced fixed twig ends, independent of the wind.
    const count=Math.min(fruits,Math.max(3,tips.length),20);
    for(let i=0;i<count;i++){
      const [tx,ty]=tips[Math.floor((i+.5)*tips.length/count)];
      const fx=tx+(tips.length===1?(i-(count-1)/2)*4:0), fy=ty;
      surface.fillStyle='#9c8350';surface.fillRect(fx-.6,fy,1.2,4);
      surface.beginPath();surface.arc(fx,fy+6,depth?3.8:2.7,0,Math.PI*2);
      surface.fillStyle='#c87746';surface.fill();
      surface.beginPath();surface.arc(fx-1,fy+4.8,1,0,Math.PI*2);surface.fillStyle='#f2c58d';surface.fill();
    }
    surface.restore();
  };
}

const meadow=new Image();meadow.src=new URL('./prayer-sprout-watercolor.png',import.meta.url);
// The part of the scene a canvas shows. full: the scene fills any screen shape, tree centred.
export function sceneView(width,height,full){
  if(!full||!width||!height)return {vw:400,vh:400,ox:0,oy:0,ground:326};
  const vh=Math.max(430,310*height/width), vw=vh*width/height, ground=vh*.74;
  return {vw,vh,ox:vw/2-198,oy:ground-326,ground};
}
// The verse keeps the size the user chose; the tree gives way, down to SMALLEST of its full size.
const SMALLEST=.5, plantHeight=age=>25+7.3*age+8;
export function treeScale(width,height,days,above){
  const {vh,ground}=sceneView(width,height,true);
  return Math.max(SMALLEST,Math.min(1,(ground-above*vh/height-10)/plantHeight(growth(days).age)));
}
// Lowest point the verse may reach before it would touch even the smallest tree.
export function verseLimit(width,height,days){
  const {vh,ground}=sceneView(width,height,true);
  return (ground-10-SMALLEST*plantHeight(growth(days).age))*height/vh;
}
export function mountTree(canvas,days,answers,light,full=false,verse=null){
  const ctx=canvas.getContext('2d'), base=document.createElement('canvas');
  const bg=base.getContext('2d');
  let view, k=1, size='';
  const above=()=>verse?Math.round(verse.getBoundingClientRect().bottom):0;
  const shape=()=>(canvas.clientWidth||400)+'x'+canvas.clientHeight+'/'+above();
  function fit(){
    const w=canvas.clientWidth||400, h=full?canvas.clientHeight||w:w;
    size=shape();view=sceneView(w,h,full);
    const width=full?w*Math.min(devicePixelRatio,2,Math.sqrt(2.6e6/(w*h))):Math.min(880,Math.max(500,w*devicePixelRatio));
    base.width=canvas.width=Math.ceil(width);base.height=canvas.height=Math.ceil(width*view.vh/view.vw);
    k=base.width/view.vw;
  }
  const state=growth(days), motion=matchMedia('(prefers-reduced-motion: reduce)');
  let stopped=false, frame=0, drawLeaves=[], last=-100;
  function build(){
    if(stopped)return;
    fit();const {vw,vh,ox,oy,ground}=view, spread=Math.max(1,vw/400);
    const s=full?treeScale(canvas.clientWidth||400,canvas.clientHeight||400,days,above()):1;
    bg.setTransform(k,0,0,k,0,0);bg.fillStyle='#f9f4df';bg.fillRect(0,0,vw,vh);
    if(meadow.naturalWidth){
      const w=meadow.naturalWidth, h=meadow.naturalHeight, cut=ground/326*360;
      // The unplanted left slope supplies paper, sky and grass across the scene.
      // Its horizon meets the tree's foot; the lowest grass stretches down to the edge.
      bg.drawImage(meadow,0,h*.9,w*.40,h*.1,0,cut-1,vw,vh-cut+1);
      bg.drawImage(meadow,0,0,w*.40,h*.9,0,0,vw,cut);
    }
    drawLeaves=[];bg.setTransform(k,0,0,k,ox*k,oy*k);
    const at=x=>198+(x-198)*spread;
    const back=[[62,316,.42],[346,313,.40],[115,301,.32],[298,300,.30],[24,294,.25],[378,292,.23]];
    for(let i=Math.min(state.mature-1,back.length)-1;i>=0;i--){
      const [x,y,s]=back[i];drawLeaves.push(paintPlant(bg,at(x),y,30,s,0,0));
    }
    drawLeaves.push(paintPlant(bg,198,326,state.age,s,answers,light));
    if(state.mature)drawLeaves.push(paintPlant(bg,at(290),338,state.nextAge,.62*s,0,0));
    paint(performance.now());
  }
  function paint(t){
    cancelAnimationFrame(frame);
    if(stopped||!canvas.isConnected)return;
    if(t-last>=48||motion.matches){
      last=t;ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(base,0,0);
      ctx.setTransform(k,0,0,k,view.ox*k,view.oy*k);
      for(const draw of drawLeaves)draw(ctx,motion.matches?0:t/1000);
    }
    if(!motion.matches)frame=requestAnimationFrame(paint);
  }
  const reset=()=>{last=-100;paint(performance.now())};
  motion.addEventListener('change',reset);meadow.addEventListener('load',build);build();
  const watch=full?new ResizeObserver(()=>{if(size!==shape()){last=-100;build()}}):null;watch?.observe(canvas);if(verse)watch?.observe(verse);
  return ()=>{stopped=true;watch?.disconnect();cancelAnimationFrame(frame);motion.removeEventListener('change',reset);meadow.removeEventListener('load',build)};
}
