/*
  Moving scenes for the sample photographs.
  Each photo has a depth map, so the camera can move into the picture. Wind, mist, steam, fire and light are added on top.
  One WebGL canvas draws every scene on screen in turn. Without WebGL, or with reduced motion, the still photo stays.
*/
(() => {
  const scenes = [...document.querySelectorAll('[data-scene]')];
  // A page opened straight from a folder may not read its own images, so it keeps the still photos too.
  if (!scenes.length || location.protocol === 'file:' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // cell: place in scene-maps.png. sun: x, y, strength. mist: strength, height in the picture. The rest are strengths.
  const looks = {
    fields: { cell: 0, depth: 1.2, wind: 0.6, mist: [0.5, 0.2], sun: [0.8, -0.5, 0.45], dust: 0.5 },
    crops: { cell: 1, depth: 0.9, wind: 1.5, mist: [0.15, 0.5], sun: [0.95, -0.45, 0.6], dust: 0.7 },
    cows: { cell: 2, depth: 1, wind: 0, sun: [0, -0.4, 0.7], dust: 1 },
    fire: { cell: 3, depth: 0.7, wind: 0, fire: 1, dust: 0 },
    yard: { cell: 4, depth: 1.1, wind: 0.9, sun: [0, -0.4, 0.9], dust: 0.8 },
    sunrise: { cell: 5, depth: 1, wind: 0.5, mist: [1, 0.5], sun: [0.78, 0.1, 0.9], dust: 0.9 },
    cane: { cell: 6, depth: 0.9, wind: 1.4, mist: [0.2, 0.46], sun: [0.05, -0.5, 0.6], dust: 0.6 },
    dusk: { cell: 7, depth: 1, wind: 2, mist: [0.3, 0.7], sun: [0.4, 0.75, 0.35], dust: 0.5 },
    press: { cell: 8, depth: 1.1, wind: 0.9, sun: [0.7, -0.4, 0.7], dust: 0.8 },
    blocks: { cell: 9, depth: 1.1, wind: 0, mist: [0.25, 0.25], sun: [0, -0.3, 1], dust: 0.9 },
    leaves: { cell: 10, depth: 1, wind: 1.6, sun: [0.8, 0.31, 0.6], dust: 1 },
    steam: { cell: 11, depth: 0.6, wind: 0, steam: 1, dust: 0.2 },
    stalks: { cell: 12, depth: 0.9, wind: 0, sun: [-0.1, -0.35, 0.9], dust: 0.7 },
    purple: { cell: 13, depth: 1, wind: 0, sun: [1.1, -0.35, 0.8], dust: 0.6 },
  };

  const vertex = 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}';
  const fragment = `
    precision highp float;
    varying vec2 v;
    uniform sampler2D photo, maps;
    uniform vec2 cell, fit, cam, mist, size;
    uniform vec3 sun;
    uniform float t, zoom, wind, fire, steam, dust;

    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
    vec3 map(vec2 p) { return texture2D(maps, (cell + clamp(p, .008, .992)) / 4.).rgb; }

    // Specks of light or sparks. near is how far in front of the photo they float.
    float specks(vec2 p, float scale, float near, float rise) {
      p = (p + cam * near) * vec2(size.x / size.y, 1.) * scale + vec2(t * .05, t * rise);
      vec2 id = floor(p), f = fract(p) - .5;
      float r = hash(id);
      vec2 at = .32 * vec2(sin(t * (.3 + r) + r * 40.), cos(t * (.25 + r * .7) + r * 90.));
      float s = mix(.02, .07, hash(id + 3.1));
      return step(.55, r) * smoothstep(s, s * .15, length(f - at)) * (.35 + .65 * sin(t * (.6 + r * 1.5) + r * 60.) * .5 + .3);
    }

    void main() {
      vec2 p = (v - .5) * fit * zoom + .5, q = p;
      float d = 0.;
      for (int i = 0; i < 7; i++) { d = map(q).r; q = p + cam * (d - .42); }
      vec3 m = map(q);

      // Wind: gusts travel across the field, small leaves flutter inside them.
      float gust = noise(vec2(q.x * 2.6 - t * .55, q.y * 1.4 + t * .1));
      float sway = (gust - .35) * .013 + sin(q.x * 38. + q.y * 26. - t * 2.6) * .0016 * (.4 + gust);
      q += m.g * wind * vec2(sway, sway * .22);

      // Fire: the flames in the photo are pulled upwards by moving noise.
      float flame = m.b * fire;
      vec2 lick = vec2(noise(vec2(q.x * 9., q.y * 6. + t * 2.6)), noise(vec2(q.x * 6. + 9., q.y * 5. + t * 3.4))) - .5;
      q += flame * lick * vec2(.045, .13);
      vec3 c = texture2D(photo, clamp(q, .002, .998)).rgb;
      float flicker = .5 + .5 * noise(vec2(t * 3.1, 2.)) + .25 * noise(vec2(t * 8., 5.));
      c *= 1. + flame * (noise(vec2(q.x * 5., q.y * 4. + t * 2.8)) * 1.1 - .4);
      float hearth = exp(-3.4 * length((v - vec2(.55, .55)) * vec2(1.2, 1.)));
      c += fire * (1. - flame) * hearth * flicker * vec3(.34, .13, .03);

      // Mist lies behind whatever is close to the camera.
      float band = exp(-pow((q.y - mist.y) * 4.2, 2.));
      float fog = smoothstep(.32, .85, fbm(vec2(q.x * 2.4 - t * .07, q.y * 6.5 + t * .02)));
      c = mix(c, mix(vec3(1., .93, .8), c * 1.7, .45), fog * band * mist.x * .75 * smoothstep(.75, .1, m.r));

      // Steam curls up and out of the pan.
      float above = smoothstep(.72, .4, p.y) * smoothstep(.62, .2, abs(p.x - .5));
      vec2 curl = vec2(fbm(p * 3. + t * .16), fbm(p * 3. + 8. - t * .12)) - .5;
      float puff = smoothstep(.4, .82, fbm(vec2(p.x * 3.6, p.y * 2.6 + t * .42) + curl * 1.7));
      c = mix(c, vec3(1., .95, .84), steam * puff * max(m.b * .45, above) * .85);
      vec2 pan = vec2(q.x * 5., q.y * 10.);
      float roll = fbm(pan + vec2(fbm(pan + t * .35), fbm(pan + 5. - t * .3)) * 2.4 + vec2(0., -t * .25));
      c *= 1. + steam * m.b * (roll - .47) * 1.1;

      // Sunlight: soft shafts that turn slowly, stopped by what is near.
      vec2 ray = (v - sun.xy) * vec2(size.x / size.y, 1.);
      float angle = atan(ray.y, ray.x), far = length(ray);
      float shaft = noise(vec2(angle * 5. + t * .05, t * .07)) * (.6 + .4 * noise(vec2(angle * 11. - t * .08, 4.)));
      float glow = exp(-far * 2.6) * (.75 + .25 * sin(t * .5));
      c += sun.z * vec3(1., .78, .46) * (glow * .38 + smoothstep(.2, .85, shaft) * exp(-far * 1.1) * .5) * (1. - .55 * m.r);

      float light = specks(v, 5., 1.6, -.03) + specks(v + .3, 8., .9, -.045) * .7 + specks(v + .7, 3., 2.6, -.02) * .5;
      c += dust * light * vec3(1., .88, .62) * .5 * smoothstep(.02, .4, m.r) * (.35 + .65 * dot(c, vec3(.33)));
      float sparks = specks(v, 9., 1.4, .5) + specks(v + .4, 14., .8, .8);
      c += fire * sparks * vec3(1., .5, .14) * 1.2 * smoothstep(1., .35, v.y) * smoothstep(.5, .1, abs(v.x - .55));

      c *= 1. - .42 * pow(length((v - .5) * vec2(1.05, 1.1)), 2.4) * 1.6;
      c += (hash(v * size + fract(t) * 91.) - .5) * .022;
      gl_FragColor = vec4(c, 1.);
    }`;

  const screen = document.createElement('canvas');
  const gl = screen.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(['photo', 'maps', 'cell', 'fit', 'cam', 'mist', 'size', 'sun', 't', 'zoom', 'wind', 'fire', 'steam', 'dust'].map((name) => [name, gl.getUniformLocation(program, name)]));
  gl.uniform1i(at.photo, 0);
  gl.uniform1i(at.maps, 1);

  const loadImage = (src) => new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });

  function makeTexture(image, unit) {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    for (const size of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, size, gl.LINEAR);
    return texture;
  }

  let quality = 1; // Drops on slow devices until the movement is smooth.
  let maps;
  const textures = new Map();
  const items = scenes.map((el, index) => ({ el, look: looks[el.dataset.scene], seed: index * 3.7, near: false, x: 0, y: 0, toX: 0, toY: 0 })).filter((item) => item.look);

  async function prepare(item) {
    if (item.canvas || item.loading) return;
    item.loading = true;
    try {
      const photo = item.el.querySelector('img').src;
      maps ??= loadImage(item.el.dataset.maps).then((image) => makeTexture(image, 1));
      if (!textures.has(photo)) textures.set(photo, loadImage(photo).then((image) => ({ texture: makeTexture(image, 0), ratio: image.width / image.height })));
      const [ready] = await Promise.all([textures.get(photo), maps]);
      Object.assign(item, ready);
      item.canvas = document.createElement('canvas');
      item.canvas.setAttribute('aria-hidden', 'true');
      item.context = item.canvas.getContext('2d', { alpha: false });
    } catch {
      item.look = null; // The still photo stays.
    }
  }


  function draw(item, now) {
    const { el, look, canvas } = item;
    const width = el.clientWidth;
    const height = el.clientHeight;
    if (!width || !height) return;
    const density = Math.min(devicePixelRatio || 1, 1.5, 1100 / width) * quality;
    const w = Math.round(width * density);
    const h = Math.round(height * density);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (screen.width < w || screen.height < h) { screen.width = Math.max(screen.width, w); screen.height = Math.max(screen.height, h); }

    const time = now / 1000 + item.seed;
    const box = el.getBoundingClientRect();
    const scrolled = (box.top + box.height / 2) / innerHeight - 0.5;
    item.x += (item.toX - item.x) * 0.06;
    item.y += (item.toY - item.y) * 0.06;
    const ratio = w / h / item.ratio;

    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, item.texture);
    gl.uniform2f(at.cell, look.cell % 4, Math.floor(look.cell / 4));
    gl.uniform2f(at.fit, Math.min(ratio, 1), Math.min(1 / ratio, 1));
    gl.uniform2f(at.cam, look.depth * (0.026 * Math.sin(time * 0.33) + item.x * 0.05), look.depth * (0.012 * Math.cos(time * 0.27) + item.y * 0.03 + scrolled * 0.04));
    gl.uniform2f(at.mist, ...(look.mist || [0, 0]));
    gl.uniform2f(at.size, w, h);
    gl.uniform3f(at.sun, ...(look.sun || [0, 0, 0]));
    gl.uniform1f(at.t, time % 1000);
    gl.uniform1f(at.zoom, 0.89 + 0.03 * Math.sin(time * 0.21));
    for (const name of ['wind', 'fire', 'steam', 'dust']) gl.uniform1f(at[name], look[name] || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    item.context.drawImage(screen, 0, screen.height - h, w, h, 0, 0, w, h);
    if (!canvas.isConnected) {
      item.since = now;
      el.querySelector('img').after(canvas);
      el.classList.add('is-live');
    }
  }

  // Scenes inside the reels only run while their reel is showing and playing.
  function isRunning({ el, near, canvas, look }) {
    if (!near || !canvas || !look) return false;
    const reel = el.closest('[data-reel]');
    return !reel || !canvas.isConnected || (reel.classList.contains('is-active') && el.closest('[data-reels]').classList.contains('is-playing'));
  }

  // A reel's photo is only fetched when it is showing, or up next and the one before it is under way.
  function isDue({ el, near, canvas, loading, look }) {
    if (!near || canvas || loading || !look) return false;
    const reel = el.closest('[data-reel]');
    if (!reel || reel.classList.contains('is-active')) return true;
    const all = [...reel.parentElement.querySelectorAll('[data-reel]')];
    const before = all[(all.indexOf(reel) - 1 + all.length) % all.length];
    const shown = items.find((item) => before.contains(item.el));
    return Boolean(before.classList.contains('is-active') && shown?.canvas?.isConnected && clock - shown.since > 3000);
  }

  let last = 0;
  let clock = 0;
  let pace = 33;
  let frame;
  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - last < 30) return; // About 30 pictures a second is smooth enough and saves battery.
    const gap = now - last;
    if (gap < 500) pace += (gap - pace) * 0.05;
    if (pace > 48 && quality > 0.45) { quality *= 0.8; pace = 33; }
    clock += Math.min(gap, 100);
    last = now;
    items.filter(isRunning).forEach((item) => draw(item, clock));
    items.filter(isDue).forEach(prepare);
  }
  function update() {
    const wanted = !document.hidden && items.some((item) => item.near && item.look);
    if (wanted && !frame) frame = requestAnimationFrame(tick);
    if (!wanted && frame) { cancelAnimationFrame(frame); frame = undefined; }
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const item = items.find(({ el }) => el === entry.target);
      item.near = entry.isIntersecting;
    }
    update();
  }, { rootMargin: '150px' });
  items.forEach(({ el }) => observer.observe(el));
  document.addEventListener('visibilitychange', update);
  screen.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    items.forEach(({ el, canvas }) => { canvas?.remove(); el.classList.remove('is-live'); });
  });

  // Moving the mouse over a scene looks around in it.
  if (matchMedia('(hover: hover)').matches) {
    for (const item of items) {
      const area = item.el.closest('.reels') || item.el;
      area.addEventListener('pointermove', (event) => {
        const box = area.getBoundingClientRect();
        item.toX = (event.clientX - box.left) / box.width * 2 - 1;
        item.toY = (event.clientY - box.top) / box.height * 2 - 1;
      }, { passive: true });
      area.addEventListener('pointerleave', () => { item.toX = 0; item.toY = 0; });
    }
  }
})();
