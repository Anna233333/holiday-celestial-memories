import { createScene } from './scene.js';
import { createParticles, THEME } from './particles.js';
import { createPhotos, createTreeHash, readTreeHash, readLocalTree, saveLocalTree } from './photos.js';
import { createGestureCamera, gestureNames } from './gestures.js';

const $=selector=>document.querySelector(selector);
const stage=$('#stage');
const view=createScene(stage);
const particles=createParticles(matchMedia('(max-width: 760px)').matches ? 11300 : 15800);
view.sculpture.add(particles.points);
const memories=createPhotos(view.sculpture,view.camera);
const modeButtons=[...document.querySelectorAll('[data-mode]')];
const themeButton=$('#theme-button');
const themeMenu=$('#theme-menu');
const musicButton=$('#music-button');
const musicMenu=$('#music-menu');
const music=$('#background-music');
const musicToggle=$('#toggle-music');
const musicStatus=$('#music-status');
const trackButtons=[...musicMenu.querySelectorAll('[data-track]')];
const zoomButton=$('#zoom');
const zenButton=$('#zen-button');
const photoButton=$('#photos');
const autoButton=$('#auto');
const cameraButton=$('#camera');
const zenCameraButton=$('#zen-camera');
const cameraStandby=$('#zen-camera-panel');
const cameraNotice=$('#zen-camera-status');
const uploadButton=$('#upload');
const fileInput=$('#memory-files');
const shareButton=$('#share-tree');
const personalTreeButton=$('#personal-tree');
const shareToast=$('#share-toast');
const shareLink=$('#share-link');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let mode='tree', photosVisible=true, zen=false, demo=false, demoIndex=0, demoAt=0, statusTimer;
let themeKey='aurora', localTree={photos:[],theme:'aurora'}, viewingSharedTree=false;
let treeWork=Promise.resolve(), updatingTree=false, sharing=false;
let lastShortLink, shareResult;

function say(message){
  clearTimeout(statusTimer);
  $('#status').textContent=message;
  if(message)statusTimer=setTimeout(()=>{$('#status').textContent='';},6200);
}

function syncPressed(){
  modeButtons.forEach(button=>button.setAttribute('aria-pressed',String(!memories.zoomed && button.dataset.mode===mode)));
  zoomButton.setAttribute('aria-pressed',String(memories.zoomed));
  zoomButton.disabled=!photosVisible;
}

function setMode(next){
  mode=next;
  view.setMode(next);
  particles.setMode(next);
  memories.setMode(next);
  syncPressed();
}

function toggleZoom(announce=true){
  const result=memories.toggleZoom();
  syncPressed();
  if(announce && result==='no-front')say('Orbit slightly to bring a photo to the front.');
  if(announce && result==='hidden')say('Show photos to zoom into a memory.');
}

function setDemo(next){
  demo=next;
  autoButton.setAttribute('aria-pressed',String(demo));
  if(demo){
    demoIndex=0;
    demoAt=performance.now()+5500;
    if(!camera.busy)setMode('tree');
  }
}

function showThemeMenu(next){
  themeMenu.hidden=!next;
  themeButton.setAttribute('aria-expanded',String(next));
  if(next)themeMenu.querySelector('[aria-pressed=true]')?.focus();
}

function showMusicMenu(next){
  musicMenu.hidden=!next;
  musicButton.setAttribute('aria-expanded',String(next));
  if(next)(musicMenu.querySelector('[aria-pressed=true]') || trackButtons[0]).focus();
}

let selectedTrack;
function syncMusic(){
  musicButton.dataset.playing=String(!music.paused);
  musicToggle.hidden=!selectedTrack;
  musicToggle.textContent=music.paused ? 'Resume music' : 'Pause music';
  trackButtons.forEach(button=>button.setAttribute('aria-pressed',String(button===selectedTrack)));
}

async function playTrack(button){
  musicStatus.hidden=true;
  if(selectedTrack!==button || music.error){
    selectedTrack=button;
    music.src=button.dataset.track;
  }
  syncMusic();
  try{await music.play();}
  catch(error){
    if(selectedTrack===button && error.name!=='AbortError'){
      musicStatus.textContent='This track couldn’t play. Try it again or choose the other track.';
      musicStatus.hidden=false;
      syncMusic();
    }
  }
}

music.volume=.45;
musicButton.addEventListener('click',()=>showMusicMenu(musicMenu.hidden));
trackButtons.forEach(button=>button.addEventListener('click',()=>playTrack(button)));
musicToggle.addEventListener('click',()=>{
  if(music.paused)playTrack(selectedTrack);
  else music.pause();
});
for(const event of ['play','pause','ended'])music.addEventListener(event,syncMusic);

function setTheme(key){
  themeKey=key;
  const theme=THEME[key];
  document.documentElement.style.setProperty('--sky',theme.sky);
  document.documentElement.style.setProperty('--accent',theme.accents[0]);
  document.documentElement.style.setProperty('--tint',theme.accents[1]);
  document.querySelector('meta[name="theme-color"]').content=theme.sky;
  $('#theme-name').textContent=theme.name;
  for(const button of themeMenu.children) button.setAttribute('aria-pressed',String(button.dataset.theme===key));
  view.setTheme(theme);
  particles.setTheme(theme);
}

for(const [key,theme] of Object.entries(THEME)){
  const button=document.createElement('button');
  button.type='button';
  button.dataset.theme=key;
  const swatch=document.createElement('span');
  swatch.className='theme-dot';
  swatch.style.setProperty('--swatch',theme.accents[0]);
  button.append(swatch,theme.name);
  button.addEventListener('click',()=>{
    setTheme(key);
    showThemeMenu(false);
    themeButton.focus();
    if(!viewingSharedTree){
      localTree.theme=key;
      saveLocalTree({theme:key}).catch(()=>say('Theme changed. This browser could not save it for your next visit.'));
    }
  });
  themeMenu.append(button);
}
setTheme('aurora');
themeButton.addEventListener('click',()=>showThemeMenu(themeMenu.hidden));
document.addEventListener('click',event=>{
  if(!event.target.closest('.theme-control'))showThemeMenu(false);
  if(!event.target.closest('.music-control'))showMusicMenu(false);
});

const camera=createGestureCamera({
  video:$('#webcam'), overlay:$('#hand-overlay'),
  onGesture(gesture){
    $('#gesture-label').textContent=gesture ? gestureNames[gesture] : 'Show your hand';
    if(gesture==='zoom')toggleZoom();
    else if(gesture)setMode(gesture);
  },
  onMove(x,y){view.steer(x,y);},
  onStatus(state,message){
    const preview=state==='on' || state==='warming';
    cameraButton.setAttribute('aria-pressed',String(state!=='off'));
    cameraButton.querySelector('span').textContent=state==='off' ? 'Camera On' : state==='on' ? 'Camera Off' : 'Cancel Camera';
    zenCameraButton.querySelector('span').textContent=state==='loading' ? 'Cancel Camera' : 'Camera On';
    $('#camera-panel').hidden=!preview;
    cameraStandby.hidden=preview;
    cameraNotice.hidden=preview || !message;
    cameraNotice.textContent=message;
    if(state==='on')$('#gesture-label').textContent='Show your hand';
    if(state==='warming')$('#gesture-label').textContent=message;
    demoAt=performance.now()+5500;
    say(message || 'Camera off.');
  },
});

for(const button of modeButtons) button.addEventListener('click',()=>{setDemo(false);setMode(button.dataset.mode);});
zoomButton.addEventListener('click',()=>{setDemo(false);toggleZoom();});
for(const button of [cameraButton,zenCameraButton]){
  button.addEventListener('click',()=>{if(camera.busy)camera.stop();else camera.start();});
}
autoButton.addEventListener('click',()=>{
  setDemo(!demo);
  if(demo && camera.busy)say('Auto-Pilot will begin when the camera is off.');
});
photoButton.addEventListener('click',()=>{
  photosVisible=!photosVisible;
  memories.setVisible(photosVisible);
  photoButton.setAttribute('aria-pressed',String(photosVisible));
  photoButton.querySelector('span').textContent=photosVisible ? 'Hide Photos' : 'Show Photos';
  syncPressed();
});
uploadButton.addEventListener('click',()=>fileInput.click());
fileInput.addEventListener('change',()=>{
  const files=[...fileInput.files];
  fileInput.value='';
  if(!files.length)return;
  queueTreeUpdate(async()=>{
    say('Opening your photos…');
    if(viewingSharedTree)await openMyTree();
    const {added,failed,extra}=await memories.replace(files);
    if(!added){say('No photos could be opened. Try JPG, PNG, or WebP files.');return;}
    if(!photosVisible)photoButton.click();
    const notes=[`${added} ${added===1 ? 'memory' : 'memories'} added.`];
    if(failed)notes.push(`${failed} ${failed===1 ? 'file was' : 'files were'} unreadable.`);
    if(extra)notes.push('The tree has room for 12 photos.');
    localTree.photos=memories.getSources();
    try{await saveLocalTree({photos:localTree.photos});}
    catch{notes.push('This browser could not save the photos. They will remain in this tab until you leave or reload.');}
    say(notes.join(' '));
  });
});

function syncTreeButtons(){
  uploadButton.disabled=themeButton.disabled=personalTreeButton.disabled=updatingTree;
  shareButton.disabled=updatingTree || sharing;
}

function queueTreeUpdate(update){
  updatingTree=true;
  syncTreeButtons();
  const next=treeWork.then(update).catch(error=>{
    console.warn(error);
    say('The tree could not be updated. Please try again.');
  });
  treeWork=next;
  next.then(()=>{
    if(treeWork===next){updatingTree=false;syncTreeButtons();}
  });
}

function showSharedControls(shared){
  viewingSharedTree=shared;
  personalTreeButton.hidden=!shared;
  shareToast.hidden=true;
}

async function showLocalTree(){
  showSharedControls(false);
  setTheme(localTree.theme);
  await memories.showSources(localTree.photos);
  syncPressed();
}

async function openMyTree(){
  const url=new URL(location.href);
  url.hash='';
  history.replaceState(history.state,'',url);
  await showLocalTree();
}

async function showTreeFromAddress(){
  try{
    const shared=await readTreeHash(location.hash);
    if(shared){
      const key=Object.keys(THEME).find(id=>THEME[id].name===shared.theme);
      if(!key)throw new Error('Unknown shared theme.');
      showSharedControls(true);
      setTheme(key);
      await memories.showSources(shared.photos);
      if(!photosVisible)photoButton.click();
      syncPressed();
      say('Viewing a shared tree.');
      return;
    }
  }catch{
    await showLocalTree();
    say('This tree link could not be opened. Your own tree is shown.');
    return;
  }
  await showLocalTree();
}

personalTreeButton.addEventListener('click',()=>queueTreeUpdate(async()=>{await openMyTree();say('Your tree is back.');}));
addEventListener('hashchange',()=>queueTreeUpdate(showTreeFromAddress));
queueTreeUpdate(async()=>{
  try{
    const saved=await readLocalTree();
    if(Array.isArray(saved.photos))localTree.photos=saved.photos;
    if(Object.hasOwn(THEME,saved.theme))localTree.theme=saved.theme;
  }catch(error){console.warn('Could not read local tree storage.',error);}
  await showTreeFromAddress();
});

async function makeShareLink(theme, sources){
  const address=new URL(location.href);
  address.search='';
  address.hash=await createTreeHash(theme,sources);
  const long=address.href;
  // A loopback link works for local testing but has no publicly reachable destination.
  if(/^(localhost|.*\.localhost|127\..*|\[::1\]|0\.0\.0\.0)$/.test(address.hostname)){
    return {href:long,kind:'local'};
  }
  if(long.length>5000)return {href:long,kind:'long'};
  if(lastShortLink?.long===long)return {href:lastShortLink.short,kind:'short'};

  const service=new URL('https://is.gd/create.php');
  service.search=new URLSearchParams({format:'json',url:long});
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),4000);
  try{
    const response=await fetch(service,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(response.ok){
      const {shorturl}=await response.json();
      if(typeof shorturl==='string' && /^https:\/\/is\.gd\/[A-Za-z0-9_]{1,30}$/.test(shorturl)){
        lastShortLink={long,short:shorturl};
        return {href:shorturl,kind:'short'};
      }
    }
  }catch{
    // An unresponsive or CORS-blocked shortener still leaves us with the complete tree URL.
  }finally{clearTimeout(timeout);}
  return {href:long,kind:'fallback'};
}

async function copyLink(link){
  try{await navigator.clipboard.writeText(link);return true;}
  catch{return false;}
}

function copyWhileClickIsActive(linkPromise){
  // Passing a promise as the clipboard item also works in browsers that require the
  // write to start during the click, before the image encoding and network request.
  if(typeof ClipboardItem==='undefined' || !navigator.clipboard?.write)return Promise.resolve(false);
  const text=linkPromise.then(({href})=>new Blob([href],{type:'text/plain'}));
  text.catch(()=>{});
  try{return navigator.clipboard.write([new ClipboardItem({'text/plain':text})]).then(()=>true,()=>false);}
  catch{return Promise.resolve(false);}
}

function showShareResult(result, copied){
  shareResult=result;
  shareLink.value=result.href;
  const label=result.kind==='short' ? 'Short link' : result.kind==='local' ? 'Local preview link' : 'Full link';
  $('#share-message').textContent=`${label} ${copied ? 'copied.' : 'ready to copy.'}`;
  $('#share-note').textContent={
    local:'This link works on this device. Share from the hosted site to send it to others.',
    long:'The tree exceeds is.gd’s length limit.',
    fallback:'is.gd could not shorten this tree link.',
    short:'',
  }[result.kind];
  shareToast.hidden=false;
}

shareButton.addEventListener('click',async()=>{
  sharing=true;
  syncTreeButtons();
  shareToast.hidden=true;
  say('Making your tree link…');
  const link=makeShareLink(THEME[themeKey].name,memories.getSources());
  const writing=copyWhileClickIsActive(link);
  try{
    const result=await link;
    say('');
    showShareResult(result,false);
    if(await writing || await copyLink(result.href))$('#share-message').textContent=$('#share-message').textContent.replace('ready to copy.','copied.');
  }catch(error){
    console.warn(error);
    say('This browser could not make a tree link. Try a browser with WebP and gzip support.');
  }finally{
    sharing=false;
    syncTreeButtons();
  }
});

$('#copy-tree-link').addEventListener('click',async()=>{
  if(await copyLink(shareResult.href))showShareResult(shareResult,true);
  else{shareLink.focus();shareLink.select();$('#share-message').textContent='Press your device’s copy shortcut to copy the selected link.';}
});
$('#dismiss-share').addEventListener('click',()=>{shareToast.hidden=true;shareButton.focus();});

let lastPointerDown=null,lastTap=0;
function setZen(next){
  zen=next;
  document.body.classList.toggle('zen',zen);
  $('#hud').inert=zen;
  view.setZen(next);
  showThemeMenu(false);
  showMusicMenu(false);
  lastTap=0;
  if(!zen)zenButton.focus({preventScroll:true});
  else if(!cameraStandby.hidden)zenCameraButton.focus({preventScroll:true});
}
zenButton.title='Zen Mode (H or double-tap to return)';
zenButton.addEventListener('click',()=>setZen(true));
document.addEventListener('keydown',event=>{
  if(event.repeat || event.altKey || event.ctrlKey || event.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName))return;
  if(event.key.toLowerCase()==='h'||(event.key==='Escape'&&zen)){setZen(!zen);return;}
  if(event.key==='Escape'&&!themeMenu.hidden){showThemeMenu(false);themeButton.focus();return;}
  if(event.key==='Escape'&&!musicMenu.hidden){showMusicMenu(false);musicButton.focus();return;}
  if(event.key==='Escape'&&memories.zoomed){memories.close();syncPressed();}
});
stage.addEventListener('pointerdown',event=>{if(zen)lastPointerDown=[event.clientX,event.clientY];});
stage.addEventListener('pointerup',event=>{
  if(!zen || !lastPointerDown || Math.hypot(event.clientX-lastPointerDown[0],event.clientY-lastPointerDown[1])>10){lastTap=0;return;}
  const now=performance.now();
  if(lastTap && now-lastTap<390)setZen(false);
  else lastTap=now;
});
addEventListener('pagehide',()=>{if(camera.busy)camera.stop();});

const demoOrder=['tree','scatter','heart','greeting','zoom'];
let last=performance.now(), time=0;
function animate(now){
  const dt=Math.min((now-last)/1000,.05);
  last=now;
  time+=dt*(reducedMotion.matches ? .27 : 1);
  if(demo && !camera.busy && now>=demoAt){
    demoIndex=(demoIndex+1)%demoOrder.length;
    const next=demoOrder[demoIndex];
    if(next==='zoom'){
      setMode('tree');
      if(photosVisible)toggleZoom(false);
    }else setMode(next);
    demoAt=now+(next==='zoom' ? 4300 : 5600);
  }
  camera.update(now);
  view.update(dt,time);
  particles.update(dt,time,view.ratio,view.camera.aspect);
  memories.update(dt,time);
  view.render(dt);
  requestAnimationFrame(animate);
}

// Render once before clearing the loading message so startup errors surface in index.html.
animate(last);
$('#startup').hidden=true;
