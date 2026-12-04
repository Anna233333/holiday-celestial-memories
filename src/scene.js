import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BASE, HEIGHT, TAU, THEME, treeRadius, seededRandom, makePoints, colorPoints } from './particles.js';

function atmosphere(scene) {
  const material = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { sky: { value: new THREE.Color() }, tint: { value: new THREE.Color() }, rose: { value: new THREE.Color() }, center: { value: .63 }, aspect: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy, .999, 1.);}`,
    fragmentShader: `
      varying vec2 vUv;
      uniform vec3 sky, tint, rose;
      uniform float center, aspect;
      float hash(vec2 x){return fract(sin(dot(x,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      float cloud(vec2 p){return .55*noise(p)+.27*noise(p*2.07)+.13*noise(p*4.18)+.05*noise(p*8.39);}
      void main(){
        vec2 p=vec2((vUv.x-center)*aspect,vUv.y-.45);
        float mist=cloud(p*4.8+vec2(5.3,3.7));
        float haze=exp(-dot(p*vec2(1.6,2.4),p*vec2(1.6,2.4))) * (.22 + .78*mist*mist);
        vec2 lane=vec2(p.x+.12,p.y+.16-.26*p.x);
        float drift=exp(-abs(lane.y)*8.)*exp(-abs(lane.x)*2.2)*pow(cloud(lane*7.+vec2(12.,2.)),2.);
        vec3 color=sky + tint*(.16*haze + .12*drift) + rose*(.043*drift + .038*haze);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  scene.add(sky);
  return material.uniforms;
}

function vortexMist(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const stamp = glowTexture();
  ctx.globalCompositeOperation = 'lighter';
  const rand = seededRandom(81);
  for (let i=0; i<420; i++) {
    const radius = 14 + rand()*212;
    const angle = i%5*TAU/5 + radius*.037 + (rand()-.5)*.67;
    const size = 19 + rand()*72;
    ctx.globalAlpha = .037*(1-radius/245);
    ctx.drawImage(stamp.image,256+radius*Math.cos(angle)-size/2,256+radius*Math.sin(angle)-size/2,size,size);
  }
  ctx.globalAlpha = .18;
  ctx.drawImage(stamp.image,187,187,138,138);
  stamp.dispose();
  const material = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(20,20),material);
  plane.rotation.x = -Math.PI*.5;
  plane.position.y = BASE-.19;
  plane.renderOrder = -1;
  scene.add(plane);
  return plane;
}

function ambientPoints(scene) {
  const rng = seededRandom(221);
  const snowCount = 375, starCount = 1620, floorCount = 9300;
  function field(count, sample, opacity) {
    const p = new Float32Array(count*3), s = new Float32Array(count), seeds = new Float32Array(count);
    for (let i=0; i<count; i++) {
      const [x,y,z,size] = sample(i);
      p.set([x,y,z],i*3);
      s[i] = size;
      seeds[i] = rng();
    }
    const points = makePoints(p, s, seeds, opacity);
    scene.add(points);
    return points;
  }
  const stars = field(starCount, () => {
    const y = rng()*2-1, angle = rng()*TAU, r = 35 + rng()*12;
    const h = Math.sqrt(1-y*y)*r;
    return [h*Math.cos(angle), y*r, h*Math.sin(angle), 2.2+rng()**4*10];
  }, .52);
  const snow = field(snowCount, () => [(rng()-.5)*22,(rng()-.5)*15,(rng()-.5)*23,1.5+rng()**4*4.0], .37);
  const floor = field(floorCount, i => {
    const r = .3 + rng() ** .72 * 10;
    const arm = (i % 5) * TAU/5 + r * .75;
    const theta = arm + (rng()+rng()-1) * (1.18 + .21*r);
    const size = (1.3 + rng()**4*4.4) * (1.02 - .026*r);
    return [r*Math.cos(theta),BASE-.16+(rng()-.5)*(.06+r*.04),r*Math.sin(theta),size];
  }, .55);
  const snowPosition = snow.geometry.attributes.position;
  return {
    setTheme(theme) {
      colorPoints(stars, [theme.palette[2], '#a5a0bb','#fdf5ff'], i=>i, .71);
      colorPoints(snow, ['#f4ecff',theme.palette[2]], i=>i, .62);
      colorPoints(floor, [theme.palette[0],theme.palette[1],theme.palette[2],theme.ribbon,theme.palette[3]], i=>i, .57);
    },
    update(dt,time,ratio) {
      for (const points of [stars,snow,floor]) {
        points.material.uniforms.time.value = time;
        points.material.uniforms.pixelRatio.value = ratio;
      }
      for (let i=0; i<snowCount; i++) {
        const y = snowPosition.array[i*3+1] - dt * (.25 + (i%7)*.11);
        snowPosition.array[i*3+1] = y < -7.5 ? y + 15 : y;
        snowPosition.array[i*3] += Math.sin(time*.8+i) * dt * .09;
      }
      snowPosition.needsUpdate = true;
      floor.rotation.y = time * .063;
    },
  };
}

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(64,64,0,64,64,64);
  glow.addColorStop(0,'#fff');
  glow.addColorStop(.16,'#ffffff99');
  glow.addColorStop(.42,'#ffffff2d');
  glow.addColorStop(1,'#ffffff00');
  ctx.fillStyle = glow;
  ctx.fillRect(0,0,128,128);
  return new THREE.CanvasTexture(canvas);
}

function decorations(root) {
  const rng = seededRandom(970);
  const ornamentMaterials = Array.from({length:4}, () => new THREE.MeshStandardMaterial({metalness:.6,roughness:.27,emissiveIntensity:.16}));
  const brass = new THREE.MeshStandardMaterial({color:'#e9c68a',metalness:.58,roughness:.31,emissive:'#75431a',emissiveIntensity:.15});
  const sphere = new THREE.SphereGeometry(1, 18, 12);
  const cap = new THREE.CylinderGeometry(.26,.31,.22,10);
  const ornaments = [];
  for (let i=0; i<49; i++) {
    const t = .035 + (i/49)*.89;
    const angle = i * 2.39996 + rng()*.68;
    const r = treeRadius(t) + .035;
    const size = .068 + rng()*.086;
    const home = new THREE.Vector3(Math.cos(angle)*r, BASE+t*HEIGHT, Math.sin(angle)*r);
    const ornament = new THREE.Group();
    const body = new THREE.Mesh(sphere,ornamentMaterials[i%4]);
    const hook = new THREE.Mesh(cap,brass);
    body.scale.setScalar(size);
    hook.scale.setScalar(size);
    hook.position.y = size*1.03;
    ornament.add(body,hook);
    ornament.position.copy(home);
    root.add(ornament);
    ornaments.push({object:ornament,home,away:new THREE.Vector3(Math.cos(angle)*(3.0+rng()*2.3), (rng()-.5)*5.3, Math.sin(angle)*(1.5+rng()*2.2))});
  }

  const gifts = new THREE.Group();
  const cube = new THREE.BoxGeometry(1,1,1);
  for (let i=0; i<9; i++) {
    const angle = i * TAU/9 + .36;
    const r = 2.08 + rng()*.86;
    const width = .34+rng()*.34, depth = width * (.72+rng()*.35), height = width*(.63+rng()*.6);
    const box = new THREE.Group();
    const part = (size, at, material) => {
      const mesh = new THREE.Mesh(cube, material);
      mesh.scale.set(...size);
      mesh.position.set(...at);
      box.add(mesh);
    };
    part([width,height,depth],[0,height/2,0],ornamentMaterials[(i+1)%4]);
    part([width+.03,.075,depth+.03],[0,height-.023,0],ornamentMaterials[(i+1)%4]);
    part([width+.04,.012,depth*.17],[0,height+.021,0],brass);
    part([width*.16,.013,depth+.04],[0,height+.023,0],brass);
    part([width*.16,height,.013],[0,height/2,depth/2+.009],brass);
    part([.013,height,depth*.17],[width/2+.009,height/2,0],brass);
    part([width*.16,height,.013],[0,height/2,-depth/2-.009],brass);
    part([.013,height,depth*.17],[-width/2-.009,height/2,0],brass);
    for (const sign of [-1,1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(width*.16,.014,6,17),brass);
      loop.scale.y = .56;
      loop.rotation.z = sign*.42;
      loop.position.set(sign*width*.143,height+.078,0);
      box.add(loop);
    }
    box.position.set(r*Math.cos(angle),BASE-.12,r*Math.sin(angle));
    box.rotation.y = angle + rng();
    gifts.add(box);
  }
  root.add(gifts);

  const ribbon = new THREE.Group();
  const positions = [], indices = [], spiral = [];
  for (let i=0; i<=630; i++) {
    const t = i/630;
    const angle = TAU*5.5*t + .64;
    const r = 2.75*(1-t)**.9+.067;
    const y = BASE+.13+t*(HEIGHT-.15);
    const x = r*Math.cos(angle), z = r*Math.sin(angle);
    spiral.push(new THREE.Vector3(x,y,z), new THREE.Vector3(x*1.006,y-.033,z*1.006));
    positions.push(x,y+.045*(1-t),z,x*1.010,y-.049*(1-t),z*1.010);
    if (i) { const p = i*2; indices.push(p-2,p-1,p,p-1,p+1,p); }
  }
  const ribbonGeometry = new THREE.BufferGeometry();
  ribbonGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  ribbonGeometry.setIndex(indices);
  const ribbonMaterial = new THREE.MeshBasicMaterial({side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.55});
  ribbon.add(new THREE.Mesh(ribbonGeometry,ribbonMaterial));
  const ribbonSizes = new Float32Array(spiral.length);
  const ribbonSeeds = new Float32Array(spiral.length);
  for(let i=0;i<spiral.length;i++) { ribbonSizes[i]=2.0+rng()**2*3.1; ribbonSeeds[i]=rng(); }
  const ribbonLights = makePoints(new Float32Array(spiral.flatMap(p=>p.toArray())),ribbonSizes,ribbonSeeds,.94);
  ribbon.add(ribbonLights);
  root.add(ribbon);

  const starGroup = new THREE.Group();
  starGroup.position.set(0,BASE+HEIGHT+.39,0);
  const shape = new THREE.Shape();
  for(let i=0;i<10;i++) {
    const phi = Math.PI/2 + i*Math.PI/5;
    const r = i%2 ? .186 : .42;
    if(i===0) shape.moveTo(Math.cos(phi)*r,Math.sin(phi)*r);
    else shape.lineTo(Math.cos(phi)*r,Math.sin(phi)*r);
  }
  shape.closePath();
  const starMaterial = new THREE.MeshStandardMaterial({metalness:.32,roughness:.24,emissiveIntensity:1.35});
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.061,bevelEnabled:true,bevelThickness:.013,bevelSize:.016,bevelSegments:2,steps:1}),starMaterial);
  starGroup.add(star);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture(),transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false}));
  glow.position.z = -.055;
  glow.scale.set(2.25,2.25,1);
  starGroup.add(glow);
  root.add(starGroup);

  let treeAmount = 1, ornamentAmount = 1;
  return {
    setTheme(theme) {
      ornamentMaterials.forEach((material,i)=>{material.color.set(theme.metals[i]); material.emissive.set(theme.metals[i]);});
      ribbonMaterial.color.set(theme.ribbon).multiplyScalar(.93);
      colorPoints(ribbonLights,[theme.ribbon,'#fff8ef'],i=>i%7===0 ? 1 : 0,1.06);
      brass.color.set(theme.star === '#edfbff' ? '#aee1f0' : '#e9c68a');
      starMaterial.color.set(theme.star);
      starMaterial.emissive.set(theme.star);
      glow.material.color.set(theme.star);
    },
    update(dt,time,ratio,mode) {
      const lerp = 1-Math.exp(-dt*4.2);
      treeAmount += ((mode==='tree' ? 1 : 0)-treeAmount)*lerp;
      ornamentAmount += ((mode==='tree' || mode==='scatter' ? 1 : 0)-ornamentAmount)*lerp;
      for(const {object,home,away} of ornaments) {
        object.position.lerp(mode==='tree' ? home : away,lerp);
        object.scale.setScalar(ornamentAmount);
        object.visible = ornamentAmount>.012;
      }
      for(const item of [gifts,starGroup]) {
        item.visible=treeAmount>.015;
        item.scale.setScalar(treeAmount);
      }
      star.rotation.y=.21*Math.sin(time*.8);
      glow.material.opacity=.39+.07*Math.sin(time*1.7);
      ribbon.visible=treeAmount>.015;
      ribbonMaterial.opacity=treeAmount*.42;
      ribbonLights.material.uniforms.opacity.value=treeAmount*.84;
      ribbonLights.material.uniforms.time.value=time;
      ribbonLights.material.uniforms.pixelRatio.value=ratio;
    },
  };
}

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setClearColor(THEME.aurora.sky);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(37,1,.1,110);
  camera.position.set(0,1.35,13.3);
  const controls = new OrbitControls(camera,renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 5.2;
  controls.maxDistance = 29;
  controls.minPolarAngle = .28;
  controls.maxPolarAngle = Math.PI*.52;
  controls.target.set(0,.13,0);
  controls.update();

  const background = atmosphere(scene);
  const mist = vortexMist(scene);
  const ambient = ambientPoints(scene);
  scene.add(new THREE.HemisphereLight('#f3e4ff','#aa638e',1.75));
  const key = new THREE.DirectionalLight('#fff1dd',3.25);
  key.position.set(-4,7,5);
  const rim = new THREE.DirectionalLight('#b078ff',2.35);
  rim.position.set(4,2,-5);
  scene.add(key,rim);
  const sculpture = new THREE.Group();
  scene.add(sculpture);
  const ornaments = decorations(sculpture);
  let composer, bloom, output, ratio=1, width=1, height=1, zen=false, mode='tree';
  let handX=0, handY=0, spin=0, shift=0, vertical=0;
  let dragging=false;
  controls.addEventListener('start',()=>{dragging=true;});
  controls.addEventListener('end',()=>{dragging=false;});

  function frame(instant = false, dt = 0) {
    const desired = zen || width<=760 ? 0 : mode==='tree' ? .128 : .106;
    const mobile = width <= 760;
    const upper = Math.min(height*.31, mobile ? width<380 ? 167 : 153 : 48);
    const lower = Math.min(height*.31, mobile ? width<415 ? 165 : width<500 ? 144 : 106 : width<=1260 ? 130 : 92);
    const desiredY = zen ? 0 : (upper-lower)/(2*height);
    const smooth = instant ? 1 : 1-Math.exp(-dt*4);
    shift += (desired-shift)*smooth;
    vertical += (desiredY-vertical)*smooth;
    const viewportHalfHeight = zen ? 4.42 : Math.max(mobile ? 4.42 : 5.2,4.28*height/(height-upper-lower));
    const fov = THREE.MathUtils.radToDeg(2*Math.atan(Math.max(viewportHalfHeight,2.82/(width/height))/13.35));
    camera.fov += (fov-camera.fov)*smooth;
    camera.setViewOffset(width,height,-width*shift,-height*vertical,width,height);
    background.center.value=.5+shift;
  }

  function resize() {
    width = Math.max(1,container.clientWidth);
    height = Math.max(1,container.clientHeight);
    ratio = Math.min(devicePixelRatio || 1, width > 760 ? 1.55 : 1.35);
    const aspect = width/height;
    frame(true);
    background.aspect.value=aspect;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width,height,false);
    if(composer) { composer.setPixelRatio(ratio*.76); composer.setSize(width,height); }
  }
  addEventListener('resize',resize);
  resize();

  function disableBloom(error) {
    console.warn('Bloom unavailable. Continuing with direct rendering.', error);
    composer?.dispose();
    bloom?.dispose();
    output?.dispose();
    composer=undefined;
  }

  // Optional imports keep the direct renderer available even if a bloom addon fails to load.
  Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'),
    import('three/addons/postprocessing/OutputPass.js'),
  ]).then(([{EffectComposer},{RenderPass},{UnrealBloomPass},{OutputPass}]) => {
    if (!renderer.extensions.has('EXT_color_buffer_float')) return;
    composer=new EffectComposer(renderer);
    bloom=new UnrealBloomPass(new THREE.Vector2(width,height),.40,.40,.88);
    output=new OutputPass();
    composer.addPass(new RenderPass(scene,camera));
    composer.addPass(bloom);
    composer.addPass(output);
    resize();
  }).catch(disableBloom);

  return {
    scene,camera,sculpture,
    get ratio(){return ratio;},
    setMode(next){mode=next;},
    setZen(next){zen=next;},
    steer(x,y){handX=x; handY=y;},
    setTheme(theme){
      background.sky.value.set(theme.sky);
      background.tint.value.set(theme.accents[1]);
      background.rose.value.set(theme.palette[0]);
      mist.material.color.set(theme.accents[1]);
      rim.color.set(theme.accents[1]);
      ambient.setTheme(theme);
      ornaments.setTheme(theme);
    },
    update(dt,time){
      controls.update(dt);
      frame(false,dt);
      const lerp=1-Math.exp(-dt*3.4);
      if(mode==='tree' && !dragging) spin+=dt*.075;
      const aligned = mode==='heart' || mode==='greeting';
      let yaw = spin + handX*.83;
      if(aligned){
        const facing=Math.atan2(camera.position.x-controls.target.x,camera.position.z-controls.target.z);
        yaw=sculpture.rotation.y+Math.atan2(Math.sin(facing-sculpture.rotation.y),Math.cos(facing-sculpture.rotation.y));
        // Keep the resting angle close to the screen-facing poses after many rotations.
        spin=yaw;
      }
      sculpture.rotation.x+=(handY*.29-sculpture.rotation.x)*lerp;
      sculpture.rotation.y+=(yaw-sculpture.rotation.y)*lerp;
      mist.rotation.z=time*.063;
      ambient.update(dt,time,ratio);
      ornaments.update(dt,time,ratio,mode);
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
    },
    render(dt){
      if(composer){try{composer.render(dt);return;}catch(error){disableBloom(error);}}
      renderer.render(scene,camera);
    },
  };
}
