// Prayer music: a YouTube link chosen by the user, otherwise the built-in default.
// Put a YouTube link here to make it everyone's default; while empty, prayer-music.mp3 plays.
export const DEFAULT_LINK='';

export function parseLink(value){
 let url;try{url=new URL(/^https?:\/\//i.test(value.trim())?value.trim():'https://'+value.trim())}catch{return null}
 const host=url.hostname.replace(/^(www|m|music)\./,''), path=url.pathname.split('/').filter(Boolean);
 if(!['youtube.com','youtu.be','youtube-nocookie.com'].includes(host))return null;
 const video=host==='youtu.be'?path[0]:url.searchParams.get('v')||(['shorts','live','embed'].includes(path[0])?path[1]:'');
 if(/^[\w-]{11}$/.test(video||''))return {video};
 const list=url.searchParams.get('list')||'';
 return /^[\w-]{12,}$/.test(list)?{list}:null;
}

const KEY='pfy-music';
let saved={};try{saved=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
export const music={playing:false,title:'',on:!!saved.on,volume:Number.isFinite(saved.volume)?Math.min(1,Math.max(0,saved.volume)):.8,link:typeof saved.link==='string'&&parseLink(saved.link)?saved.link:'',onchange:null,onerror:null};
export const isYouTube=()=>!!(music.link||DEFAULT_LINK);
const remember=()=>{try{localStorage.setItem(KEY,JSON.stringify({on:music.on,volume:music.volume,link:music.link}))}catch{}};

// The built-in piece is an audio file: phones mute generated sound in silent mode.
let audio;
async function startBuiltIn(){
 if(!audio){
  audio=new Audio(new URL('./prayer-music.mp3',import.meta.url));audio.loop=true;
  audio.onplaying=()=>setPlaying(true);audio.onpause=()=>{if(!player)setPlaying(false)};
 }
 audio.volume=music.volume;
 await audio.play();
}
const stopBuiltIn=()=>audio?.pause();

// YouTube requires its player to stay visible while it plays, so it lives outside #app,
// where re-rendering a card cannot reload it.
const box=()=>document.getElementById('music-player');
const show=on=>document.body.classList.toggle('yt-on',on);
let api,player,loaded='',wanted=false;
const setTitle=title=>{if(title&&title!==music.title){music.title=title;music.onchange?.()}};
const setPlaying=on=>{if(music.playing!==on){music.playing=on;music.onchange?.()}};
function loadApi(){
 return api??=new Promise((resolve,reject)=>{
  window.onYouTubeIframeAPIReady=()=>resolve(window.YT);
  const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';
  script.onerror=()=>{api=null;script.remove();reject(new Error('youtube'))};document.head.append(script);
 });
}
function dropPlayer(){try{player?.destroy()}catch{}player=null;loaded='';box().innerHTML='';show(false)}
async function startYouTube(link){
 wanted=true;show(true);
 if(player&&loaded===link){player.playVideo?.();return}
 dropPlayer();show(true);loaded=link;
 const YT=await loadApi();
 if(!wanted||loaded!==link||player)return;
 const {video,list}=parseLink(link), slot=document.createElement('div');box().replaceChildren(slot);
 player=new YT.Player(slot,{host:'https://www.youtube-nocookie.com',width:'100%',height:'200',videoId:video,
  playerVars:{playsinline:1,rel:0,...(list?{listType:'playlist',list,loop:1}:{})},
  events:{
   onReady:e=>{e.target.setVolume(music.volume*100);if(wanted)e.target.playVideo()},
   onStateChange:e=>{if(e.data===0&&video){e.target.seekTo(0);e.target.playVideo()}else if(e.data===1){setTitle(e.target.getVideoData?.().title);if(wanted)setPlaying(true);else e.target.pauseVideo()}else if(e.data===2)setPlaying(false)},
   onError:e=>{stopMusic();dropPlayer();music.onerror?.([101,150].includes(e.data)?'이 영상은 다른 앱에서 재생할 수 없게 막혀 있어요. 다른 링크를 넣어 주세요.':'이 링크의 음악을 재생할 수 없어요. 다른 링크를 넣어 주세요.')}
  }});
}

export async function startMusic(){
 const link=music.link||DEFAULT_LINK;
 music.on=true;remember();
 if(!link){
  dropPlayer();
  try{await startBuiltIn()}catch(e){if(e.name!=='AbortError'){setPlaying(false);music.onerror?.('음악을 켜지 못했어요. 기도 음악 버튼을 한 번 더 눌러 주세요.')}}
  return;
 }
 stopBuiltIn();
 try{await startYouTube(link)}catch{dropPlayer();setPlaying(false);music.onerror?.('유튜브에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.')}
}
// keep: leaving the prayer screen, so it starts again next time.
export function stopMusic(keep=false){
 if(!keep){music.on=false;remember()}
 wanted=false;stopBuiltIn();player?.pauseVideo?.();show(false);setPlaying(false);
}
export function setLink(link){stopMusic(true);dropPlayer();music.link=link;music.title='';remember()}
export function setVolume(value){
 music.volume=Math.min(1,Math.max(0,value));remember();
 player?.setVolume?.(music.volume*100);
 if(audio)audio.volume=music.volume;
}
