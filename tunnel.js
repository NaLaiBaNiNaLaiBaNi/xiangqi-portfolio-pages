(() => {
  const viewport = document.querySelector('.tunnel-viewport');
  const boundary = viewport.closest('.tunnel-window');
  const spread = viewport.closest('.profile-spread');
  const book = spread.closest('main');
  const rightPage = viewport.closest('.profile-discover');
  const track = viewport.querySelector('.tunnel-track');
  const toggle = document.querySelector('.tunnel-toggle');
  const toggleLabel = toggle.querySelector('.tunnel-toggle-label');
  const preview = spread.querySelector('.tunnel-preview');
  const previewPhoto = preview.querySelector('.tunnel-preview-photo');
  const previewTape = document.createElement('span');
  previewTape.className = 'tunnel-preview-tape';
  previewTape.setAttribute('aria-hidden', 'true');
  const tapeStyles = ['wheat', 'sage', 'rose', 'blue'];

  for (const row of spread.querySelectorAll('.profile-danmaku-track')) {
    const copy = row.firstElementChild.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    row.append(copy);
  }

  const lanes = [-2 / 3, 0, 2 / 3];
  const extension = 2;
  const laneHalfWidth = .315;
  const distanceUnit = .105;
  const cardFill = .934;
  const laneLayouts = lanes.map((lane, index) => ({ lane, phase: index === 1 ? .055 : .04, length: 0, photos: [], copies: 0 }));
  // Allocate proportional slots to the shortest lane so portrait photos are spread between the rows.
  for (const photo of tunnelPhotos) {
    const layout = laneLayouts.reduce((shortest, next) => next.length < shortest.length ? next : shortest);
    const length = distanceUnit * photo.width / photo.height / cardFill;
    layout.photos.push({ photo, center: layout.length + length / 2, halfLength: length * cardFill / 2 });
    layout.length += length;
  }

  let cards = [];
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const wideLayout = matchMedia('(min-width: 761px)');
  const clamp = value => Math.max(0, Math.min(1, value));
  let playing = !motionPreference.matches;
  let visible = false;
  let frame = 0;
  let previousTime = 0;
  let phase = 0;
  let width = 0;
  let height = 0;
  let entranceX = 0;
  const drawnCards = [];
  let renderer = typeof createTunnelRenderer === 'function'
    ? createTunnelRenderer(track, () => { if (!frame) paint(); }, useDOMCards)
    : null;

  function useDOMCards() {
    renderer?.canvas.remove();
    renderer = null;
    for (const layout of laneLayouts) layout.copies = 0;
    if (!width || !height) return;
    measureLanes();
    paint();
  }

  function placePreview() {
    const book = spread.getBoundingClientRect();
    const page = wideLayout.matches ? rightPage.getBoundingClientRect() : book;
    const top = Math.max(0, book.top);
    preview.style.setProperty('--preview-left', `${page.left}px`);
    preview.style.setProperty('--preview-top', `${top}px`);
    preview.style.setProperty('--preview-width', `${page.width}px`);
    preview.style.setProperty('--preview-height', `${Math.min(innerHeight, book.bottom) - top}px`);
  }

  function placeTape() {
    const image = previewPhoto.querySelector('img');
    if (!preview.open || !image?.naturalWidth) return;
    previewTape.style.top = `${image.offsetTop}px`;
    previewTape.style.setProperty('--photo-tape-width', `${image.offsetWidth * .63}px`);
    previewTape.hidden = false;
  }
  const tapePosition = new ResizeObserver(placeTape);

  function openPreview(photo) {
    const image = document.createElement('img');
    image.addEventListener('load', placeTape, { once:true });
    image.src = photo.file;
    image.width = photo.width;
    image.height = photo.height;
    image.alt = photo.label;
    const caption = document.createElement('figcaption');
    caption.textContent = photo.label;
    const availableStyles = tapeStyles.filter(style => style !== previewTape.dataset.style);
    previewTape.dataset.style = availableStyles[Math.floor(Math.random() * availableStyles.length)];
    previewTape.hidden = true;
    previewPhoto.replaceChildren(image, caption, previewTape);
    placePreview();
    preview.showModal();
    placeTape();
    tapePosition.disconnect();
    tapePosition.observe(previewPhoto);
    tapePosition.observe(image);
    updatePlayback();
  }

  preview.querySelector('.tunnel-preview-back').addEventListener('click', () => preview.close());
  preview.addEventListener('click', event => {
    if (!event.target.closest('.tunnel-preview-photo img, .tunnel-preview-photo figcaption')) preview.close();
  });
  preview.addEventListener('keydown', event => event.stopPropagation());
  preview.addEventListener('close', () => {
    if (!preview.open) tapePosition.disconnect();
    updatePlayback();
    boundary.focus({ preventScroll:true });
  });
  boundary.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (renderer) {
      const card = drawnCards.find(({ projection, drawn, alpha }) => {
        if (!drawn || alpha < .18) return false;
        const center = projectedPoint(projection, .5, .5);
        return center.x > entranceX + width * .38 && center.x < entranceX + width * .9;
      });
      if (card) openPreview(card.photo);
      return;
    }
    const edge = boundary.getBoundingClientRect().left;
    const card = cards.find(({ element }) => {
      if (element.hidden) return false;
      const bounds = element.getBoundingClientRect();
      return bounds.left > edge + width * .38 && bounds.right < edge + width * .9;
    });
    if (card) openPreview(card.photo);
  });

  function projectedPoint(matrix, u, v) {
    const divisor = matrix[2] * u + matrix[5] * v + matrix[8];
    return {
      x: (matrix[0] * u + matrix[3] * v + matrix[6]) / divisor,
      y: (matrix[1] * u + matrix[4] * v + matrix[7]) / divisor,
    };
  }

  function photoAt(event) {
    const bounds = viewport.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    for (let i = drawnCards.length - 1; i >= 0; i--) {
      const { projection, photo, drawn, alpha } = drawnCards[i];
      if (!drawn || alpha < .18) continue;
      const corners = [projectedPoint(projection, 0, 0), projectedPoint(projection, 1, 0),
        projectedPoint(projection, 1, 1), projectedPoint(projection, 0, 1)];
      if (corners.every((a, index) => {
        const b = corners[(index + 1) % 4];
        return (b.x - a.x) * (y - a.y) >= (b.y - a.y) * (x - a.x);
      })) return photo;
    }
    return null;
  }

  renderer?.canvas.addEventListener('pointermove', event => {
    const photo = photoAt(event);
    event.currentTarget.style.cursor = photo ? 'zoom-in' : '';
    event.currentTarget.title = photo?.label ?? '';
  }, { passive:true });
  renderer?.canvas.addEventListener('click', event => {
    const photo = photoAt(event);
    if (!photo) return;
    event.preventDefault();
    openPreview(photo);
  });

  function project(depth, crossSection) {
    // Both sides use the same surface. The rounded distance keeps the tangent
    // and curvature continuous through the narrowest part of the tunnel.
    const fromThroat = depth - .06;
    const distance = Math.hypot(fromThroat, .26);
    const near = (distance + fromThroat) / 2;
    const far = (distance - fromThroat) / 2;
    const nearFlare = near ** 2.3;
    const farFlare = far ** 1.45;

    const bow = Math.abs(crossSection) ** 1.45 * (.24 * nearFlare + .024 * farFlare);
    const x = .024 + .54 * depth + .77 * (near ** 1.8 - .02)
      - .23 * (far ** 1.65 - .046) - bow;
    const center = .53 - .051 * nearFlare - .021 * farFlare;
    const neckWidth = .027 * Math.exp(-3.2 * fromThroat ** 2);
    const opening = .089 + neckWidth + .85 * nearFlare + .047 * farFlare;
    const y = center + crossSection * opening;
    return { x: entranceX + x * width, y: y * height };
  }

  const distanceBetween = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

  function measureLanes() {
    const start = wideLayout.matches ? -extension : 0;
    const sampleCount = 96;
    const step = (1.03 - start) / sampleCount;
    let needsCards = false;
    for (const layout of laneLayouts) {
      const { lane } = layout;
      const distances = [0];
      let lastTop = project(start, lane - laneHalfWidth);
      let lastBottom = project(start, lane + laneHalfWidth);
      for (let i = 1; i <= sampleCount; i++) {
        const depth = start + i * step;
        const top = project(depth, lane - laneHalfWidth);
        const bottom = project(depth, lane + laneHalfWidth);
        // Measure each strip in local card heights so a wide photo keeps a wide slot near the flare.
        const run = distanceBetween(lastTop, top) + distanceBetween(lastBottom, bottom);
        const rise = distanceBetween(lastTop, lastBottom) + distanceBetween(top, bottom);
        distances.push(distances[i - 1] + distanceUnit * run / rise);
        lastTop = top;
        lastBottom = bottom;
      }
      const end = distances[sampleCount];
      const copies = Math.ceil(end / layout.length);
      const slopes = distances.map((_, i) => {
        const left = Math.max(0, i - 1);
        const right = Math.min(sampleCount, i + 1);
        return (right - left) / (distances[right] - distances[left]);
      });
      needsCards ||= copies !== layout.copies;
      Object.assign(layout, { start, step, distances, slopes, end, copies, cycle: copies * layout.length });
    }
    if (!needsCards) return;

    const fragment = document.createDocumentFragment();
    cards = laneLayouts.flatMap(layout => Array.from({ length: layout.copies }, (_, copy) =>
      layout.photos.map(({ photo, center, halfLength }) => {
        const photoHeight = 192;
        const photoWidth = photoHeight * photo.width / photo.height;
        const rim = Math.round(Math.min(photoWidth, photoHeight) * .028);
        const planeWidth = photoWidth + 2 * rim;
        const planeHeight = photoHeight + 2 * rim;
        const card = { photo, layout, offset: center + copy * layout.length + layout.phase, halfLength,
          planeWidth, planeHeight, rim, projection: new Float32Array(9) };
        if (!renderer) {
          const element = document.createElement('div');
          element.className = 'tunnel-card';
          element.title = photo.label;
          element.hidden = true;
          element.style.width = `${planeWidth}px`;
          element.style.height = `${planeHeight}px`;
          element.style.setProperty('--photo-rim', `${rim}px`);
          element.addEventListener('click', () => openPreview(photo));
          fragment.append(element);
          card.element = element;
        }
        return card;
      })).flat());
    if (!renderer) track.replaceChildren(fragment);
  }

  function depthAt(distance, { distances, slopes, start, step }) {
    let left = 0;
    let right = distances.length - 1;
    while (right - left > 1) {
      const mid = (left + right) >> 1;
      if (distances[mid] <= distance) left = mid;
      else right = mid;
    }
    const span = distances[right] - distances[left];
    const t = (distance - distances[left]) / span;
    // Keep speed continuous through lookup intervals, extending the edge tangent past the table.
    if (t < 0) return start + (left + t * span * slopes[left]) * step;
    if (t > 1) return start + (right + (t - 1) * span * slopes[right]) * step;
    const progress = t * t * (3 - 2 * t)
      + span * t * (1 - t) * ((1 - t) * slopes[left] - t * slopes[right]);
    return start + (left + progress) * step;
  }

  function positionCard(card, a, b, c, d) {
    const { element, planeWidth, planeHeight, projection, smallThumbnail } = card;
    // Fit the fixed-size photo plane inside the slot before projecting it onto the tunnel.
    const slotWidth = (distanceBetween(a, b) + distanceBetween(d, c)) / 2;
    const slotHeight = (distanceBetween(a, d) + distanceBetween(b, c)) / 2;
    const scale = Math.min(slotWidth / planeWidth, slotHeight / planeHeight);
    const projectedSize = Math.max(planeWidth, planeHeight) * scale;
    card.projectedSize = projectedSize;
    if (smallThumbnail) {
      // Remove fine detail before strong minification and blend back to the detailed image as it grows.
      const blend = clamp((projectedSize - 58) / 34);
      smallThumbnail.style.opacity = 1 - blend * blend * (3 - 2 * blend);
    }
    card.mipBias = 1.15 * (1 - clamp((projectedSize - 86) / 70));
    const xScale = planeWidth * scale / slotWidth;
    const yScale = planeHeight * scale / slotHeight;
    const insetX = (1 - xScale) / 2;
    const insetY = (1 - yScale) / 2;

    const edgeX1 = b.x - c.x;
    const edgeY1 = b.y - c.y;
    const edgeX2 = d.x - c.x;
    const edgeY2 = d.y - c.y;
    const deltaX = a.x - b.x + c.x - d.x;
    const deltaY = a.y - b.y + c.y - d.y;
    const determinant = edgeX1 * edgeY2 - edgeX2 * edgeY1;
    const u = (deltaX * edgeY2 - edgeX2 * deltaY) / determinant;
    const v = (edgeX1 * deltaY - deltaX * edgeY1) / determinant;
    const acrossX = b.x - a.x + u * b.x;
    const acrossY = b.y - a.y + u * b.y;
    const downX = d.x - a.x + v * d.x;
    const downY = d.y - a.y + v * d.y;
    projection.set([
      acrossX * xScale, acrossY * xScale, u * xScale,
      downX * yScale, downY * yScale, v * yScale,
      a.x + acrossX * insetX + downX * insetY, a.y + acrossY * insetX + downY * insetY, 1 + u * insetX + v * insetY,
    ]);
    if (element) {
      element.style.transform = `matrix3d(${[
        projection[0] / planeWidth, projection[1] / planeWidth, 0, projection[2] / planeWidth,
        projection[3] / planeHeight, projection[4] / planeHeight, 0, projection[5] / planeHeight,
        0, 0, 1, 0, projection[6], projection[7], 0, projection[8],
      ].join(',')})`;
    }
  }

  function paint() {
    if (!width || !height) return;
    drawnCards.length = 0;
    for (const card of cards) {
      const { element, photo, layout, offset, halfLength } = card;
      const { lane, start, end, cycle } = layout;
      const distance = (offset + phase) % cycle;
      const hidden = distance >= end;
      if (element && element.hidden !== hidden) element.hidden = hidden;
      if (hidden) continue;
      if (element && !element.firstChild) {
        const thumbnail = document.createElement('img');
        thumbnail.src = photo.thumb;
        thumbnail.alt = '';
        thumbnail.decoding = 'async';
        element.append(thumbnail);
        if (photo.thumbSmall) {
          const small = thumbnail.cloneNode();
          small.className = 'tunnel-thumb-small';
          small.src = photo.thumbSmall;
          card.smallThumbnail = small;
          element.append(small);
        }
      }
      const p = depthAt(distance, layout);
      const back = depthAt(distance - halfLength, layout);
      const front = depthAt(distance + halfLength, layout);
      const a = project(back, lane - laneHalfWidth);
      const b = project(front, lane - laneHalfWidth);
      const c = project(front, lane + laneHalfWidth);
      const d = project(back, lane + laneHalfWidth);
      const alpha = Math.min(clamp((p - start) / .07), clamp((1 - p) / .055));
      if (renderer && !alpha) continue;
      positionCard(card, a, b, c, d);
      if (renderer) {
        card.alpha = alpha;
        card.depth = p;
        drawnCards.push(card);
      } else {
        element.style.opacity = alpha;
        element.style.pointerEvents = alpha < .18 ? 'none' : '';
        element.style.zIndex = Math.round(p * 100);
      }
    }
    if (!renderer) return;
    drawnCards.sort((a, b) => a.depth - b.depth);
    renderer.draw(drawnCards);
  }

  const canPlay = () => playing && visible && !document.hidden && !preview.open && !book.hasAttribute('data-detail-open');

  function draw(now) {
    frame = 0;
    if (previousTime) phase += Math.min(now - previousTime, 50) / 29500;
    previousTime = now;
    paint();
    if (canPlay()) frame = requestAnimationFrame(draw);
  }

  function updatePlayback() {
    toggleLabel.textContent = playing ? '暂停循环' : '播放循环';
    spread.dataset.galleryMotion = canPlay() ? 'playing' : 'paused';
    if (canPlay()) {
      if (!frame) frame = requestAnimationFrame(draw);
      return;
    }
    cancelAnimationFrame(frame);
    frame = 0;
    previousTime = 0;
  }

  function measure([entry]) {
    ({ width, height } = entry.contentRect);
    if (!width || !height) return;
    const bounds = viewport.getBoundingClientRect();
    entranceX = boundary.getBoundingClientRect().left - bounds.left;
    renderer?.resize(bounds.width, bounds.height);
    measureLanes();
    if (preview.open) placePreview();
    paint();
  }
  new ResizeObserver(measure).observe(boundary);
  window.addEventListener('resize', () => {
    if (preview.open) placePreview();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  }).observe(viewport);
  document.addEventListener('visibilitychange', updatePlayback);
  new MutationObserver(updatePlayback).observe(book, {attributes:true,attributeFilter:['data-detail-open']});
  motionPreference.addEventListener('change', event => {
    playing = !event.matches;
    updatePlayback();
  });
  function positionRipple(event) {
    const rect = toggle.getBoundingClientRect();
    const keyboardClick = event.type === 'click' && event.detail === 0;
    const x = keyboardClick ? rect.width / 2 : event.clientX - rect.left;
    const y = keyboardClick ? rect.height / 2 : event.clientY - rect.top;
    toggle.style.setProperty('--ripple-x', `${x}px`);
    toggle.style.setProperty('--ripple-y', `${y}px`);
    return { x, y, width: rect.width, height: rect.height };
  }

  toggle.addEventListener('pointermove', event => {
    if (!motionPreference.matches) positionRipple(event);
  }, { passive:true });
  toggle.addEventListener('click', event => {
    if (!motionPreference.matches) {
      const { x, y, width, height } = positionRipple(event);
      const diameter = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) * 2;
      const ripple = document.createElement('span');
      ripple.className = 'tunnel-toggle-ripple';
      ripple.setAttribute('aria-hidden', 'true');
      ripple.style.width = `${diameter}px`;
      ripple.style.left = `${x}px`;
      ripple.style.top = `${y}px`;
      toggle.append(ripple);
      const animation = ripple.animate([
        { transform:'translate(-50%,-50%) scale(.06)', opacity:1 },
        { transform:'translate(-50%,-50%) scale(1)', opacity:0 },
      ], { duration:510, easing:'cubic-bezier(.16,.64,.26,1)' });
      animation.finished.then(() => ripple.remove(), () => ripple.remove());
    }
    playing = !playing;
    updatePlayback();
  });
  updatePlayback();
  toggle.hidden = false;
})();
