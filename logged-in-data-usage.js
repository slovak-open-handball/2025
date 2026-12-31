import {
  collection,
  getDocs,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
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

const roleLabels = {
  admin: "Administrátor",
  club: "Klub",
  hall: "Hala",
  volunteer: "Dobrovoľník",
  referee: "Rozhodca",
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

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("sk-SK");
};

const getUserName = (user) => {
  const fullName = [user.firstName, user.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  return fullName || user.email || `Používateľ ${user.id.slice(0, 8)}`;
};

const summarizeUserUsage = (documents) => {
  const result = {
    totalBytes: 0,
    resourceCount: 0,
    unknownCount: 0,
    pageCount: documents.length,
    lastUpdated: 0,
  };
  documents.forEach((document) => {
    result.totalBytes += Number(document.totalBytes) || 0;
    result.resourceCount += Number(document.resourceCount) || 0;
    result.unknownCount += Number(document.unknownCount) || 0;
    const updatedAt = document.updatedAt?.seconds
      ? document.updatedAt.seconds * 1000
      : 0;
    result.lastUpdated = Math.max(
      result.lastUpdated,
      Number(document.clientUpdatedAt) || updatedAt,
    );
  });
  return result;
};

const loadUsersUsage = async () => {
  if (!window.db) throw new Error("Databáza nie je dostupná");
  const usersSnapshot = await getDocs(collection(window.db, "users"));
  const users = usersSnapshot.docs
    .map((userDocument) => ({
      id: userDocument.id,
      ...userDocument.data(),
    }))
    .filter((user) => user.approved === true && user.role !== "anonymous");
  const rows = await Promise.all(
    users.map(async (user) => {
      let documents = [];
      let readFailed = false;
      try {
        const usageSnapshot = await getDocs(
          collection(window.db, "usersprivate", user.id, "dataUsage"),
        );
        documents = usageSnapshot.docs.map((usageDocument) =>
          usageDocument.data(),
        );
      } catch (e) {
        readFailed = true;
      }
      const active =
        Array.isArray(user.activeSessionIds) && user.activeSessionIds.length > 0;
      if (!active && documents.length === 0) return null;
      return {
        id: user.id,
        name: getUserName(user),
        role: user.role || "unknown",
        active,
        readFailed,
        ...summarizeUserUsage(documents),
      };
    }),
  );
  return rows
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name, "sk"));
};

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
  const [usersUsage, setUsersUsage] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState("");
  const [firestoreWarning, setFirestoreWarning] = useState("");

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

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        if (window.dataUsageTracker?.persist) {
          const persisted = await window.dataUsageTracker.persist();
          if (!cancelled) {
            setFirestoreWarning(
              persisted === false
                ? "Ukladanie meraní do Firestore zlyhalo. Skontrolujte Firestore pravidlá."
                : "",
            );
          }
        }
        const rows = await loadUsersUsage();
        if (!cancelled) {
          setUsersUsage(rows);
          setUsersError("");
          if (rows.some((row) => row.readFailed)) {
            setFirestoreWarning(
              "Niektoré podkolekcie dataUsage nebolo možné načítať. Skontrolujte Firestore pravidlá.",
            );
          }
        }
      } catch (e) {
        if (!cancelled) {
          setUsersError("Používateľské dáta sa nepodarilo načítať.");
        }
      } finally {
        if (!cancelled) setUsersLoading(false);
      }
    };
    load();
    const timer = setTimeout(load, 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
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
        "Odhad prevádzky webovej aplikácie pre administrátora",
      ),
    ),
    h(
      "div",
      { className: "rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800" },
      "Toto nie je meranie mobilných dát operátora. Zobrazuje odhad bajtov prenesených resource požiadavkami webovej aplikácie. Merania sa ukladajú do usersprivate/{uid}/dataUsage pre prihláseného používateľa.",
    ),
    h(
      "div",
      { className: "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2" },
      h(MetricCard, {
        label: "Odhad prenesených dát v tejto karte",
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
    firestoreWarning
      ? h(
          "div",
          { className: "rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800" },
          firestoreWarning,
        )
      : null,
    h(
      "div",
      { className: "overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm" },
      h(
        "div",
        { className: "border-b border-gray-200 p-4" },
        h("h2", { className: "text-lg font-semibold text-gray-900" }, "Spotreba podľa používateľov"),
      ),
      usersLoading
        ? h("p", { className: "p-4 text-gray-500" }, "Načítavam používateľov...")
        : usersError
          ? h("p", { className: "p-4 text-red-700" }, usersError)
          : usersUsage.length === 0
            ? h("p", { className: "p-4 text-gray-500" }, "Žiadni aktívni používatelia ani uložené merania.")
            : h(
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
                      h("th", { className: "px-4 py-3 font-medium" }, "Používateľ"),
                      h("th", { className: "px-4 py-3 font-medium" }, "Rola"),
                      h("th", { className: "px-4 py-3 font-medium" }, "Stav"),
                      h("th", { className: "px-4 py-3 font-medium" }, "Prenesené dáta"),
                      h("th", { className: "px-4 py-3 font-medium" }, "Položky"),
                      h("th", { className: "px-4 py-3 font-medium" }, "Neznáme"),
                      h("th", { className: "px-4 py-3 font-medium" }, "Aktualizované"),
                    ),
                  ),
                  h(
                    "tbody",
                    null,
                    usersUsage.map((user) =>
                      h(
                        "tr",
                        { key: user.id, className: "border-t border-gray-100" },
                        h("td", { className: "px-4 py-3 font-medium" }, user.name),
                        h("td", { className: "px-4 py-3" }, roleLabels[user.role] || user.role),
                        h("td", { className: "px-4 py-3" }, user.active ? "Aktívny" : "Neaktívny"),
                        h("td", { className: "px-4 py-3" }, formatBytes(user.totalBytes)),
                        h("td", { className: "px-4 py-3" }, formatCount(user.resourceCount)),
                        h("td", { className: "px-4 py-3" }, formatCount(user.unknownCount)),
                        h("td", { className: "px-4 py-3" }, formatDate(user.lastUpdated)),
                      ),
                    ),
                  ),
                ),
              ),
    ),
    h(
      "div",
      { className: "overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm" },
      h("div", { className: "border-b border-gray-200 p-4" },
        h("h2", { className: "text-lg font-semibold text-gray-900" }, "Rozdelenie podľa typu v tejto karte"),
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
      "Lokálny prehľad používa sessionStorage. Agregované merania sa ukladajú do usersprivate/{uid}/dataUsage. Pre zobrazenie všetkých používateľov musia Firestore pravidlá umožniť adminovi čítanie tejto podkolekcie.",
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
  if (
    window.globalUserProfileData.role !== "admin" ||
    window.globalUserProfileData.approved !== true
  ) {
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
