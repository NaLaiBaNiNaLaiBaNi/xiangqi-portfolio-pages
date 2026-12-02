(() => {
  const viewport = document.querySelector('.creation-viewport');
  const canvas = viewport.querySelector('.creation-model-canvas');
  const hint = viewport.querySelector('.creation-orbit-hint');
  const status = viewport.closest('.creation-workbench').querySelector('.creation-ready');
  const materialButtons = viewport.querySelectorAll('button[data-material]');
  const materialModes = { original:0, blue:1, normal:2 };
  const sourceGrid = 513;
  const texture = new Image();
  let context;
  let mesh;
  let renderer;
  let attempted = false;
  let ready = false;
  let frame = 0;
  let width = 0;
  let height = 0;
  let drag;
  let yaw = .38;
  let pitch = -.42;
  let zoom = 1;
  let material = 'original';

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function drawSoon() {
    if (!ready || !width || !height || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (ready && width && height) renderer.draw(yaw, pitch, zoom, width / height, materialModes[material]);
    });
  }

  function showModel() {
    if (!mesh || !context || context.isContextLost()) return;
    renderer = createReliefRenderer(canvas, context, mesh);
    if (!renderer) {
      showStaticPreview();
      return;
    }
    renderer.loadTexture(texture);
    ready = true;
    canvas.hidden = false;
    hint.hidden = false;
    for (const button of materialButtons) button.disabled = false;
    viewport.classList.add('creation-viewport-live');
    status.dataset.modelState = 'ready';
    status.textContent = '3D 场景已就绪';
    drawSoon();
  }

  function showStaticPreview() {
    ready = false;
    renderer = null;
    canvas.hidden = true;
    hint.hidden = true;
    for (const button of materialButtons) button.disabled = true;
    viewport.classList.remove('creation-viewport-live');
    status.dataset.modelState = 'static';
    status.textContent = '静态预览';
  }

  async function loadHeights() {
    const compressed = typeof DecompressionStream === 'function';
    const response = await fetch(compressed ? 'relief-orchid-height-gzip.bin' : 'relief-orchid-height.bin');
    if (!response.ok) throw new Error('Orchid relief heightmap could not be loaded.');
    const buffer = compressed
      ? await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : await response.arrayBuffer();
    if (buffer.byteLength !== sourceGrid * sourceGrid * Float32Array.BYTES_PER_ELEMENT) {
      throw new Error('Invalid orchid relief heightmap size.');
    }
    return new Float32Array(buffer);
  }

  async function loadModel() {
    try {
      context = canvas.getContext('webgl2', { antialias:true });
      if (!context) return;
      status.dataset.modelState = 'loading';
      status.textContent = '正在加载 3D 预览';
      texture.src = 'relief-orchid-export.webp';
      const [heights] = await Promise.all([loadHeights(), texture.decode()]);
      mesh = reliefMesh(heights);
      showModel();
    } catch {
      showStaticPreview();
    }
  }

  for (const button of materialButtons) {
    button.addEventListener('click', () => {
      material = button.dataset.material;
      for (const option of materialButtons) option.setAttribute('aria-pressed', String(option === button));
      drawSoon();
    });
  }
  new ResizeObserver(([entry]) => {
    ({ width, height } = entry.contentRect);
    if (!width || !height) return;
    if (!attempted) {
      attempted = true;
      loadModel();
    }
    if (!context) return;
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    drawSoon();
  }).observe(viewport);

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    showStaticPreview();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    showModel();
  });

  function rotate(dx, dy) {
    yaw = (yaw + dx) % (2 * Math.PI);
    pitch = clamp(pitch + dy, -1.36, 1.36);
    drawSoon();
  }

  function magnify(factor) {
    zoom = clamp(zoom * factor, .62, 2.6);
    drawSoon();
  }

  canvas.addEventListener('pointerdown', event => {
    if (!ready || !event.isPrimary || event.button !== 0) return;
    drag = { id:event.pointerId, x:event.clientX, y:event.clientY };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('creation-model-dragging');
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    rotate((event.clientX - drag.x) * .012, (event.clientY - drag.y) * .012);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    canvas.classList.remove('creation-model-dragging');
  });
  canvas.addEventListener('wheel', event => {
    if (!ready) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
    magnify(Math.exp(-event.deltaY * unit * .0014));
  }, { passive:false });
  canvas.addEventListener('keydown', event => {
    if (!ready || event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case 'ArrowLeft': rotate(-.13, 0); break;
      case 'ArrowRight': rotate(.13, 0); break;
      case 'ArrowUp': rotate(0, -.13); break;
      case 'ArrowDown': rotate(0, .13); break;
      case '+': case '=': magnify(1.12); break;
      case '-': magnify(1 / 1.12); break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
  });

  function reliefMesh(heights) {
    // Sample every second vertex of the exported grid for the interactive preview.
    const sample = 2;
    const sourceLast = sourceGrid - 1;
    const segments = sourceLast / sample;
    const stride = segments + 1;
    const frontCount = stride * stride;
    const flatFaces = segments * 4 + 1;
    const vertices = new Float32Array((frontCount + flatFaces * 4) * 9);
    const indices = new Uint32Array((segments * segments + flatFaces) * 6);
    const bottom = -.12;
    let vertexOffset = 0;
    let indexOffset = 0;

    // The OBJ uses X/Z for the plate face and millimeters for relief height.
    const elevation = (x, y) => heights[y * sourceGrid + x] * .06;
    function vertex(x, y, z, nx, ny, nz, u = 0, v = 0, front = 0) {
      vertices.set([x, y, z, nx, ny, nz, u, v, front], vertexOffset);
      vertexOffset += 9;
    }

    function quad(a, b, c, d, normal) {
      const first = vertexOffset / 9;
      for (const point of [a, b, c, d]) vertex(...point, ...normal);
      indices.set([first, first + 1, first + 2, first, first + 2, first + 3], indexOffset);
      indexOffset += 6;
    }

    for (let row = 0; row <= segments; row++) {
      const y = row * sample;
      const v = y / sourceLast;
      const above = Math.max(0, y - 1);
      const below = Math.min(sourceLast, y + 1);
      for (let column = 0; column <= segments; column++) {
        const x = column * sample;
        const u = x / sourceLast;
        const left = Math.max(0, x - 1);
        const right = Math.min(sourceLast, x + 1);
        // Normals use adjacent samples from the full export grid.
        const nx = (elevation(left, y) - elevation(right, y)) * sourceLast / (2 * (right - left));
        const ny = (elevation(x, below) - elevation(x, above)) * sourceLast / (3 * (below - above));
        vertex(u * 2 - 1, 1.5 - v * 3, elevation(x, y), nx, ny, 1, u, v, 1);
        if (row < segments && column < segments) {
          const i = row * stride + column;
          indices.set([i, i + stride, i + 1, i + 1, i + stride, i + stride + 1], indexOffset);
          indexOffset += 6;
        }
      }
    }

    function side(x0, y0, x1, y1, normal) {
      const a = [2 * x0 / segments - 1, 1.5 - 3 * y0 / segments];
      const b = [2 * x1 / segments - 1, 1.5 - 3 * y1 / segments];
      quad([...a, elevation(x0 * sample, y0 * sample)], [...a, bottom],
        [...b, bottom], [...b, elevation(x1 * sample, y1 * sample)], normal);
    }

    for (let i = 0; i < segments; i++) {
      side(i, 0, i + 1, 0, [0, 1, 0]);
      side(segments, i, segments, i + 1, [1, 0, 0]);
      side(i + 1, segments, i, segments, [0, -1, 0]);
      side(0, i + 1, 0, i, [-1, 0, 0]);
    }
    quad([-1, -1.5, bottom], [1, -1.5, bottom],
      [1, 1.5, bottom], [-1, 1.5, bottom], [0, 0, -1]);
    return {vertices, indices};
  }

  function createReliefRenderer(modelCanvas, gl, mesh) {
    const vertex = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vertex, `#version 300 es
      layout(location=0) in vec3 aPosition;
      layout(location=1) in vec3 aNormal;
      layout(location=2) in vec2 aUv;
      layout(location=3) in float aFront;
      uniform vec3 uAngle;
      uniform vec2 uFocal;
      out vec2 vUv;
      out vec3 vNormal;
      out vec3 vModelNormal;
      out vec3 vTextureX;
      out vec3 vTextureY;
      out vec3 vView;
      out float vRise;
      flat out float vFront;
      vec3 orbit(vec3 p) {
        vec3 s = sin(uAngle), c = cos(uAngle);
        p = vec3(c.x*p.x + s.x*p.z, p.y, c.x*p.z - s.x*p.x);
        p = vec3(p.x, c.y*p.y - s.y*p.z, s.y*p.y + c.y*p.z);
        return vec3(c.z*p.x - s.z*p.y, s.z*p.x + c.z*p.y, p.z);
      }
      void main() {
        vec3 p = orbit(aPosition);
        float distance = 4.65 - p.z;
        gl_Position = vec4(p.xy * uFocal, 1.012 * distance - .302, distance);
        vNormal = orbit(aNormal);
        vModelNormal = aNormal;
        vTextureX = orbit(vec3(1.0, 0.0, 0.0));
        vTextureY = orbit(vec3(0.0, -1.0, 0.0));
        vView = vec3(-p.xy, distance);
        vRise = aPosition.z;
        vUv = aUv;
        vFront = aFront;
      }
    `);
    gl.compileShader(vertex);
    const fragment = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fragment, `#version 300 es
      precision highp float;
      in vec2 vUv;
      in vec3 vNormal;
      in vec3 vModelNormal;
      in vec3 vTextureX;
      in vec3 vTextureY;
      in vec3 vView;
      in float vRise;
      flat in float vFront;
      uniform sampler2D uOrchid;
      uniform int uMaterial;
      out vec4 color;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 eye = normalize(vView);
        vec3 key = normalize(vec3(.46, .60, .86));
        vec3 fill = normalize(vec3(-.72, -.24, .58));
        vec3 albedo = vec3(.77, .775, .755);
        float raised = 0.0;
        if (uMaterial == 2) {
          color = vec4(normalize(vModelNormal) * .5 + .5, 1.0);
          return;
        }
        if (vFront > .5) {
          albedo = texture(uOrchid, vUv).rgb;
          raised = smoothstep(.003, .043, vRise);
          // Reuse the actual photograph's fine petal marks as subtle surface normals.
          vec2 stepUv = max(1.0 / vec2(textureSize(uOrchid, 0)), fwidth(vUv) * .63);
          vec3 left = texture(uOrchid, vUv - vec2(stepUv.x, 0.0)).rgb;
          vec3 right = texture(uOrchid, vUv + vec2(stepUv.x, 0.0)).rgb;
          vec3 upper = texture(uOrchid, vUv - vec2(0.0, stepUv.y)).rgb;
          vec3 lower = texture(uOrchid, vUv + vec2(0.0, stepUv.y)).rgb;
          const vec3 luminance = vec3(.2126, .7152, .0722);
          vec2 bump = raised * .82 * vec2(dot(left - right, luminance), dot(upper - lower, luminance));
          n = normalize(n + vTextureX * bump.x + vTextureY * bump.y);
          vec3 nearby = (left + right + upper + lower) * .25;
          albedo = clamp(albedo + (albedo - nearby) * (.20 + .43 * raised), 0.0, 1.0);
        }

        float lit = max(0.0, dot(n, key));
        float bounced = max(0.0, dot(n, fill));
        float specular = max(0.0, dot(n, normalize(key + eye)));
        float glaze = .055 * pow(specular, 18.0) + .055 * pow(specular, 62.0);
        if (uMaterial == 1) {
          const vec3 blue = vec3(.19, .45, .83);
          float exposure = .32 + .60 * lit + .13 * bounced;
          color = vec4(blue * (exposure + glaze), 1.0);
          return;
        }
        float ceramicExposure = .52 + .38 * lit + .10 * bounced;
        float photoExposure = .89 + .105 * lit + .038 * bounced;
        vec3 reflection = vec3(.94, .976, 1.0) * glaze * (.36 + .64 * raised);
        color = vec4(albedo * mix(ceramicExposure, photoExposure, vFront) + reflection, 1.0);
      }
    `);
    gl.compileShader(fragment);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    for (const [index, components, offset] of [[0,3,0],[1,3,3],[2,2,6],[3,1,8]]) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, components, gl.FLOAT, false, 36, offset * 4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    const angles = gl.getUniformLocation(program, 'uAngle');
    const focal = gl.getUniformLocation(program, 'uFocal');
    const materialUniform = gl.getUniformLocation(program, 'uMaterial');
    gl.uniform1i(gl.getUniformLocation(program, 'uOrchid'), 0);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    const imageTexture = gl.createTexture();

    return {
      loadTexture(image) {
        gl.bindTexture(gl.TEXTURE_2D, imageTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
        if (anisotropy) {
          const degree = Math.min(8, gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
          gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, degree);
        }
        gl.generateMipmap(gl.TEXTURE_2D);
      },
      draw(yaw, pitch, zoom, aspect, materialMode) {
        gl.viewport(0, 0, modelCanvas.width, modelCanvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const scale = Math.min(3.22, 3.85 * aspect) * zoom;
        gl.uniform3f(angles, yaw, pitch, -.17);
        gl.uniform2f(focal, scale / aspect, scale);
        gl.uniform1i(materialUniform, materialMode);
        gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_INT, 0);
      },
    };
  }
})();
