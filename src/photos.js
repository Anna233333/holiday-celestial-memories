import * as THREE from 'three';
import { BASE, HEIGHT, TAU, treeRadius, seededRandom } from './particles.js';

const FRAME_COUNT = 12;
const SHARE_LIMIT = 4;
const THUMB_SIZE = 140;
const MAX_THUMB_BYTES = THUMB_SIZE * THUMB_SIZE * 4;
const MAX_SHARE_BYTES = 512 + SHARE_LIMIT * MAX_THUMB_BYTES;
const SITE_PATH = new URL('../', import.meta.url).pathname;
const SESSION_KEY = `holiday-tree-session:${SITE_PATH}`;
let databaseRequest;
const CARD_W = .62;
const CARD_H = .75;
const titles = ['Winter Solstice','Violet Hour','First Snow','Moonlit Pines','Fireside','Silent Lake','Pink Dusk','Snowfall','Northern Light','Alpine Glow','December Moon','Homecoming'];
const skies = [
  ['#16172f','#98758d','#f8b78d','#465575'], ['#15122c','#634c81','#e5a5bf','#4a3568'],
  ['#233041','#77929c','#e6cbbc','#4b6471'], ['#101c36','#47617e','#b2c6d9','#363d63'],
  ['#2b183a','#865367','#f4bb89','#70425c'], ['#15263f','#507680','#a5c4c2','#466776'],
  ['#281631','#9a587d','#ffc3a5','#76536d'], ['#25273e','#798da6','#dee6df','#677385'],
  ['#0b2937','#3c7978','#b8d7b1','#305d65'], ['#312034','#ae7565','#ffd3a2','#76505c'],
  ['#17182c','#4d5683','#c9b0d0','#423b64'], ['#362031','#9c6a78','#edb493','#624559'],
];

function cover(ctx, image, x, y, width, height) {
  const sw = image.naturalWidth || image.width;
  const sh = image.naturalHeight || image.height;
  const scale = Math.max(width/sw,height/sh);
  const cropW=width/scale, cropH=height/scale;
  ctx.drawImage(image,(sw-cropW)/2,(sh-cropH)/2,cropW,cropH,x,y,width,height);
}

// Small, original winter landscapes for the empty frames. No external photo service is needed.
function winterPrint(ctx, index, width, height) {
  const rng=seededRandom(513+index*133);
  const [top,horizon,light,mountain]=skies[index];
  const sky=ctx.createLinearGradient(0,0,0,height);
  sky.addColorStop(0,top);
  sky.addColorStop(.56,horizon);
  sky.addColorStop(.77,light);
  sky.addColorStop(1,mountain);
  ctx.fillStyle=sky;
  ctx.fillRect(0,0,width,height);
  const mx=width*(.32+rng()*.45), my=height*(.19+rng()*.24), mr=width*(.05+rng()*.037);
  const glow=ctx.createRadialGradient(mx,my,mr*.3,mx,my,mr*4);
  glow.addColorStop(0,light);glow.addColorStop(1,light+'00');
  ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
  ctx.fillStyle='#fff0d7';ctx.beginPath();ctx.arc(mx,my,mr,0,TAU);ctx.fill();
  for(let i=0;i<105;i++){
    ctx.fillStyle=`rgba(255,242,230,${rng()*.57})`;
    const r=.28+rng()**4*1.1;
    ctx.fillRect(rng()*width,rng()*height*.7,r,r);
  }
  for(let ridge=0;ridge<4;ridge++){
    ctx.fillStyle=[mountain,'#3c425d','#293349','#182237'][ridge];
    ctx.beginPath();ctx.moveTo(0,height);
    const y=height*(.55+ridge*.085);
    for(let x=-15;x<width+17;x+=9){
      const wave=Math.cos(x*.014+ridge*1.4)*height*.12 + Math.sin(x*.042-ridge)*height*.039;
      ctx.lineTo(x,y+wave+(rng()-.5)*height*.045);
    }
    ctx.lineTo(width,height);ctx.closePath();ctx.fill();
  }
  for(let i=0;i<18;i++){
    const x=rng()*width,y=height*(.83+rng()*.23),size=9+rng()**2*54;
    ctx.fillStyle=i%3 ? '#1d293d' : '#101b2d';
    for(let n=0;n<5;n++){
      const yy=y-size+n*size*.16;
      const w=size*(.11+n*.033);
      ctx.beginPath();ctx.moveTo(x,yy);ctx.lineTo(x-w,yy+size*.36);ctx.lineTo(x+w,yy+size*.36);ctx.fill();
    }
  }
  for(let i=0;i<7200;i++){
    ctx.fillStyle=i%2 ? '#fdf2eb13' : '#17132713';
    ctx.fillRect(rng()*width,rng()*height,1.15,1.15);
  }
}

function printTexture(index, photo) {
  const canvas=document.createElement('canvas');
  canvas.width=384;canvas.height=464;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#f6eddf';ctx.fillRect(0,0,384,464);
  ctx.strokeStyle='#d7ccc0';ctx.strokeRect(2,2,380,460);
  const width=344,height=354;
  ctx.save();ctx.translate(20,20);ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();
  if(photo) cover(ctx,photo,0,0,width,height); else winterPrint(ctx,index,width,height);
  ctx.restore();
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#55434e';ctx.font='italic 25px Georgia, serif';
  ctx.fillText(photo ? 'A favorite memory' : titles[index],192,413,340);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

function readPhoto(file) {
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(file);
    const image=new Image();
    image.onload=()=>{URL.revokeObjectURL(url);resolve(image);};
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('The image could not be decoded.'));};
    image.src=url;
  });
}

function openPhotoDatabase() {
  if (!databaseRequest) {
    databaseRequest = new Promise((resolve, reject) => {
      const request = indexedDB.open('holiday-celestial-memories', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('trees');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); databaseRequest = undefined; };
        resolve(db);
      };
    }).catch(error => { databaseRequest = undefined; throw error; });
  }
  return databaseRequest;
}

function sessionTreeKey() {
  // This ID survives a reload in the same tab. A new, independent tab gets its own tree.
  let id = sessionStorage.getItem(SESSION_KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, id);
  }
  return `${SITE_PATH}session:${id}`;
}

export async function readLocalTree() {
  const key = sessionTreeKey();
  const db = await openPhotoDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction('trees').objectStore('trees').get(key);
    request.onsuccess = () => resolve(request.result || {});
    request.onerror = () => reject(request.error);
  });
}

export async function saveLocalTree(changes) {
  const key = sessionTreeKey();
  const db = await openPhotoDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('trees', 'readwrite');
    const store = transaction.objectStore('trees');
    const current = store.get(key);
    // Merge changes in the same transaction so a theme save cannot race a photo save.
    current.onsuccess = () => store.put({ ...current.result, ...changes }, key);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error || new Error('Photo storage was interrupted.'));
  });
}

async function shareThumbnail(source) {
  const image = await readPhoto(source);
  // This detached canvas only makes the shared thumbnail. The saved original stays intact.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = THUMB_SIZE;
  cover(canvas.getContext('2d', { alpha: false }), image, 0, 0, THUMB_SIZE, THUMB_SIZE);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .5));
  if (blob?.type !== 'image/webp' || blob.size > MAX_THUMB_BYTES) {
    throw new Error('Could not create a WebP thumbnail.');
  }
  return blob;
}

function toBase64Url(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function createTreeHash(theme, sources) {
  const thumbnails = [];
  for (const source of sources.slice(0, SHARE_LIMIT)) thumbnails.push(await shareThumbnail(source));
  const header = JSON.stringify({ version: 1, theme, sizes: thumbnails.map(photo => photo.size) });
  const data = new Blob([header, '\n', ...thumbnails]);
  const gzip = await new Response(data.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  return `#tree=${toBase64Url(new Uint8Array(gzip))}`;
}

// Only accept square, thumbnail-sized WebP frames, even from a hand-edited link.
function isShareThumbnail(bytes) {
  const text = (offset, length) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  if (bytes.length < 30 || text(0, 4) !== 'RIFF' || text(8, 4) !== 'WEBP') return false;
  const kind = text(12, 4);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  if (view.getUint32(4, true) + 8 !== bytes.length) return false;
  if (kind === 'VP8 ') {
    return (view.getUint16(26, true) & 0x3fff) === THUMB_SIZE && (view.getUint16(28, true) & 0x3fff) === THUMB_SIZE;
  }
  if (kind === 'VP8L') {
    const dimensions = view.getUint32(21, true);
    return (dimensions & 0x3fff) + 1 === THUMB_SIZE && ((dimensions >> 14) & 0x3fff) + 1 === THUMB_SIZE;
  }
  return kind === 'VP8X' && !(bytes[20] & 2) &&
    view.getUint8(24) === THUMB_SIZE - 1 && view.getUint16(25, true) === 0 &&
    view.getUint8(27) === THUMB_SIZE - 1 && view.getUint16(28, true) === 0;
}

export async function readTreeHash(hash) {
  if (!hash.startsWith('#tree=')) return null;
  const encoded = hash.slice(6);
  if (encoded.length > Math.ceil((MAX_SHARE_BYTES + 1024) * 4 / 3) || !/^[\w-]+$/.test(encoded)) {
    throw new Error('Invalid tree link.');
  }
  const binary = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'));
  const gzip = Uint8Array.from(binary, char => char.charCodeAt(0));
  const reader = new Blob([gzip]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_SHARE_BYTES) {
      await reader.cancel();
      throw new Error('Tree link is too large.');
    }
    chunks.push(value);
  }
  const data = new Uint8Array(await new Blob(chunks).arrayBuffer());
  const boundary = data.indexOf(10);
  if (boundary < 0 || boundary >= 512) throw new Error('Invalid tree link header.');
  const { version, theme, sizes } = JSON.parse(new TextDecoder().decode(data.subarray(0, boundary)));
  if (version !== 1 || typeof theme !== 'string' || !Array.isArray(sizes) || sizes.length > SHARE_LIMIT ||
    sizes.some(size => !Number.isInteger(size) || size < 30 || size > MAX_THUMB_BYTES) ||
    boundary + 1 + sizes.reduce((sum, size) => sum + size, 0) !== data.length) {
    throw new Error('Invalid tree link contents.');
  }
  const photos = [];
  let offset = boundary + 1;
  for (const size of sizes) {
    const thumbnail = data.subarray(offset, offset + size);
    if (!isShareThumbnail(thumbnail)) throw new Error('Invalid tree link image.');
    photos.push(new Blob([thumbnail], { type: 'image/webp' }));
    offset += size;
  }
  return { theme, photos };
}

export function createPhotos(parent,camera) {
  const rng=seededRandom(488);
  const geo=new THREE.PlaneGeometry(CARD_W,CARD_H);
  const backMaterial=new THREE.MeshBasicMaterial({color:'#c4ada9',toneMapped:false});
  const cards=[];
  for(let i=0;i<FRAME_COUNT;i++){
    const t=.12+i*.066;
    const a=i*1.43+.74;
    const radius=treeRadius(t)+.29;
    const home=new THREE.Vector3(Math.sin(a)*radius,BASE+t*HEIGHT+.06,Math.cos(a)*radius);
    const lean=(rng()-.5)*.34;
    const angle=new THREE.Euler(-.075,a,lean,'YXZ');
    const rest=new THREE.Quaternion().setFromEuler(angle);
    const frame=new THREE.Group();
    const placeholder=printTexture(i);
    const material=new THREE.MeshBasicMaterial({map:placeholder,toneMapped:false});
    const front=new THREE.Mesh(geo,material);
    const back=new THREE.Mesh(geo,backMaterial);
    back.rotation.y=Math.PI;
    back.position.z=-.013;
    frame.add(front,back);
    frame.position.copy(home);
    frame.quaternion.copy(rest);
    parent.add(frame);
    cards.push({frame,material,placeholder,source:null,home,rest,lean,lastZoom:0,away:new THREE.Vector3(Math.sin(a)*(2.9+rng()*2.4),(rng()-.5)*5.2,Math.cos(a)*(2+rng()*1.7))});
  }

  let visible=true, mode='tree', focused=null, returning=false, zoomCount=0;
  const toCamera=new THREE.Vector3(), worldPos=new THREE.Vector3(), normal=new THREE.Vector3();
  const localCamera=new THREE.Quaternion(), inverseParent=new THREE.Quaternion(), worldRotation=new THREE.Quaternion();
  const target=new THREE.Vector3(), pose=new THREE.Quaternion(), tilt=new THREE.Quaternion();
  const zAxis=new THREE.Vector3(0,0,1);
  function close(){
    if(focused){focused=null;returning=true;}
  }
  function setCardPhoto(card, source, texture = card.placeholder) {
    if (card.material.map !== card.placeholder) card.material.map.dispose();
    card.material.map = texture;
    card.source = source;
    card.lastZoom = 0;
  }
  return {
    setMode(next){mode=next;close();},
    setVisible(next){visible=next;if(!visible)close();},
    close,
    getSources() { return cards.map(card => card.source).filter(Boolean); },
    async showSources(sources) {
      close();
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const source = sources[i] ?? null;
        if (source === card.source) continue;
        try {
          const texture = source ? printTexture(i, await readPhoto(source)) : card.placeholder;
          setCardPhoto(card, source, texture);
        } catch {
          setCardPhoto(card, null);
        }
      }
    },
    get zoomed(){return focused!==null;},
    toggleZoom(){
      if(focused){close();return 'closed';}
      if(!visible)return 'hidden';
      const candidates=cards.filter(({frame})=>{
        frame.getWorldPosition(worldPos);
        frame.getWorldQuaternion(worldRotation);
        normal.copy(zAxis).applyQuaternion(worldRotation);
        toCamera.subVectors(camera.position,worldPos).normalize();
        return normal.dot(toCamera)>.12;
      });
      if(!candidates.length)return 'no-front';
      // Prefer unseen cards, then the card that has waited longest to be seen again.
      const oldestZoom=Math.min(...candidates.map(card=>card.lastZoom));
      const choices=candidates.filter(card=>card.lastZoom===oldestZoom);
      focused=choices[Math.floor(Math.random()*choices.length)];
      focused.lastZoom=++zoomCount;
      returning=false;
      return 'opened';
    },
    async replace(files){
      let added=0,failed=0;
      for(const file of files){
        if(added>=FRAME_COUNT)break;
        try{
          const photo=await readPhoto(file);
          const card=cards[added];
          const texture=printTexture(added,photo);
          // IndexedDB keeps the original file bytes, including images larger than the Polaroid texture.
          setCardPhoto(card, file.slice(0, file.size, file.type), texture);
          added++;
        }catch{failed++;}
      }
      return {added,failed,extra:files.length-added-failed};
    },
    update(dt,time){
      const smooth=1-Math.exp(-dt*(returning ? 5.8 : 4.2));
      parent.getWorldQuaternion(inverseParent).invert();
      localCamera.copy(inverseParent).multiply(camera.quaternion);
      const aspect=camera.aspect;
      const compact=THREE.MathUtils.clamp(aspect*1.85,.63,1);
      for(let i=0;i<cards.length;i++){
        const card=cards[i];
        const {frame,home,rest,away,lean}=card;
        let scale=1;
        if(card===focused){
          const depth=3.45;
          // Unproject the screen center at a fixed camera-space depth, including the view offset.
          target.set(0,.035,.25).unproject(camera).sub(camera.position);
          toCamera.copy(zAxis).applyQuaternion(camera.quaternion).negate();
          target.multiplyScalar(depth/target.dot(toCamera)).add(camera.position);
          parent.worldToLocal(target);
          pose.copy(localCamera);
          const viewHeight=2*depth*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5));
          scale=Math.min(viewHeight*.65/CARD_H,viewHeight*aspect*.70/CARD_W);
        }else if(mode==='tree'){
          target.copy(home);pose.copy(rest);
        }else{
          pose.copy(localCamera).multiply(tilt.setFromAxisAngle(zAxis,lean));
          if(mode==='scatter'){
            target.copy(away).multiplyScalar(compact);
            target.y+=Math.sin(time*.8+i)*.22;
          }else if(mode==='heart'){
            target.set((i%4-1.5)*.70*compact,(1-Math.floor(i/4))*.83-.04,1.44);
            pose.copy(localCamera);
            scale=.87;
          }else{
            const angle=i*TAU/FRAME_COUNT+time*.35;
            target.set(Math.cos(angle)*3.69*compact,Math.sin(angle)*2.70,.78+Math.sin(angle+i)*.21);
            scale=.70;
          }
        }
        if(!visible)scale=0;
        frame.position.lerp(target,smooth);
        frame.quaternion.slerp(pose,smooth);
        frame.scale.setScalar(THREE.MathUtils.lerp(frame.scale.x,scale,smooth));
        frame.visible=frame.scale.x>.016;
      }
    },
  };
}
