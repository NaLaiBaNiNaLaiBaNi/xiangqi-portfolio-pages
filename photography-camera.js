(() => {
  const visionPackage = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
  const faceModel = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
  const cameraErrors = {
    NotAllowedError: '请在浏览器里允许相机访问，或继续体验示例。',
    NotFoundError: '没有找到可用的相机，可以继续体验示例。',
    NotReadableError: '相机可能正被其他应用占用，关闭后再试。',
  };

  function faceInView(video, detections) {
    const width = video.clientWidth || video.videoWidth;
    const height = video.clientHeight || video.videoHeight;
    const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
    const viewWidth = width / scale;
    const viewHeight = height / scale;
    let subject;
    for (const { boundingBox:box } of detections) {
      if (!box) continue;
      // Match the same centered crop as the portrait viewfinder.
      const x = .5 + (box.originX + box.width / 2 - video.videoWidth / 2) / viewWidth;
      const y = .5 + (box.originY + box.height / 2 - video.videoHeight / 2) / viewHeight;
      const size = box.height / viewHeight;
      if (x >= 0 && x <= 1 && y >= 0 && y <= 1 && size > (subject?.size ?? 0)) subject = {x, y, size};
    }
    return subject;
  }

  function framingHint(subject, mode) {
    const full = mode === 'full';
    const target = full ? .075 : .18;
    const {x, y, size} = subject;
    if (size > target * 1.27) return ['摄影师后退一步', full ? '把鞋尖和头顶都留进取景框。' : '给头顶和肩膀多留一点空间。'];
    if (x < .18) return ['镜头向左一点', '把人物带回取景线以内。'];
    if (x > .82) return ['镜头向右一点', '把人物带回取景线以内。'];
    if (y < .13) return ['镜头抬高一点', '在头顶上方留一小段空间。'];
    if (y > .66) return ['镜头压低一点', '把人物带回画面内侧。'];
    if (size < target * .67) return ['摄影师前进一步', '让人物更清楚，同时保留背景的主要景物。'];
    if (size < target * .84) return [`镜头放大约 ${(target / size).toFixed(1)} 倍`, '以当前画面为起点，也可以向前挪一小步。'];
    return ['位置合适，稳住镜头', full ? '再确认鞋尖和景物完整入镜。' : '再确认眼睛和肩膀的构图。'];
  }

  window.createPhotographyCamera = function ({video, onUpdate}) {
    let current;
    let detectorQueue = Promise.resolve();

    function stop() {
      const session = current;
      if (!session) return;
      current = null;
      clearTimeout(session.timer);
      video.srcObject = null;
      session.stream?.getTracks().forEach(track => track.stop());
      session.detector?.close();
    }

    function report(session, phase, title, detail) {
      const zoom = session.stream?.getVideoTracks()[0]?.getSettings().zoom;
      const stamp = [phase, title, detail, zoom].join('|');
      if (current !== session || stamp === session.lastUpdate) return;
      session.lastUpdate = stamp;
      onUpdate({phase, title, detail, zoom});
    }

    function fail(session, phase, title, detail) {
      if (current !== session) return;
      stop();
      onUpdate({phase, title, detail});
    }

    function useGuides(session) {
      session.detector?.close();
      session.detector = null;
      report(session, 'live', '对照取景线调整', '构图识别暂不可用，可按取景线和当前方案手动调整。');
    }

    function analyze(session) {
      if (current !== session) return;
      if (video.videoWidth && video.readyState >= 2 && session.lastFrame !== video.currentTime) {
        session.lastFrame = video.currentTime;
        let next;
        try {
          const {detections} = session.detector.detectForVideo(video, performance.now());
          next = faceInView(video, detections);
        } catch {
          useGuides(session);
          return;
        }
        if (next) {
          const previous = session.subject ?? next;
          session.subject = {
            x: previous.x * .62 + next.x * .38,
            y: previous.y * .62 + next.y * .38,
            size: previous.size * .62 + next.size * .38,
          };
          session.missing = 0;
          const [title, detail] = framingHint(session.subject, session.mode);
          if (title === session.candidate) report(session, 'live', title, detail);
          session.candidate = title;
        } else if (++session.missing >= 3) {
          session.subject = null;
          session.candidate = '';
          report(session, 'live', '让人物进入取景框', '让人物面向镜头，并尽量避开背光或遮挡。');
        }
      }
      if (current === session) session.timer = setTimeout(() => analyze(session), 220);
    }

    function prepareDetector(session) {
      session.timer = setTimeout(() => report(session, 'live', '先对照取景线调整', '构图识别仍在加载，可先按当前方案取景。'), 8000);
      // Serialize WASM initialization if the user closes and immediately reopens the camera.
      detectorQueue = detectorQueue.then(async () => {
        if (current !== session) return;
        const {FaceDetector, FilesetResolver} = await import(`${visionPackage}/vision_bundle.mjs`);
        const files = await FilesetResolver.forVisionTasks(`${visionPackage}/wasm`);
        if (current !== session) return;
        const detector = await FaceDetector.createFromOptions(files, {
          baseOptions: {modelAssetPath:faceModel, delegate:'CPU'},
          runningMode: 'VIDEO',
          minDetectionConfidence: .5,
        });
        if (current !== session) {
          detector.close();
          return;
        }
        clearTimeout(session.timer);
        session.detector = detector;
        analyze(session);
      }).catch(() => {
        if (current !== session) return;
        clearTimeout(session.timer);
        useGuides(session);
      });
    }

    async function start(mode) {
      stop();
      const session = {mode, lastFrame:-1, missing:0};
      current = session;
      if (!navigator.mediaDevices?.getUserMedia) {
        fail(session, 'unsupported', '当前环境无法打开相机', '请用支持相机的浏览器打开页面，或继续体验示例。');
        return;
      }
      report(session, 'loading', '正在打开相机', '请在浏览器弹窗中允许使用相机。');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio:false,
          video: {facingMode:{ideal:'environment'}, width:{ideal:960}, height:{ideal:720}},
        });
        if (current !== session) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        session.stream = stream;
        stream.getVideoTracks()[0].addEventListener('ended', () => {
          fail(session, 'error', '相机已断开', '可以重新打开相机，或继续体验示例。');
        }, {once:true});
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;
        await video.play();
        if (current !== session) return;
        report(session, 'live', '正在加载构图识别', '相机画面只在本机处理。');
        prepareDetector(session);
      } catch (error) {
        fail(session, 'error', '相机暂未打开', cameraErrors[error.name] ?? '请检查相机权限，也可以继续体验示例。');
      }
    }

    window.addEventListener('pagehide', stop);
    return {start, stop};
  };
})();
