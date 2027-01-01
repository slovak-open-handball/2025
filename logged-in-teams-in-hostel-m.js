import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "./firestore.js";

const { useState, useEffect, useMemo } = React;
const isMobile = true;
const hostelRoleColor = "#007800";
const hostelRowBackground = `${hostelRoleColor}40`;
const hostelCheckboxStyle = { accentColor: hostelRoleColor };

const memberGroups = [
  ["playerDetails", "players", "Hráč"],
  ["womenTeamMemberDetails", "womenTeamMembers", "Realizačný tím (žena)"],
  ["menTeamMemberDetails", "menTeamMembers", "Realizačný tím (muž)"],
  ["driverDetailsMale", "driversMale", "Šofér (muž)"],
  ["driverDetailsFemale", "driversFemale", "Šofér (žena)"],
];

const teamStatusFields = [
  ["hostelArrival", "Príchod na ubytovňu"],
  ["hostelRegistered", "Zaevidovaný"],
];

const formatPostalCode = (value) => {
  if (!value) return "";
  const raw = String(value).trim();
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 5) {
    return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  }
  return raw;
};

const formatAddress = (address) => {
  if (!address) return "-";
  if (typeof address === "string") return address || "-";
  const street = [address.street, address.houseNumber]
    .filter(Boolean)
    .join(" ");
  const city = [formatPostalCode(address.postalCode), address.city]
    .filter(Boolean)
    .join(" ");
  return [street, city, address.country].filter(Boolean).join(", ") || "-";
};

const getAddressColumnValues = (address) => {
  if (!address) return ["-", "-", "-", "-", "-"];
  if (typeof address === "string") {
    return [address || "-", "-", "-", "-", "-"];
  }
  return [
    address.street || "-",
    address.houseNumber || "-",
    formatPostalCode(address.postalCode) || "-",
    address.city || "-",
    address.country || "-",
  ];
};

const formatDateOfBirth = (value) => {
  if (!value) return "-";
  if (typeof value === "string") {
    const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dateOnly) {
      return `${dateOnly[3]}. ${dateOnly[2]}. ${dateOnly[1]}`;
    }
  }
  let date;
  if (typeof value.toDate === "function") {
    date = value.toDate();
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value.seconds === "number") {
    date = new Date(value.seconds * 1000);
  } else {
    date = new Date(value);
  }
  if (!date || typeof date.getTime !== "function" || isNaN(date.getTime())) {
    return String(value);
  }
  return `${String(date.getDate()).padStart(2, "0")}. ${String(
    date.getMonth() + 1,
  ).padStart(2, "0")}. ${date.getFullYear()}`;
};

const getTeamMembers = (team, privateTeam = {}, teamStatus = {}) => {
  const members = [];
  memberGroups.forEach(([teamKey, privateKey, type]) => {
    const teamMembers = Array.isArray(team[teamKey]) ? team[teamKey] : [];
    const privateMembers =
      privateTeam && Array.isArray(privateTeam[privateKey])
        ? privateTeam[privateKey]
        : [];
    teamMembers.forEach((member, index) => {
      if (member.accommodation?.type === "bez ubytovania") return;
      const privateMember = privateMembers[index] || {};
      const privateAddress = privateMember.address || privateMember._address;
      const hasPrivateAddress =
        privateAddress &&
        typeof privateAddress === "object" &&
        Object.keys(privateAddress).length > 0;
      const memberKey = `${teamKey}-${index}`;
      members.push({
        ...member,
        type,
        memberKey,
        checked: teamStatus.memberChecked?.[memberKey] === true,
        dateOfBirth:
          privateMember.dateOfBirth ||
          member.dateOfBirth ||
          member._dateOfBirth ||
          "",
        address: hasPrivateAddress
          ? privateAddress
          : member.address || member._address || null,
      });
    });
  });
  return members;
};

const areAllMembersChecked = (members) =>
  members.length > 0 && members.every((member) => member.checked === true);

const getRealizationTeamMembers = (team) =>
  team.members.filter(
    (member) =>
      member.type === "Realizačný tím (žena)" ||
      member.type === "Realizačný tím (muž)",
  );

const isTeamInAccommodation = (team, place) => {
  if (!place) return false;
  const accommodation = team.accommodation || {};
  const type = String(accommodation.type || "").trim().toLowerCase();
  if (type === "bez ubytovania") return false;
  const accommodationId =
    accommodation.id ||
    accommodation.accommodationId ||
    accommodation.placeId ||
    team.accommodationId ||
    "";
  const accommodationName = String(
    accommodation.name || team.accommodationName || "",
  ).trim();
  const placeId = place.id || "";
  const placeName = String(place.name || "").trim();
  return Boolean(
    (placeId && accommodationId && placeId === accommodationId) ||
      (placeName && accommodationName && placeName === accommodationName),
  );
};

const buildTeams = (users, privateUsers, place, hostelUserId = "") => {
  if (!place) return [];
  const privateUsersById = new Map(
    privateUsers.map((privateUser) => [privateUser.id, privateUser]),
  );
  const hostelPrivateUser = privateUsersById.get(hostelUserId) || {};
  const hostelTeamStatus = hostelPrivateUser.hostelTeamStatus || {};
  const teams = [];
  users.forEach((user) => {
    if (!user.teams || typeof user.teams !== "object") return;
    const privateUser = privateUsersById.get(user.id) || {};
    Object.entries(user.teams).forEach(([category, teamArray]) => {
      if (!Array.isArray(teamArray)) return;
      teamArray.forEach((team, teamIndex) => {
        if (
          !team ||
          typeof team !== "object" ||
          !isTeamInAccommodation(team, place)
        ) {
          return;
        }
        const privateTeam =
          privateUser.persons?.[`${category}_team${teamIndex + 1}`] || {};
        const teamKey = `${user.id}-${category}-${teamIndex}`;
        const teamStatus = hostelTeamStatus[teamKey] || {};
        teams.push({
          key: teamKey,
          userId: user.id,
          category,
          teamIndex,
          teamName: String(team.teamName || "Bez názvu").trim(),
          clubName: user.billing?.clubName || user.displayName || "",
          hostelArrival: teamStatus.hostelArrival === true,
          hostelRegistered: teamStatus.hostelRegistered === true,
          members: getTeamMembers(team, privateTeam, teamStatus),
        });
      });
    });
  });
  return teams.sort((a, b) => {
    const teamNameCompare = a.teamName.localeCompare(b.teamName, "sk", {
      sensitivity: "base",
    });
    return teamNameCompare !== 0
      ? teamNameCompare
      : a.category.localeCompare(b.category, "sk", { sensitivity: "base" });
  });
};

const LoadingScreen = () =>
  React.createElement(
    "div",
    { className: "flex justify-center items-center pt-8" },
    React.createElement("div", {
      className: "animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500",
    }),
  );

const TeamDetailModal = ({
  team,
  onClose,
  onToggleMember,
  onToggleStatus,
  saving,
}) => {
  const [separateAddressColumns, setSeparateAddressColumns] = useState(false);
  if (!team) return null;
  const allMembersChecked = areAllMembersChecked(team.members);
  const baseHeaders = ["Typ člena", "Meno", "Priezvisko", "Dátum narodenia"];
  const headers = separateAddressColumns
    ? [
        ...baseHeaders,
        "Ulica",
        "Popisné číslo",
        "PSČ",
        "Mesto",
        "Štát",
        "Zaevidované",
      ]
    : [...baseHeaders, "Adresa", "Zaevidované"];
  const cellClass = isMobile
    ? "px-1 py-1 text-[10px] text-gray-700 align-top whitespace-nowrap"
    : "px-2 py-2 text-xs text-gray-700 align-top whitespace-nowrap";
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 z-50 flex items-center justify-center bg-gray-900 bg-opacity-50 p-1 sm:p-2",
      onClick: (event) => {
        if (event.target === event.currentTarget) onClose();
      },
      role: "dialog",
      "aria-modal": "true",
      "aria-label": `Detail tímu ${team.teamName}`,
    },
    React.createElement(
      "div",
      {
        className:
          "bg-white rounded-lg shadow-xl flex flex-col overflow-hidden",
        style: { width: "85vw", maxHeight: "85vh" },
      },
      React.createElement(
        "div",
        {
          className:
            "flex justify-between items-start border-b border-gray-200 px-2 py-2",
        },
        React.createElement(
          "div",
          null,
          React.createElement(
            "h2",
            { className: "text-base font-bold text-gray-800" },
            `Detail tímu: ${team.teamName}`,
          ),
          React.createElement(
            "p",
            { className: "text-xs text-gray-600 mt-0" },
            [team.category, team.clubName].filter(Boolean).join(" • "),
          ),
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: onClose,
            className:
              "text-gray-500 hover:text-gray-800 text-xl leading-none focus:outline-none",
            "aria-label": "Zavrieť detail tímu",
          },
          "×",
        ),
      ),
      React.createElement(
        "div",
        {
          className:
            "w-full min-w-0 min-h-0 overflow-x-auto overflow-y-auto p-2",
        },
        React.createElement(
          "div",
          { className: "flex justify-end mb-2" },
          React.createElement(
            "label",
            {
              className:
                "flex items-center gap-1 text-xs text-gray-700 cursor-pointer",
            },
            React.createElement("input", {
              type: "checkbox",
              style: hostelCheckboxStyle,
              checked: separateAddressColumns,
              onChange: (event) =>
                setSeparateAddressColumns(event.target.checked),
              className: "h-3 w-3 text-green-700 focus:ring-green-700",
            }),
            React.createElement(
              "span",
              null,
              "Adresa v samostatných stĺpcoch",
            ),
          ),
        ),
        team.members.length === 0
          ? React.createElement(
              "p",
              { className: "text-center text-gray-600 py-3" },
              "Tím nemá žiadnych členov.",
            )
          : React.createElement(
              "table",
              { className: "min-w-full divide-y divide-gray-200" },
              React.createElement(
                "thead",
                { className: "bg-gray-50" },
                React.createElement(
                  "tr",
                  null,
                  headers.map((header) =>
                    React.createElement(
                      "th",
                      {
                        key: header,
                        className: `${cellClass} text-left font-semibold text-gray-600`,
                      },
                      header,
                    ),
                  ),
                ),
              ),
              React.createElement(
                "tbody",
                { className: "divide-y divide-gray-200" },
                team.members.map((member) => {
                  const addressValues = separateAddressColumns
                    ? getAddressColumnValues(member.address)
                    : [formatAddress(member.address)];
                  const values = [
                    member.type || "-",
                    member.firstName || "-",
                    member.lastName || "-",
                    formatDateOfBirth(member.dateOfBirth),
                    ...addressValues,
                  ];
                  return React.createElement(
                    "tr",
                    {
                      key: member.memberKey,
                      style:
                        member.checked === true
                          ? { backgroundColor: hostelRowBackground }
                          : undefined,
                    },
                    values.map((value, cellIndex) =>
                      React.createElement(
                        "td",
                        { key: cellIndex, className: cellClass },
                        value,
                      ),
                    ),
                    React.createElement(
                      "td",
                      { className: cellClass },
                      React.createElement("input", {
                        type: "checkbox",
                        style: hostelCheckboxStyle,
                        checked: member.checked === true,
                        onChange: (event) =>
                          onToggleMember(team, member, event.target.checked),
                        disabled: saving,
                        className:
                          "h-3 w-3 text-green-700 focus:ring-green-700",
                        "aria-label": `Zaevidované – ${member.firstName || ""} ${member.lastName || ""}`.trim(),
                      }),
                    ),
                  );
                }),
              ),
            ),
      ),
      React.createElement(
        "div",
        { className: "flex justify-end border-t border-gray-200 px-2 py-2" },
        React.createElement(TeamStatusCheckbox, {
          team,
          field: "hostelRegistered",
          label: "Zaevidovaný",
          onToggle: onToggleStatus,
          disabled: saving || !allMembersChecked,
          checked: allMembersChecked && team.hostelRegistered === true,
          disabledReason: !allMembersChecked
            ? "Najprv zaškrtnite všetkých členov tímu."
            : "",
        }),
      ),
    ),
  );
};

const TeamStatusCheckbox = ({
  team,
  field,
  label,
  onToggle,
  disabled,
  checked,
  disabledReason,
}) => {
  const labelClass = isMobile
    ? "flex items-center gap-1 text-[10px] text-gray-700"
    : "flex items-center gap-2 text-sm text-gray-700";
  const checkboxClass = isMobile
    ? "h-3 w-3 text-green-700 focus:ring-green-700"
    : "h-4 w-4 text-green-700 focus:ring-green-700";
  return React.createElement(
    "label",
    {
      className: `${labelClass} ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`,
      title: disabled && disabledReason ? disabledReason : undefined,
    },
    React.createElement("input", {
      type: "checkbox",
      style: hostelCheckboxStyle,
      checked: checked === undefined ? team[field] === true : checked,
      onChange: (event) => onToggle(team, field, event.target.checked),
      disabled,
      className: `${checkboxClass} ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`,
      "aria-label": `${label} – ${team.teamName}`,
    }),
    React.createElement("span", null, label),
  );
};

const TeamRow = ({ team, onOpen, onToggleStatus, saving }) => {
  const realizationMembers = getRealizationTeamMembers(team);
  const allMembersChecked = areAllMembersChecked(team.members);
  const cellClass = isMobile
    ? "px-1 py-1 text-[10px] text-gray-700 align-top"
    : "px-2 py-2 text-xs text-gray-700 align-top";
  return React.createElement(
    "tr",
    null,
    React.createElement("td", { className: cellClass }, team.category || "-"),
    React.createElement("td", { className: cellClass }, team.clubName || "-"),
    React.createElement(
      "td",
      { className: cellClass },
      React.createElement(
        "div",
        { className: "font-semibold text-gray-800" },
        team.teamName,
      ),
    ),
    React.createElement(
      "td",
      { className: cellClass },
      realizationMembers.length > 0
        ? React.createElement(
            "div",
            { className: "space-y-0" },
            realizationMembers.map((member, index) =>
              React.createElement(
                "div",
                { key: `${member.type}-${index}` },
                `${member.firstName || "-"} ${member.lastName || "-"}`,
              ),
            ),
          )
        : React.createElement(
            "span",
            { className: "text-gray-500" },
            "Žiadni členovia realizačného tímu",
          ),
    ),
    React.createElement(
      "td",
      { className: cellClass },
      React.createElement(
        "div",
        { className: isMobile ? "space-y-0" : "space-y-1" },
        teamStatusFields.map(([field, label]) =>
          React.createElement(TeamStatusCheckbox, {
            key: field,
            team,
            field,
            label,
            onToggle: onToggleStatus,
            disabled:
              saving || (field === "hostelRegistered" && !allMembersChecked),
            checked:
              field === "hostelRegistered"
                ? allMembersChecked && team[field] === true
                : undefined,
            disabledReason:
              field === "hostelRegistered" && !allMembersChecked
                ? "Najprv zaškrtnite všetkých členov tímu v detaile."
                : "",
          }),
        ),
      ),
    ),
    React.createElement(
      "td",
      { className: `${cellClass} text-right` },
      React.createElement(
        "button",
        {
          type: "button",
          onClick: onOpen,
          className:
            "px-2 py-1 rounded-full bg-green-700 text-white text-[10px] font-semibold hover:bg-green-800 focus:outline-none focus:ring-2 focus:ring-green-700",
          "aria-label": `Zobraziť detail tímu ${team.teamName}`,
        },
        "Detail tímu",
      ),
    ),
  );
};

const TeamList = ({ teams, onOpenTeam, onToggleStatus, savingTeamKey }) => {
  const [activeFilters, setActiveFilters] = useState({
    arrival: false,
    notRegistered: false,
  });
  const cellClass = isMobile
    ? "px-1 py-1 text-[10px]"
    : "px-2 py-2 text-xs";
  const visibleTeams = teams.filter((team) => {
    if (activeFilters.arrival && team.hostelArrival !== true) return false;
    if (activeFilters.notRegistered && team.hostelRegistered === true) {
      return false;
    }
    return true;
  });
  const filterButtons = [
    { key: "arrival", label: "iba príchod na ubytovňu" },
    { key: "notRegistered", label: "nezaevidovaný" },
  ];
  const toggleFilter = (filter) =>
    setActiveFilters((current) => ({
      ...current,
      [filter]: !current[filter],
    }));
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "div",
      { className: "flex flex-wrap gap-2 mb-3" },
      filterButtons.map((filter) =>
        React.createElement(
          "button",
          {
            key: filter.key,
            type: "button",
            onClick: () => toggleFilter(filter.key),
            className: isMobile
              ? "px-2 py-1 rounded border text-xs font-medium cursor-pointer"
              : "px-3 py-1.5 rounded border text-sm font-medium cursor-pointer",
            style: {
              backgroundColor: activeFilters[filter.key]
                ? hostelRoleColor
                : "#ffffff",
              color: activeFilters[filter.key]
                ? "#ffffff"
                : hostelRoleColor,
              borderColor: hostelRoleColor,
            },
            "aria-pressed": activeFilters[filter.key],
          },
          filter.label,
        ),
      ),
    ),
    React.createElement(
      "div",
      { className: "bg-white rounded-lg shadow-md overflow-x-auto" },
      React.createElement(
        "table",
        { className: "min-w-full divide-y divide-gray-200" },
        React.createElement(
          "thead",
          { className: "bg-gray-50" },
          React.createElement(
            "tr",
            null,
            ["Kategória", "Klub", "Tím", "Realizačný tím", "Stav", "Detail"].map(
              (header) =>
                React.createElement(
                  "th",
                  {
                    key: header,
                    className: `${cellClass} text-left font-semibold text-gray-600`,
                  },
                  header,
                ),
            ),
          ),
        ),
        React.createElement(
          "tbody",
          { className: "divide-y divide-gray-200" },
          visibleTeams.length === 0
            ? React.createElement(
                "tr",
                null,
                React.createElement(
                  "td",
                  {
                    colSpan: 6,
                    className: `${cellClass} text-center text-gray-600`,
                  },
                  "Žiadne tímy nezodpovedajú vybranému filtru.",
                ),
              )
            : visibleTeams.map((team) =>
                React.createElement(TeamRow, {
                  key: team.key,
                  team,
                  onOpen: () => onOpenTeam(team),
                  onToggleStatus,
                  saving: savingTeamKey === team.key,
                }),
              ),
        ),
      ),
    ),
  );
};

const TeamsInHostelApp = ({ userProfileData }) => {
  const db = window.db;
  const isHostel =
    userProfileData?.role === "hostel" && userProfileData?.approved === true;
  const accommodationId = userProfileData?.accommodationId || "";
  const accommodationName = userProfileData?.accommodationName || "";
  const hostelUserId = userProfileData?.id || "";
  const [usersData, setUsersData] = useState([]);
  const [privateUsersData, setPrivateUsersData] = useState([]);
  const [placesData, setPlacesData] = useState([]);
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [privateLoaded, setPrivateLoaded] = useState(false);
  const [placesLoaded, setPlacesLoaded] = useState(false);
  const [dataError, setDataError] = useState("");
  const [selectedTeamKey, setSelectedTeamKey] = useState(null);
  const [savingTeamKey, setSavingTeamKey] = useState(null);

  useEffect(() => {
    setUsersLoaded(false);
    setPrivateLoaded(false);
    setPlacesLoaded(false);
    setUsersData([]);
    setPrivateUsersData([]);
    setPlacesData([]);
    setSelectedTeamKey(null);
    setSavingTeamKey(null);
    setDataError("");
    if (!isHostel) return;
    if (!db) {
      setDataError("Databáza nie je pripojená.");
      setUsersLoaded(true);
      setPrivateLoaded(true);
      setPlacesLoaded(true);
      return;
    }
    const unsubscribeUsers = onSnapshot(
      collection(db, "users"),
      (snapshot) => {
        setUsersData(
          snapshot.docs.map((userDoc) => ({
            id: userDoc.id,
            ...userDoc.data(),
          })),
        );
        setUsersLoaded(true);
      },
      () => {
        setDataError("Nepodarilo sa načítať tímy.");
        setUsersLoaded(true);
      },
    );
    const unsubscribePrivate = onSnapshot(
      collection(db, "usersprivate"),
      (snapshot) => {
        setPrivateUsersData(
          snapshot.docs.map((privateDoc) => ({
            id: privateDoc.id,
            ...privateDoc.data(),
          })),
        );
        setPrivateLoaded(true);
      },
      () => {
        setDataError("Nepodarilo sa načítať osobné údaje členov.");
        setPrivateLoaded(true);
      },
    );
    const unsubscribePlaces = onSnapshot(
      collection(db, "places"),
      (snapshot) => {
        const places = [];
        snapshot.forEach((placeDoc) => {
          places.push({ id: placeDoc.id, ...placeDoc.data() });
        });
        setPlacesData(places);
        setPlacesLoaded(true);
      },
      () => {
        setDataError("Nepodarilo sa načítať ubytovne.");
        setPlacesLoaded(true);
      },
    );
    return () => {
      unsubscribeUsers();
      unsubscribePrivate();
      unsubscribePlaces();
    };
  }, [db, isHostel, hostelUserId, accommodationId, accommodationName]);

  const currentPlace = useMemo(() => {
    if (!accommodationId && !accommodationName) return null;
    return (
      placesData.find((place) => place.id === accommodationId) ||
      placesData.find((place) => place.name === accommodationName) || {
        id: accommodationId,
        name: accommodationName,
      }
    );
  }, [placesData, accommodationId, accommodationName]);

  const teams = useMemo(
    () =>
      buildTeams(usersData, privateUsersData, currentPlace, hostelUserId),
    [usersData, privateUsersData, currentPlace, hostelUserId],
  );
  const selectedTeam = teams.find((team) => team.key === selectedTeamKey) || null;

  const handleTeamStatusChange = async (
    team,
    field,
    checked,
    member = null,
  ) => {
    const isMemberUpdate = member !== null;
    if (
      !isHostel ||
      !db ||
      !currentPlace ||
      !hostelUserId ||
      (!isMemberUpdate &&
        !teamStatusFields.some(([statusField]) => statusField === field)) ||
      (!isMemberUpdate &&
        field === "hostelRegistered" &&
        !areAllMembersChecked(team.members)) ||
      (!isMemberUpdate && team[field] === checked) ||
      (isMemberUpdate &&
        (!member.memberKey ||
          !team.members.some(
            (teamMember) => teamMember.memberKey === member.memberKey,
          ) ||
          member.checked === checked))
    ) {
      return;
    }
    setSavingTeamKey(team.key);
    setDataError("");
    try {
      const [clubSnapshot, privateSnapshot] = await Promise.all([
        getDoc(doc(db, "users", team.userId)),
        getDoc(doc(db, "usersprivate", hostelUserId)),
      ]);
      if (!clubSnapshot.exists()) {
        throw new Error("Club team not found");
      }
      const clubData = clubSnapshot.data() || {};
      const teamArray = clubData.teams?.[team.category];
      const teamToUpdate = Array.isArray(teamArray)
        ? teamArray[team.teamIndex]
        : null;
      if (
        !teamToUpdate ||
        String(teamToUpdate.teamName || "").trim() !== team.teamName ||
        !isTeamInAccommodation(teamToUpdate, currentPlace)
      ) {
        throw new Error("Team is no longer in this accommodation");
      }
      const privateData = privateSnapshot.exists()
        ? privateSnapshot.data() || {}
        : {};
      const statusMap = privateData.hostelTeamStatus || {};
      const currentStatus = statusMap[team.key] || {};
      let updatedStatus;
      let allMembersChecked = false;
      if (isMemberUpdate) {
        allMembersChecked =
          team.members.length > 0 &&
          team.members.every((teamMember) =>
            teamMember.memberKey === member.memberKey
              ? checked === true
              : teamMember.checked === true,
          );
        updatedStatus = {
          ...currentStatus,
          memberChecked: {
            ...(currentStatus.memberChecked || {}),
            [member.memberKey]: checked === true,
          },
          hostelRegistered: allMembersChecked,
        };
      } else {
        updatedStatus = {
          ...currentStatus,
          [field]: checked === true,
        };
      }
      await setDoc(
        doc(db, "usersprivate", hostelUserId),
        {
          hostelTeamStatus: {
            [team.key]: updatedStatus,
          },
        },
        { merge: true },
      );
      setPrivateUsersData((current) => {
        const existing = current.find((item) => item.id === hostelUserId);
        const currentStatusMap = existing?.hostelTeamStatus || statusMap;
        const existingStatus = currentStatusMap[team.key] || currentStatus;
        const nextStatus = isMemberUpdate
          ? {
              ...existingStatus,
              memberChecked: {
                ...(existingStatus.memberChecked || {}),
                [member.memberKey]: checked === true,
              },
              hostelRegistered: allMembersChecked,
            }
          : {
              ...existingStatus,
              [field]: checked === true,
            };
        const updatedStatusMap = {
          ...currentStatusMap,
          [team.key]: nextStatus,
        };
        const updatedPrivateUser = {
          ...(existing || { id: hostelUserId }),
          hostelTeamStatus: updatedStatusMap,
        };
        if (existing) {
          return current.map((item) =>
            item.id === hostelUserId ? updatedPrivateUser : item,
          );
        }
        return [...current, updatedPrivateUser];
      });

      const notificationField = isMemberUpdate ? "hostelRegistered" : field;
      const oldValue = isMemberUpdate
        ? team.hostelRegistered === true
        : team[field] === true;
      const newValue = isMemberUpdate
        ? updatedStatus.hostelRegistered === true
        : checked === true;
      if (oldValue !== newValue) {
        const statusLabel =
          teamStatusFields.find(
            ([statusField]) => statusField === notificationField,
          )?.[1] || notificationField;
        const currentUserEmail =
          privateData.email || userProfileData.email || null;
        const currentUserName =
          `${userProfileData.firstName || ""} ${userProfileData.lastName || ""}`.trim() ||
          currentPlace.name ||
          accommodationName ||
          hostelUserId;
        const message = `Tím ${team.teamName} (${team.category}) v ubytovni ${
          currentPlace.name || accommodationName
        }: ${statusLabel} – ${newValue ? "zaškrtnuté" : "odškrtnuté"}.`;
        try {
          await addDoc(collection(db, "notifications"), {
            userEmail: currentUserEmail || "",
            performedBy: currentUserEmail || hostelUserId,
            userId: hostelUserId,
            userName: currentUserName,
            recipientId: "all_admins",
            read: false,
            changes: [message],
            message,
            timestamp: serverTimestamp(),
            actionType: "hostel_team_status_changed",
            relatedTeamId: team.key,
            relatedUserId: team.userId,
            relatedCategory: team.category,
            relatedAccommodation: currentPlace.name || accommodationName,
            teamName: team.teamName,
            accommodationName: currentPlace.name || accommodationName,
            field: notificationField,
            oldValue,
            newValue,
          });
        } catch (notificationError) {
          setDataError(
            "Stav tímu sa uložil, ale upozornenie sa nepodarilo vytvoriť.",
          );
        }
      }
    } catch (error) {
      setDataError("Nepodarilo sa uložiť zmenu stavu tímu.");
    } finally {
      setSavingTeamKey(null);
    }
  };

  const isLoading =
    isHostel && (!usersLoaded || !privateLoaded || !placesLoaded);

  if (!isHostel) {
    return React.createElement(
      "div",
      { className: "p-2 md:p-4" },
      React.createElement(
        "div",
        { className: "bg-white rounded-lg shadow-md p-3 text-gray-700 text-xs" },
        "Prístup k tejto stránke majú iba používatelia typu ubytovňa.",
      ),
    );
  }

  if (isLoading) return React.createElement(LoadingScreen);

  const placeName =
    currentPlace?.name || accommodationName || "Nepriradená ubytovňa";

  return React.createElement(
    "div",
    { className: isMobile ? "p-2" : "p-2 md:p-4" },
    React.createElement(
      "div",
      { className: "mb-3" },
      React.createElement(
        "h1",
        { className: "text-xl font-bold text-gray-800" },
        "Tímy v ubytovni",
      ),
      React.createElement(
        "p",
        { className: "text-gray-600 mt-1 text-xs" },
        `Ubytovňa: ${placeName}`,
      ),
    ),
    dataError &&
      React.createElement(
        "div",
        {
          className:
            "bg-red-100 border border-red-400 text-red-700 px-2 py-2 rounded mb-2 text-xs",
          role: "alert",
        },
        dataError,
      ),
    !currentPlace
      ? React.createElement(
          "div",
          { className: "bg-white rounded-lg shadow-md p-3 text-gray-600 text-xs" },
          "Ubytovňa nie je priradená k vášmu účtu.",
        )
      : teams.length === 0
        ? React.createElement(
            "div",
            { className: "bg-white rounded-lg shadow-md p-3 text-gray-600 text-xs" },
            "V tejto ubytovni zatiaľ nie sú priradené žiadne tímy.",
          )
        : React.createElement(TeamList, {
            teams,
            onOpenTeam: (team) => setSelectedTeamKey(team.key),
            onToggleStatus: handleTeamStatusChange,
            savingTeamKey,
          }),
    selectedTeam &&
      React.createElement(TeamDetailModal, {
        team: selectedTeam,
        onClose: () => setSelectedTeamKey(null),
        onToggleMember: (team, member, checked) =>
          handleTeamStatusChange(team, "memberChecked", checked, member),
        onToggleStatus: handleTeamStatusChange,
        saving: savingTeamKey === selectedTeam.key,
      }),
  );
};

let teamsInHostelRoot = null;
const renderTeamsInHostel = (userProfileData) => {
  const rootElement = document.getElementById("root");
  if (
    !rootElement ||
    typeof ReactDOM === "undefined" ||
    typeof React === "undefined"
  ) {
    return;
  }
  if (!teamsInHostelRoot) {
    teamsInHostelRoot = ReactDOM.createRoot(rootElement);
  }
  teamsInHostelRoot.render(
    userProfileData
      ? React.createElement(TeamsInHostelApp, { userProfileData })
      : React.createElement(LoadingScreen),
  );
};
const handleDataUpdateAndRender = (event) => {
  renderTeamsInHostel(event.detail);
};
window.addEventListener("globalDataUpdated", handleDataUpdateAndRender);
if (window.globalUserProfileData) {
  handleDataUpdateAndRender({ detail: window.globalUserProfileData });
} else {
  renderTeamsInHostel(null);
}
