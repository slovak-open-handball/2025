let loaderElement = null;
let loaderContentElement = null;
window.showGlobalLoader = () => {
  if (!loaderElement) {
    loaderElement = document.createElement("div");
    loaderElement.id = "global-loader";
    loaderElement.className =
      "fixed inset-0 bg-white flex items-center justify-center z-[1000000000000] transition-opacity duration-300 ease-in-out";
    loaderElement.innerHTML = `
          <div id="loader-content" class="flex flex-col items-center justify-center">
            <div class="animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500"></div>
            <div class="mt-6 text-gray-700 text-lg font-semibold">Načítava sa...</div>
          </div>
        `;
    document.body.appendChild(loaderElement);
    loaderContentElement = document.getElementById("loader-content");
  }
  loaderElement.style.display = "flex";
  loaderElement.style.opacity = "1";
  loaderElement.style.pointerEvents = "auto";
};
window.hideGlobalLoader = () => {
  if (loaderElement) {
    loaderElement.style.opacity = "0";
    setTimeout(() => {
      if (loaderElement) {
        loaderElement.style.display = "none";
      }
    }, 300);
  }
};
window.setLoaderText = (text) => {
  if (loaderContentElement) {
    const textElement = loaderContentElement.querySelector("div:nth-child(2)");
    if (textElement) {
      textElement.textContent = text;
    }
  }
};
window.setLoaderColor = (color) => {
  if (loaderContentElement) {
    const spinnerElement =
      loaderContentElement.querySelector(".border-blue-500");
    if (spinnerElement) {
      spinnerElement.style.borderBottomColor = color;
    }
  }
};
window.testLoader = () => {
  window.showGlobalLoader();
  setTimeout(() => {
    window.setLoaderText("Testovanie...");
    window.setLoaderColor("green");
  }, 1000);
  setTimeout(() => {
    window.setLoaderText("Hotovo!");
    window.setLoaderColor("green");
  }, 2000);
  setTimeout(() => {
    window.hideGlobalLoader();
  }, 3000);
};
document.addEventListener("DOMContentLoaded", () => {
  window.hideGlobalLoader();
});
