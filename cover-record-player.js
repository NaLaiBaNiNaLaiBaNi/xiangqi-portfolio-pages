(() => {
  const player = document.querySelector('.cover-record-player');
  if (!player) return;

  const track = document.getElementById('record-track');
  const volume = document.querySelector('.reader-music-volume');
  const volumeControl = volume.parentElement;
  const musicToggle = document.querySelector('.reader-music-toggle');
  const detailToggle = document.querySelector('.reader-detail-music-toggle');
  const musicToggles = [musicToggle, detailToggle].filter(Boolean);
  const musicActions = musicToggle.parentElement;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const playingSpeed = 200; // 33 1/3 rpm in degrees per second.
  const brakingTime = 1.3;
  const startingTime = .85;
  let playing = false;
  let needsMusicControl = false;
  let speed = 0;
  let angle = 0;
  let frame = null;
  let lastTime = null;

  try {
    const saved = localStorage.getItem('folio-music-volume');
    if (saved !== null) volume.value = saved;
  } catch {
    // Playback remains available when storage is restricted.
  }

  function applyVolume() {
    const value = volume.valueAsNumber;
    track.volume = value / 100;
    volumeControl.style.setProperty('--music-volume', value / 100);
    volume.setAttribute('aria-valuetext', `${value}%`);
    volume.title = `背景音乐音量 ${value}%`;
  }

  volume.addEventListener('input', () => {
    applyVolume();
    try {
      localStorage.setItem('folio-music-volume', volume.value);
    } catch {
      // The chosen volume still applies while this page stays open.
    }
  });
  applyVolume();

  function canAnimate() {
    return !player.hidden && !document.hidden && !reducedMotion.matches;
  }

  function advance(now) {
    const elapsed = Math.max(0, now - lastTime) / 1000;
    lastTime = Math.max(now, lastTime);

    const target = playing ? playingSpeed : 0;
    const acceleration = playingSpeed / (playing ? startingTime : brakingTime);
    const timeToTarget = Math.abs(target - speed) / acceleration;
    const rampTime = Math.min(elapsed, timeToTarget);
    const nextSpeed = elapsed >= timeToTarget
      ? target
      : speed + Math.sign(target - speed) * acceleration * rampTime;

    // Account for the ramp and any time spent at the target speed separately.
    angle = (angle + (speed + nextSpeed) * rampTime / 2 + target * (elapsed - rampTime)) % 360;
    speed = nextSpeed;
    player.style.setProperty('--record-angle', `${angle}deg`);
  }

  function tick(now) {
    frame = null;
    if (canAnimate()) advance(now);
    syncRotation();
  }

  function syncRotation() {
    if (!canAnimate() || (!playing && speed === 0)) {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      lastTime = null;
      return;
    }

    if (frame === null) {
      if (lastTime === null) lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function setPlaying(active) {
    if (active === playing) return;
    if (lastTime !== null && canAnimate()) advance(performance.now());
    playing = active;
    if (reducedMotion.matches) speed = playing ? playingSpeed : 0;
    const title = playing ? '暂停《Magic Waltz》' : '播放《Magic Waltz》';
    for (const control of [player, ...musicToggles]) {
      control.setAttribute('aria-pressed', String(playing));
      control.title = title;
    }
    syncMusicToggle();
    syncNoteMotion();
    syncRotation();
  }

  function syncNoteMotion() {
    musicActions.toggleAttribute('data-music-playing', playing && !track.muted && track.volume > 0);
  }

  function syncMusicToggle() {
    musicToggle.hidden = !player.hidden && !needsMusicControl;
    for (const toggle of musicToggles) {
      toggle.querySelector('.reader-music-label').textContent = playing ? '暂停' : needsMusicControl ? '播放音乐' : '播放';
    }
  }

  function playTrack() {
    track.play().catch(error => {
      if (error.name === 'AbortError' || !track.paused) return;
      needsMusicControl = true;
      const hint = error.name === 'NotAllowedError' ? '点击播放《Magic Waltz》' : '音乐暂时无法播放，点击重试';
      for (const control of [player, ...musicToggles]) control.title = hint;
      syncMusicToggle();
    });
  }

  function removeAutoplayRetry() {
    document.removeEventListener('click', retryAutoplay, true);
    document.removeEventListener('keydown', retryAutoplay, true);
    document.removeEventListener('touchend', retryAutoplay, true);
  }

  function retryAutoplay(event) {
    if (!event.isTrusted || event.target.closest('.cover-record-player, .reader-music-toggle')) return;
    if (event.type === 'keydown' && navigator.userActivation?.isActive === false) return;
    if (!playing) playTrack();
  }

  function toggleTrack() {
    removeAutoplayRetry();
    if (track.paused) playTrack();
    else {
      track.pause();
      setPlaying(false);
    }
  }

  player.addEventListener('click', toggleTrack);
  for (const toggle of musicToggles) toggle.addEventListener('click', toggleTrack);
  track.addEventListener('playing', () => {
    removeAutoplayRetry();
    const focusCoverControl = !player.hidden && document.activeElement === musicToggle;
    needsMusicControl = false;
    setPlaying(true);
    if (focusCoverControl) player.focus({preventScroll:true});
  });
  track.addEventListener('pause', () => setPlaying(false));
  track.addEventListener('volumechange', syncNoteMotion);
  document.addEventListener('visibilitychange', syncRotation);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) speed = playing ? playingSpeed : 0;
    syncRotation();
  });
  new MutationObserver(() => {
    syncMusicToggle();
    syncRotation();
  }).observe(player, { attributeFilter: ['hidden'] });
  document.addEventListener('click', retryAutoplay, true);
  document.addEventListener('keydown', retryAutoplay, true);
  document.addEventListener('touchend', retryAutoplay, {capture:true, passive:true});
  syncMusicToggle();
  playTrack();
})();
