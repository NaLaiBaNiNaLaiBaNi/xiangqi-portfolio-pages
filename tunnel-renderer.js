function createTunnelRenderer(track, textureReady, contextLost) {
  const canvas = document.createElement('canvas');
  canvas.className = 'tunnel-canvas';
  const gl = canvas.getContext('webgl2', { alpha:true, antialias:true, depth:false, stencil:false });
  if (!gl) return null;

  const vertex = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vertex, `#version 300 es
    in vec2 aCorner;
    uniform mat3 uProjection;
    uniform vec2 uViewport;
    out vec2 vUv;
    void main() {
      vec3 point = uProjection * vec3(aCorner, 1.0);
      vec2 clip = (point.xy * 2.0 / uViewport - point.z) * vec2(1.0, -1.0);
      gl_Position = vec4(clip, 0.0, point.z);
      vUv = aCorner;
    }
  `);
  gl.compileShader(vertex);

  const fragment = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fragment, `#version 300 es
    precision highp float;
    in vec2 vUv;
    uniform sampler2D uPhoto;
    uniform vec2 uRim;
    uniform float uOpacity;
    uniform float uMipBias;
    out vec4 color;
    void main() {
      vec2 uv = (vUv - uRim) / (1.0 - 2.0 * uRim);
      vec3 photo = texture(uPhoto, uv, uMipBias).rgb;
      vec2 edge = (min(vUv, 1.0 - vUv) - uRim) / fwidth(vUv);
      float coverage = smoothstep(-0.5, 0.5, min(edge.x, edge.y));
      vec3 ink = mix(vec3(1.0, 0.9765, 0.9137), photo, coverage);
      color = vec4(ink * uOpacity, uOpacity);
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
  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
  const cornerAttribute = gl.getAttribLocation(program, 'aCorner');
  gl.enableVertexAttribArray(cornerAttribute);
  gl.vertexAttribPointer(cornerAttribute, 2, gl.FLOAT, false, 0, 0);

  const viewportUniform = gl.getUniformLocation(program, 'uViewport');
  const projectionUniform = gl.getUniformLocation(program, 'uProjection');
  const rimUniform = gl.getUniformLocation(program, 'uRim');
  const opacityUniform = gl.getUniformLocation(program, 'uOpacity');
  const mipBiasUniform = gl.getUniformLocation(program, 'uMipBias');
  gl.uniform1i(gl.getUniformLocation(program, 'uPhoto'), 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const textures = new Map();
  function getTexture(url) {
    if (textures.has(url)) return textures.get(url);
    textures.set(url, null);
    const image = new Image();
    image.onload = () => {
      if (gl.isContextLost()) return;
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      textures.set(url, texture);
      textureReady();
    };
    image.src = url;
    return null;
  }

  canvas.addEventListener('webglcontextlost', contextLost, { once:true });
  track.replaceChildren(canvas);

  return {
    canvas,
    resize(width, height) {
      // A finer backing buffer evens out subpixel movement of the narrow paper edges.
      const pixelRatio = Math.min(2, Math.max(1.5, devicePixelRatio));
      const pixelsWide = Math.round(width * pixelRatio);
      const pixelsHigh = Math.round(height * pixelRatio);
      if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
      if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
      gl.viewport(0, 0, pixelsWide, pixelsHigh);
      gl.uniform2f(viewportUniform, width, height);
    },
    draw(cards) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const card of cards) {
        card.drawn = false;
        const { thumb, thumbSmall } = card.photo;
        const detailed = !thumbSmall || card.projectedSize >= 80 ? getTexture(thumb) : textures.get(thumb);
        const texture = detailed || getTexture(thumbSmall || thumb);
        if (!texture) continue;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniformMatrix3fv(projectionUniform, false, card.projection);
        gl.uniform2f(rimUniform, card.rim / card.planeWidth, card.rim / card.planeHeight);
        gl.uniform1f(opacityUniform, card.alpha);
        gl.uniform1f(mipBiasUniform, card.mipBias);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        card.drawn = true;
      }
    },
  };
}
