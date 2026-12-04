import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const BASE = -3.05;
export const HEIGHT = 6.25;
export const THEME = {
  aurora: { name: 'Pastel Aurora Nebula', sky: '#05030a', palette: ['#ed9ed2','#bb8ef7','#a8ccff','#ffe0aa','#fff1fd'], accents: ['#e8bdf3','#9c6bce'], metals: ['#e6a6c3','#c7a4ee','#c5d9fd','#edcb9a'], ribbon: '#fbd6f8', star: '#ffe4b7' },
  plum: { name: 'Midnight Plum & Gold', sky: '#090412', palette: ['#7135a3','#9069ee','#d4aafa','#eee6ff','#ffffff'], accents: ['#d6bafa','#8954cb'], metals: ['#caa05b','#8d234d','#b98658','#d9b777'], ribbon: '#ffffff', star: '#fffaff' },
  emerald: { name: 'Grand Luxury Emerald', sky: '#01130e', palette: ['#24a178','#5bca97','#e4b56a','#dc526b','#ffe6b5'], accents: ['#f0cc8f','#389875'], metals: ['#217c5f','#c92e49','#edcb83','#b49963'], ribbon: '#ffdc91', star: '#fff0b4' },
  frost: { name: 'Frosted Stardust', sky: '#040914', palette: ['#829bce','#85dffa','#b8d5ff','#e5efff','#ffffff'], accents: ['#b4e5ff','#598bcf'], metals: ['#bfcee7','#58a5c2','#e0e8f2','#748bc8'], ribbon: '#c9faff', star: '#edfbff' },
};

// A repeatable seed keeps the sculpture and its alternate shapes consistent on reload.
export function seededRandom(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function treeRadius(t) {
  const tier = (t * 9) % 1;
  return 2.72 * (1 - t) ** 0.88 * (1 - tier * .18) + .055;
}

function greetingPixels() {
  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 208;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 97px Georgia, serif';
  ctx.fillText('Merry', 220, 57, 384);
  ctx.font = '76px Georgia, serif';
  ctx.fillText('Christmas', 220, 151, 400);
  const pixels = ctx.getImageData(0, 0, 440, 208).data;
  const points = [];
  for (let y = 0; y < 208; y += 2) {
    for (let x = 0; x < 440; x += 2) {
      if (pixels[(y * 440 + x) * 4 + 3] > 120) points.push([(x - 220) / 74, (104 - y) / 74]);
    }
  }
  return points;
}

export function makePoints(positions, sizes, seeds, opacity = 1) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(positions.length), 3));
  geometry.setAttribute('pointSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, pixelRatio: { value: 1 }, opacity: { value: opacity } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: `
      attribute float pointSize;
      attribute float seed;
      uniform float time, pixelRatio;
      varying vec3 vColor;
      varying float vLight, vShape;
      void main() {
        vColor = color;
        vShape = step(.972, seed);
        vLight = .66 + .34 * sin(time * (1.05 + seed * 2.5) + seed * 91.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(pointSize * pixelRatio * (12.4 / max(-mv.z, 2.0)), 1.0, 22.0);
      }`,
    fragmentShader: `
      uniform float opacity;
      varying vec3 vColor;
      varying float vLight, vShape;
      void main() {
        vec2 p = gl_PointCoord - .5;
        float r = length(p) * 2.0;
        float halo = exp(-r*r*5.5) * (1.0 - smoothstep(.65, 1.0, r));
        float core = exp(-r*r*22.0);
        float rays = exp(-min(abs(p.x), abs(p.y)) * 54.0) * pow(max(1.0-r,0.0), 1.65);
        gl_FragColor = vec4(vColor * (.80 + 1.25 * core + vShape * rays), opacity * vLight * (halo*.72+core*.5+vShape*rays*.5));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

export function colorPoints(points, palette, pick, brightness = 1) {
  const colors = palette.map(value => new THREE.Color(value));
  const attribute = points.geometry.attributes.color;
  for (let i = 0; i < attribute.count; i++) {
    const color = colors[pick(i) % colors.length];
    attribute.setXYZ(i, color.r * brightness, color.g * brightness, color.b * brightness);
  }
  attribute.needsUpdate = true;
}

export function createParticles(count = 15800) {
  const rand = seededRandom(2398);
  const states = Object.fromEntries(['tree','scatter','heart','greeting'].map(key => [key, new Float32Array(count * 3)]));
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  const greeting = greetingPixels();
  for (let i = 0; i < count; i++) {
    const j = i * 3;
    const t = rand() ** 1.3;
    const a = rand() * TAU;
    const tierBias = 1 + .04 * Math.cos(a * 7 + t * 33);
    let treeHeight = t;
    if (i % 5 === 0) {
      // The lower edge of each tier forms a soft drape of brighter points.
      const tier = Math.floor(t * 9);
      treeHeight = (tier + .19 + .15 * Math.sin(a * 5 + tier * .81) + rand() * .07) / 9;
    }
    const radius = treeRadius(treeHeight) * tierBias * (i % 10 < 7 ? .87 + rand() * .19 : Math.sqrt(rand()));
    states.tree.set([Math.cos(a) * radius, BASE + treeHeight * HEIGHT, Math.sin(a) * radius], j);

    const orbit = (rand() ** .65) * 5.6;
    const swirl = a * .35 + (i % 4) * TAU / 4 + orbit * .62;
    states.scatter.set([Math.cos(swirl) * orbit, (rand() + rand() - 1) * 5.1 + .45 * Math.sin(swirl), Math.sin(swirl) * orbit * .54 + (rand() - .5)], j);

    const fullness = i % 5 < 3 ? .91 + rand() * .10 : Math.sqrt(rand());
    const hx = 16 * Math.sin(a) ** 3;
    const hy = 13 * Math.cos(a) - 5 * Math.cos(2*a) - 2 * Math.cos(3*a) - Math.cos(4*a);
    states.heart.set([hx * .199 * fullness, (hy + 2.4) * .196 * fullness + .28, (rand() - .5) * (1.9 - fullness * .9)], j);

    if (i < count * .46) {
      const [x, y] = greeting[Math.floor(rand() * greeting.length)];
      states.greeting.set([x + (rand() - .5) * .055, y + (rand() - .5) * .06, .38 + (rand() - .5) * .17], j);
    } else {
      const r = 3.47 + (rand() + rand() - 1) * .64;
      states.greeting.set([r * Math.cos(a), r * Math.sin(a) * .72, (rand() - .5) * .85], j);
    }
    seeds[i] = rand();
    sizes[i] = (1.5 + rand() ** 3 * 3.3) * (seeds[i] > .975 ? 2.25 : 1);
  }

  const points = makePoints(states.tree.slice(), sizes, seeds);
  const position = points.geometry.attributes.position;
  const treeColors = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const t = (states.tree[i*3+1] - BASE) / HEIGHT;
    treeColors[i] = rand() < .52 ? (t < .24 ? 2 : t < .53 ? 1 : t < .81 ? 0 : 3) : Math.floor(rand() * 5);
  }
  let mode = 'tree';
  let theme = THEME.aurora;
  function recolor() {
    colorPoints(points, theme.palette, i => {
      if (mode === 'greeting' && i < count * .46) return i % 5 < 4 ? 4 : 3;
      if (mode === 'heart' && i % 5 < 3) return 0;
      return treeColors[i];
    });
  }
  recolor();

  return {
    points,
    setMode(next) { mode = next; recolor(); },
    setTheme(next) { theme = next; recolor(); },
    update(dt, time, ratio, aspect) {
      const target = states[mode];
      const current = position.array;
      const lerp = 1 - Math.exp(-dt * 3.4);
      const compact = mode === 'tree' ? 1 : THREE.MathUtils.clamp(aspect * 1.85, .63, 1);
      const angle = time * (mode === 'scatter' ? .09 : .018);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (let i = 0, j = 0; i < count; i++, j += 3) {
        let x = target[j], y = target[j+1], z = target[j+2];
        if (mode === 'scatter') [x, z] = [x * cos - z * sin, x * sin + z * cos];
        const ripple = mode === 'tree' ? .012 : .028;
        x = x * compact + ripple * Math.sin(time * 1.3 + seeds[i] * 94);
        current[j] += (x - current[j]) * lerp;
        current[j+1] += (y - current[j+1]) * lerp;
        current[j+2] += (z - current[j+2]) * lerp;
      }
      position.needsUpdate = true;
      points.material.uniforms.time.value = time;
      points.material.uniforms.pixelRatio.value = ratio;
    },
  };
}
