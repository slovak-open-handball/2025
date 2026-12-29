const setFooterYear = () => {
  const footerYear = document.getElementById("footer-year");
  if (!footerYear) return;
  const yearMatch = document.title.match(/\b(20\d{2})\b/);
  footerYear.textContent = yearMatch ? yearMatch[1] : "2025";
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", setFooterYear);
} else {
  setFooterYear();
}
