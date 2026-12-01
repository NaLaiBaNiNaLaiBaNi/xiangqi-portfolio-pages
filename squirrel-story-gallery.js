const gallery = document.querySelector("[data-poster-gallery], .story-gallery");
const galleryWindow = gallery.querySelector("[data-poster-window], .story-gallery-window");
const galleryTrack = gallery.querySelector("[data-poster-track], .story-gallery-track");
const galleryToggle = gallery.querySelector("[data-poster-toggle], .story-gallery-toggle");
const vertical = gallery.dataset.posterGallery === "vertical";
const scrollOffset = vertical ? "scrollTop" : "scrollLeft";
const windowLength = vertical ? "clientHeight" : "clientWidth";
const trackDimension = vertical ? "height" : "width";
const arrowKeys = vertical ? ["ArrowUp", "ArrowDown", "PageUp", "PageDown"] : ["ArrowLeft", "ArrowRight"];
const scrollSpeed = vertical ? 0.018 : -0.023;
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const repeatedTrack = galleryTrack.cloneNode(true);
repeatedTrack.setAttribute("aria-hidden", "true");

let paused = motionPreference.matches;
let inView = false;
let hovered = false;
let frame = 0;
let previousTime = 0;
let position = 0;
let trackLength = 0;

function scrollGallery(now) {
  const elapsed = previousTime ? Math.min(now - previousTime, 50) : 0;
  previousTime = now;
  position = (position + trackLength + elapsed * scrollSpeed) % trackLength;
  galleryWindow[scrollOffset] = position;
  frame = requestAnimationFrame(scrollGallery);
}

function updatePlayback() {
  const canPlay = inView && !paused && !hovered && !document.hidden
    && trackLength > galleryWindow[windowLength];
  if (canPlay && !frame) {
    if (!repeatedTrack.isConnected) galleryWindow.append(repeatedTrack);
    position = galleryWindow[scrollOffset] % trackLength;
    previousTime = 0;
    frame = requestAnimationFrame(scrollGallery);
  }
  if (!canPlay && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

function setPaused(value) {
  paused = value;
  const label = paused ? "继续图片滚动" : "暂停图片滚动";
  gallery.toggleAttribute("data-autoplay", !paused);
  galleryToggle.setAttribute("aria-label", label);
  galleryToggle.title = label;
  galleryToggle.firstElementChild.textContent = paused ? "▶" : "Ⅱ";
  updatePlayback();
}

new IntersectionObserver(([entry]) => {
  inView = entry.intersectionRatio >= 0.2;
  updatePlayback();
}, {threshold:0.2}).observe(gallery);

new ResizeObserver(() => {
  trackLength = galleryTrack.getBoundingClientRect()[trackDimension];
  updatePlayback();
}).observe(galleryTrack);

galleryToggle.hidden = false;
setPaused(paused);
galleryToggle.addEventListener("click", () => setPaused(!paused));
galleryWindow.addEventListener("pointerenter", event => {
  if (event.pointerType === "mouse") hovered = true;
  updatePlayback();
});
galleryWindow.addEventListener("pointerleave", () => {
  hovered = false;
  updatePlayback();
});
galleryWindow.addEventListener("pointerdown", event => {
  if (event.pointerType !== "mouse") setPaused(true);
});
galleryWindow.addEventListener("wheel", event => {
  if (vertical ? event.deltaY : event.deltaX || event.shiftKey) setPaused(true);
}, {passive:true});
galleryWindow.addEventListener("keydown", event => {
  if (arrowKeys.includes(event.key) || event.key === "Home" || event.key === "End") setPaused(true);
});
motionPreference.addEventListener("change", event => setPaused(event.matches));
document.addEventListener("visibilitychange", updatePlayback);
