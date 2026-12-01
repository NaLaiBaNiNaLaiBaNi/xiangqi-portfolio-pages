const flowerGallery = document.querySelector(".duck-flower-gallery");
const flowerDisplay = flowerGallery.querySelector(".duck-flower-display");
const flowerImage = flowerDisplay.querySelector("img");
const flowerCaption = flowerDisplay.querySelector("figcaption");
const flowerThumbs = [...flowerGallery.querySelectorAll(".duck-flower-thumb")];
const flowerToggle = flowerGallery.querySelector(".duck-flower-gallery-toggle");
const flowerToggleLabel = flowerToggle.querySelector(".duck-flower-gallery-toggle-label");
const flowerMotion = matchMedia("(prefers-reduced-motion: reduce)");
const flowerInterval = 6500;

let flowerIndex = 0;
let flowerPaused = flowerMotion.matches;
let flowerVisible = false;
let flowerTimer;
let flowerFade;

function showFlowerPhoto(index) {
  if (index === flowerIndex) return;

  flowerThumbs[flowerIndex].setAttribute("aria-pressed", "false");
  flowerIndex = index;
  const thumb = flowerThumbs[flowerIndex];
  const image = thumb.querySelector("img");
  thumb.setAttribute("aria-pressed", "true");
  flowerImage.src = image.src;
  flowerImage.alt = image.alt;
  flowerCaption.textContent = thumb.dataset.caption;

  flowerFade?.cancel();
  if (!flowerMotion.matches) {
    flowerFade = flowerImage.animate([{opacity: .5}, {opacity: 1}], {duration: 280});
  }
}

function scheduleFlowerPhoto(delay = flowerInterval) {
  clearTimeout(flowerTimer);
  if (flowerPaused || !flowerVisible || document.hidden || flowerGallery.querySelector(":focus-visible")) return;
  flowerTimer = setTimeout(() => {
    showFlowerPhoto((flowerIndex + 1) % flowerThumbs.length);
    scheduleFlowerPhoto();
  }, delay);
}

function setFlowerPaused(paused) {
  flowerPaused = paused;
  flowerToggle.toggleAttribute("data-paused", paused);
  flowerToggleLabel.textContent = paused ? "播放轮播" : "暂停轮播";
  scheduleFlowerPhoto();
}

flowerThumbs.forEach((thumb, index) => {
  thumb.addEventListener("click", () => {
    showFlowerPhoto(index);
    scheduleFlowerPhoto(10000);
  });
});

flowerGallery.addEventListener("focusin", () => scheduleFlowerPhoto());
flowerGallery.addEventListener("focusout", () => queueMicrotask(() => scheduleFlowerPhoto()));
document.addEventListener("visibilitychange", () => scheduleFlowerPhoto());
flowerMotion.addEventListener("change", event => {
  flowerFade?.cancel();
  setFlowerPaused(event.matches);
});
flowerToggle.addEventListener("click", () => setFlowerPaused(!flowerPaused));
flowerToggle.hidden = false;
setFlowerPaused(flowerPaused);

new IntersectionObserver(([entry]) => {
  flowerVisible = entry.intersectionRatio >= .35;
  scheduleFlowerPhoto();
}, {threshold: .35}).observe(flowerGallery);
