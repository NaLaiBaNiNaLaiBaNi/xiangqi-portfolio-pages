const dismissGogglesStory = document.querySelector(".duck-goggles-dismiss");
const gogglesStory = dismissGogglesStory.closest("article");
const gogglesMemory = document.querySelector(".duck-goggles-memory");
const gogglesMemories = [...gogglesMemory.children];
const gogglesMotion = matchMedia("(prefers-reduced-motion: reduce)");

async function revealGogglesMemory(event) {
  if (event.target.closest?.("a[href]")) return;

  document.removeEventListener("click", revealGogglesMemory);
  const keyboardStart = event.detail === 0 && event.target === dismissGogglesStory;
  gogglesStory.inert = true;
  gogglesStory.classList.add("is-dismissed");
  await Promise.allSettled(gogglesStory.getAnimations().map(animation => animation.finished));

  gogglesStory.hidden = true;
  gogglesMemory.hidden = false;
  if (keyboardStart) gogglesMemory.focus({preventScroll: true});

  for (const memory of gogglesMemories) {
    await Promise.allSettled([...memory.querySelectorAll("img")].map(image => image.decode()));
    memory.hidden = false;

    if (!gogglesMotion.matches) {
      const fade = memory.animate([
        {opacity: 0, transform: "translateY(8px)"},
        {opacity: 1, transform: "translateY(0)"}
      ], {duration: 1150, easing: "ease-out"});
      await fade.finished.catch(() => {});
    }
  }
}

document.addEventListener("click", revealGogglesMemory);
dismissGogglesStory.hidden = false;
