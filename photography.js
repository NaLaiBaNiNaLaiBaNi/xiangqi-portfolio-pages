(() => {
  const root = document.querySelector('#photography');
  if (!root) return;

  const select = key => root.querySelector(`[data-shoot-${key}]`);
  const steps = [...root.querySelectorAll('button[data-shoot-step]')];
  const panels = [...root.querySelectorAll('[data-shoot-panel]')];
  const visitedSteps = new Set([0]);
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const framingButtons = [...root.querySelectorAll('button[data-shoot-framing]')];
  const image = select('image');
  const clip = image.closest('[data-shoot-crop]');
  const video = select('video');
  const grid = select('grid');
  const subject = select('subject');
  const zoomLabel = select('scale');
  const cameraButton = select('camera');
  const cameraStatus = select('camera-status');
  const guideButton = select('guide-next');
  const shutterButton = select('shutter');

  const examples = {
    outfit: {
      src: 'photography/outfit-retouched.webp', ratio: 2 / 3, crop: '', source: '穿搭示例',
      alt: '戴贝雷帽、穿粉色长裙的全身穿搭', caption: '从帽子到鞋子，先把整套穿搭拍完整。',
    },
    scene: {
      src: 'photography/scene.webp', ratio: .745, crop: 'scene', source: '景点示例',
      alt: '从威斯敏斯特桥看大本钟和桥边栏杆', caption: '大本钟在远处，栏杆的斜线从近处通向钟楼。',
    },
  };
  const plans = {
    half: {
      src: 'photography/half.webp', ratio: .742, crop: '', alt: '人物侧靠栏杆，大本钟在身后的半身照',
      caption: '半身参考 · 人物在右，钟面留在左上方。',
      pose: '身体侧对栏杆，手肘轻搭，回头看镜头。',
      composition: '人物放在画面右侧，给左上方的钟面留空间。',
      lens: '竖拍 · 从 1× 起步，再放大到约 1.3×。',
      guidance: [
        { title: '向前一步', detail: '摄影师靠近人物，让肩膀和眼睛成为画面的重点。', zoom: 1, scale: 1 },
        { title: '镜头再拉大 0.3×', detail: '把镜头从 1× 拉到约 1.3×，确认左侧钟面仍在框内。', zoom: 1, scale: 1.07 },
        { title: '对齐了，可以拍', detail: '镜头保持约 1.3×，等人物回头时按下快门。', zoom: 1.3, scale: 1.16 },
      ],
    },
    full: {
      src: 'photography/full.webp', ratio: .507, crop: 'full', alt: '人物站在桥边，裙摆、鞋子和大本钟都入镜的全身照',
      caption: '全身参考 · 保留鞋尖和塔尖，让栏杆把视线带向远处。',
      pose: '一只手轻搭栏杆，重心放在后脚，留出裙摆的弧度。',
      composition: '沿着栏杆斜拍，人物和塔尖错开，鞋下留一点空。',
      lens: '竖拍 · 用 1× 同时保留鞋子和塔尖。',
      guidance: [
        { title: '后退一步', detail: '摄影师往后退，让鞋子和裙摆先完整入镜。', zoom: 1.2, scale: 1.17 },
        { title: '镜头往回收 0.2×', detail: '把镜头从约 1.2× 拉回 1×，给塔尖和鞋下留白。', zoom: 1.2, scale: 1.08 },
        { title: '对齐了，可以拍', detail: '保持 1×，沿栏杆方向取景，人物站稳后拍摄。', zoom: 1, scale: 1 },
      ],
    },
  };

  let step = 0;
  let nextAnimation = null;
  let framing = 'half';
  let guideIndex = 0;
  let cameraActive = false;
  let cameraRequest = 0;
  const camera = window.createPhotographyCamera?.({ video, onUpdate: updateCamera });

  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function setZoom(zoom) {
    zoomLabel.hidden = !Number.isFinite(zoom);
    if (!zoomLabel.hidden) setText(zoomLabel, `${Math.round(zoom * 10) / 10}×`);
  }

  function showImage(photo) {
    if (image.getAttribute('src') !== photo.src) image.src = photo.src;
    image.alt = photo.alt;
    clip.dataset.shootCrop = photo.crop;
    clip.style.setProperty('--shoot-photo-ratio', photo.ratio);
    setText(select('source'), photo.source);
    setText(select('caption'), photo.caption);
  }

  function showPlan() {
    const plan = plans[framing];
    showImage({ ...plan, source: '成片示例' });
    setText(select('plan-tip'), framing === 'half'
      ? '想突出表情和领口？先试半身照。'
      : '想把整套穿搭拍进去？全身照记得留出鞋尖的空间。');
    setText(select('pose'), plan.pose);
    setText(select('composition'), plan.composition);
    setText(select('lens'), plan.lens);
    for (const button of framingButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.shootFraming === framing));
    }
  }

  function showGuide() {
    const plan = plans[framing];
    const guidance = plan.guidance[guideIndex];
    showImage({ ...plan, source: '跟拍模拟', caption: '按提示调整示例画面，观察站位和取景范围的变化。' });
    setText(select('guide-title'), guidance.title);
    setText(select('guide-detail'), guidance.detail);
    setText(select('guide-progress'), `${guideIndex + 1} / ${plan.guidance.length}`);
    setText(guideButton, guideIndex === plan.guidance.length - 1 ? '再体验一次 ↺' : '下一条提示 →');
    clip.style.setProperty('--shoot-photo-scale', guidance.scale);
    setZoom(guidance.zoom);
    guideButton.hidden = false;
  }

  function render() {
    root.dataset.shootFraming = framing;
    video.hidden = true;
    if (shutterButton) shutterButton.hidden = true;
    image.hidden = false;
    grid.hidden = step !== 3;
    if (subject) subject.hidden = step !== 3;
    clip.style.removeProperty('--shoot-photo-scale');
    setZoom();

    steps.forEach((button, index) => {
      const active = index === step;
      button.dataset.shootState = active ? 'active' : visitedSteps.has(index) ? 'visited' : 'available';
      if (active) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
      panels[index].hidden = !active;
    });

    switch (step) {
      case 0: showImage(examples.outfit); break;
      case 1: showImage(examples.scene); break;
      case 2: showPlan(); break;
      case 3: showGuide(); break;
    }
  }

  function showStep(index) {
    if (index === step || !panels[index]) return;
    nextAnimation?.cancel();
    nextAnimation = null;
    if (step === 3) {
      stopCamera();
      setText(cameraStatus, '');
    }
    step = index;
    visitedSteps.add(step);
    if (step === 3) guideIndex = 0;
    render();
    const heading = panels[step].querySelector('h3');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }

  function updateCamera({ phase, title, detail, zoom }) {
    if (!cameraActive || step !== 3 || root.hidden) return;
    if (phase === 'error' || (phase === 'unsupported' && !video.srcObject)) {
      stopCamera();
      render();
      setText(cameraStatus, detail || title);
      return;
    }
    if (phase === 'loading') {
      setText(cameraStatus, detail || '正在启动相机…');
      return;
    }
    if (root.dataset.shootLive !== 'true') {
      root.dataset.shootLive = 'true';
      if (shutterButton) {
        shutterButton.hidden = false;
        shutterButton.disabled = false;
      }
      setText(cameraStatus, '相机已开启。');
    }
    image.hidden = true;
    video.hidden = false;
    setText(select('source'), '实时取景');
    setText(select('caption'), '相机画面仅在浏览器内处理。');
    setText(select('guide-progress'), '实时');
    setText(select('guide-title'), title);
    setText(select('guide-detail'), detail);
    setZoom(zoom);
  }

  async function saveShot() {
    if (!cameraActive || video.hidden || shutterButton.disabled) return;
    const ratio = video.clientWidth / video.clientHeight;
    if (!Number.isFinite(ratio) || ratio <= 0 || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      setText(cameraStatus, '画面正在载入，稍等一下再拍。');
      return;
    }

    const request = cameraRequest;
    shutterButton.disabled = true;
    setText(cameraStatus, '正在保存照片…');
    try {
      const width = Math.max(1, Math.round(Math.min(video.videoWidth, video.videoHeight * ratio)));
      const height = Math.max(1, Math.round(Math.min(video.videoHeight, video.videoWidth / ratio)));
      const photo = document.createElement('canvas');
      photo.width = width;
      photo.height = height;
      photo.getContext('2d').drawImage(video, (video.videoWidth - width) / 2, (video.videoHeight - height) / 2,
        width, height, 0, 0, width, height);
      const blob = await new Promise(resolve => photo.toBlob(resolve, 'image/jpeg', .92));
      if (request !== cameraRequest) return;
      if (!blob) {
        setText(cameraStatus, '这张照片保存失败，可以再拍一次。');
        return;
      }
      const url = URL.createObjectURL(blob);
      const download = document.createElement('a');
      download.href = url;
      download.download = `跟拍照片-${Date.now()}.jpg`;
      download.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setText(cameraStatus, '已发起照片保存，请查看浏览器下载。');
    } catch {
      if (request === cameraRequest) setText(cameraStatus, '这张照片保存失败，可以再拍一次。');
    } finally {
      if (request === cameraRequest) shutterButton.disabled = false;
    }
  }

  function stopCamera() {
    if (!cameraActive) return;
    cameraActive = false;
    cameraRequest++;
    camera.stop();
    delete root.dataset.shootLive;
    setText(cameraButton, '打开相机');
  }

  async function toggleCamera() {
    if (cameraActive) {
      stopCamera();
      render();
      setText(cameraStatus, '相机已关闭。');
      return;
    }
    if (!camera) {
      setText(cameraStatus, '相机暂不可用，仍可体验示例指引。');
      return;
    }
    const request = ++cameraRequest;
    cameraActive = true;
    guideButton.hidden = true;
    setText(cameraButton, '关闭相机');
    setText(cameraStatus, '正在启动相机…');
    try {
      await camera.start(framing);
    } catch {
      if (request === cameraRequest) updateCamera({ phase: 'error', title: '相机暂不可用', detail: '仍可体验示例指引。' });
    }
  }

  steps.forEach((button, index) => button.addEventListener('click', () => showStep(index)));
  for (const button of root.querySelectorAll('[data-shoot-next]')) {
    const surface = button.querySelector('.shoot-magnetic-surface');
    if (surface) {
      button.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse' || !motion.matches) return;
        const bounds = button.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width - .5;
        const y = (event.clientY - bounds.top) / bounds.height - .5;
        button.style.setProperty('--shoot-magnet-x', `${x * 11}px`);
        button.style.setProperty('--shoot-magnet-y', `${y * 7}px`);
      });
      button.addEventListener('pointerleave', () => {
        button.style.removeProperty('--shoot-magnet-x');
        button.style.removeProperty('--shoot-magnet-y');
      });
    }
    button.addEventListener('click', () => {
      if (nextAnimation) return;
      const index = step + 1;
      if (!surface?.animate || !motion.matches) {
        showStep(index);
        return;
      }
      const animation = surface.animate([
        { transform: 'scale(.966)' },
        { transform: 'scale(1.022)', offset: .6 },
        { transform: 'scale(1)' },
      ], { duration: 145, easing: 'ease-out' });
      nextAnimation = animation;
      animation.addEventListener('finish', () => {
        if (nextAnimation !== animation) return;
        nextAnimation = null;
        if (!root.hidden) showStep(index);
      }, { once: true });
    });
  }
  for (const button of framingButtons) {
    button.addEventListener('click', () => {
      framing = button.dataset.shootFraming;
      root.dataset.shootFraming = framing;
      showPlan();
    });
  }
  guideButton.addEventListener('click', () => {
    guideIndex = (guideIndex + 1) % plans[framing].guidance.length;
    showGuide();
  });
  cameraButton.addEventListener('click', toggleCamera);
  shutterButton?.addEventListener('click', saveShot);

  function stopHiddenCamera() {
    if (!cameraActive) return;
    stopCamera();
    render();
    setText(cameraStatus, '');
  }

  new MutationObserver(() => {
    if (!root.hidden) return;
    nextAnimation?.cancel();
    nextAnimation = null;
    stopHiddenCamera();
  }).observe(root, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopHiddenCamera();
  });
  window.addEventListener('pagehide', stopHiddenCamera);

  render();
  root.dispatchEvent(new Event('photography-ready'));
})();
