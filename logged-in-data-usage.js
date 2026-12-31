import {
  collection,
  getDocs,
  onSnapshot,
  query,
  where,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import {
  getDailyUsage,
  getDayKey,
  getDocumentDay,
  getNextMidnightDelay,
  getUsageTimestamp,
} from "./data-usage-utils.js";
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

const usageUnits = [
  { size: 1, label: "B" },
  { size: 1024, label: "kB" },
  { size: 1024 ** 2, label: "MB" },
  { size: 1024 ** 3, label: "GB" },
];

const getUsageUnit = (value) => {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return usageUnits[0];
  return usageUnits[
    Math.max(
      0,
      Math.min(
        Math.floor(Math.log(bytes) / Math.log(1024)),
        usageUnits.length - 1,
      ),
    )
  ];
};

const formatBytes = (value) => {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const unit = getUsageUnit(bytes);
  const formatted = (bytes / unit.size).toLocaleString("sk-SK", {
    maximumFractionDigits: unit.label === "B" && bytes >= 1 ? 0 : 2,
  });
  return `${formatted} ${unit.label}`;
};

const getUsageAxisScale = (maxBytes, columnUnit = null) => {
  const units = [...usageUnits].reverse();
  const safeMax =
    Number.isFinite(maxBytes) && maxBytes > 0 ? maxBytes : 0;
  let unit =
    safeMax === 0
      ? units[0]
      : units.find((candidate) => safeMax >= candidate.size) ||
        units[units.length - 1];
  if (safeMax > 0 && unit.size > 1 && safeMax / unit.size < 5) {
    unit = units[units.indexOf(unit) + 1] || unit;
  }
  if (columnUnit) {
    const dataUnit = getUsageUnit(safeMax);
    const largerUnit =
      dataUnit.size >= columnUnit.size ? dataUnit : columnUnit;
    if (largerUnit.size > unit.size) unit = largerUnit;
  }
  const maxInUnit = safeMax / unit.size;
  const factors = [5, 10];
  while (factors[factors.length - 1] < maxInUnit) {
    const next = factors[factors.length - 1] * 10;
    factors.push(next / 2, next);
  }
  const minimumFactor = unit.label === "GB" && maxInUnit > 20 ? 10 : 5;
  const stepFactor =
    factors.find(
      (factor) =>
        factor >= minimumFactor && Math.ceil(maxInUnit / factor) <= 6,
    ) || factors[factors.length - 1];
  const roundedMaxInUnit =
    safeMax === 0
      ? 20
      : Math.ceil(maxInUnit / stepFactor) * stepFactor;
  return {
    axisStep: stepFactor * unit.size,
    maxBytes: roundedMaxInUnit * unit.size,
    formatTick: (value) => {
      if (value <= 0) return "0 B";
      return `${(value / unit.size).toLocaleString("sk-SK", {
        maximumFractionDigits: 0,
      })} ${unit.label}`;
    },
  };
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

const summarizeUserUsage = (documents, day = getDayKey()) => {
  const result = {
    totalBytes: 0,
    resourceCount: 0,
    unknownCount: 0,
    pageCount: 0,
    lastUpdated: 0,
    history: getDailyUsage(documents),
  };
  documents.forEach((document) => {
    result.lastUpdated = Math.max(
      result.lastUpdated,
      getUsageTimestamp(document),
    );
    if (getDocumentDay(document) !== day) return;
    result.pageCount += 1;
    result.totalBytes += Number(document.totalBytes) || 0;
    result.resourceCount += Number(document.resourceCount) || 0;
    result.unknownCount += Number(document.unknownCount) || 0;
  });
  return result;
};

const formatDayLabel = (day) => {
  const [year, month, date] = day.split("-");
  return `${date}.${month}.${year}`;
};

const getUsageRange = (currentDay = getDayKey()) => {
  const rangeStart = new Date(`${currentDay}T00:00:00`);
  rangeStart.setDate(rangeStart.getDate() - 2);
  return { currentDay, rangeStartKey: getDayKey(rangeStart) };
};

const UsageHistoryChart = ({ history, currentDay, columnUnit = null }) => {
  const { rangeStartKey } = getUsageRange(currentDay);
  const visibleDays = history.filter(
    (item) =>
      item.day &&
      item.day <= currentDay &&
      item.day >= rangeStartKey,
  );
  if (visibleDays.length === 0) {
    return h(
      "p",
      { className: "p-4 text-gray-500" },
      "Zatiaľ nie je uložená spotreba za zobrazené dni.",
    );
  }
  const width = Math.max(360, visibleDays.length * 90);
  const height = 260;
  const margin = { top: 24, right: 20, bottom: 52, left: 64 };
  const chartWidth = width - margin.left - margin.right;
  const chartHeight = height - margin.top - margin.bottom;
  const dataMaxBytes = visibleDays.reduce(
    (maximum, item) => Math.max(maximum, Number(item.totalBytes) || 0),
    0,
  );
  const { axisStep, maxBytes, formatTick } =
    getUsageAxisScale(dataMaxBytes, columnUnit);
  const slotWidth = chartWidth / visibleDays.length;
  const barWidth = Math.min(48, slotWidth * 0.6);
  const ticks = [];
  for (let value = 0; value <= maxBytes; value += axisStep) {
    ticks.push(value);
  }
  return h(
    "div",
    { className: "overflow-x-auto" },
    h(
      "svg",
      {
        viewBox: `0 0 ${width} ${height}`,
        width: "100%",
        role: "img",
        "aria-label": "Stĺpcový diagram spotreby za dnešok a dva predchádzajúce dni",
        style: { height: "auto", minWidth: `${width}px` },
      },
      ticks.map((tick) => {
        const y =
          margin.top + chartHeight - (tick / maxBytes) * chartHeight;
        return h(
          "g",
          { key: `tick-${tick}` },
          h("line", {
            x1: margin.left,
            x2: width - margin.right,
            y1: y,
            y2: y,
            stroke: "#e5e7eb",
            strokeWidth: 1,
          }),
          h(
            "text",
            {
              x: margin.left - 8,
              y: y + 4,
              textAnchor: "end",
              fontSize: 11,
              fill: "#6b7280",
            },
            formatTick(tick),
          ),
        );
      }),
      visibleDays.map((item, index) => {
        const value = Number(item.totalBytes) || 0;
        const barHeight =
          value > 0 ? Math.max(2, (value / maxBytes) * chartHeight) : 0;
        const x =
          margin.left + index * slotWidth + (slotWidth - barWidth) / 2;
        const y = margin.top + chartHeight - barHeight;
        const centerX = margin.left + index * slotWidth + slotWidth / 2;
        const hasInsideLabel = value > maxBytes / 2;
        return h(
          "g",
          { key: item.day },
          h(
            "rect",
            {
              x,
              y,
              width: barWidth,
              height: barHeight,
              fill: "#3b82f6",
              rx: 3,
            },
            h(
              "title",
              null,
              `${formatDayLabel(item.day)}: ${formatBytes(value)}`,
            ),
          ),
          h(
            "text",
            {
              x: centerX,
              y: margin.top + chartHeight + 22,
              textAnchor: "middle",
              fontSize: 11,
              fill: "#4b5563",
            },
            formatDayLabel(item.day),
          ),
          value > 0
            ? h(
                "text",
                {
                  x: centerX,
                  y: hasInsideLabel
                    ? margin.top + chartHeight - 6
                    : Math.max(14, y - 6),
                  textAnchor: "middle",
                  fontSize: 10,
                  fill: hasInsideLabel ? "#ffffff" : "#374151",
                  fontWeight: hasInsideLabel ? 600 : 400,
                  pointerEvents: "none",
                },
                formatBytes(value),
              )
            : null,
        );
      }),
    ),
  );
};

const RoleFilterModal = ({
  onClose,
  onApplyFilter,
  initialRoles = [],
  roleOptions = [],
}) => {
  const [selectedRoles, setSelectedRoles] = useState(initialRoles);
  const handleRoleChange = (role) => {
    setSelectedRoles((previousRoles) =>
      previousRoles.includes(role)
        ? previousRoles.filter((item) => item !== role)
        : [...previousRoles, role],
    );
  };
  const handleApply = () => {
    onApplyFilter(selectedRoles);
    onClose();
  };
  const handleClear = () => {
    onApplyFilter([]);
    onClose();
  };
  return h(
    "div",
    {
      className:
        "fixed inset-0 z-50 flex items-center justify-center bg-gray-600 bg-opacity-50 p-4",
      onClick: (event) => {
        if (event.target === event.currentTarget) onClose();
      },
    },
    h(
      "div",
      {
        className: "bg-white rounded-lg shadow-xl w-full max-w-md p-6",
        role: "dialog",
        "aria-modal": "true",
        "aria-label": "Filtrovať podľa roly",
      },
      h(
        "h2",
        { className: "text-xl font-semibold text-gray-900 mb-4" },
        "Filtrovať podľa roly",
      ),
      h(
        "div",
        { className: "mb-4" },
        roleOptions.map((role, index) => {
          const inputId = `data-usage-role-filter-${index}`;
          return h(
            "div",
            { key: role, className: "flex items-center mb-2" },
            h("input", {
              type: "checkbox",
              id: inputId,
              checked: selectedRoles.includes(role),
              onChange: () => handleRoleChange(role),
              className: "h-4 w-4 text-indigo-600",
            }),
            h(
              "label",
              { htmlFor: inputId, className: "ml-2 text-gray-700" },
              roleLabels[role] || role,
            ),
          );
        }),
      ),
      h(
        "div",
        { className: "flex justify-end" },
        h(
          "button",
          {
            type: "button",
            className: "bg-red-500 text-white px-4 py-2 rounded-md mr-2",
            onClick: handleClear,
          },
          "Vymazať filter",
        ),
        h(
          "button",
          {
            type: "button",
            className: "bg-gray-300 text-gray-800 px-4 py-2 rounded-md mr-2",
            onClick: onClose,
          },
          "Zrušiť",
        ),
        h(
          "button",
          {
            type: "button",
            className:
              "bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700",
            onClick: handleApply,
          },
          "Potvrdiť",
        ),
      ),
    ),
  );
};

const DataUsageApp = () => {
  const [usersUsage, setUsersUsage] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState("");
  const [firestoreWarning, setFirestoreWarning] = useState("");
  const [roleFilter, setRoleFilter] = useState([]);
  const [historyUserId, setHistoryUserId] = useState(null);
  const [showRoleFilter, setShowRoleFilter] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let unsubscribeUsers = null;
    const usageListeners = new Map();
    const cleanupStartedUsers = new Set();
    let cleanupFailed = false;
    let cleanupQueue = Promise.resolve();
    let midnightTimer = null;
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
      } else if (cleanupFailed) {
        setFirestoreWarning(
          "Staré záznamy spotreby sa nepodarilo odstrániť. Skontrolujte Firestore pravidlá.",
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

    const scheduleMidnightUpdate = () => {
      if (cancelled) return;
      clearTimeout(midnightTimer);
      midnightTimer = setTimeout(() => {
        if (cancelled) return;
        Array.from(usageListeners.keys()).forEach((userId) => {
          removeUsageListener(userId);
        });
        usageDocuments.clear();
        failedUsageUsers.clear();
        syncUsageListeners();
        updateRows();
        scheduleMidnightUpdate();
      }, getNextMidnightDelay());
      if (
        typeof midnightTimer === "object" &&
        typeof midnightTimer.unref === "function"
      ) {
        midnightTimer.unref();
      }
    };

    const removeUsageListener = (userId) => {
      const unsubscribe = usageListeners.get(userId);
      if (typeof unsubscribe === "function") unsubscribe();
      usageListeners.delete(userId);
      usageDocuments.delete(userId);
      failedUsageUsers.delete(userId);
    };

    const handleUsageError = (userId) => {
      if (cancelled || !users.has(userId)) return;
      usageDocuments.set(userId, []);
      failedUsageUsers.add(userId);
      updateRows();
    };

    const cleanupOldUsage = (userId, rangeStartKey) => {
      if (cancelled || cleanupStartedUsers.has(userId)) return;
      cleanupStartedUsers.add(userId);
      cleanupQueue = cleanupQueue.then(async () => {
        if (cancelled) return;
        try {
          const oldUsageSnapshot = await getDocs(
            query(
              collection(window.db, "usersprivate", userId, "dataUsage"),
              where("day", "<", rangeStartKey),
            ),
          );
          if (cancelled) return;
          const oldDocuments = oldUsageSnapshot.docs;
          for (let index = 0; index < oldDocuments.length; index += 400) {
            if (cancelled) return;
            const batch = writeBatch(window.db);
            oldDocuments
              .slice(index, index + 400)
              .forEach((usageDocument) => batch.delete(usageDocument.ref));
            await batch.commit();
          }
        } catch (e) {
          if (!cancelled) {
            cleanupFailed = true;
            updateFirestoreWarning();
          }
        }
      });
    };

    const syncUsageListeners = () => {
      if (cancelled) return;
      const nextUserIds = new Set(users.keys());
      Array.from(usageListeners.keys()).forEach((userId) => {
        if (!nextUserIds.has(userId)) removeUsageListener(userId);
      });
      Array.from(failedUsageUsers).forEach((userId) => {
        if (!nextUserIds.has(userId)) failedUsageUsers.delete(userId);
      });
      const { currentDay, rangeStartKey } = getUsageRange();
      nextUserIds.forEach((userId) => {
        if (usageListeners.has(userId)) return;
        try {
          const unsubscribe = onSnapshot(
            query(
              collection(window.db, "usersprivate", userId, "dataUsage"),
              where("day", ">=", rangeStartKey),
              where("day", "<=", currentDay),
            ),
            (snapshot) => {
              if (cancelled || !users.has(userId)) return;
              usageDocuments.set(
                userId,
                snapshot.docs.map((usageDocument) => usageDocument.data()),
              );
              failedUsageUsers.delete(userId);
              updateRows();
            },
            () => handleUsageError(userId),
          );
          usageListeners.set(userId, unsubscribe);
        } catch (e) {
          handleUsageError(userId);
        }
      });
    };

    const persistUsage = () => {
      if (!window.dataUsageTracker?.persist) return;
      try {
        Promise.resolve(window.dataUsageTracker.persist())
          .then((persisted) => {
            if (cancelled) return;
            persistenceFailed = persisted === false;
            updateFirestoreWarning();
          })
          .catch(() => {
            if (cancelled) return;
            persistenceFailed = true;
            updateFirestoreWarning();
          });
      } catch (e) {
        if (cancelled) return;
        persistenceFailed = true;
        updateFirestoreWarning();
      }
    };

    const start = () => {
      persistUsage();
      try {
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
            syncUsageListeners();
            const { rangeStartKey } = getUsageRange();
            snapshot.docs.forEach((userDocument) => {
              cleanupOldUsage(userDocument.id, rangeStartKey);
            });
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
    scheduleMidnightUpdate();
    return () => {
      cancelled = true;
      clearTimeout(midnightTimer);
      if (typeof unsubscribeUsers === "function") unsubscribeUsers();
      usageListeners.forEach((unsubscribe) => {
        if (typeof unsubscribe === "function") unsubscribe();
      });
      usageListeners.clear();
    };
  }, []);

  const filteredUsersUsage =
    roleFilter.length === 0
      ? usersUsage
      : usersUsage.filter((user) => roleFilter.includes(user.role));
  const roleOptions = Array.from(
    new Set([...Object.keys(roleLabels), ...usersUsage.map((user) => user.role)]),
  );
  const historyUser =
    usersUsage.find((user) => user.id === historyUserId) || null;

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
        { className: "border-b border-gray-200 p-4" },
        h("h2", { className: "text-lg font-semibold text-gray-900" }, "Spotreba podľa používateľov"),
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
                  : "Pre vybrané roly neboli nájdení žiadni používatelia.",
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
                      h(
                        "th",
                        {
                          className: "px-4 py-3 font-medium cursor-pointer",
                          onClick: () => setShowRoleFilter(true),
                          onKeyDown: (event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setShowRoleFilter(true);
                            }
                          },
                          tabIndex: 0,
                          "aria-haspopup": "dialog",
                          title: "Kliknutím otvoríte filter rolí",
                        },
                        h(
                          "span",
                          { className: "inline-flex items-center gap-1" },
                          "Rola",
                          roleFilter.length > 0
                            ? h(
                                "span",
                                { className: "text-xs text-blue-600" },
                                `(${roleFilter.length})`,
                              )
                            : null,
                        ),
                      ),
                      h("th", { className: "px-4 py-3 font-medium" }, "Stav"),
                      h("th", { className: "px-4 py-3 font-medium" }, "Spotreba dát"),
                      h("th", { className: "px-4 py-3 font-medium" }, "Aktualizované"),
                      h("th", { className: "px-4 py-3 font-medium text-center" }, "Detail"),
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
                        h(
                          "td",
                          { className: "px-4 py-3 text-center" },
                          h(
                            "button",
                            {
                              type: "button",
                              className:
                                "inline-flex items-center justify-center w-6 h-6 rounded-full border border-blue-500 text-blue-600 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-500",
                              title: "Zobraziť spotrebu podľa dní",
                              "aria-label": `Zobraziť spotrebu podľa dní pre ${user.name}`,
                              "aria-haspopup": "dialog",
                              onClick: () => setHistoryUserId(user.id),
                            },
                            "i",
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
    ),
    showRoleFilter
      ? h(RoleFilterModal, {
          onClose: () => setShowRoleFilter(false),
          onApplyFilter: setRoleFilter,
          initialRoles: roleFilter,
          roleOptions,
        })
      : null,
    historyUser
      ? h(
          "div",
          {
            className:
              "fixed inset-0 z-50 flex items-center justify-center bg-gray-600 bg-opacity-50 p-4",
            onClick: (event) => {
              if (event.target === event.currentTarget) setHistoryUserId(null);
            },
          },
          h(
            "div",
            {
              className: "bg-white rounded-lg shadow-xl w-full max-w-2xl p-6",
              role: "dialog",
              "aria-modal": "true",
              "aria-label": `Spotreba podľa dní – ${historyUser.name}`,
            },
            h(
              "div",
              { className: "flex justify-between items-center mb-4" },
              h(
                "h2",
                { className: "text-xl font-semibold text-gray-900" },
                `Spotreba podľa dní – ${historyUser.name}`,
              ),
              h(
                "button",
                {
                  type: "button",
                  className:
                    "px-3 py-2 rounded-md bg-gray-200 text-gray-800 hover:bg-gray-300",
                  onClick: () => setHistoryUserId(null),
                  "aria-label": "Zavrieť",
                },
                "X",
              ),
            ),
            h(
              "p",
              { className: "mb-4 text-sm text-gray-600" },
              "Zobrazuje sa spotreba za dnešok a dva predchádzajúce dni. Dnešná spotreba sa resetuje o polnoci.",
            ),
            h(UsageHistoryChart, {
              history: historyUser.history || [],
              currentDay: getDayKey(),
              columnUnit: getUsageUnit(historyUser.totalBytes),
            }),
          ),
        )
      : null,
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
