const ribbon = document.querySelector(".duck-flower-ribbon");
const ribbonTrack = ribbon.querySelector(".duck-flower-ribbon-track");
const ribbonItems = [...ribbonTrack.children];
const ribbonControls = ribbon.querySelector(".duck-flower-ribbon-controls");
const ribbonToggle = ribbon.querySelector(".duck-flower-ribbon-toggle");
const ribbonMotion = matchMedia("(prefers-reduced-motion: reduce)");
const ribbonLength = ribbonItems.length;
const ribbonInterval = 5200;

function copyRibbonItems() {
  return ribbonItems.map(item => {
    const copy = item.cloneNode(true);
    copy.removeAttribute("data-active");
    copy.removeAttribute("aria-current");
    copy.setAttribute("aria-hidden", "true");
    return copy;
  });
}

ribbonTrack.prepend(...copyRibbonItems());
ribbonTrack.append(...copyRibbonItems());
const ribbonFrames = [...ribbonTrack.children];

let ribbonIndex = ribbonLength;
let ribbonPaused = ribbonMotion.matches;
let ribbonOnscreen = false;
let ribbonHovered = false;
let ribbonTimer;

function showRibbonFrame(index) {
  ribbonFrames[ribbonIndex].removeAttribute("data-active");
  ribbonItems[ribbonIndex % ribbonLength].removeAttribute("aria-current");
  ribbonIndex = index;
  ribbonFrames[index].setAttribute("data-active", "");
  ribbonItems[index % ribbonLength].setAttribute("aria-current", "true");
  ribbonTrack.dataset.index = index;
  ribbonTrack.style.setProperty("--ribbon-index", index);
}

function resetRibbonFrame(index) {
  ribbonTrack.setAttribute("data-resetting", "");
  showRibbonFrame(index);
  // Flush the equivalent central position before transitions are re-enabled.
  ribbonTrack.getBoundingClientRect();
  ribbonTrack.removeAttribute("data-resetting");
}

function wrapRibbonFrame() {
  const middleIndex = ribbonLength + ribbonIndex % ribbonLength;
  if (middleIndex !== ribbonIndex) resetRibbonFrame(middleIndex);
}

function moveRibbonFrame(step) {
  wrapRibbonFrame();
  showRibbonFrame(ribbonIndex + step);
  if (ribbonMotion.matches) wrapRibbonFrame();
  scheduleRibbon();
}

function scheduleRibbon() {
  clearTimeout(ribbonTimer);
  if (ribbonPaused || !ribbonOnscreen || ribbonHovered || document.hidden || ribbon.querySelector(":focus-visible")) return;
  ribbonTimer = setTimeout(() => moveRibbonFrame(1), ribbonInterval);
}

function setRibbonPaused(paused) {
  ribbonPaused = paused;
  ribbonToggle.textContent = paused ? "播放" : "暂停";
  ribbonToggle.setAttribute("aria-label", paused ? "播放手作照片轮播" : "暂停手作照片轮播");
  scheduleRibbon();
}

resetRibbonFrame(ribbonIndex);
ribbonControls.hidden = false;
setRibbonPaused(ribbonPaused);

ribbonTrack.addEventListener("transitionend", event => {
  if (event.target === ribbonTrack && event.propertyName === "transform") wrapRibbonFrame();
});
ribbon.querySelector(".duck-flower-ribbon-prev").addEventListener("click", () => moveRibbonFrame(-1));
ribbon.querySelector(".duck-flower-ribbon-next").addEventListener("click", () => moveRibbonFrame(1));
ribbonToggle.addEventListener("click", () => setRibbonPaused(!ribbonPaused));
ribbon.addEventListener("pointerenter", event => {
  if (event.pointerType !== "mouse") return;
  ribbonHovered = true;
  scheduleRibbon();
});
ribbon.addEventListener("pointerleave", () => {
  ribbonHovered = false;
  scheduleRibbon();
});
ribbon.addEventListener("focusin", scheduleRibbon);
ribbon.addEventListener("focusout", () => queueMicrotask(scheduleRibbon));
document.addEventListener("visibilitychange", scheduleRibbon);
ribbonMotion.addEventListener("change", event => {
  wrapRibbonFrame();
  setRibbonPaused(event.matches);
});
new IntersectionObserver(([entry]) => {
  ribbonOnscreen = entry.intersectionRatio >= .35;
  scheduleRibbon();
}, {threshold: .35}).observe(ribbon);
