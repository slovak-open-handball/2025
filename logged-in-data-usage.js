import "./data-usage-tracker.js";

const h = (...args) => window.React.createElement(...args);
const useState = (...args) => window.React.useState(...args);
const useEffect = (...args) => window.React.useEffect(...args);

const categoryLabels = {
  document: "Dokumenty",
  script: "Skripty",
  styles: "Štýly",
  image: "Obrázky",
  fonts: "Písma",
  api: "API požiadavky",
  beacon: "Beacon",
  other: "Ostatné",
};

const formatBytes = (value) => {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "kB", "MB", "GB"];
  const unitIndex = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const formatted = (bytes / 1024 ** unitIndex).toLocaleString("sk-SK", {
    maximumFractionDigits: unitIndex === 0 ? 0 : 2,
  });
  return `${formatted} ${units[unitIndex]}`;
};

const formatCount = (value) =>
  (Number(value) || 0).toLocaleString("sk-SK");

const MetricCard = ({ label, value }) =>
  h(
    "div",
    { className: "bg-white rounded-xl border border-gray-200 p-4 shadow-sm" },
    h("p", { className: "text-sm text-gray-500" }, label),
    h("p", { className: "mt-2 text-2xl font-semibold text-gray-900" }, value),
  );

const DataUsageApp = () => {
  const [usage, setUsage] = useState(null);
  const [connection, setConnection] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const update = () => {
      try {
        if (!window.dataUsageTracker) {
          throw new Error("Tracker nie je dostupný");
        }
        setUsage(window.dataUsageTracker.refresh());
        setConnection(window.dataUsageTracker.getConnectionInfo());
        setError("");
      } catch (e) {
        setError("Odhad spotreby sa nepodarilo načítať.");
      }
    };
    update();
    const timer = setTimeout(update, 1500);
    return () => clearTimeout(timer);
  }, []);

  if (error) {
    return h(
      "div",
      { className: "rounded-lg border border-red-200 bg-red-50 p-4 text-red-700" },
      error,
    );
  }

  if (!usage) {
    return h(
      "div",
      { className: "flex justify-center py-16" },
      h("div", {
        className:
          "animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500",
      }),
    );
  }

  const categories = Object.entries(usage.categories || {}).sort(
    (a, b) => (b[1].bytes || 0) - (a[1].bytes || 0),
  );
  const connectionText = connection
    ? `${connection.effectiveType || "neznámy"}${connection.downlink !== null ? ` · odhad ${connection.downlink} Mb/s` : ""}${connection.saveData ? " · úspora dát zapnutá" : ""}`
    : null;

  return h(
    "div",
    { className: "mx-auto max-w-6xl space-y-6" },
    h(
      "div",
      null,
      h("h1", { className: "text-2xl font-bold text-gray-900" }, "Spotreba dát"),
      h(
        "p",
        { className: "mt-1 text-gray-600" },
        "Odhad prevádzky tejto webovej aplikácie pre administrátora",
      ),
    ),
    h(
      "div",
      { className: "rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800" },
      "Toto nie je meranie mobilných dát operátora. Zobrazuje odhad bajtov prenesených resource požiadavkami tejto webovej aplikácie v aktuálnej karte prehliadača. Ak prehliadač neposkytne veľkosť zdroja, započíta sa ako neznáma.",
    ),
    h(
      "div",
      { className: "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2" },
      h(MetricCard, {
        label: "Odhad prenesených dát",
        value: formatBytes(usage.totalBytes),
      }),
      h(MetricCard, {
        label: "Merané položky",
        value: formatCount(usage.resourceCount),
      }),
      h(MetricCard, {
        label: "Neznáme veľkosti",
        value: formatCount(usage.unknownCount),
      }),
      h(MetricCard, {
        label: "Stránky v relácii",
        value: formatCount(usage.pageCount),
      }),
    ),
    connectionText
      ? h(
          "div",
          { className: "rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700" },
          `Pripojenie: ${connectionText}`,
        )
      : null,
    h(
      "div",
      { className: "overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm" },
      h("div", { className: "border-b border-gray-200 p-4" },
        h("h2", { className: "text-lg font-semibold text-gray-900" }, "Rozdelenie podľa typu"),
      ),
      categories.length
        ? h(
            "div",
            { className: "overflow-x-auto" },
            h(
              "table",
              { className: "w-full text-left text-sm" },
              h(
                "thead",
                { className: "bg-gray-50 text-gray-600" },
                h(
                  "tr",
                  null,
                  h("th", { className: "px-4 py-3 font-medium" }, "Typ"),
                  h("th", { className: "px-4 py-3 font-medium" }, "Odhad bajtov"),
                  h("th", { className: "px-4 py-3 font-medium" }, "Počet"),
                  h("th", { className: "px-4 py-3 font-medium" }, "Neznáme"),
                ),
              ),
              h(
                "tbody",
                null,
                categories.map(([category, values]) =>
                  h(
                    "tr",
                    { key: category, className: "border-t border-gray-100" },
                    h("td", { className: "px-4 py-3" }, categoryLabels[category] || category),
                    h("td", { className: "px-4 py-3" }, formatBytes(values.bytes)),
                    h("td", { className: "px-4 py-3" }, formatCount(values.count)),
                    h("td", { className: "px-4 py-3" }, formatCount(values.unknownCount)),
                  ),
                ),
              ),
            ),
          )
        : h("p", { className: "p-4 text-gray-500" }, "Zatiaľ nie sú k dispozícii žiadne merania."),
    ),
    h(
      "p",
      { className: "text-xs text-gray-500" },
      "Údaje sa ukladajú iba v sessionStorage tejto karty a po jej zatvorení sa vymažú. Neodosielajú sa do Firestore.",
    ),
  );
};

const dataUsageRoot = document.getElementById("data-usage-root");
let dataUsageRootInstance = null;

const initializeDataUsageApp = () => {
  if (
    !dataUsageRoot ||
    !window.isGlobalAuthReady ||
    !window.globalUserProfileData
  )
    return;
  if (window.globalUserProfileData.role !== "admin") {
    dataUsageRoot.innerHTML =
      '<div class="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">Nemáte oprávnenie na zobrazenie tejto stránky.</div>';
    window.removeEventListener("globalDataUpdated", initializeDataUsageApp);
    return;
  }
  if (dataUsageRootInstance || !window.React || !window.ReactDOM) return;
  dataUsageRootInstance = window.ReactDOM.createRoot(dataUsageRoot);
  dataUsageRootInstance.render(h(DataUsageApp));
  window.removeEventListener("globalDataUpdated", initializeDataUsageApp);
};

window.addEventListener("globalDataUpdated", initializeDataUsageApp);
if (window.isGlobalAuthReady && window.globalUserProfileData) {
  initializeDataUsageApp();
}
