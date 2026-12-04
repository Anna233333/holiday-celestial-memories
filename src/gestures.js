const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const fingers = [[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
const edges = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,9],[9,13],[13,17],[0,17],...fingers.flatMap(([a,b,c,d])=>[[a,b],[b,c],[c,d]])];
export const gestureNames = { tree:'Closed fist', scatter:'Open palm', zoom:'Thumb–index pinch', heart:'Heart detected', greeting:'Peace sign' };

function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y,(a.z-b.z)*.52);}

function jointAngle(a,b,c){
  const ab=[a.x-b.x,a.y-b.y,(a.z-b.z)*.65];
  const cb=[c.x-b.x,c.y-b.y,(c.z-b.z)*.65];
  const dot=ab.reduce((sum,value,i)=>sum+value*cb[i],0);
  return Math.acos(Math.max(-1,Math.min(1,dot/(Math.hypot(...ab)*Math.hypot(...cb)||1))));
}

function extension(hand,[mcp,pip,dip,tip]){
  return jointAngle(hand[mcp],hand[pip],hand[dip])>2.64 && jointAngle(hand[pip],hand[dip],hand[tip])>2.48 && distance(hand[0],hand[tip])>distance(hand[0],hand[pip])*1.13;
}

function crossesAtFingertips(hand, palm){
  const thumbStart=hand[3], thumbTip=hand[4];
  const indexStart=hand[7], indexTip=hand[8];
  const tx=thumbTip.x-thumbStart.x, ty=thumbTip.y-thumbStart.y;
  const ix=indexTip.x-indexStart.x, iy=indexTip.y-indexStart.y;
  const thumbLength=Math.hypot(tx,ty), indexLength=Math.hypot(ix,iy);
  const cross=tx*iy-ty*ix;
  if(Math.abs(cross)<=thumbLength*indexLength*.34)return false;

  // A finger heart has a visible X, with both tips extending past the intersection.
  const dx=indexStart.x-thumbStart.x, dy=indexStart.y-thumbStart.y;
  const alongThumb=(dx*iy-dy*ix)/cross;
  const alongIndex=(dx*ty-dy*tx)/cross;
  const margin=palm*.04;
  if(alongThumb<=0 || alongIndex<=0 || (1-alongThumb)*thumbLength<margin || (1-alongIndex)*indexLength<margin)return false;

  const thumbZ=thumbStart.z+alongThumb*(thumbTip.z-thumbStart.z);
  const indexZ=indexStart.z+alongIndex*(indexTip.z-indexStart.z);
  const tipGap=Math.hypot(thumbTip.x-indexTip.x,thumbTip.y-indexTip.y);
  return tipGap>palm*.11 && Math.abs(thumbZ-indexZ)<palm*.28;
}

// Landmark poses are normalized by palm size so they work at different distances from the camera.
export function classifyGesture(rawHands, aspect=1){
  const hands=rawHands.map(points=>points.map(p=>({x:p.x*aspect,y:p.y,z:(p.z||0)*aspect})));
  if(hands.length===2){
    const [a,b]=hands;
    const scale=(distance(a[0],a[9])+distance(b[0],b[9]))/2;
    const thumbMid={x:(a[4].x+b[4].x)/2,y:(a[4].y+b[4].y)/2,z:0};
    const indexMid={x:(a[8].x+b[8].x)/2,y:(a[8].y+b[8].y)/2,z:0};
    if(scale>.02 && distance(a[8],b[8])<scale*.58 && distance(a[4],b[4])<scale*.57 &&
      distance(thumbMid,indexMid)>scale*.47 && distance(a[0],b[0])>scale*.9 &&
      jointAngle(a[5],a[6],a[8])<2.88 && jointAngle(b[5],b[6],b[8])<2.88) return 'heart';
  }
  for(const hand of hands){
    const palm=distance(hand[0],hand[9]);
    if(palm<.02)continue;
    const [index,middle,ring,pinky]=fingers.map(finger=>extension(hand,finger));
    const touch=distance(hand[4],hand[8])/palm;
    const pinch=touch<.27 && distance(hand[8],hand[5])>palm*.39;
    if(!middle && !ring && !pinky && touch<.49 && crossesAtFingertips(hand,palm)) return 'heart';
    if(pinch) return 'zoom';
    if(index && middle && !ring && !pinky) return 'greeting';
    if(index && middle && ring && pinky) return 'scatter';
    if(!index && !middle && !ring && !pinky && distance(hand[8],hand[5])<palm*.64) return 'tree';
  }
  return null;
}

function draw(view, hands){
  const ctx=view.getContext('2d');
  const {width,height}=view;
  ctx.clearRect(0,0,width,height);
  ctx.lineWidth=Math.max(2,width*.004);
  ctx.lineCap='round';
  ctx.strokeStyle='#ffcc76';
  ctx.fillStyle='#ffeac4';
  ctx.shadowColor='#a9692c';
  ctx.shadowBlur=6;
  for(const points of hands){
    ctx.beginPath();
    for(const [a,b] of edges){
      ctx.moveTo(points[a].x*width,points[a].y*height);
      ctx.lineTo(points[b].x*width,points[b].y*height);
    }
    ctx.stroke();
    for(const point of points){
      ctx.beginPath();ctx.arc(point.x*width,point.y*height,Math.max(2,width*.005),0,Math.PI*2);ctx.fill();
    }
  }
}

function cameraMessage(error){
  switch(error.name){
    case 'NotAllowedError': return 'Camera access was denied. Allow it in your browser’s site settings to use gestures.';
    case 'NotFoundError': return 'No camera was found. You can still use the scene buttons.';
    case 'NotReadableError': return 'The camera is busy or unavailable. Close other camera apps and try again.';
    default: return 'Hand tracking couldn’t start. Check your connection and try Camera On again.';
  }
}

export function createGestureCamera({video,overlay,onGesture,onMove,onStatus}){
  let landmarker,modelRequest,stream,epoch=0,active=false,pending=false;
  let lastVideo=-1,lastRun=0,candidate=null,candidateSince=0,stable=null;

  async function loadModel(){
    if(!modelRequest){
      modelRequest=(async()=>{
        const {FilesetResolver,HandLandmarker}=await import(`${VISION}/vision_bundle.mjs`);
        const files=await FilesetResolver.forVisionTasks(`${VISION}/wasm`);
        const options={runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.55,minHandPresenceConfidence:.52,minTrackingConfidence:.55};
        try{return await HandLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:MODEL,delegate:'GPU'}});}
        catch{return await HandLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:MODEL,delegate:'CPU'}});}
      })().catch(error=>{modelRequest=undefined;throw error;});
    }
    return modelRequest;
  }

  function stop(message=''){
    epoch++;
    stream?.getTracks().forEach(track=>track.stop());
    stream=undefined;
    video.pause();
    video.srcObject=null;
    draw(overlay,[]);
    active=false;
    pending=false;
    lastVideo=-1;
    candidate=stable=null;
    onMove(0,0);
    onStatus('off',message);
  }

  async function start(){
    if(active || pending)return;
    if(!window.isSecureContext || !navigator.mediaDevices?.getUserMedia){
      onStatus('off','Camera gestures require HTTPS or a localhost preview.');
      return;
    }
    const request=++epoch;
    pending=true;
    onStatus('loading','Allow camera access to enable gestures.');
    try{
      const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480}}});
      if(request!==epoch){media.getTracks().forEach(track=>track.stop());return;}
      stream=media;
      for(const track of media.getTracks())track.addEventListener('ended',()=>{if(request===epoch)stop('The camera disconnected.');},{once:true});
      video.srcObject=media;
      await video.play();
      if(request!==epoch)return;
      onStatus('warming','Loading hand tracking…');
      landmarker=await loadModel();
      if(request!==epoch)return;
      overlay.width=video.videoWidth;
      overlay.height=video.videoHeight;
      active=true;
      pending=false;
      onStatus('on','Camera ready. Hold a gesture briefly.');
    }catch(error){
      if(request!==epoch)return;
      console.warn(error);
      stop(cameraMessage(error));
    }
  }

  return {
    get busy(){return active || pending;},
    start,stop,
    update(now){
      if(!active || video.readyState<2 || video.currentTime===lastVideo || now-lastRun<54)return;
      lastRun=now;lastVideo=video.currentTime;
      let hands;
      try{hands=landmarker.detectForVideo(video,now).landmarks;}
      catch(error){console.warn(error);stop('Hand tracking stopped. Turn the camera on to retry.');return;}
      draw(overlay,hands);
      const next=classifyGesture(hands,video.videoWidth/video.videoHeight);
      if(next!==candidate){candidate=next;candidateSince=now;}
      const holdTime=candidate==='heart' ? 380 : candidate===null ? 125 : 210;
      if(stable!==candidate && now-candidateSince>holdTime){
        stable=candidate;
        onGesture(stable);
      }
      if(stable==='scatter' && next==='scatter' && hands.length){
        const palm=hands.find(hand=>classifyGesture([hand],video.videoWidth/video.videoHeight)==='scatter')?.[9];
        if(palm){onMove((.5-palm.x)*1.85,(palm.y-.5)*1.65);return;}
      }
      onMove(0,0);
    },
  };
}
