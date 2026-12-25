import {
  collection,
  doc,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
const { useState, useEffect } = React;
const waitForDb = (timeoutMs = 10000) => {
  return new Promise((resolve, reject) => {
    if (window.db) {
      resolve(window.db);
      return;
    }
    const startTime = Date.now();
    const interval = setInterval(() => {
      if (window.db) {
        clearInterval(interval);
        resolve(window.db);
      } else if (Date.now() - startTime > timeoutMs) {
        clearInterval(interval);
        reject(new Error("Databáza sa neinicializovala včas"));
      }
    }, 100);
  });
};
const getTeamMemberCount = (team) => {
  const memberArrays = [
    team?.playerDetails,
    team?.menTeamMemberDetails,
    team?.womenTeamMemberDetails,
    team?.driverDetailsMale,
    team?.driverDetailsFemale,
  ];
  return memberArrays.reduce(
    (total, members) => total + (Array.isArray(members) ? members.length : 0),
    0,
  );
};
const getTeamsFromSnapshot = (snapshot) => {
  const teams = [];
  snapshot.forEach((userDoc) => {
    const userData = userDoc.data() || {};
    if (!userData.teams || typeof userData.teams !== "object") return;
    Object.entries(userData.teams).forEach(([category, teamArray]) => {
      if (!Array.isArray(teamArray)) return;
      teamArray.forEach((team, teamIndex) => {
        if (
          !team ||
          typeof team.teamName !== "string" ||
          !team.teamName.trim()
        ) {
          return;
        }
        const accommodationName =
          typeof team.accommodation?.name === "string"
            ? team.accommodation.name.trim()
            : "";
        const accommodationType =
          typeof team.accommodation?.type === "string"
            ? team.accommodation.type.trim()
            : "";
        if (
          !accommodationName ||
          accommodationType.toLowerCase() === "bez ubytovania"
        ) {
          return;
        }
        teams.push({
          id: `${userDoc.id}-${category}-${teamIndex}`,
          category: category || "Bez kategórie",
          name: team.teamName.trim(),
          accommodationName,
          totalMembers: getTeamMemberCount(team),
        });
      });
    });
  });
  return teams;
};
const getPlacesFromSnapshot = (snapshot) => {
  const places = [];
  snapshot.forEach((placeDoc) => {
    const data = placeDoc.data() || {};
    if (data.type !== "ubytovanie") return;
    places.push({
      id: placeDoc.id,
      name: String(data.name || "(bez názvu)").trim(),
      accommodationType:
        typeof data.accommodationType === "string"
          ? data.accommodationType.trim()
          : "",
      headerColor: data.headerColor || "#1e40af",
      headerTextColor: data.headerTextColor || "#000000",
    });
  });
  return places;
};
const getAccommodationTypesFromSnapshot = (snapshot) => {
  if (!snapshot.exists()) return [];
  const types = snapshot.data().types;
  if (!Array.isArray(types)) return [];
  return types
    .filter((type) => type && typeof type.type === "string")
    .map((type) => ({ ...type, type: type.type.trim() }));
};
const compareTeams = (a, b) => {
  const categoryCompare = a.category.localeCompare(b.category, "sk", {
    sensitivity: "base",
  });
  if (categoryCompare !== 0) return categoryCompare;
  return a.name.localeCompare(b.name, "sk", { sensitivity: "base" });
};
const accommodationMobileCategoryStyle = { width: "24%" };
const accommodationMobileTeamStyle = { width: "56%" };
const accommodationMobileMemberStyle = { width: "20%" };
const renderTeamTable = (place) => {
  const rows =
    place.teams.length > 0
      ? [
          ...place.teams.map((team) =>
            React.createElement(
              "tr",
              { key: team.id, className: "hover:bg-gray-50" },
              React.createElement(
                "td",
                {
                  className:
                    "px-3 py-2 text-[9px] sm:text-[11px] text-gray-600 border-r border-gray-100 break-words",
                  style: accommodationMobileCategoryStyle,
                },
                team.category,
              ),
              React.createElement(
                "td",
                {
                  className:
                    "px-3 py-2 text-[9px] sm:text-[11px] font-medium text-gray-800 border-r border-gray-100 break-words",
                  style: accommodationMobileTeamStyle,
                },
                team.name,
              ),
              React.createElement(
                "td",
                {
                  className:
                    "px-3 py-2 text-[9px] sm:text-[11px] text-gray-800 text-center",
                  style: accommodationMobileMemberStyle,
                },
                team.totalMembers,
              ),
            ),
          ),
          React.createElement(
            "tr",
            { key: "total", className: "bg-gray-50" },
            React.createElement(
              "td",
              {
                colSpan: 2,
                className:
                  "px-3 py-2 text-[9px] sm:text-[11px] font-semibold text-gray-700",
              },
              "Spolu:",
            ),
            React.createElement(
              "td",
              {
                className:
                  "px-3 py-2 text-[9px] sm:text-[11px] font-semibold text-gray-800 text-center",
                style: accommodationMobileMemberStyle,
              },
              place.teams.reduce(
                (total, team) => total + (team.totalMembers || 0),
                0,
              ),
            ),
          ),
        ]
      : [
          React.createElement(
            "tr",
            { key: "empty" },
            React.createElement(
              "td",
              {
                colSpan: 3,
                className: "px-3 py-4 text-[9px] text-gray-500 text-center",
              },
              "Žiadne priradené tímy",
            ),
          ),
        ];
  return React.createElement(
    "section",
    {
      key: place.id,
      className: "bg-white rounded-xl shadow-lg overflow-hidden",
      style: {
        width: "100%",
        minWidth: "0",
        maxWidth: "28rem",
      },
    },
    React.createElement(
      "div",
      { className: "w-full" },
      React.createElement(
        "table",
        {
          className: "w-full divide-y divide-gray-200",
          style: { tableLayout: "fixed" },
        },
        React.createElement(
          "colgroup",
          null,
          React.createElement("col", {
            style: accommodationMobileCategoryStyle,
          }),
          React.createElement("col", {
            style: accommodationMobileTeamStyle,
          }),
          React.createElement("col", {
            style: accommodationMobileMemberStyle,
          }),
        ),
        React.createElement(
          "thead",
          null,
          React.createElement(
            "tr",
            null,
            React.createElement(
              "th",
              {
                colSpan: 3,
                scope: "colgroup",
                className: "px-3 py-2 text-left text-[13px] font-bold break-words",
                style: {
                  backgroundColor: place.headerColor,
                  color: place.headerTextColor,
                },
              },
              place.name,
            ),
          ),
          React.createElement(
            "tr",
            { className: "bg-gray-50" },
            React.createElement(
              "th",
              {
                scope: "col",
                className:
                  "px-3 py-2 text-left text-[9px] font-semibold text-gray-600 uppercase tracking-wide break-words border-r border-gray-200",
                style: accommodationMobileCategoryStyle,
              },
              "Kategória",
            ),
            React.createElement(
              "th",
              {
                scope: "col",
                className:
                  "px-3 py-2 text-left text-[9px] font-semibold text-gray-600 uppercase tracking-wide break-words border-r border-gray-200",
                style: accommodationMobileTeamStyle,
              },
              "Názov tímu",
            ),
            React.createElement(
              "th",
              {
                scope: "col",
                className:
                  "px-3 py-2 text-center text-[9px] font-semibold text-gray-600 uppercase tracking-wide break-words",
                style: accommodationMobileMemberStyle,
              },
              "Počet členov",
            ),
          ),
        ),
        React.createElement(
          "tbody",
          { className: "divide-y divide-gray-200" },
          rows,
        ),
      ),
    ),
  );
};
const AccommodationApp = () => {
  const [places, setPlaces] = useState([]);
  const [teams, setTeams] = useState([]);
  const [accommodationTypes, setAccommodationTypes] = useState([]);
  const [userProfileData, setUserProfileData] = useState(
    window.globalUserProfileData || null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const handleGlobalDataUpdated = (event) => {
      setUserProfileData(event.detail || null);
    };
    window.addEventListener("globalDataUpdated", handleGlobalDataUpdated);
    return () => {
      window.removeEventListener("globalDataUpdated", handleGlobalDataUpdated);
    };
  }, []);
  useEffect(() => {
    let active = true;
    let unsubscribers = [];
    let placesReady = false;
    let teamsReady = false;
    let settingsReady = false;
    const finishIfReady = () => {
      if (active && placesReady && teamsReady && settingsReady) {
        setLoading(false);
      }
    };
    const handleError = (err) => {
      if (!active) return;
      setError(`Chyba pri načítaní ubytovania: ${err.message}`);
      setLoading(false);
    };
    waitForDb()
      .then((db) => {
        if (!active) return;
        unsubscribers.push(
          onSnapshot(
            doc(db, "settings", "accommodation"),
            (snapshot) => {
              if (!active) return;
              setAccommodationTypes(
                getAccommodationTypesFromSnapshot(snapshot),
              );
              settingsReady = true;
              finishIfReady();
            },
            handleError,
          ),
        );
        unsubscribers.push(
          onSnapshot(
            collection(db, "places"),
            (snapshot) => {
              if (!active) return;
              setPlaces(getPlacesFromSnapshot(snapshot));
              placesReady = true;
              finishIfReady();
            },
            handleError,
          ),
        );
        unsubscribers.push(
          onSnapshot(
            collection(db, "users"),
            (snapshot) => {
              if (!active) return;
              setTeams(getTeamsFromSnapshot(snapshot));
              teamsReady = true;
              finishIfReady();
            },
            handleError,
          ),
        );
      })
      .catch(handleError);
    return () => {
      active = false;
      unsubscribers.forEach((unsubscribe) => {
        if (typeof unsubscribe === "function") unsubscribe();
      });
    };
  }, []);
  const isAdmin = userProfileData?.role === "admin";
  const pageIsVisible =
    isAdmin ||
    accommodationTypes.length === 0 ||
    accommodationTypes.some((type) => type.isPublic !== false);
  const visiblePlaces = isAdmin
    ? places
    : places.filter((place) => {
        if (accommodationTypes.length === 0) return true;
        const accommodationType = accommodationTypes.find(
          (type) => type.type === place.accommodationType,
        );
        return !accommodationType || accommodationType.isPublic !== false;
      });
  const accommodationGroups = visiblePlaces
    .map((place) => ({
      ...place,
      teams: teams
        .filter((team) => team.accommodationName === place.name)
        .sort(compareTeams),
    }))
    .sort((a, b) => {
      const teamCountCompare = b.teams.length - a.teams.length;
      if (teamCountCompare !== 0) return teamCountCompare;
      return a.name.localeCompare(b.name, "sk", { sensitivity: "base" });
    });
  let content;
  if (loading) {
    content = React.createElement(
      "div",
      { className: "flex justify-center py-16" },
      React.createElement("div", {
        className:
          "animate-spin rounded-full h-16 w-16 border-b-4 border-blue-500",
      }),
    );
  } else if (error) {
    content = React.createElement(
      "div",
      {
        role: "alert",
        className: "bg-red-50 border border-red-200 rounded-lg p-6 text-red-700 text-[13px]",
      },
      error,
    );
  } else if (!pageIsVisible) {
    content = React.createElement(
      "div",
      { className: "bg-white rounded-xl shadow-lg p-8 text-center" },
      React.createElement(
        "p",
        { className: "text-gray-600 text-[15px]" },
        "Ubytovanie je momentálne skryté.",
      ),
    );
  } else if (accommodationGroups.length === 0) {
    content = React.createElement(
      "div",
      { className: "bg-white rounded-xl shadow-lg p-8 text-center" },
      React.createElement(
        "p",
        { className: "text-gray-500 text-[15px]" },
        "Zatiaľ nie sú k dispozícii žiadne ubytovne.",
      ),
    );
  } else {
    content = React.createElement(
      "div",
      {
        className:
          "grid grid-cols-1 gap-4 items-start pb-10",
        style: { justifyItems: "center" },
      },
      accommodationGroups.map(renderTeamTable),
    );
  }
  return React.createElement(
    "div",
    { className: "w-full max-w-7xl mx-auto" },
    React.createElement(
      "div",
      { className: "mb-6 text-center" },
      React.createElement(
        "h1",
        { className: "text-[19px] font-bold text-gray-800" },
        "Ubytovanie tímov",
      ),
      React.createElement(
        "p",
        { className: "text-gray-500 mt-2 text-[13px]" },
        "Prehľad tímov priradených k jednotlivým ubytovniam",
      ),
    ),
    content,
  );
};
const renderApp = () => {
  const rootElement = document.getElementById("root");
  if (
    rootElement &&
    typeof React !== "undefined" &&
    typeof ReactDOM !== "undefined"
  ) {
    ReactDOM.createRoot(rootElement).render(
      React.createElement(AccommodationApp),
    );
  }
};
renderApp();
