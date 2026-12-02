(() => {
  const page = document.querySelector('.research-spread');
  const flight = page.querySelector('.research-flight');
  const sprite = flight.querySelector('.research-flight-sprite');
  const tail = flight.querySelector('.research-flight-tail');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let animation;
  let tailSpin;
  let lastOpen;

  function resetFlight() {
    animation?.cancel();
    tailSpin?.cancel();
    flight.classList.remove('is-flying');
  }

  function syncFlight() {
    const open = !page.hidden && sprite.naturalWidth > 0 && tail.naturalWidth > 0;
    if (open === lastOpen) return;
    lastOpen = open;
    resetFlight();
    flight.hidden = !open;
    if (!open || reducedMotion.matches) return;

    const sheet = page.getBoundingClientRect();
    const landing = flight.getBoundingClientRect();
    const dx = sheet.right - landing.right;
    const dy = sheet.bottom - landing.top - landing.height * .25;

    // The two control points bow in opposite directions along the flight.
    const frames = Array.from({ length:33 }, (_, index) => {
      const t = index / 32;
      const s = 1 - t;
      const first = 3 * s * s * t;
      const second = 3 * s * t * t;
      const x = dx * (s ** 3 + .22 * first + .78 * second);
      const y = dy * (s ** 3 + .97 * first + .03 * second);
      const tilt = -12 * Math.sin(2 * Math.PI * t);
      return { transform:`translate(${x}px, ${y}px) rotate(${tilt}deg)`, opacity:Math.min(1, t * 10) };
    });
    const timing = { duration:2350, delay:190, fill:'backwards' };
    flight.classList.add('is-flying');
    const currentFlight = flight.animate(frames, { ...timing, easing:'cubic-bezier(.31,.08,.33,1)' });
    animation = currentFlight;
    tailSpin = tail.animate([
      { transform:'rotate(0turn)', easing:'ease-in' },
      { transform:'rotate(.65turn)', offset:.16 },
      { transform:'rotate(5.35turn)', offset:.84, easing:'ease-out' },
      { transform:'rotate(6turn)' },
    ], timing);
    currentFlight.onfinish = () => {
      if (animation === currentFlight) resetFlight();
    };
  }

  sprite.addEventListener('load', syncFlight);
  tail.addEventListener('load', syncFlight);
  new MutationObserver(syncFlight).observe(page, { attributes:true, attributeFilter:['hidden'] });
  reducedMotion.addEventListener('change', event => {
    if (event.matches) resetFlight();
  });
  // The chapter loads this script on entry, so request the hidden artwork now.
  sprite.loading = 'eager';
  tail.loading = 'eager';
  syncFlight();
})();
