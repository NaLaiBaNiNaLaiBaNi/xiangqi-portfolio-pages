for (const button of document.querySelectorAll(".duck-tie-footer button[aria-controls]")) {
  const dialog = document.getElementById(button.getAttribute("aria-controls"));
  button.addEventListener("click", () => dialog.showModal());
}
