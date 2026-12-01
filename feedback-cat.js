(() => {
  const section = document.getElementById('feedback');
  const viewer = section?.querySelector('.feedback-model');
  if (!viewer) return;

  const canvas = viewer.querySelector('canvas');
  const fallback = viewer.querySelector('img');
  const glOptions = {alpha:true, premultipliedAlpha:false, antialias:true, powerPreference:'low-power'};
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let onscreen = false;
  let frame = 0;
  let appearance;
  let renderer;
  let contextLost = false;
  let generation = 0;

  function shader(gl, type, source) {
    const stage = gl.createShader(type);
    gl.shaderSource(stage, source);
    gl.compileShader(stage);
    if (!gl.getShaderParameter(stage, gl.COMPILE_STATUS)) {
      gl.deleteShader(stage);
      throw new Error('Could not compile the cat model shader');
    }
    return stage;
  }

  function createRenderer(gl, mesh, image) {
    const vertex = shader(gl, gl.VERTEX_SHADER, [
      'attribute vec3 aPosition;',
      'attribute vec3 aNormal;',
      'attribute vec2 aUV;',
      'uniform vec4 uPose;',
      'uniform float uPitch;',
      'uniform vec2 uFit;',
      'varying vec3 vNormal;',
      'varying vec2 vUV;',
      'vec3 rotate(vec3 p) {',
      '  float cy = cos(uPose.x), sy = sin(uPose.x);',
      '  float cz = cos(uPose.y), sz = sin(uPose.y);',
      '  vec3 turned = vec3(cy*p.x + sy*p.z, p.y, cy*p.z - sy*p.x);',
      '  float cx = cos(uPitch), sx = sin(uPitch);',
      '  vec3 tilted = vec3(turned.x, cx*turned.y - sx*turned.z, sx*turned.y + cx*turned.z);',
      '  return vec3(cz*tilted.x - sz*tilted.y, sz*tilted.x + cz*tilted.y, tilted.z);',
      '}',
      'void main() {',
      '  vec3 view = rotate(aPosition - vec3(0., .489, 0.));',
      '  gl_Position = vec4(view.xy * uFit + uPose.zw, -view.z * .65, 1.);',
      '  vNormal = rotate(aNormal);',
      '  vUV = aUV;',
      '}'
    ].join('\n'));
    const fragment = shader(gl, gl.FRAGMENT_SHADER, [
      'precision mediump float;',
      'uniform sampler2D uTexture;',
      'varying vec3 vNormal;',
      'varying vec2 vUV;',
      'void main() {',
      '  vec3 n = normalize(vNormal);',
      '  float key = max(0., dot(n, normalize(vec3(-.42, .66, .75))));',
      '  float fill = max(0., dot(n, normalize(vec3(.73, .15, .59))));',
      '  vec3 base = texture2D(uTexture, vUV).rgb;',
      '  gl_FragColor = vec4(base * (.80 + .21*key + .09*fill), 1.);',
      '}'
    ].join('\n'));
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      throw new Error('Could not link the cat model shaders');
    }
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    for (const [name, size, offset] of [['aPosition',3,0], ['aNormal',3,12], ['aUV',2,24]]) {
      const attribute = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, 32, offset);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(gl.getUniformLocation(program, 'uTexture'), 0);
    const pose = gl.getUniformLocation(program, 'uPose');
    const pitchUniform = gl.getUniformLocation(program, 'uPitch');
    const fit = gl.getUniformLocation(program, 'uFit');
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('Could not upload the cat model');

    return (yaw, pitch, lean, shiftX, shiftY) => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(viewer.clientWidth * ratio));
      const height = Math.max(1, Math.round(viewer.clientHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const scale = 1.70 * Math.min(width, height);
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(fit, scale / width, scale / height);
      gl.uniform4f(pose, yaw, lean, shiftX * ratio * 2 / width, shiftY * ratio * 2 / height);
      gl.uniform1f(pitchUniform, pitch);
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
    };
  }

  async function loadMesh() {
    const response = await fetch('feedback-cat-mesh.bin');
    if (!response.ok) throw new Error('Could not load the cat model');
    const buffer = await response.arrayBuffer();
    const header = new DataView(buffer);
    const vertexCount = header.getUint32(0, true);
    const indexCount = header.getUint32(4, true);
    const indicesOffset = 8 + vertexCount * 32;
    // Each vertex uses three position floats, three normal floats and two texture coordinates.
    if (!vertexCount || vertexCount > 65535 || !indexCount || indexCount % 3 ||
        indicesOffset + indexCount * 2 !== buffer.byteLength) {
      throw new Error('Invalid cat model mesh');
    }
    return {
      vertices: new Float32Array(buffer, 8, vertexCount * 8),
      indices: new Uint16Array(buffer, indicesOffset, indexCount)
    };
  }

  async function loadAppearance() {
    const image = new Image();
    image.src = 'feedback-cat-albedo.webp';
    const [mesh] = await Promise.all([loadMesh(), image.decode()]);
    return {mesh, image};
  }

  function isVisible() {
    return onscreen && !section.hidden && !document.hidden;
  }

  const front = -Math.PI / 2;
  const maxAngle = Math.PI / 4;
  const restingPitch = Math.PI / 36;
  const minPitch = -Math.PI / 18;
  const maxPitch = Math.PI / 12;
  const center = {angle:0, pitch:restingPitch, lean:0, x:0, y:0};
  let pose = center;
  let started;
  let drag;
  let rebound;
  let keyboard = false;

  function clamp(value, limit) {
    return Math.max(-limit, Math.min(limit, value));
  }

  function travelLimit() {
    return Math.min(10, .035 * Math.min(viewer.clientWidth, viewer.clientHeight));
  }

  function idlePose(seconds) {
    return {
      angle:maxAngle * Math.sin(seconds * 2 * Math.PI / 14),
      pitch:restingPitch,
      lean:.04 * Math.sin(seconds * .86),
      x:0,
      y:5 * Math.sin(seconds * .70),
    };
  }

  function updateValue() {
    const degrees = Math.round(pose.angle * 180 / Math.PI);
    canvas.setAttribute('aria-valuenow', String(degrees));
    canvas.setAttribute('aria-valuetext', degrees ? (degrees < 0 ? '向左 ' : '向右 ') + Math.abs(degrees) + ' 度' : '正面');
  }

  function draw(now) {
    frame = 0;
    if (!renderer || !isVisible()) return;
    const reduced = motion.matches;
    if (!drag && !keyboard) {
      if (rebound && !reduced && now - rebound.start < 850) {
        const time = Math.max(0, now - rebound.start) / 1000;
        const spring = Math.exp(-7 * time) * (Math.cos(14 * time) + .5 * Math.sin(14 * time));
        const {angle, pitch, lean, x, y} = rebound.from;
        pose = {angle:angle * spring, pitch:restingPitch + (pitch - restingPitch) * spring, lean:lean * spring, x:x * spring, y:y * spring};
      } else {
        rebound = undefined;
        started ??= now;
        pose = reduced ? center : idlePose((now - started) / 1000);
      }
    }
    const limit = travelLimit();
    renderer(front + pose.angle, pose.pitch, pose.lean, clamp(pose.x,limit), clamp(pose.y,limit));
    if (!fallback.hidden) {
      canvas.classList.add('is-rendering');
      canvas.setAttribute('role', 'slider');
      canvas.setAttribute('aria-valuemin', '-45');
      canvas.setAttribute('aria-valuemax', '45');
      canvas.tabIndex = 0;
      updateValue();
      fallback.hidden = true;
    }
    if (!reduced && !drag && !keyboard) frame = requestAnimationFrame(draw);
  }

  function springBack() {
    rebound = motion.matches ? undefined : {from:pose, start:performance.now()};
    started = undefined;
    sync();
  }

  function releaseDrag() {
    if (!drag) return;
    const {id} = drag;
    drag = undefined;
    canvas.classList.remove('is-dragging');
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  canvas.addEventListener('pointerdown', event => {
    if (!renderer || drag || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    keyboard = false;
    rebound = undefined;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, from:pose};
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('is-dragging');
  });

  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const pitch = drag.from.pitch + dy * Math.PI / (2 * Math.max(1, viewer.clientHeight));
    const limit = travelLimit();
    pose = {
      angle:clamp(drag.from.angle + dx * Math.PI / Math.max(1, viewer.clientWidth * .85), maxAngle),
      pitch:event.pointerType === 'touch' ? drag.from.pitch : Math.max(minPitch, Math.min(maxPitch, pitch)),
      lean:drag.from.lean,
      x:clamp(drag.from.x + dx * .22, limit),
      y:clamp(drag.from.y - dy * .22, limit),
    };
    updateValue();
    sync();
  });

  function finishDrag(event) {
    if (drag?.id !== event.pointerId) return;
    releaseDrag();
    springBack();
  }

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, finishDrag);
  }

  canvas.addEventListener('focus', () => {
    if (!renderer || !isVisible()) return;
    keyboard = true;
    rebound = undefined;
    updateValue();
  });

  canvas.addEventListener('keydown', event => {
    if (!keyboard || drag) return;
    const step = Math.PI / 36;
    const targets = {
      Home:-maxAngle,
      End:maxAngle,
      ArrowLeft:pose.angle - step,
      ArrowDown:pose.angle - step,
      ArrowRight:pose.angle + step,
      ArrowUp:pose.angle + step,
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    pose = {...center, angle:clamp(targets[event.key], maxAngle)};
    updateValue();
    sync();
  });

  canvas.addEventListener('blur', () => {
    if (!keyboard) return;
    keyboard = false;
    springBack();
  });

  let attempted = false;
  async function initialize() {
    attempted = true;
    const currentGeneration = generation;
    try {
      const gl = canvas.getContext('webgl', glOptions);
      if (!gl) return;
      appearance ??= loadAppearance();
      const {mesh, image} = await appearance;
      if (currentGeneration !== generation || gl.isContextLost()) return;
      renderer = createRenderer(gl, mesh, image);
      sync();
    } catch {
      // The preview remains visible if the mesh, texture or WebGL renderer is unavailable.
    }
  }

  function sync() {
    if (!isVisible() || contextLost) {
      cancelAnimationFrame(frame);
      frame = 0;
      started = undefined;
      releaseDrag();
      keyboard = false;
      rebound = undefined;
      pose = center;
      return;
    }
    if (!attempted) initialize();
    if (renderer && !frame) frame = requestAnimationFrame(draw);
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    generation++;
    contextLost = true;
    renderer = undefined;
    canvas.classList.remove('is-rendering');
    canvas.removeAttribute('tabindex');
    fallback.hidden = false;
    sync();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    attempted = false;
    sync();
  });
  new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    sync();
  }).observe(viewer);
  new ResizeObserver(sync).observe(viewer);
  new MutationObserver(sync).observe(section, {attributes:true, attributeFilter:['hidden']});
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
})();
