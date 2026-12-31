import {
  collection,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import "./data-usage-tracker.js";

const h = (...args) => window.React.createElement(...args);
const useState = (...args) => window.React.useState(...args);
const useEffect = (...args) => window.React.useEffect(...args);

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

const hasTableDataChanged = (previous, current) =>
  previous.name !== current.name ||
  previous.role !== current.role ||
  previous.active !== current.active ||
  previous.totalBytes !== current.totalBytes;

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

const DataUsageApp = () => {
  const [usersUsage, setUsersUsage] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState("");
  const [firestoreWarning, setFirestoreWarning] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  useEffect(() => {
    let cancelled = false;
    let unsubscribeUsers = null;
    const usageUnsubscribes = new Map();
    const users = new Map();
    const usageDocuments = new Map();
    const failedUsageUsers = new Set();
    let previousRows = new Map();
    let persistenceFailed = false;

    const updateFirestoreWarning = () => {
      if (cancelled) return;
      if (persistenceFailed) {
        setFirestoreWarning(
          "Ukladanie meraní do Firestore zlyhalo. Skontrolujte Firestore pravidlá.",
        );
      } else if (failedUsageUsers.size > 0) {
        setFirestoreWarning(
          "Niektoré podkolekcie dataUsage nebolo možné načítať. Skontrolujte Firestore pravidlá.",
        );
      } else {
        setFirestoreWarning("");
      }
    };

    const updateRows = () => {
      if (cancelled) return;
      const rows = Array.from(users.values())
        .map((user) => {
          const documents = usageDocuments.get(user.id) || [];
          const active =
            Array.isArray(user.activeSessionIds) &&
            user.activeSessionIds.length > 0;
          if (!active && documents.length === 0) return null;
          const row = {
            id: user.id,
            name: getUserName(user),
            role: user.role || "unknown",
            active,
            readFailed: failedUsageUsers.has(user.id),
            ...summarizeUserUsage(documents),
          };
          const previous = previousRows.get(user.id);
          if (previous && !hasTableDataChanged(previous, row)) {
            row.lastUpdated = previous.lastUpdated;
          }
          return row;
        })
        .filter(Boolean)
        .sort((a, b) => {
          if (a.active !== b.active) return a.active ? -1 : 1;
          return a.name.localeCompare(b.name, "sk");
        });
      previousRows = new Map(rows.map((row) => [row.id, row]));
      setUsersUsage(rows);
      setUsersLoading(false);
      updateFirestoreWarning();
    };

    const removeUsageListener = (userId) => {
      const unsubscribe = usageUnsubscribes.get(userId);
      if (typeof unsubscribe === "function") unsubscribe();
      usageUnsubscribes.delete(userId);
      usageDocuments.delete(userId);
      failedUsageUsers.delete(userId);
    };

    const syncUsageListeners = (nextUsers) => {
      const nextUserIds = new Set(nextUsers.map((user) => user.id));
      Array.from(usageUnsubscribes.keys()).forEach((userId) => {
        if (!nextUserIds.has(userId)) removeUsageListener(userId);
      });
      Array.from(failedUsageUsers).forEach((userId) => {
        if (!nextUserIds.has(userId)) failedUsageUsers.delete(userId);
      });
      nextUsers.forEach((user) => {
        if (usageUnsubscribes.has(user.id)) return;
        try {
          const unsubscribe = onSnapshot(
            collection(window.db, "usersprivate", user.id, "dataUsage"),
            (snapshot) => {
              if (cancelled || !users.has(user.id)) return;
              usageDocuments.set(
                user.id,
                snapshot.docs.map((usageDocument) => usageDocument.data()),
              );
              failedUsageUsers.delete(user.id);
              updateRows();
            },
            () => {
              if (cancelled || !users.has(user.id)) return;
              usageDocuments.set(user.id, []);
              failedUsageUsers.add(user.id);
              updateRows();
            },
          );
          usageUnsubscribes.set(user.id, unsubscribe);
        } catch (e) {
          usageDocuments.set(user.id, []);
          failedUsageUsers.add(user.id);
        }
      });
    };

    const start = async () => {
      try {
        if (window.dataUsageTracker?.persist) {
          const persisted = await window.dataUsageTracker.persist();
          if (!cancelled) {
            persistenceFailed = persisted === false;
            updateFirestoreWarning();
          }
        }
        if (cancelled) return;
        if (!window.db) throw new Error("Databáza nie je dostupná");
        unsubscribeUsers = onSnapshot(
          collection(window.db, "users"),
          (snapshot) => {
            if (cancelled) return;
            const nextUsers = snapshot.docs
              .map((userDocument) => ({
                id: userDocument.id,
                ...userDocument.data(),
              }))
              .filter(
                (user) =>
                  user.approved === true && user.role !== "anonymous",
              );
            users.clear();
            nextUsers.forEach((user) => users.set(user.id, user));
            syncUsageListeners(nextUsers);
            setUsersError("");
            updateRows();
          },
          () => {
            if (!cancelled) {
              setUsersError("Používateľské dáta sa nepodarilo načítať.");
              setUsersLoading(false);
            }
          },
        );
      } catch (e) {
        if (!cancelled) {
          setUsersError("Používateľské dáta sa nepodarilo načítať.");
          setUsersLoading(false);
        }
      }
    };
    start();
    return () => {
      cancelled = true;
      if (typeof unsubscribeUsers === "function") unsubscribeUsers();
      usageUnsubscribes.forEach((unsubscribe) => {
        if (typeof unsubscribe === "function") unsubscribe();
      });
      usageUnsubscribes.clear();
    };
  }, []);

  const filteredUsersUsage =
    roleFilter === "all"
      ? usersUsage
      : usersUsage.filter((user) => user.role === roleFilter);
  const roleOptions = Array.from(
    new Set([...Object.keys(roleLabels), ...usersUsage.map((user) => user.role)]),
  );

  return h(
    "div",
    { className: "mx-auto max-w-6xl space-y-6" },
    h(
      "div",
      null,
      h("h1", { className: "text-2xl font-bold text-gray-900" }, "Spotreba dát"),
    ),
    h(
      "div",
      { className: "rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800" },
      "Toto nie je meranie mobilných dát operátora. Zobrazuje odhad bajtov spotrebovaných požiadavkami webovej aplikácie.",
    ),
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
        {
          className:
            "border-b border-gray-200 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        },
        h("h2", { className: "text-lg font-semibold text-gray-900" }, "Spotreba podľa používateľov"),
        h(
          "label",
          { className: "flex items-center gap-2 text-sm text-gray-700" },
          "Rola",
          h(
            "select",
            {
              className:
                "rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500",
              value: roleFilter,
              onChange: (event) => setRoleFilter(event.target.value),
              "aria-label": "Filtruj tabuľku podľa role",
            },
            h("option", { value: "all" }, "Všetky roly"),
            roleOptions.map((role) =>
              h(
                "option",
                { key: role, value: role },
                roleLabels[role] || role,
              ),
            ),
          ),
        ),
      ),
      usersLoading
        ? h("p", { className: "p-4 text-gray-500" }, "Načítavam používateľov...")
        : usersError
          ? h("p", { className: "p-4 text-red-700" }, usersError)
          : filteredUsersUsage.length === 0
            ? h(
                "p",
                { className: "p-4 text-gray-500" },
                usersUsage.length === 0
                  ? "Žiadni aktívni používatelia ani uložené merania."
                  : "Pre vybranú rolu neboli nájdení žiadni používatelia.",
              )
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
                      h("th", { className: "px-4 py-3 font-medium" }, "Aktualizované"),
                    ),
                  ),
                  h(
                    "tbody",
                    null,
                    filteredUsersUsage.map((user) =>
                      h(
                        "tr",
                        { key: user.id, className: "border-t border-gray-100" },
                        h("td", { className: "px-4 py-3 font-medium" }, user.name),
                        h("td", { className: "px-4 py-3" }, roleLabels[user.role] || user.role),
                        h(
                          "td",
                          { className: "px-4 py-3" },
                          h("span", {
                            title: user.active ? "Aktívny" : "Neaktívny",
                            "aria-label": user.active ? "Aktívny" : "Neaktívny",
                            className: "inline-block w-3 h-3 rounded-full",
                            style: {
                              backgroundColor: user.active ? "#22c55e" : "#ef4444",
                            },
                          }),
                        ),
                        h("td", { className: "px-4 py-3" }, formatBytes(user.totalBytes)),
                        h("td", { className: "px-4 py-3" }, formatDate(user.lastUpdated)),
                      ),
                    ),
                  ),
                ),
              ),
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
