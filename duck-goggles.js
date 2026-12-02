const gogglesStory = document.querySelector(".duck-detail-story");
const gogglesMemory = document.querySelector(".duck-goggles-memory");
const gogglesMemories = [...gogglesMemory.children];
const gogglesMotion = matchMedia("(prefers-reduced-motion: reduce)");

async function revealGogglesMemory() {
  await Promise.allSettled(gogglesStory.getAnimations().map(animation => animation.finished));

  gogglesStory.hidden = true;
  gogglesMemory.hidden = false;
  if (gogglesStory.hasAttribute("data-dismissed-by-keyboard")) gogglesMemory.focus({preventScroll: true});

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

if (gogglesStory.classList.contains("is-dismissed")) revealGogglesMemory();
else gogglesStory.addEventListener("goggles-story-dismissed", revealGogglesMemory, {once: true});
