(() => {
  const section = document.getElementById('about');
  const pool = section?.querySelector('[data-outside-pool]');
  if (!pool) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const book = section.closest('main');
  const isActive = () => !section.hidden && !document.hidden && !book.hasAttribute('data-detail-open');
  const styles = {
    goggles:{mesh:'outside-duck-mesh.bin',texture:'outside-duck-albedo.webp',heading:-.24},
    tie:{mesh:'outside-duck-tie-mesh.bin',texture:'outside-duck-tie-albedo.webp',heading:.35},
    flower:{mesh:'outside-duck-flower-mesh.bin',texture:'outside-duck-flower-albedo.webp',heading:-.42,zoom:1.38},
    paint:{mesh:'outside-duck-paint-mesh.bin',texture:'outside-duck-paint-albedo.webp',heading:.38},
  };
  const ducks = Array.from(pool.querySelectorAll('[data-pool-duck]'),(element,index) => ({
    element,
    canvas:element.querySelector('canvas'),
    style:styles[element.dataset.poolDuck],
    phase:index*1.73,
    rest:{x:0,y:0},
    position:{x:0,y:0},
    velocity:{x:0,y:0},
    ripples:[],
    tilt:0,
    lift:0,
    turn:0,
    attempted:false,
    contextGeneration:0,
  }));
  const meshes = new Map();
  const poolImages = [...pool.querySelectorAll('img')];
  let width = 0;
  let height = 0;
  let frame = 0;
  let lastStep;
  let motionTime = 0;
  let press;
  let drag;
  let suppressClick = false;
  let pendingModel;

  function clamp(value,min,max) {
    return Math.max(min,Math.min(max,value));
  }

  function confine(duck,point) {
    const {left,right,top,bottom} = duck.limits;
    point.x = clamp(point.x,left,right);
    point.y = clamp(point.y,top,bottom);
  }

  function measurePool() {
    width = pool.clientWidth;
    height = pool.clientHeight;
    if (!width || !height) return;
    for (const duck of ducks) {
      const {offsetLeft,offsetTop,offsetWidth} = duck.element;
      const size = offsetWidth/height;
      // The wrapper is anchored at its waterline, below the center of its silhouette.
      const x = offsetLeft/height;
      const y = offsetTop/height;
      duck.limits = {
        x,y,size,
        left:.041*width/height+size*.48-x,
        right:.959*width/height-size*.48-x,
        top:.055+size*.89-y,
        bottom:.925-y,
      };
      confine(duck,duck.rest);
      confine(duck,duck.position);
      if (drag?.duck === duck) confine(duck,drag.target);
    }
  }

  function applyRipples(duck,time) {
    const {ripples,limits,position,velocity} = duck;
    for (let i = ripples.length-1; i >= 0; i--) {
      const {x,y,start,strength} = ripples[i];
      const age = time-start;
      const dx = limits.x+position.x-x*width/height;
      const dy = limits.y+position.y-limits.size*.5-y;
      const distance = Math.hypot(dx,dy);
      if (age > 1.45) {
        ripples.splice(i,1);
      } else if (age*.55 >= distance-.035) {
        const push = strength*.16*Math.exp(-distance*.8)/Math.max(distance,.05);
        velocity.x += dx*push;
        velocity.y += dy*push;
        duck.lift = Math.min(.085,duck.lift+.02*strength);
        duck.tilt = clamp(duck.tilt+strength*.032*(dx < 0 ? -1 : 1),-.13,.13);
        duck.turn = clamp(duck.turn+strength*.19*dx/Math.max(distance,.05),-.36,.36);
        ripples.splice(i,1);
      }
    }
  }

  function moveDuck(duck,time,elapsed) {
    if (press?.duck === duck) return;
    const {position,rest,velocity,phase} = duck;
    const held = drag?.duck === duck;
    if (motion.matches) {
      if (held) Object.assign(position,drag.target);
    } else {
      const targetX = held ? drag.target.x : rest.x+.027*Math.sin(motionTime*.66+phase)+.014*Math.sin(motionTime*1.19+phase*.6);
      const targetY = held ? drag.target.y : rest.y+.018*Math.sin(motionTime*.85+phase)+.012*Math.sin(motionTime*1.38+phase*.8);
      if (!held) applyRipples(duck,time);
      const spring = held ? 58 : 17;
      const damping = Math.exp(-(held ? 10.5 : 4.1)*elapsed);
      velocity.x = (velocity.x+(targetX-position.x)*spring*elapsed)*damping;
      velocity.y = (velocity.y+(targetY-position.y)*spring*elapsed)*damping;
      position.x += velocity.x*elapsed;
      position.y += velocity.y*elapsed;
      duck.lift *= Math.exp(-elapsed*2.8);
      duck.tilt *= Math.exp(-elapsed*2.3);
      duck.turn *= Math.exp(-elapsed*1.8);
    }
    confine(duck,position);
  }

  function separateDucks() {
    for (let i = 0; i < ducks.length; i++) {
      const a = ducks[i];
      for (let j = i+1; j < ducks.length; j++) {
        const b = ducks[j];
        const dx = b.limits.x+b.position.x-a.limits.x-a.position.x;
        const dy = b.limits.y+b.position.y-b.limits.size*.5-a.limits.y-a.position.y+a.limits.size*.5;
        const distance = Math.hypot(dx,dy);
        const overlap = (a.limits.size+b.limits.size)*.35-distance;
        if (overlap <= 0) continue;
        const pushX = overlap*.35*(distance > .001 ? dx/distance : 1);
        const pushY = distance > .001 ? overlap*.35*dy/distance : 0;
        for (const [duck,direction] of [[a,-1],[b,1]]) {
          if (drag?.duck === duck || press?.duck === duck) continue;
          duck.position.x += direction*pushX;
          duck.position.y += direction*pushY;
          confine(duck,duck.position);
        }
      }
    }
  }

  function requestFrame() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function pointerInWater(event) {
    const {left,top} = pool.getBoundingClientRect();
    return {x:(event.clientX-left)/height,y:(event.clientY-top)/height};
  }

  pool.addEventListener('outside-pool-ripple',event => {
    if (motion.matches || section.hidden) return;
    for (const duck of ducks) {
      if (drag?.duck === duck) continue;
      if (duck.ripples.length === 12) duck.ripples.shift();
      duck.ripples.push(event.detail);
    }
  });

  pool.addEventListener('pointerdown',event => {
    if (event.button !== 0 || !event.isPrimary) return;
    suppressClick = false;
    if (!height || press || drag || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const element = event.target.closest('[data-pool-duck]');
    const duck = ducks.find(candidate => candidate.element === element);
    if (!duck?.limits) return;

    press = {duck,id:event.pointerId,origin:{...duck.position},pointer:pointerInWater(event)};
  });

  window.addEventListener('pointermove',event => {
    const gesture = drag ?? press;
    if (gesture?.id !== event.pointerId) return;
    const pointer = pointerInWater(event);
    const dx = pointer.x-gesture.pointer.x;
    const dy = pointer.y-gesture.pointer.y;
    if (!drag) {
      const threshold = event.pointerType === 'touch' ? 9 : 6;
      if (Math.hypot(dx,dy)*height < threshold) return;
      drag = {...press,target:{...press.origin}};
      press = undefined;
      suppressClick = true;
      drag.duck.ripples.length = 0;
      pool.setPointerCapture(event.pointerId);
      pool.classList.add('is-dragging-duck');
      drag.duck.element.classList.add('is-dragging');
    }
    const weight = motion.matches ? .86 : 1;
    drag.target.x = drag.origin.x+dx*weight;
    drag.target.y = drag.origin.y+dy*weight;
    confine(drag.duck,drag.target);
    requestFrame();
  });

  pool.addEventListener('click',event => {
    if (!suppressClick || !event.detail || event.button !== 0) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  },true);

  function releaseDrag(event) {
    if (press && (!event || press.id === event.pointerId)) press = undefined;
    if (!drag || (event && drag.id !== event.pointerId)) return;
    const {duck,id,origin,target} = drag;
    drag = null;
    const {position,rest,velocity} = duck;
    if (motion.matches) Object.assign(position,target);
    duck.element.classList.remove('is-dragging');
    pool.classList.remove('is-dragging-duck');
    if (pool.hasPointerCapture(id)) pool.releasePointerCapture(id);
    const rebound = motion.matches || event?.type === 'pointercancel' ? 0 : .18;
    rest.x = position.x+(origin.x-position.x)*rebound;
    rest.y = position.y+(origin.y-position.y)*rebound;
    velocity.x = clamp(velocity.x,-.65,.65);
    velocity.y = clamp(velocity.y,-.65,.65);
    requestFrame();
  }

  window.addEventListener('pointerup',releaseDrag);
  window.addEventListener('pointercancel',releaseDrag);
  pool.addEventListener('lostpointercapture',event => {
    if (event.target === pool) releaseDrag(event);
  });

  async function loadMesh(url, signal) {
    const compressed = typeof DecompressionStream === 'function';
    const response = await fetch(compressed ? url.replace(/\.bin$/, '-gzip.bin') : url, {priority:'low', signal});
    if (!response.ok) throw new Error('Duck model could not be loaded');
    const data = compressed
      ? await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : await response.arrayBuffer();
    const header = new DataView(data);
    const vertexCount = header.getUint32(0,true);
    const indexCount = header.getUint32(4,true);
    // Each vertex stores position, normal and UV as eight float32 values.
    const indexOffset = 8+vertexCount*32;
    if (!vertexCount || vertexCount > 65535 || !indexCount || indexCount%3 || indexOffset+indexCount*2 !== data.byteLength) {
      throw new Error('Duck model data is invalid');
    }
    return {
      vertices:new Float32Array(data,8,vertexCount*8),
      indices:new Uint16Array(data,indexOffset,indexCount),
    };
  }

  async function loadAppearance({mesh,texture}, signal) {
    const model = meshes.get(mesh) ?? loadMesh(mesh, signal).then(geometry => {
      meshes.set(mesh, geometry);
      return geometry;
    });
    const response = fetch(texture.replace(/\.webp$/, '-512.webp'), {priority:'low', signal}).then(result => {
      if (!result.ok) throw new Error('Duck texture could not be loaded');
      return result.blob();
    });
    const [geometry, pixels] = await Promise.all([model, response]);
    const image = new Image();
    const localTexture = URL.createObjectURL(pixels);
    try {
      image.src = localTexture;
      await image.decode();
      return {...geometry, texture:image};
    } finally {
      URL.revokeObjectURL(localTexture);
    }
  }

  function resizeCanvas(duck) {
    const size = Math.round(duck.element.clientWidth*Math.min(devicePixelRatio || 1,1.5));
    const {canvas} = duck;
    if (size && (canvas.width !== size || canvas.height !== size)) canvas.width = canvas.height = size;
  }

  async function initializeRenderer(duck, signal) {
    duck.attempted = true;
    const generation = duck.contextGeneration;
    try {
      const gl = duck.canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:true,powerPreference:'low-power'});
      if (!gl) return;
      duck.appearance ??= await loadAppearance(duck.style, signal);
      if (generation !== duck.contextGeneration) return;
      if (!isActive()) {
        duck.attempted = false;
        return;
      }
      if (gl.isContextLost()) return;
      duck.renderer = createRenderer(gl,duck.appearance,duck.style.zoom);
      if (!duck.renderer) return;
      requestFrame();
    } catch {
      if (signal.aborted) duck.attempted = false;
    }
  }

  async function scheduleModel() {
    if (!isActive() || pendingModel || !poolImages.every(image => image.complete)) return;
    const next = ducks.find(duck => !duck.attempted);
    if (!next) return;
    // The lightweight previews and water load first. Keep one optional model in flight.
    const controller = new AbortController();
    pendingModel = controller;
    try {
      await initializeRenderer(next, controller.signal);
    } finally {
      controller.abort();
      pendingModel = undefined;
      scheduleModel();
    }
  }

  function createRenderer(gl,mesh,zoom = 1.6) {
    const vertexSource = `
      attribute vec3 aPosition;
      attribute vec3 aNormal;
      attribute vec2 aUV;
      uniform vec3 uAngles;
      uniform float uFloat;
      uniform float uZoom;
      varying vec3 vNormal;
      varying vec2 vUV;
      varying float vHeight;

      vec3 rotateX(vec3 p, float a) {
        float c=cos(a), s=sin(a);
        return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);
      }
      vec3 rotateY(vec3 p, float a) {
        float c=cos(a), s=sin(a);
        return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x);
      }
      vec3 rotateZ(vec3 p, float a) {
        float c=cos(a), s=sin(a);
        return vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);
      }
      void main() {
        vec3 pivot = vec3(0.,.45,0.);
        vec3 model = rotateZ(rotateY(aPosition-pivot,uAngles.x),uAngles.y);
        vHeight = model.y+pivot.y+uFloat;
        vec3 view = rotateX(model+vec3(0.,uFloat,0.),uAngles.z);
        vNormal = rotateX(rotateZ(rotateY(aNormal,uAngles.x),uAngles.y),uAngles.z);
        vUV = aUV;
        gl_Position = vec4(view.x*uZoom,(view.y+.058)*uZoom,-view.z*.65,1.);
      }
    `;
    const fragmentSource = `
      precision mediump float;
      uniform sampler2D uTexture;
      varying vec3 vNormal;
      varying vec2 vUV;
      varying float vHeight;

      void main() {
        if (vHeight < .055) discard;
        vec3 n = normalize(vNormal);
        vec3 light = normalize(vec3(-.45,.58,.68));
        float diffuse = max(0.,dot(n,light));
        float fill = max(0.,dot(n,normalize(vec3(.73,.21,.54))));
        float bounce = max(0.,-n.y);
        float spec = pow(max(0.,dot(n,normalize(light+vec3(0.,0.,1.)))),32.);
        vec3 base = texture2D(uTexture,vUV).rgb;
        vec3 color = base*(.72+.23*diffuse+.12*fill)
          + vec3(.015,.07,.09)*bounce
          + vec3(1.,.96,.89)*spec*.13;
        gl_FragColor = vec4(color,1.);
      }
    `;

    function compile(type,source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (gl.getShaderParameter(shader,gl.COMPILE_STATUS)) return shader;
      gl.deleteShader(shader);
      return null;
    }

    const vertex = compile(gl.VERTEX_SHADER,vertexSource);
    const fragment = compile(gl.FRAGMENT_SHADER,fragmentSource);
    if (!vertex || !fragment) return;
    const program = gl.createProgram();
    gl.attachShader(program,vertex);
    gl.attachShader(program,fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return;
    gl.useProgram(program);

    const vertices = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
    gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
    for (const [name,size,offset] of [['aPosition',3,0],['aNormal',3,12],['aUV',2,24]]) {
      const location = gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location,size,gl.FLOAT,false,32,offset);
    }
    const indices = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,mesh.texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(gl.getUniformLocation(program,'uTexture'),0);
    gl.uniform1f(gl.getUniformLocation(program,'uZoom'),zoom);
    if (gl.getError() !== gl.NO_ERROR) return;

    const orientation = gl.getUniformLocation(program,'uAngles');
    const floating = gl.getUniformLocation(program,'uFloat');
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0,0,0,0);

    return (angle,lean,pitch,lift) => {
      if (gl.isContextLost()) return false;
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(orientation,angle,lean,pitch);
      gl.uniform1f(floating,lift);
      gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);
      return true;
    };
  }

  function updatePose(duck,age) {
    const {element,phase,position,style,tilt,lift,turn,velocity} = duck;
    element.style.transform = 'translate3d('+position.x*height+'px,'+position.y*height+'px,0)';
    const calm = motion.matches;
    const angle = calm ? 0 : .18*Math.sin(age*.62+phase)+.09*Math.sin(age*1.08+phase*.7)+turn;
    const lean = calm ? 0 : tilt+.06*velocity.x+.032*Math.sin(age*1.48+phase);
    const pitch = calm ? .69 : .69+.044*Math.sin(age*1.21+phase);
    if (!duck.renderer) return;
    // Resizing clears the WebGL buffer. Paint before the browser can composite it.
    resizeCanvas(duck);
    // The exported meshes face +X. Turn them toward the camera (+Z).
    const painted = duck.renderer(-Math.PI/2+style.heading+angle,lean,pitch,calm ? 0 : lift*.48+.008*Math.sin(age*1.61+phase));
    if (painted && !element.classList.contains('has-duck-model')) element.classList.add('has-duck-model');
  }

  function render(now) {
    frame = 0;
    if (!isActive() || !height || !width) return;
    const time = now/1000;
    const interval = 1 / (drag ? 36 : 24);
    if (lastStep === undefined || time-lastStep + .001 >= interval || motion.matches) {
      const elapsed = lastStep === undefined ? 1/36 : Math.min(time-lastStep,.05);
      lastStep = time;
      if (!motion.matches) motionTime += elapsed;
      for (const duck of ducks) moveDuck(duck,time,elapsed);
      if (!motion.matches || drag) separateDucks();
      for (const duck of ducks) updatePose(duck,motionTime);
    }
    if (!motion.matches) requestFrame();
  }

  function sync() {
    if (!isActive()) {
      pendingModel?.abort();
      releaseDrag();
      cancelAnimationFrame(frame);
      frame = 0;
      lastStep = undefined;
      for (const duck of ducks) duck.ripples.length = 0;
      return;
    }
    measurePool();
    if (!width || !height) return;
    requestFrame();
    scheduleModel();
  }

  for (const duck of ducks) {
    duck.canvas.addEventListener('webglcontextlost',event => {
      event.preventDefault();
      duck.contextGeneration++;
      duck.renderer = undefined;
      duck.element.classList.remove('has-duck-model');
    });
    duck.canvas.addEventListener('webglcontextrestored',() => {
      duck.attempted = false;
      scheduleModel();
    });
  }
  for (const image of poolImages) {
    image.addEventListener('load', scheduleModel, {once:true});
    image.addEventListener('error', scheduleModel, {once:true});
  }
  motion.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  new ResizeObserver(sync).observe(pool);
  const stateObserver = new MutationObserver(sync);
  stateObserver.observe(section,{attributes:true,attributeFilter:['hidden']});
  stateObserver.observe(book,{attributes:true,attributeFilter:['data-detail-open']});
  sync();
})();
