(() => {
  const photos = Array.from(document.querySelectorAll(".story-photo[data-style]"));
  const presets = [...new Set(photos.map(photo => photo.dataset.style))];
  const styles = presets.slice();
  while (styles.length < photos.length) {
    const index = Math.floor(Math.random() * presets.length);
    styles.push(presets[index]);
  }
  for (const photo of photos) {
    const index = Math.floor(Math.random() * styles.length);
    const [style] = styles.splice(index, 1);
    photo.dataset.style = style;
  }
})();
