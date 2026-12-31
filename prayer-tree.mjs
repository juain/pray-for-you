// Coordinates are in a 400 × 400 watercolor scene.
export const stages = [[0,'새싹'],[3,'어린 모종'],[7,'묘목'],[12,'가지가 자라는 나무'],[18,'잎이 무성한 나무'],[24,'큰 나무'],[30,'다 자란 나무']];
export function growth(days) {
  const age = Math.min(30, days);
  return { age, name: stages.filter(([from]) => age >= from).at(-1)[1],
    mature: Math.floor(days / 30), nextAge: days % 30 };
}

function paintPlant(ctx, x, y, age, size, fruits) {
  let seed = 8713;
  const random = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  const leaves = [], tips = [];
  const greens = ['#99a95c','#829752','#adc476','#768d55','#c0c984','#a6b16e'];
  const depth = age < 3 ? 0 : age < 7 ? 1 : age < 12 ? 2 : age < 18 ? 3 : age < 24 ? 4 : 5;
  const height = 25 + 7.3 * age;
  ctx.save(); ctx.translate(x,y); ctx.scale(size,size);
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
  const draw=(surface,time) => {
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
  draw.leaves=leaves;
  return draw;
}

// People who prayed for me in the last 24 hours, as brightness 0–5.
export const shineLevel=people=>Math.max(0,Math.min(5,Math.floor(people)||0));
export const SHINE=[null,{light:.5,reach:.92,sparks:44},{light:.58,reach:1.02,sparks:70},{light:.66,reach:1.12,sparks:102},{light:.74,reach:1.24,sparks:140},{light:.84,reach:1.38,sparks:190}];
// One broad pour of sunlight on the tree from the upper right, then small glimmers that come alive in it.
// The light lies behind the tree so the tree stays clear.
function makeShine(level,age,size,leaves,view){
  const {light,reach,sparks}=SHINE[level], height=plantHeight(age)*size, half=Math.max(46,height*.62);
  let seed=4127;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const sheet=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')]};
  const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)};
  const spot=stops=>{
    const [c,g]=sheet(96,96), a=g.createRadialGradient(48,48,0,48,48,48);
    for(const [at,color] of stops)a.addColorStop(at,color);
    g.fillStyle=a;g.fillRect(0,0,96,96);return c;
  };
  const glow=spot(Array.from({length:13},(_,i)=>[i/12,'rgba(255,255,252,'+(smooth(1-i/12)*.9).toFixed(3)+')']));
  // Glimmers are white, with no yellow in them. Most sit on leaves, where white shows best.
  const spark=spot([[0,'rgba(255,255,255,1)'],[.18,'rgba(255,255,255,1)'],[.36,'rgba(255,255,255,.5)'],[.62,'rgba(255,255,255,.16)'],[1,'rgba(255,255,255,0)']]);
  // The pour: even across its middle, melting away at both sides and into the ground.
  const [pour,g]=sheet(256,256);
  for(let y=0;y<256;y++){
    const p=y/255, w=128*(.2+.8*p), a=g.createLinearGradient(128-w,0,128+w,0), fall=smooth((1-p)*3.4);
    for(let i=-8;i<=8;i++)a.addColorStop((i+8)/16,'rgba(255,255,252,'+(smooth((1-Math.abs(i/8))*1.45)*fall).toFixed(4)+')');
    g.fillStyle=a;g.fillRect(128-w,y,2*w,1);
  }
  const top=-view.oy, sun=[198+Math.min(view.vw*.46,175),top-46], foot=340, wide=half*reach;
  const dx=198-sun[0], dy=foot-sun[1], turn=Math.atan2(-dx,dy), length=Math.hypot(dx,dy)*1.05;
  // Glimmers: most sit on leaves, the rest hang in the air inside the light. Each has its own slow, uneven rhythm.
  const points=Array.from({length:sparks},(_,i)=>{
    const leaf=leaves.length&&i%2?leaves[Math.floor(random()*leaves.length)]:null, r=Math.sqrt(random()), t=random()*6.283;
    const l=leaf?leaf.length*(.35+random()*.5):0;
    return {x:leaf?(leaf.x+Math.sin(leaf.a)*l)*size:(r*Math.cos(t)-.18)*wide*1.5,y:leaf?(leaf.y-Math.cos(leaf.a)*l)*size:-height*.42+r*Math.sin(t)*(height*.72+34),
      free:!leaf,size:random()**2,phase:random()*6.283,speed:.55+random()*.75,drift:random()*6.283,wait:random()};
  });
  return {
    // since: seconds after the home screen opened.
    behind(ctx,time,since){
      const come=1-(1-Math.min(1,since/2.4))**3, breath=.94+.06*Math.sin(time*.5);
      ctx.save();
      // The page is almost white already, so it is toned down a touch for the light to show.
      ctx.globalAlpha=come;ctx.fillStyle='rgba(134,140,124,'+(.10+level*.010)+')';ctx.fillRect(-view.ox,top,view.vw,view.vh);
      ctx.save();ctx.translate(sun[0],sun[1]);ctx.rotate(turn);
      ctx.globalAlpha=light*come*breath;const w=wide*1.6*(.6+.4*come), long=length*(.4+.6*come);
      ctx.drawImage(pour,-w,0,w*2,long);ctx.restore();
      // It gathers around the crown and rests on the grass.
      ctx.globalAlpha=light*.5*come*breath;ctx.drawImage(glow,198-wide*1.5,326-height*.62-height*.9,wide*3,height*1.8);
      ctx.globalAlpha=light*.42*come;ctx.drawImage(glow,198-wide*1.4,318,wide*2.8,36);
      ctx.restore();
    },
    front(ctx,time,since){
      ctx.save();ctx.translate(198,326);
      for(const s of points){
        const awake=smooth((since-1.5-s.wait*2.6)/1.4);if(!awake)continue;
        // Two unrelated waves: it brightens for a moment, rests, and never repeats evenly.
        const wave=.5+.5*Math.sin(time*s.speed+s.phase), other=.5+.5*Math.sin(time*s.speed*.37+s.drift), a=awake*wave**2.4*(.5+.5*other);
        if(a<.02)continue;
        const x=s.x+(s.free?Math.sin(time*.22+s.drift)*7:0), y=s.y+(s.free?Math.cos(time*.17+s.phase)*6:0), w=(s.free?8+s.size*12:9+s.size*11)*(.6+.4*wave)*Math.min(1,.6+age*.03);
        ctx.globalAlpha=Math.min(1,a*1.45);ctx.drawImage(spark,x-w/2,y-w/2,w,w);
      }
      ctx.restore();
    }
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
  const bg=base.getContext('2d'), wood=document.createElement('canvas'), wg=wood.getContext('2d');
  let view, k=1, size='';
  const above=()=>verse?Math.round(verse.getBoundingClientRect().bottom):0;
  const shape=()=>(canvas.clientWidth||400)+'x'+canvas.clientHeight+'/'+above();
  function fit(){
    const w=canvas.clientWidth||400, h=full?canvas.clientHeight||w:w;
    size=shape();view=sceneView(w,h,full);
    const width=full?w*Math.min(devicePixelRatio,2,Math.sqrt(2.6e6/(w*h))):Math.min(880,Math.max(500,w*devicePixelRatio));
    base.width=wood.width=canvas.width=Math.ceil(width);base.height=wood.height=canvas.height=Math.ceil(width*view.vh/view.vw);
    k=base.width/view.vw;
  }
  const state=growth(days), motion=matchMedia('(prefers-reduced-motion: reduce)');
  let stopped=false, frame=0, drawLeaves=[], shine=null, last=-100;
  const opened=performance.now();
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
    drawLeaves=[];wg.setTransform(k,0,0,k,ox*k,oy*k);
    const at=x=>198+(x-198)*spread;
    const back=[[62,316,.42],[346,313,.40],[115,301,.32],[298,300,.30],[24,294,.25],[378,292,.23]];
    for(let i=Math.min(state.mature-1,back.length)-1;i>=0;i--){
      const [x,y,s]=back[i];drawLeaves.push(paintPlant(wg,at(x),y,30,s,0));
    }
    const mine=paintPlant(wg,198,326,state.age,s,answers);drawLeaves.push(mine);
    if(state.mature)drawLeaves.push(paintPlant(wg,at(290),338,state.nextAge,.62*s,0));
    shine=light?makeShine(light,state.age,s,mine.leaves,view):null;
    paint(performance.now());
  }
  function paint(t){
    cancelAnimationFrame(frame);
    if(stopped||!canvas.isConnected)return;
    if(t-last>=48||motion.matches){
      last=t;ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(base,0,0);
      const since=motion.matches?99:(t-opened)/1000, scene=()=>ctx.setTransform(k,0,0,k,view.ox*k,view.oy*k), time=motion.matches?1.5:t/1000;
      scene();shine?.behind(ctx,time,since);
      ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(wood,0,0);scene();
      for(const draw of drawLeaves)draw(ctx,time);
      shine?.front(ctx,time,since);
    }
    if(!motion.matches)frame=requestAnimationFrame(paint);
  }
  const reset=()=>{last=-100;paint(performance.now())};
  motion.addEventListener('change',reset);meadow.addEventListener('load',build);build();
  const watch=full?new ResizeObserver(()=>{if(size!==shape()){last=-100;build()}}):null;watch?.observe(canvas);if(verse)watch?.observe(verse);
  return ()=>{stopped=true;watch?.disconnect();cancelAnimationFrame(frame);motion.removeEventListener('change',reset);meadow.removeEventListener('load',build)};
}
