(() => {
  const page = document.getElementById('about');
  const pool = page?.querySelector('[data-outside-pool]');
  if (!pool) return;

  const waterButton = pool.querySelector('[data-pool-water-button]');
  const image = waterButton.querySelector('img');
  const book = page.closest('main');
  const isActive = () => !page.hidden && !document.hidden && !book.hasAttribute('data-detail-open');
  let canvas = waterButton.querySelector('canvas');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const waveLimit = 8;
  const imageBlendMs = 360;
  const idlePeriod = 16;
  const waves = [];
  const cover = [1, 1];
  let renderer;
  let waterReady = false;
  let waterRevealTime = 0;
  let frame = 0;
  let lastPaint;
  let idleTime = 0;
  let surfaceNeedsResize = true;
  let lastPointer;

  // Damped wave fronts spread on the surface and displace the pool texture.
  const fragmentShader = `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uImage;
    uniform vec2 uCover;
    uniform float uAspect;
    uniform float uIdlePhase;
    uniform float uMotion;
    uniform vec4 uWaves[${waveLimit}];

    float broadCaustics(vec2 uv) {
      vec2 cells = uv * vec2(10.8, 4.5);
      cells.x += .36 * sin(cells.y * 1.31 + uIdlePhase * 2.)
               + .16 * sin(cells.x * 1.72 - cells.y * .81 - uIdlePhase * 3.);
      cells.y += .30 * sin(cells.x * 1.17 - uIdlePhase * 2.)
               + .17 * sin(cells.y * 1.86 + cells.x * .68 + uIdlePhase * 3.);
      vec2 distanceToEdge = abs(fract(cells + .5) - .5);
      vec2 glow = exp(-distanceToEdge * distanceToEdge * 62.);
      float brightness = .56 + .44 * sin(uv.x * 15.5 - uv.y * 8. + uIdlePhase * 2.);
      return max(glow.x, glow.y) * brightness;
    }

    void main() {
      vec2 source = (vUv - .5) * uCover + .5;
      float edge = min(min(source.x - .022, .98 - source.x),
                       min(source.y - .051, .948 - source.y));
      float water = smoothstep(0., .033, edge);
      vec2 stretch = vec2(uAspect, 1.);
      // Two broad modes overlap, with a smaller, quicker elastic rebound.
      vec2 centered = source - .5;
      float lengthwise = .010 * sin(uIdlePhase * 3.) + .0025 * sin(uIdlePhase * 6. - .55);
      float crosswise = .0065 * sin(uIdlePhase * 4. + .9) + .0018 * sin(uIdlePhase * 8. + .25);
      float flex = lengthwise * sin(centered.x * 9.1 - centered.y * 5.1);
      float roll = crosswise * cos(centered.x * 5.8 + centered.y * 9.4);
      vec2 refraction = vec2(flex + .34 * roll, roll - .31 * flex) * uMotion;
      float light = sin(source.x * 26. + source.y * 17. - uIdlePhase * 4. + flex * 28.)
                    * .017 * uMotion;
      for (int i = 0; i < ${waveLimit}; i++) {
        vec4 wave = uWaves[i];
        if (wave.w <= 0.) continue;
        float age = wave.z;
        vec2 offset = (vUv - wave.xy) * stretch;
        float distance = length(offset);
        float front = distance - mix(.077, age * .55, uMotion);
        float envelope = wave.w * exp(-front * front * 360. - age * mix(10., 1.9, uMotion));
        envelope *= smoothstep(0., .06, age);
        float phase = front * 130. + .38 * sin(offset.x * 17. + offset.y * 21.);
        vec2 normal = offset / max(distance, .01);
        refraction += normal * cos(phase) * envelope * .029;
        light += (.125 * sin(phase + .62) + .025) * envelope;
      }
      vec2 uv = clamp(source + refraction / stretch * uCover * water, 0., 1.);
      vec3 color = texture2D(uImage, uv).rgb;
      float depth = smoothstep(.02, .24, min(source.y - .04, .96 - source.y));
      vec3 cyan = vec3(color.r * .78, color.g * .95 + .075, color.b + .115);
      float caustics = broadCaustics(mix(source, uv, .8));
      color = mix(color, cyan, water * depth * .57 * uMotion);
      light += caustics * depth * .058 * uMotion;
      gl_FragColor = vec4(color + vec3(.44, .83, 1.) * light * water, 1.);
    }
  `;

  function idlePhase(time) {
    return time % idlePeriod * (2 * Math.PI / idlePeriod);
  }

  function shader(gl, type, source) {
    const compiled = gl.createShader(type);
    gl.shaderSource(compiled, source);
    gl.compileShader(compiled);
    if (gl.getShaderParameter(compiled, gl.COMPILE_STATUS)) return compiled;
    gl.deleteShader(compiled);
  }

  function createRefraction() {
    const gl = canvas.getContext('webgl', {antialias:false, depth:false, powerPreference:'low-power'});
    if (!gl) return;

    const vertex = shader(gl, gl.VERTEX_SHADER, `
      attribute vec2 aPosition;
      varying vec2 vUv;
      void main() {
        vUv = vec2(aPosition.x * .5 + .5, .5 - aPosition.y * .5);
        gl_Position = vec4(aPosition, 0., 1.);
      }
    `);
    const fragment = shader(gl, gl.FRAGMENT_SHADER, fragmentShader);
    if (!vertex || !fragment) return;

    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    const vertices = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    } catch {
      return;
    }
    if (gl.getError() !== gl.NO_ERROR) return;

    const imageUniform = gl.getUniformLocation(program, 'uImage');
    const coverUniform = gl.getUniformLocation(program, 'uCover');
    const aspectUniform = gl.getUniformLocation(program, 'uAspect');
    const phaseUniform = gl.getUniformLocation(program, 'uIdlePhase');
    const motionUniform = gl.getUniformLocation(program, 'uMotion');
    const waveUniform = gl.getUniformLocation(program, 'uWaves[0]');
    const waveData = new Float32Array(waveLimit * 4);
    gl.uniform1i(imageUniform, 0);

    return {
      draw(time, idleTime) {
        if (gl.isContextLost()) return false;
        const {width, height} = canvas;
        gl.viewport(0, 0, width, height);
        gl.uniform2fv(coverUniform, cover);
        gl.uniform1f(aspectUniform, width / height);
        gl.uniform1f(phaseUniform, idlePhase(idleTime));
        gl.uniform1f(motionUniform, reducedMotion.matches ? 0 : 1);
        waveData.fill(0);
        waves.forEach(({x,y,start,strength}, index) => {
          waveData.set([x,y,Math.max(0, time - start),strength], index * 4);
        });
        gl.uniform4fv(waveUniform, waveData);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        return true;
      },
    };
  }

  // Refract the clipped water in strips when WebGL is unavailable.
  function createRippleOverlay() {
    const replacement = canvas.cloneNode();
    replacement.classList.remove('is-water-painted');
    canvas.replaceWith(replacement);
    canvas = replacement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    return {
      draw(time, idleTime) {
        const {width, height} = canvas;
        const imageWidth = width / cover[0];
        const imageHeight = height / cover[1];
        const left = (width - imageWidth) / 2;
        const top = (height - imageHeight) / 2;
        ctx.clearRect(0, 0, width, height);
        ctx.save();
        ctx.beginPath();
        ctx.rect(left + imageWidth * .027, top + imageHeight * .054, imageWidth * .948, imageHeight * .891);
        ctx.clip();

        if (!reducedMotion.matches) {
          const phase = idlePhase(idleTime);
          const lengthwise = .010 * Math.sin(phase * 3) + .0025 * Math.sin(phase * 6 - .55);
          const crosswise = .0065 * Math.sin(phase * 4 + .9) + .0018 * Math.sin(phase * 8 + .25);
          const scaleX = image.naturalWidth / imageWidth;
          const scaleY = image.naturalHeight / imageHeight;
          const sourceY = y => {
            const local = (y - top) / imageHeight - .5;
            return (y - top + crosswise * height * Math.cos(local * 5.8 + .8)) * scaleY;
          };
          const bands = 18;
          ctx.globalAlpha = .84;
          for (let band = 0; band < bands; band++) {
            const y = Math.round(band * height / bands);
            const end = Math.round((band + 1) * height / bands);
            const local = ((y + end) / 2 - top) / imageHeight - .5;
            const offset = lengthwise * height * Math.sin(local * 6.4 + .55);
            const startY = sourceY(y);
            ctx.drawImage(image, (offset - left) * scaleX, startY, width * scaleX,
                          sourceY(end) - startY, 0, y, width, end - y);
          }
          ctx.globalAlpha = 1;
          const glint = width * (.51 + .14 * Math.sin(phase * 2));
          const sheen = ctx.createLinearGradient(glint - width * .34, 0, glint + width * .34, height);
          sheen.addColorStop(0, 'transparent');
          sheen.addColorStop(.5, 'rgba(79, 216, 255, .14)');
          sheen.addColorStop(1, 'transparent');
          ctx.fillStyle = sheen;
          ctx.fillRect(0, 0, width, height);
        }

        for (const wave of waves) {
          const age = time - wave.start;
          const travel = reducedMotion.matches ? .077 : age * .55;
          const opacity = .65 * wave.strength * Math.exp(-age * (reducedMotion.matches ? 9 : 2.1));
          for (let trail = 0; trail < 3; trail++) {
            const radius = (travel - trail * .021) * height;
            if (radius <= 0) break;
            ctx.beginPath();
            ctx.arc(wave.x * width, wave.y * height, radius, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(206,246,255,' + opacity / (trail + 1) + ')';
            ctx.lineWidth = Math.max(1, height * .0038);
            ctx.stroke();
          }
        }
        ctx.restore();
        return true;
      },
    };
  }

  function resizeSurface() {
    const bounds = pool.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const ratio = Math.min(devicePixelRatio || 1, 1.1, Math.sqrt(220000 / (bounds.width * bounds.height)));
    const width = Math.round(bounds.width * ratio);
    const height = Math.round(bounds.height * ratio);
    const viewAspect = bounds.width / bounds.height;
    const imageAspect = image.naturalWidth / image.naturalHeight;
    cover[0] = Math.min(1, viewAspect / imageAspect);
    cover[1] = Math.min(1, imageAspect / viewAspect);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return true;
  }

  function requestFrame() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function paint(now) {
    frame = 0;
    if (!isActive() || !renderer) return;
    const time = now / 1000;
    const lifetime = reducedMotion.matches ? .32 : 2.25;
    while (waves.length && time - waves[0].start > lifetime) waves.shift();

    if (!waves.length && reducedMotion.matches) {
      canvas.classList.remove('is-water-painted');
      lastPaint = undefined;
      return;
    }
    const frameInterval = 1000 / (waves.length ? 30 : 20);
    if (surfaceNeedsResize || lastPaint === undefined || now - lastPaint + 1 >= frameInterval) {
      // A resize clears the canvas. Redraw in this callback before compositing.
      if (surfaceNeedsResize && !resizeSurface()) return;
      surfaceNeedsResize = false;
      if (lastPaint !== undefined && !reducedMotion.matches) idleTime += Math.min((now - lastPaint) / 1000, .075);
      const painted = renderer.draw(time, idleTime);
      canvas.classList.toggle('is-water-painted', painted && now >= waterRevealTime);
      lastPaint = now;
    }
    requestFrame();
  }

  function sync() {
    if (!isActive()) {
      canvas.classList.remove('is-water-painted');
      cancelAnimationFrame(frame);
      frame = 0;
      lastPaint = undefined;
      waves.length = 0;
      lastPointer = undefined;
      return;
    }
    if (!waterReady) return;
    if (!renderer) renderer = createRefraction() || createRippleOverlay();
    if (!renderer) return;
    surfaceNeedsResize = true;
    requestFrame();
  }

  async function prepareWater() {
    if (!image.complete || !image.naturalWidth) return;
    try {
      await image.decode();
    } catch {
      return;
    }
    if (waterReady) return;
    waterReady = true;
    image.classList.add('is-water-painted');
    waterRevealTime = performance.now() + (reducedMotion.matches ? 0 : imageBlendMs);
    sync();
  }

  function disturb(x, y, strength) {
    if (!renderer) return;
    const sourceX = (x - .5) * cover[0] + .5;
    const sourceY = (y - .5) * cover[1] + .5;
    if (sourceX < .025 || sourceX > .975 || sourceY < .054 || sourceY > .946) return;
    const start = performance.now() / 1000;
    if (waves.length === waveLimit) waves.shift();
    const ripple = {x,y,start,strength};
    waves.push(ripple);
    pool.dispatchEvent(new CustomEvent('outside-pool-ripple',{detail:ripple}));
    requestFrame();
  }

  function disturbAtPointer(event, strength) {
    const bounds = pool.getBoundingClientRect();
    disturb((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height, strength);
  }

  pool.addEventListener('pointerdown', event => {
    if (event.button === 0 && event.isPrimary) disturbAtPointer(event, 1);
  });
  pool.addEventListener('pointermove', event => {
    if (reducedMotion.matches || !event.isPrimary) return;
    const now = performance.now();
    const {clientX,clientY} = event;
    if (lastPointer && (now - lastPointer.time < 68 || Math.hypot(clientX - lastPointer.x, clientY - lastPointer.y) < 9)) return;
    lastPointer = {x:clientX,y:clientY,time:now};
    disturbAtPointer(event, event.buttons ? .46 : .24);
  });
  pool.addEventListener('pointerleave', () => { lastPointer = undefined; });
  waterButton.addEventListener('click', event => {
    if (event.detail === 0) disturb(.5, .5, 1);
  });
  canvas.addEventListener('webglcontextlost', event => {
    if (event.target !== canvas) return;
    renderer = createRippleOverlay();
    sync();
  }, {once:true});
  image.addEventListener('load', prepareWater, {once:true});
  reducedMotion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  new ResizeObserver(sync).observe(pool);
  const stateObserver = new MutationObserver(sync);
  stateObserver.observe(page, {attributes:true,attributeFilter:['hidden']});
  stateObserver.observe(book, {attributes:true,attributeFilter:['data-detail-open']});
  prepareWater();
})();
