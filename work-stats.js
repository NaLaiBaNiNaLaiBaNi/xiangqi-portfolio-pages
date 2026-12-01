(() => {
  if (!Element.prototype.animate) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');

  function installCounters(page) {
    const counters = page.querySelectorAll('[data-stat-count]');
    if (!counters.length) return;
    let visible = false;
    const playing = new Set();

    function roll(counter) {
      const value = document.createElement('span');
      value.className = 'work-stat-value';
      value.textContent = counter.textContent;
      const overlay = document.createElement('span');
      overlay.className = 'work-stat-count';
      overlay.setAttribute('aria-hidden', 'true');
      const reels = [];

      for (const character of value.textContent) {
        if (!/^\d$/.test(character)) {
          overlay.append(character);
          continue;
        }

        const digit = document.createElement('span');
        digit.className = 'work-stat-digit';
        digit.dataset.digit = character;
        const reel = document.createElement('span');
        reel.className = 'work-stat-reel';
        const end = 10 + Number(character);
        for (let i = 0; i <= end; i++) {
          const item = document.createElement('span');
          item.textContent = i % 10;
          reel.append(item);
        }
        digit.append(reel);
        overlay.append(digit);
        reels.push({reel, end});
      }
      counter.replaceChildren(value, overlay);

      const animations = reels.map(({reel, end}, index) => reel.animate([
        {transform:'translateY(0)'},
        {transform:`translateY(-${end * 100 / (end + 1)}%)`},
      ], {
        delay:155 + index * 45,
        duration:720 + index * 38,
        easing:'cubic-bezier(.18,.68,.19,1)',
        fill:'both',
      }));
      function reset() {
        for (const animation of animations) animation.cancel();
        counter.textContent = value.textContent;
        playing.delete(reset);
      }
      playing.add(reset);
      animations.at(-1).onfinish = reset;
    }

    function stop() {
      for (const reset of playing) reset();
    }

    function sync() {
      if (visible === !page.hidden) return;
      visible = !page.hidden;
      if (!visible) stop();
      else if (!motion.matches) counters.forEach(roll);
    }

    new MutationObserver(sync).observe(page, {attributes:true, attributeFilter:['hidden']});
    motion.addEventListener('change', () => { if (motion.matches) stop(); });
    sync();
  }

  document.querySelectorAll('#work, #feedback').forEach(installCounters);
})();
