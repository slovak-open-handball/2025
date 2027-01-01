import {
  collection,
  query,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
  getDoc,
  increment,
  setDoc,
  serverTimestamp,
  deleteField,
  getDocs,
  addDoc,
  where,
} from "./firestore.js";
const VALID_USER_ROLES = ["admin", "club", "hall", "hostel", "volunteer"];
const getRolesFromHash = () => {
  const hash = window.location.hash;
  if (!hash.startsWith("#role=")) return [];
  return hash
    .substring("#role=".length)
    .split(",")
    .filter((role) => VALID_USER_ROLES.includes(role));
};
const setRoleHash = (roles) => {
  const baseUrl = window.location.pathname + window.location.search;
  window.history.replaceState(
    null,
    "",
    roles.length > 0 ? `${baseUrl}#role=${roles.join(",")}` : baseUrl,
  );
};
function NotificationModal({ message, onClose, type = "info" }) {
  const [show, setShow] = React.useState(false);
  const timerRef = React.useRef(null);
  React.useEffect(() => {
    if (message) {
      setShow(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setShow(false);
        setTimeout(onClose, 500);
      }, 10000);
    } else {
      setShow(false);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [message, onClose]);
  if (!show && !message) return null;
  const baseClasses =
    "fixed top-4 left-1/2 -translate-x-1/2 px-6 py-3 rounded-lg shadow-xl z-[99999] transition-opacity duration-300";
  const typeClasses = {
    info: "bg-blue-500 text-white",
    success: "bg-green-500 text-white",
    warning: "bg-yellow-500 text-black",
    error: "bg-red-500 text-white",
  };
  const notificationClass = `${baseClasses} ${typeClasses[type]} ${show ? "opacity-100" : "opacity-0"}`;
  return React.createElement(
    "div",
    {
      className: notificationClass,
    },
    React.createElement("span", null, message),
  );
}
window.showGlobalNotification = (message, type = "success") => {
  let notificationElement = document.getElementById("global-notification-root");
  if (!notificationElement) {
    notificationElement = document.createElement("div");
    notificationElement.id = "global-notification-root";
    document.body.appendChild(notificationElement);
  }
  const root = ReactDOM.createRoot(notificationElement);
  root.render(
    React.createElement(NotificationModal, {
      message,
      type,
      onClose: () => root.render(null),
    }),
  );
};
const { useState, useEffect, useRef } = React;
const toDateSafe = (value) => {
  if (!value) return null;
  if (typeof value.toDate === "function") {
    try {
      return value.toDate();
    } catch (e) {
      return null;
    }
  }
  if (value instanceof Date) return value;
  if (typeof value.seconds === "number") return new Date(value.seconds * 1000);
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
};
const getLastLogoutDate = (user) => {
  const logoutDates = [
    toDateSafe(user?.lastLogoutAt),
    toDateSafe(user?.remoteLogoutAt),
  ].filter(Boolean);
  if (logoutDates.length === 0) return null;
  return new Date(Math.max(...logoutDates.map((date) => date.getTime())));
};
const getLoginStatus = (user) => {
  if (toDateSafe(user?.remoteLogoutAt)) return false;
  if (Array.isArray(user?.activeSessionIds)) {
    return user.activeSessionIds.length > 0;
  }
  const login = toDateSafe(user?.lastLoginAt);
  const logout = getLastLogoutDate(user);
  if (!login) return false;
  if (!logout) return true;
  return login.getTime() > logout.getTime();
};
const copyToClipboard = (text) => {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard
      .writeText(text)
      .then(() => {})
      .catch(() => fallbackCopyTextToClipboard(text));
  } else {
    fallbackCopyTextToClipboard(text);
  }
};
const fallbackCopyTextToClipboard = (text) => {
  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.position = "fixed";
  textArea.style.left = "-999999px";
  textArea.style.top = "-999999px";
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();
  try {
    document.execCommand("copy");
  } catch (err) {}
  document.body.removeChild(textArea);
};
function ConfirmationModal({
  message,
  onConfirm,
  onCancel,
  userEmail,
  confirmText = "Potvrdiť",
}) {
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-center z-50 p-4",
    },
    React.createElement(
      "div",
      {
        className: "bg-white p-6 rounded-lg shadow-xl w-full max-w-sm",
      },
      React.createElement(
        "h2",
        {
          className: "text-lg font-bold mb-3",
        },
        "Potvrdenie",
      ),
      React.createElement(
        "p",
        {
          className: "mb-3 text-sm",
        },
        message,
      ),
      userEmail &&
        React.createElement(
          "div",
          {
            className: "mb-3 p-2 bg-blue-50 rounded border border-blue-200",
          },
          React.createElement(
            "p",
            {
              className: "text-xs text-blue-800 font-semibold",
            },
            "E-mail bude skopírovaný:",
          ),
          React.createElement(
            "p",
            {
              className: "text-xs text-blue-600 break-all",
            },
            userEmail,
          ),
        ),
      React.createElement(
        "div",
        {
          className: "flex justify-end gap-2",
        },
        React.createElement(
          "button",
          {
            onClick: onCancel,
            className:
              "bg-gray-300 text-gray-800 px-4 py-2 rounded-md hover:bg-gray-400 transition-colors text-sm",
          },
          "Zrušiť",
        ),
        React.createElement(
          "button",
          {
            onClick: onConfirm,
            className:
              "bg-red-500 text-white px-4 py-2 rounded-md hover:bg-red-600 transition-colors text-sm",
          },
          confirmText,
        ),
      ),
    ),
  );
}
function ChangeRoleModal({ user, onClose, onRoleChange }) {
  const [selectedRole, setSelectedRole] = useState(user.role);
  const handleSave = () => {
    onRoleChange(user, selectedRole);
    onClose();
  };
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-center z-50 p-4",
    },
    React.createElement(
      "div",
      {
        className: "bg-white p-6 rounded-lg shadow-xl w-full max-w-sm",
      },
      React.createElement(
        "h2",
        {
          className: "text-lg font-bold mb-4",
        },
        `Zmeniť rolu pre ${user.firstName} ${user.lastName}`,
      ),
      React.createElement(
        "div",
        {
          className: "mb-4 space-y-2",
        },
        ["admin", "club", "hall", "hostel", "volunteer"].map((role) =>
          React.createElement(
            "div",
            {
              key: role,
              className: "flex items-center p-2 hover:bg-gray-50 rounded",
            },
            React.createElement("input", {
              type: "radio",
              id: role,
              name: "role",
              value: role,
              checked: selectedRole === role,
              onChange: (e) => setSelectedRole(e.target.value),
              className: "form-radio h-5 w-5 text-indigo-600",
            }),
            React.createElement(
              "label",
              {
                htmlFor: role,
                className: "ml-3 text-gray-700 text-base",
              },
              role === "admin"
                ? "Administrátor"
                : role === "hall"
                  ? "Športová hala"
                  : role === "hostel"
                    ? "Ubytovňa"
                    : role === "volunteer"
                      ? "Dobrovoľník"
                      : "Klub",
            ),
          ),
        ),
      ),
      React.createElement(
        "div",
        {
          className: "flex justify-end gap-2",
        },
        React.createElement(
          "button",
          {
            onClick: onClose,
            className: "bg-gray-300 text-gray-800 px-4 py-2 rounded-md text-sm",
          },
          "Zrušiť",
        ),
        React.createElement(
          "button",
          {
            onClick: handleSave,
            className:
              "bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 text-sm",
          },
          "Uložiť",
        ),
      ),
    ),
  );
}
const getAccommodationDisplay = (user) =>
  user.accommodationId
    ? user.accommodationName || "Neznáma ubytovňa"
    : "Žiadna priradená ubytovňa";
const HOSTEL_ROLE_COLOR = "#007800";
function AssignPlaceModal({ user, onClose, onAssign, accommodation = false }) {
  const [defaultAccommodationId] = useState(
    user.registrationAccommodationId ?? user.accommodationId ?? "",
  );
  const [halls, setHalls] = useState([]);
  const [selectedHallId, setSelectedHallId] = useState(
    accommodation ? user.accommodationId || "" : user.hallId || "",
  );
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const fetchHalls = async () => {
      try {
        setLoading(true);
        const querySnapshot = await getDocs(
          query(collection(window.db, "places")),
        );
        const hallsList = [];
        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.type === (accommodation ? "ubytovanie" : "sportova_hala")) {
            hallsList.push({
              id: docSnap.id,
              name: data.name || "Neznámy názov",
              ...data,
            });
          }
        });
        hallsList.sort((a, b) => a.name.localeCompare(b.name, "sk"));
        setHalls(hallsList);
      } catch (error) {
        window.showGlobalNotification(
          "Nepodarilo sa načítať zoznam hál",
          "error",
        );
      } finally {
        setLoading(false);
      }
    };
    fetchHalls();
  }, []);
  const handleSave = () => {
    onAssign(user, selectedHallId);
    onClose();
  };
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-center z-50 p-4",
    },
    React.createElement(
      "div",
      {
        className:
          "bg-white p-6 rounded-lg shadow-xl w-full max-w-sm max-h-[85vh] overflow-y-auto",
      },
      React.createElement(
        "h2",
        {
          className: "text-lg font-bold mb-4",
        },
        `Priradiť ${accommodation ? "ubytovňu" : "halu"} pre ${user.firstName} ${user.lastName}`,
      ),
      loading
        ? React.createElement(
            "div",
            {
              className: "flex justify-center py-8",
            },
            React.createElement("div", {
              className:
                "animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500",
            }),
          )
        : React.createElement(
            "div",
            {
              className: "mb-4 space-y-1",
            },
            halls.length === 0
              ? React.createElement(
                  "p",
                  {
                    className: "text-gray-500 text-center py-4 text-sm",
                  },
                  accommodation
                    ? "Žiadne ubytovne nie sú k dispozícii"
                    : "Žiadne športové haly nie sú k dispozícii",
                )
              : React.createElement(
                  "div",
                  {
                    className: "space-y-1",
                  },
                  React.createElement(
                    "div",
                    {
                      key: "none",
                      className:
                        "flex items-center p-2 hover:bg-gray-50 rounded",
                    },
                    React.createElement("input", {
                      type: "radio",
                      id: "no-hall",
                      name: accommodation ? "accommodation" : "hall",
                      value: "",
                      checked: selectedHallId === "",
                      onChange: () => setSelectedHallId(""),
                      className: "form-radio h-5 w-5 text-brown-600 mr-3",
                    }),
                    React.createElement(
                      "label",
                      {
                        htmlFor: "no-hall",
                        className: "text-gray-700",
                      },
                      accommodation ? "Žiadna ubytovňa" : "Žiadna hala",
                    ),
                  ),
                  halls.map((hall) =>
                    React.createElement(
                      "div",
                      {
                        key: hall.id,
                        className:
                          "flex items-center p-2 hover:bg-gray-50 rounded",
                      },
                      React.createElement("input", {
                        type: "radio",
                        id: hall.id,
                        name: accommodation ? "accommodation" : "hall",
                        value: hall.id,
                        checked: selectedHallId === hall.id,
                        onChange: () => setSelectedHallId(hall.id),
                        className: "form-radio h-5 w-5 text-brown-600 mr-3",
                      }),
                      React.createElement(
                        "label",
                        {
                          htmlFor: hall.id,
                          className: `text-gray-700 ${accommodation && (selectedHallId === hall.id || defaultAccommodationId === hall.id) ? "font-bold" : ""}`,
                          style: {
                            color:
                              accommodation && defaultAccommodationId === hall.id
                                ? HOSTEL_ROLE_COLOR
                                : undefined,
                          },
                        },
                        hall.name,
                      ),
                    ),
                  ),
                ),
          ),
      React.createElement(
        "div",
        {
          className: "flex justify-end gap-2 mt-4",
        },
        React.createElement(
          "button",
          {
            onClick: onClose,
            className: "bg-gray-300 text-gray-800 px-4 py-2 rounded-md text-sm",
          },
          "Zrušiť",
        ),
        React.createElement(
          "button",
          {
            onClick: handleSave,
            disabled: loading,
            className:
              "bg-brown-600 text-white px-4 py-2 rounded-md hover:bg-brown-700 disabled:bg-brown-300 text-sm",
          },
          "Uložiť",
        ),
      ),
    ),
  );
}
function FilterRolesModal({ onClose, onApplyFilter, initialRoles }) {
  const [selectedRoles, setSelectedRoles] = useState(initialRoles);
  const handleRoleChange = (role) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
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
  const roles = [
    {
      id: "admin",
      label: "Administrátor",
    },
    {
      id: "hall",
      label: "Športová hala",
    },
    {
      id: "club",
      label: "Klub",
    },
    {
      id: "hostel",
      label: "Ubytovňa",
    },
    {
      id: "volunteer",
      label: "Dobrovoľník",
    },
  ];
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-center z-50 p-4",
    },
    React.createElement(
      "div",
      {
        className: "bg-white p-6 rounded-lg shadow-xl w-full max-w-sm",
      },
      React.createElement(
        "h2",
        {
          className: "text-lg font-bold mb-4",
        },
        "Filtrovať podľa roly",
      ),
      React.createElement(
        "div",
        {
          className: "mb-4 space-y-1",
        },
        roles.map((r) =>
          React.createElement(
            "div",
            {
              key: r.id,
              className: "flex items-center p-2 hover:bg-gray-50 rounded",
            },
            React.createElement("input", {
              type: "checkbox",
              id: `filter-${r.id}`,
              checked: selectedRoles.includes(r.id),
              onChange: () => handleRoleChange(r.id),
              className: "form-checkbox h-5 w-5 text-indigo-600",
            }),
            React.createElement(
              "label",
              {
                htmlFor: `filter-${r.id}`,
                className: "ml-3 text-gray-700",
              },
              r.label,
            ),
          ),
        ),
      ),
      React.createElement(
        "div",
        {
          className: "flex flex-col gap-2",
        },
        React.createElement(
          "button",
          {
            onClick: handleApply,
            className:
              "bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 text-sm w-full",
          },
          "Potvrdiť",
        ),
        React.createElement(
          "button",
          {
            onClick: handleClear,
            className:
              "bg-red-500 text-white px-4 py-2 rounded-md text-sm w-full",
          },
          "Vymazať filter",
        ),
        React.createElement(
          "button",
          {
            onClick: onClose,
            className:
              "bg-gray-300 text-gray-800 px-4 py-2 rounded-md text-sm w-full",
          },
          "Zrušiť",
        ),
      ),
    ),
  );
}
function EditDateModal({ user, dateType, currentDate, onClose, onSave }) {
  const formatDateForInput = (dateValue) => {
    if (!dateValue) return "";
    let date;
    if (dateValue && typeof dateValue.toDate === "function")
      date = dateValue.toDate();
    else if (dateValue && typeof dateValue.seconds === "number")
      date = new Date(dateValue.seconds * 1000);
    else if (dateValue instanceof Date) date = dateValue;
    else date = new Date(dateValue);
    if (!(date instanceof Date) || isNaN(date.getTime())) return "";
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    const h = String(date.getHours()).padStart(2, "0");
    const mi = String(date.getMinutes()).padStart(2, "0");
    return `${y}-${m}-${d}T${h}:${mi}`;
  };
  const [selectedDate, setSelectedDate] = useState(
    formatDateForInput(currentDate),
  );
  const handleSave = () => {
    if (!selectedDate) return;
    onSave(user, dateType, new Date(selectedDate));
    onClose();
  };
  const title =
    dateType === "dataEditDeadline"
      ? "Úprava dátumu pre úpravu údajov"
      : "Úprava dátumu pre úpravu súpisiek";
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-center z-50 p-4",
    },
    React.createElement(
      "div",
      {
        className: "bg-white p-6 rounded-lg shadow-xl w-full max-w-sm",
      },
      React.createElement(
        "h2",
        {
          className: "text-base font-bold mb-3",
        },
        title,
      ),
      React.createElement(
        "p",
        {
          className: "mb-3 text-sm text-gray-600",
        },
        `Používateľ: ${user.firstName} ${user.lastName}`,
      ),
      React.createElement(
        "div",
        {
          className: "mb-4",
        },
        React.createElement(
          "label",
          {
            htmlFor: "date-input",
            className: "block text-gray-700 text-xs font-bold mb-2",
          },
          "Vyberte dátum a čas:",
        ),
        React.createElement("input", {
          type: "datetime-local",
          id: "date-input",
          value: selectedDate,
          onChange: (e) => setSelectedDate(e.target.value),
          className:
            "shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 text-sm focus:outline-none focus:shadow-outline",
        }),
      ),
      React.createElement(
        "div",
        {
          className: "flex justify-end gap-2",
        },
        React.createElement(
          "button",
          {
            onClick: onClose,
            className: "bg-gray-300 text-gray-800 px-4 py-2 rounded-md text-sm",
          },
          "Zrušiť",
        ),
        React.createElement(
          "button",
          {
            onClick: handleSave,
            className:
              "bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 text-sm",
          },
          "Uložiť",
        ),
      ),
    ),
  );
}
function UsersManagementApp() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState({
    message: "",
    type: "info",
  });
  const [userToEdit, setUserToEdit] = useState(null);
  const [userToDelete, setUserToDelete] = useState(null);
  const [userToAssignHall, setUserToAssignHall] = useState(null);
  const [userToAssignAccommodation, setUserToAssignAccommodation] =
    useState(null);
  const [userToRemoteLogout, setUserToRemoteLogout] = useState(null);
  const [oldestAdminId, setOldestAdminId] = useState(null);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [selectedRoles, setSelectedRoles] = useState(getRolesFromHash);
  const [hallNames, setHallNames] = useState({});
  const [globalResultEntryMode, setGlobalResultEntryMode] =
    useState("manual");
  const [showDateEditModal, setShowDateEditModal] = useState(false);
  const [dateToEditUser, setDateToEditUser] = useState(null);
  const [dateToEditType, setDateToEditType] = useState("");
  const [dateToEditCurrentValue, setDateToEditCurrentValue] = useState(null);
  const googleScriptUrl_for_email =
    "https://script.google.com/macros/s/AKfycbx7_Bz9yEKegZpq5oFb_HohifBGr12DbW5XaEQP2IsyFafuQk1JSovr4325KjSGwg/exec";
  const db = window.db;
  const auth = window.auth;
  const globalUserProfileData = window.globalUserProfileData;
  const [defaultDeadlines, setDefaultDeadlines] = useState({
    dataEditDeadline: null,
    rosterEditDeadline: null,
  });
  const fetchHallNames = async (hallIds) => {
    const uniqueHallIds = [...new Set(hallIds.filter((id) => id))];
    const newHallNames = {
      ...hallNames,
    };
    for (const hallId of uniqueHallIds) {
      if (!newHallNames[hallId]) {
        try {
          const hallDoc = await getDoc(doc(db, "places", hallId));
          newHallNames[hallId] = hallDoc.exists()
            ? hallDoc.data().name || "Neznámy názov"
            : "Neznáma hala";
        } catch (error) {
          newHallNames[hallId] = "Chyba načítania";
        }
      }
    }
    setHallNames(newHallNames);
  };
  const getTranslatedRole = (role) => {
    switch (role) {
      case "admin":
        return "Administrátor";
      case "club":
        return "Klub";
      case "hall":
        return "Športová hala";
      case "hostel":
        return "Ubytovňa";
      case "volunteer":
        return "Dobrovoľník";
      default:
        return role;
    }
  };
  const logChanges = async (changes) => {
    try {
      if (!auth.currentUser || !globalUserProfileData || !db) return;
      const privateSnap = await getDoc(
        doc(db, "usersprivate", globalUserProfileData.id),
      );
      const privateEmail = privateSnap.exists()
        ? privateSnap.data().email || null
        : null;
      await addDoc(collection(db, `notifications`), {
        changes,
        timestamp: serverTimestamp(),
        userId: globalUserProfileData.id,
        userEmail: privateEmail || globalUserProfileData.email,
        userName: `${globalUserProfileData.firstName} ${globalUserProfileData.lastName}`,
      });
    } catch (error) {}
  };
  useEffect(() => {
    const settingsDocRef = doc(db, "settings", "registration");
    const unsubscribe = onSnapshot(settingsDocRef, (docSnapshot) => {
      if (docSnapshot.exists()) {
        const data = docSnapshot.data();
        setDefaultDeadlines({
          dataEditDeadline: data.dataEditDeadline?.toDate() || new Date(),
          rosterEditDeadline: data.rosterEditDeadline?.toDate() || new Date(),
        });
      }
    });
    return () => unsubscribe();
  }, [db]);
  useEffect(() => {
    if (!db) return;
    const unsubscribe = onSnapshot(
      doc(db, "settings", "table"),
      (snapshot) => {
        if (snapshot.exists()) {
          setGlobalResultEntryMode(
            snapshot.data().resultEntryMode || "manual",
          );
        }
      },
      (error) => {},
    );
    return () => unsubscribe();
  }, [db]);
  useEffect(() => {
    let unsubscribeUsers = null;
    let cancelled = false;
    const fetchData = async () => {
      setLoading(true);
      if (!globalUserProfileData) {
        if (!cancelled) setLoading(false);
        return;
      }
      const isUserAdmin =
        globalUserProfileData?.role === "admin" &&
        globalUserProfileData?.approved === true;
      window.isCurrentUserAdmin = isUserAdmin;
      window.currentUserId = auth.currentUser?.uid;
      if (!isUserAdmin) {
        if (!cancelled) setLoading(false);
        return;
      }
      const usersCol = collection(db, "users");
      const q = query(usersCol);
      unsubscribeUsers = onSnapshot(
        q,
        async (snapshot) => {
          if (cancelled) return;
          const usersList = await Promise.all(
            snapshot.docs.map(async (docSnapshot) => {
              let userData = {
                id: docSnapshot.id,
                ...docSnapshot.data(),
              };
              if (userData.hasOwnProperty("email")) delete userData.email;
              if (
                userData.role === "admin" ||
                userData.role === "hall"
              ) {
                const updateData = {};
                if (userData.hasOwnProperty("dataEditDeadline"))
                  updateData.dataEditDeadline = deleteField();
                if (userData.hasOwnProperty("rosterEditDeadline"))
                  updateData.rosterEditDeadline = deleteField();
                delete userData.dataEditDeadline;
                delete userData.rosterEditDeadline;
                if (Object.keys(updateData).length > 0)
                  await updateDoc(doc(db, "users", userData.id), updateData);
              } else if (userData.role === "hostel") {
                const updateData = {};
                let needsUpdate = false;
                if (userData.hasOwnProperty("rosterEditDeadline")) {
                  updateData.rosterEditDeadline = deleteField();
                  delete userData.rosterEditDeadline;
                  needsUpdate = true;
                }
                if (
                  !userData.dataEditDeadline &&
                  defaultDeadlines.dataEditDeadline
                ) {
                  updateData.dataEditDeadline =
                    defaultDeadlines.dataEditDeadline;
                  userData.dataEditDeadline =
                    defaultDeadlines.dataEditDeadline;
                  needsUpdate = true;
                }
                if (needsUpdate) {
                  await updateDoc(doc(db, "users", userData.id), updateData);
                }
              } else if (
                userData.role === "club" ||
                userData.role === "volunteer"
              ) {
                const updateData = {};
                let needsUpdate = false;
                const defaultDataDeadline = defaultDeadlines.dataEditDeadline;
                const defaultRosterDeadline =
                  defaultDeadlines.rosterEditDeadline;
                if (
                  defaultDataDeadline &&
                  (!userData.dataEditDeadline ||
                    (userData.dataEditDeadline?.toDate &&
                      userData.dataEditDeadline.toDate() < defaultDataDeadline))
                ) {
                  updateData.dataEditDeadline = defaultDataDeadline;
                  needsUpdate = true;
                }
                if (userData.role === "club" && defaultRosterDeadline) {
                  if (
                    !userData.rosterEditDeadline ||
                    (userData.rosterEditDeadline?.toDate &&
                      userData.rosterEditDeadline.toDate() <
                        defaultRosterDeadline)
                  ) {
                    updateData.rosterEditDeadline = defaultRosterDeadline;
                    needsUpdate = true;
                  }
                } else if (
                  userData.role !== "club" &&
                  userData.hasOwnProperty("rosterEditDeadline")
                ) {
                  updateData.rosterEditDeadline = deleteField();
                  needsUpdate = true;
                }
                if (needsUpdate)
                  await updateDoc(doc(db, "users", userData.id), updateData);
              }
              return userData;
            }),
          );
          if (cancelled) return;
          await Promise.all(
            usersList.map(async (u) => {
              try {
                const privateDoc = await getDoc(doc(db, "usersprivate", u.id));
                const privateData = privateDoc.exists()
                  ? privateDoc.data()
                  : {};
                u.email = privateData.email || "";
                u.contactPhoneNumber = privateData.contactPhoneNumber || "";
              } catch (e) {
                u.email = "";
                u.contactPhoneNumber = "";
              }
            }),
          );
          if (cancelled) return;
          const adminUsers = usersList.filter(
            (u) => u.role === "admin" && u.approved === true,
          );
          if (adminUsers.length > 0) {
            const validAdminUsers = adminUsers.filter(
              (u) =>
                u.registrationDate?.seconds && u.registrationDate.seconds > 0,
            );
            if (validAdminUsers.length > 0) {
              validAdminUsers.sort(
                (a, b) =>
                  (a.registrationDate.seconds || 0) -
                  (b.registrationDate.seconds || 0),
              );
              setOldestAdminId(validAdminUsers[0].id);
            } else {
              setOldestAdminId(adminUsers[0].id);
            }
          }
          setUsers(usersList);
          const hallIds = usersList.map((u) => u.hallId).filter((id) => id);
          if (hallIds.length > 0) fetchHallNames(hallIds);
          setLoading(false);
        },
        (error) => {
          if (!cancelled) {
            setLoading(false);
            setNotification({
              message: "Chyba pri načítaní užívateľov.",
              type: "error",
            });
          }
        },
      );
    };
    fetchData();
    return () => {
      cancelled = true;
      if (unsubscribeUsers) {
        unsubscribeUsers();
        unsubscribeUsers = null;
      }
    };
  }, [globalUserProfileData, defaultDeadlines]);
  const handleChangeRole = async (userToUpdate, newRole) => {
    try {
      const userDocRef = doc(db, `users`, userToUpdate.id);
      const oldRole = userToUpdate.role;
      const wasApproved = userToUpdate.approved;
      const isApproved = newRole !== "admin";
      if (oldRole === "admin" && newRole !== "admin" && wasApproved) {
        const adminCountRef = doc(db, `settings`, `adminCount`);
        const adminCountSnap = await getDoc(adminCountRef);
        const currentAdminCount = adminCountSnap.exists()
          ? adminCountSnap.data().count
          : 0;
        await updateDoc(adminCountRef, {
          count: Math.max(1, currentAdminCount - 1),
        });
      }
      const updateData = {
        role: newRole,
        approved: isApproved,
      };
      if (newRole === "admin" || newRole === "hall") {
        updateData.dataEditDeadline = deleteField();
        updateData.rosterEditDeadline = deleteField();
      } else if (newRole === "hostel") {
        updateData.dataEditDeadline = defaultDeadlines.dataEditDeadline;
        updateData.rosterEditDeadline = deleteField();
      } else if (newRole === "club") {
        updateData.dataEditDeadline = defaultDeadlines.dataEditDeadline;
        updateData.rosterEditDeadline = defaultDeadlines.rosterEditDeadline;
      } else if (newRole === "volunteer") {
        updateData.dataEditDeadline = defaultDeadlines.dataEditDeadline;
        updateData.rosterEditDeadline = deleteField();
      }
      await updateDoc(userDocRef, updateData);
      setNotification({
        message: `Rola používateľa bola zmenená na ${getTranslatedRole(newRole)}.`,
        type: "success",
      });
      await logChanges([
        `Zmena roly pre ${userToUpdate.firstName} ${userToUpdate.lastName} z: '${getTranslatedRole(oldRole)}' na '${getTranslatedRole(newRole)}'`,
      ]);
    } catch (error) {
      setNotification({
        message: "Nepodarilo sa zmeniť rolu používateľa.",
        type: "error",
      });
    }
  };
  const handleAssignHall = async (userToUpdate, hallId) => {
    try {
      const userDocRef = doc(db, `users`, userToUpdate.id);
      const oldHallId = userToUpdate.hallId || "žiadna";
      let hallNameForLog = "žiadna";
      if (hallId) {
        try {
          const hallDoc = await getDoc(doc(db, "places", hallId));
          if (hallDoc.exists()) {
            hallNameForLog = hallDoc.data().name || "neznáma hala";
            setHallNames((prev) => ({
              ...prev,
              [hallId]: hallNameForLog,
            }));
          }
        } catch (error) {}
      }
      const updateData = {};
      if (hallId) updateData.hallId = hallId;
      else updateData.hallId = deleteField();
      await updateDoc(userDocRef, updateData);
      const oldHallName =
        oldHallId === "žiadna" ? "žiadna" : hallNames[oldHallId] || oldHallId;
      setNotification({
        message: `Hala bola ${hallId ? "priradená" : "odstránená"} pre používateľa ${userToUpdate.firstName} ${userToUpdate.lastName}.`,
        type: "success",
      });
      await logChanges([
        `Zmena priradenej haly pre ${userToUpdate.firstName} ${userToUpdate.lastName} z: '${oldHallName}' na: '${hallNameForLog}'`,
      ]);
    } catch (error) {
      setNotification({
        message: "Nepodarilo sa priradiť halu.",
        type: "error",
      });
    }
  };
  const handleAssignAccommodation = async (userToUpdate, accommodationId) => {
    try {
      const userDocRef = doc(db, `users`, userToUpdate.id);
      const oldAccommodationId = userToUpdate.accommodationId || "žiadna";
      let accommodationNameForLog = accommodationId
        ? "Neznáma ubytovňa"
        : "žiadna";
      let accommodationTypeForLog = "";
      if (accommodationId) {
        try {
          const accommodationDoc = await getDoc(
            doc(db, "places", accommodationId),
          );
          if (accommodationDoc.exists()) {
            const accommodationData = accommodationDoc.data();
            accommodationNameForLog =
              accommodationData.name || "Neznáma ubytovňa";
            accommodationTypeForLog = accommodationData.accommodationType || "";
          }
        } catch (error) {}
      }
      const updateData = {
        registrationAccommodationId:
          userToUpdate.registrationAccommodationId ??
          userToUpdate.accommodationId ??
          "",
      };
      if (accommodationId) {
        updateData.accommodationId = accommodationId;
        updateData.accommodationName = accommodationNameForLog;
        updateData.accommodationType = accommodationTypeForLog;
      } else {
        updateData.accommodationId = deleteField();
        updateData.accommodationName = deleteField();
        updateData.accommodationType = deleteField();
      }
      await updateDoc(userDocRef, updateData);
      const oldAccommodationName =
        oldAccommodationId === "žiadna"
          ? "žiadna"
          : userToUpdate.accommodationName || oldAccommodationId;
      setNotification({
        message: `Ubytovňa bola ${accommodationId ? "priradená" : "odstránená"} pre používateľa ${userToUpdate.firstName} ${userToUpdate.lastName}.`,
        type: "success",
      });
      await logChanges([
        `Zmena priradenej ubytovne pre ${userToUpdate.firstName} ${userToUpdate.lastName} z: '${oldAccommodationName}' na: '${accommodationNameForLog}'`,
      ]);
    } catch (error) {
      setNotification({
        message: "Nepodarilo sa priradiť ubytovňu.",
        type: "error",
      });
    }
  };
  const getHallResultEntryMode = (user) =>
    user.resultEntryMode || globalResultEntryMode || "manual";
  const handleHallResultEntryModeToggle = async (userToUpdate) => {
    if (!db || !userToUpdate || userToUpdate.role !== "hall") return;
    const currentMode = getHallResultEntryMode(userToUpdate);
    const newMode = currentMode === "online" ? "manual" : "online";
    try {
      await updateDoc(doc(db, "users", userToUpdate.id), {
        resultEntryMode: newMode,
      });
      setUsers((prevUsers) =>
        prevUsers.map((user) =>
          user.id === userToUpdate.id
            ? { ...user, resultEntryMode: newMode }
            : user,
        ),
      );
      setNotification({
        message: `Režim zápisu pre ${userToUpdate.firstName} ${userToUpdate.lastName} bol nastavený na ${newMode === "online" ? "Online zápis" : "Manuálne"}.`,
        type: "success",
      });
      await logChanges([
        `Zmena režimu zápisu pre ${hallNames[userToUpdate.hallId] || userToUpdate.hallId || "žiadna hala"} z '${currentMode === "online" ? "Online zápis" : "Manuálne"}' na '${newMode === "online" ? "Online zápis" : "Manuálne"}'`,
      ]);
    } catch (error) {
      setNotification({
        message: "Nepodarilo sa zmeniť režim zápisu haly.",
        type: "error",
      });
    }
  };
  const handleRemoteLogout = async () => {
    if (!userToRemoteLogout) return;
    try {
      const userDocRef = doc(db, `users`, userToRemoteLogout.id);
      await updateDoc(userDocRef, {
        lastLogoutAt: serverTimestamp(),
        remoteLogoutAt: serverTimestamp(),
        activeSessionIds: [],
      });
      setNotification({
        message: `Používateľ ${userToRemoteLogout.firstName} ${userToRemoteLogout.lastName} bol odhlásený zo zariadenia.`,
        type: "success",
      });
      await logChanges([
        `Diaľkové odhlásenie používateľa: ${userToRemoteLogout.firstName} ${userToRemoteLogout.lastName} (rola: ${getTranslatedRole(userToRemoteLogout.role)}).`,
      ]);
    } catch (error) {
      setNotification({
        message: "Nepodarilo sa odhlásiť používateľa.",
        type: "error",
      });
    } finally {
      setUserToRemoteLogout(null);
    }
  };
  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    if (userToDelete.email) {
      copyToClipboard(userToDelete.email);
      window.showGlobalNotification(
        `E-mail ${userToDelete.email} bol skopírovaný do schránky`,
        "info",
      );
    }
    try {
      const userDocRef = doc(db, `users`, userToDelete.id);
      const userPrivateDocRef = doc(db, `usersprivate`, userToDelete.id);
      if (userToDelete.role === "admin" && userToDelete.approved === true) {
        const adminCountRef = doc(db, `settings`, `adminCount`);
        const adminCountSnap = await getDoc(adminCountRef);
        const currentAdminCount = adminCountSnap.exists()
          ? adminCountSnap.data().count
          : 0;
        await updateDoc(adminCountRef, {
          count: Math.max(1, currentAdminCount - 1),
        });
      }
      await deleteDoc(userDocRef);
      try {
        const privateDocSnapshot = await getDoc(userPrivateDocRef);
        if (privateDocSnapshot.exists()) await deleteDoc(userPrivateDocRef);
      } catch (privateError) {}
      if (window.firebaseConfig && window.firebaseConfig.projectId) {
        const projectId = window.firebaseConfig.projectId;
        window.open(
          `https://console.firebase.google.com/project/${projectId}/authentication/users`,
          "_blank",
        );
      }
      setNotification({
        message: `Používateľ ${userToDelete.firstName} bol odstránený. E-mail bol skopírovaný do schránky.`,
        type: "success",
      });
      await logChanges([
        `Odstránenie používateľa: ${userToDelete.firstName} ${userToDelete.lastName}. E-mail: ${userToDelete.email}`,
      ]);
    } catch (error) {
      setNotification({
        message: "Nepodarilo sa odstrániť používateľa.",
        type: "error",
      });
    } finally {
      setUserToDelete(null);
    }
  };
  const sendApprovalEmail = async (user) => {
    if (!googleScriptUrl_for_email) {
      setNotification({
        message: "Chyba: URL skriptu nebola nájdená.",
        type: "error",
      });
      return;
    }
    try {
      const isHostel = user.role === "hostel";
      const payload = {
        action: isHostel
          ? "sendHostelApprovalEmail"
          : "sendAdminApprovalEmail",
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      };
      if (isHostel) {
        payload.isAdmin = false;
        payload.isHostel = true;
        payload.role = "hostel";
        payload.accommodationId = user.accommodationId;
        payload.accommodationName = user.accommodationName;
        payload.accommodationType = user.accommodationType;
        payload.contactPhoneNumber = user.contactPhoneNumber;
      }
      await fetch(googleScriptUrl_for_email, {
        method: "POST",
        mode: "no-cors",
        cache: "no-cache",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      setNotification({
        message: `E-mail o schválení bol odoslaný na ${user.email}.`,
        type: "success",
      });
    } catch (error) {
      setNotification({
        message: "Nepodarilo sa odoslať e-mail o schválení.",
        type: "error",
      });
    }
  };
  const handleApproveUser = async (user) => {
    try {
      const userDocRef = doc(db, `users`, user.id);
      await updateDoc(userDocRef, {
        approved: true,
      });
      if (user.role === "admin") {
        const adminCountRef = doc(db, `settings`, `adminCount`);
        const adminCountSnap = await getDoc(adminCountRef);
        if (adminCountSnap.exists())
          await updateDoc(adminCountRef, {
            count: increment(1),
          });
        else
          await setDoc(adminCountRef, {
            count: 1,
          });
      }
      await sendApprovalEmail(user);
      const isHostel = user.role === "hostel";
      setNotification({
        message: isHostel
          ? "Ubytovňa bola schválená a e-mail bol odoslaný."
          : "Admin bol schválený a e-mail bol odoslaný.",
        type: "success",
      });
      await logChanges([
        isHostel
          ? `Schválenie ubytovne: ${user.firstName} ${user.lastName}.`
          : `Schválenie admina: ${user.firstName} ${user.lastName}.`,
      ]);
    } catch (error) {
      setNotification({
        message:
          user.role === "hostel"
            ? "Nepodarilo sa schváliť ubytovňu."
            : "Nepodarilo sa schváliť admina.",
        type: "error",
      });
    }
  };
  const getRoleColor = (role) => {
    switch (role) {
      case "admin":
        return "#47b3ff";
      case "hall":
        return "#b06835";
      case "club":
        return "#9333EA";
      case "hostel":
        return HOSTEL_ROLE_COLOR;
      case "volunteer":
        return "#FFAC1C";
      default:
        return "#1D4ED8";
    }
  };
  const getTranslatedRoleForDisplay = (role, isUserOldestAdmin) => {
    if (isUserOldestAdmin) return "Superadministrátor";
    return getTranslatedRole(role);
  };
  const formatDate = (dateValue) => {
    if (!dateValue) return "-";
    let date;
    if (dateValue && typeof dateValue.toDate === "function")
      date = dateValue.toDate();
    else if (dateValue instanceof Date) date = dateValue;
    else if (dateValue && typeof dateValue.seconds === "number")
      date = new Date(dateValue.seconds * 1000);
    else date = new Date(dateValue);
    if (!(date instanceof Date) || isNaN(date.getTime())) return "-";
    return date.toLocaleDateString("sk-SK", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };
  const handleEditDateClick = (user, dateType, currentValue) => {
    setDateToEditUser(user);
    setDateToEditType(dateType);
    setDateToEditCurrentValue(currentValue);
    setShowDateEditModal(true);
  };
  const handleDateSave = async (userToUpdate, dateType, newDate) => {
    try {
      const userDocRef = doc(db, `users`, userToUpdate.id);
      const formattedOldDate = formatDate(userToUpdate[dateType]);
      const formattedNewDate = formatDate(newDate);
      await updateDoc(userDocRef, {
        [dateType]: newDate,
      });
      setNotification({
        message: `Dátum bol aktualizovaný pre ${userToUpdate.firstName} ${userToUpdate.lastName}.`,
        type: "success",
      });
      const dateTypeString =
        dateType === "dataEditDeadline" ? "údajov" : "súpisiek";
      await logChanges([
        `Aktualizácia dátumu pre úpravu ${dateTypeString} pre ${userToUpdate.firstName} ${userToUpdate.lastName} z: '${formattedOldDate} hod.' na '${formattedNewDate} hod.'`,
      ]);
    } catch (error) {
      setNotification({
        message: "Nepodarilo sa aktualizovať dátum.",
        type: "error",
      });
    } finally {
      setShowDateEditModal(false);
      setDateToEditUser(null);
      setDateToEditType("");
      setDateToEditCurrentValue(null);
    }
  };
  if (loading) {
    return React.createElement(
      "div",
      {
        className: "flex justify-center pt-16",
      },
      React.createElement("div", {
        className:
          "animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500",
      }),
    );
  }
  if (window.isCurrentUserAdmin === false) {
    return React.createElement(
      "div",
      {
        className: "flex items-center justify-center h-full p-6",
      },
      React.createElement(
        "h1",
        {
          className: "text-lg font-bold text-gray-700 text-center",
        },
        "Nemáte oprávnenie na zobrazenie tejto stránky.",
      ),
    );
  }
  const isCurrentUserOldestAdmin = globalUserProfileData?.id === oldestAdminId;
  const sortUsers = (usersList) => {
    const oldestAdmin = usersList.find((u) => u.id === oldestAdminId);
    const currentUser = usersList.find((u) => u.id === window.currentUserId);
    const otherUsers = usersList.filter(
      (u) => u.id !== oldestAdminId && u.id !== window.currentUserId,
    );
    otherUsers.sort((a, b) => {
      const ln = (a.lastName || "").localeCompare(b.lastName || "", "sk");
      if (ln !== 0) return ln;
      return (a.firstName || "").localeCompare(b.firstName || "", "sk");
    });
    const sorted = [];
    if (oldestAdmin) sorted.push(oldestAdmin);
    if (currentUser && currentUser.id !== oldestAdminId)
      sorted.push(currentUser);
    return [...sorted, ...otherUsers];
  };
  const sortedUsers = sortUsers(users);
  const filteredUsers =
    selectedRoles.length > 0
      ? sortedUsers.filter((user) => selectedRoles.includes(user.role))
      : sortedUsers;
  const hideRosterColumn =
    selectedRoles.length === 1 && selectedRoles[0] === "volunteer";
  return React.createElement(
    "div",
    {
      className: "p-3 bg-gray-100 rounded-lg shadow-inner",
    },
    React.createElement(
      "h1",
      {
        className: "text-xl font-bold text-gray-800 mb-4 text-center",
      },
      "Správa používateľov",
    ),
    React.createElement(
      "div",
      {
        className: "flex gap-2 mb-4",
      },
      React.createElement(
        "button",
        {
          onClick: () => setShowFilterModal(true),
          className:
            "flex-1 bg-indigo-600 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-indigo-700",
        },
        selectedRoles.length > 0
          ? `Filter (${selectedRoles.length})`
          : "Filtrovať role",
      ),
      selectedRoles.length > 0 &&
        React.createElement(
          "button",
          {
            onClick: () => {
              setSelectedRoles([]);
              setRoleHash([]);
            },
            className:
              "bg-red-500 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-red-600",
          },
          "Zrušiť",
        ),
    ),
    filteredUsers.length === 0
      ? React.createElement(
          "div",
          {
            className: "text-center text-gray-500 py-8 bg-white rounded-lg",
          },
          selectedRoles.length > 0
            ? "Pre zvolený filter role neexistuje žiadny používateľ."
            : "Žiadni používatelia",
        )
      : React.createElement(
          "div",
          {
            className: "space-y-3",
          },
          filteredUsers.map((user) => {
            const isNotCurrentUser = user.id !== window.currentUserId;
            const isUserOldestAdmin = user.id === oldestAdminId;
            const canChangeRole =
              isCurrentUserOldestAdmin &&
              isNotCurrentUser &&
              user.role === "admin";
            const canEditDataDeadline = ["club", "volunteer", "hostel"].includes(
              user.role,
            );
            const canEditRosterDeadline = user.role === "club";
            const isHall = user.role === "hall";
            const isHostel = user.role === "hostel";
            const isOnline = getLoginStatus(user);
            const lastLoginDate = toDateSafe(user.lastLoginAt);
            const lastLogoutDate = getLastLogoutDate(user);
            const statusTitle = isOnline
              ? `Posledné prihlásenie: ${lastLoginDate ? lastLoginDate.toLocaleString("sk-SK") : "—"}`
              : `Posledné prihlásenie: ${lastLoginDate ? lastLoginDate.toLocaleString("sk-SK") : "—"}\nPosledné odhlásenie: ${lastLogoutDate ? lastLogoutDate.toLocaleString("sk-SK") : "—"}`;
            return React.createElement(
              "div",
              {
                key: user.id,
                className: "bg-white rounded-lg shadow p-4",
              },
              React.createElement(
                "div",
                {
                  className: "flex items-start justify-between mb-2",
                },
                React.createElement(
                  "div",
                  {
                    className: "flex items-center gap-2 min-w-0 flex-1",
                  },
                  React.createElement("span", {
                    title: statusTitle,
                    className:
                      "inline-block w-3 h-3 rounded-full flex-shrink-0",
                    style: {
                      backgroundColor: isOnline ? "#22c55e" : "#ef4444",
                    },
                  }),
                  React.createElement(
                    "div",
                    {
                      className: "min-w-0 flex-1",
                    },
                    React.createElement(
                      "div",
                      {
                        className: "font-semibold text-gray-900 truncate",
                      },
                      `${user.firstName} ${user.lastName}`,
                    ),
                    React.createElement(
                      "div",
                      {
                        className:
                          "flex items-center justify-between gap-2 text-xs text-gray-500",
                      },
                      React.createElement(
                        "span",
                        {
                          className: "truncate",
                        },
                        user.email || "",
                      ),
                      React.createElement(
                        "span",
                        {
                          className:
                            "flex-shrink-0 text-gray-400 whitespace-nowrap",
                          title: statusTitle,
                        },
                        lastLoginDate
                          ? lastLoginDate.toLocaleString("sk-SK")
                          : "—",
                      ),
                    ),
                  ),
                ),
              ),
              React.createElement(
                "div",
                {
                  className: "mb-2",
                },
                React.createElement(
                  "span",
                  {
                    className:
                      "inline-block px-2 py-1 rounded text-xs font-semibold",
                    style: {
                      color: getRoleColor(user.role),
                      backgroundColor: getRoleColor(user.role) + "20",
                    },
                  },
                  getTranslatedRoleForDisplay(user.role, isUserOldestAdmin),
                ),
              ),
              (isHall || isHostel) &&
                React.createElement(
                  "div",
                  {
                    className: "space-y-1 mb-2 text-sm",
                  },
                  isHostel &&
                    React.createElement(
                      "div",
                      {
                        className: `flex justify-between ${canEditDataDeadline ? "cursor-pointer hover:bg-gray-50 rounded px-1 -mx-1" : ""}`,
                        onClick: () =>
                          canEditDataDeadline &&
                          handleEditDateClick(
                            user,
                            "dataEditDeadline",
                            user.dataEditDeadline,
                          ),
                      },
                      React.createElement(
                        "span",
                        {
                          className: "text-gray-500",
                        },
                        "Úprava údajov:",
                      ),
                      React.createElement(
                        "span",
                        {
                          className: "text-gray-700 font-medium",
                        },
                        formatDate(user.dataEditDeadline),
                      ),
                    ),
                  React.createElement(
                    "div",
                    {
                      className: "text-sm text-gray-600",
                    },
                    React.createElement(
                      "span",
                      {
                        className: "font-medium",
                      },
                      isHall ? "Hala: " : "Ubytovňa: ",
                    ),
                    isHall
                      ? user.hallId
                        ? hallNames[user.hallId] || "…"
                        : "Žiadna priradená hala"
                      : getAccommodationDisplay(user),
                  ),
                ),
              !isHall &&
                !isHostel &&
                user.role !== "admin" &&
                React.createElement(
                  "div",
                  {
                    className: "space-y-1 mb-2 text-sm",
                  },
                  React.createElement(
                    "div",
                    {
                      className: `flex justify-between ${canEditDataDeadline ? "cursor-pointer hover:bg-gray-50 rounded px-1 -mx-1" : ""}`,
                      onClick: () =>
                        canEditDataDeadline &&
                        handleEditDateClick(
                          user,
                          "dataEditDeadline",
                          user.dataEditDeadline,
                        ),
                    },
                    React.createElement(
                      "span",
                      {
                        className: "text-gray-500",
                      },
                      "Úprava údajov:",
                    ),
                    React.createElement(
                      "span",
                      {
                        className: "text-gray-700 font-medium",
                      },
                      formatDate(user.dataEditDeadline),
                    ),
                  ),
                  !hideRosterColumn &&
                  React.createElement(
                    "div",
                    {
                      className: `flex justify-between ${canEditRosterDeadline ? "cursor-pointer hover:bg-gray-50 rounded px-1 -mx-1" : ""}`,
                      onClick: () =>
                        canEditRosterDeadline &&
                        handleEditDateClick(
                          user,
                          "rosterEditDeadline",
                          user.rosterEditDeadline,
                        ),
                    },
                    React.createElement(
                      "span",
                      {
                        className: "text-gray-500",
                      },
                      "Úprava súpisiek:",
                    ),
                    React.createElement(
                      "span",
                      {
                        className: "text-gray-700 font-medium",
                      },
                      formatDate(user.rosterEditDeadline),
                    ),
                  ),
                ),
              isNotCurrentUser &&
                React.createElement(
                  "div",
                  {
                    className:
                      "flex flex-wrap gap-2 mt-3 pt-3 border-t border-gray-100",
                  },
                  isCurrentUserOldestAdmin &&
                    user.id !== window.currentUserId &&
                    React.createElement(
                      "button",
                      {
                        onClick: () => setUserToDelete(user),
                        className:
                          "flex-1 min-w-[100px] bg-red-500 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-red-600",
                      },
                      "Odstrániť",
                    ),
                  canChangeRole &&
                    React.createElement(
                      "button",
                      {
                        onClick: () => setUserToEdit(user),
                        className:
                          "flex-1 min-w-[100px] bg-blue-500 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-600",
                      },
                      "Upraviť rolu",
                    ),
                  window.isCurrentUserAdmin &&
                    (user.role === "admin" || user.role === "hostel") &&
                    !user.approved &&
                    React.createElement(
                      "button",
                      {
                        onClick: () => handleApproveUser(user),
                        className:
                          "flex-1 min-w-[100px] bg-green-500 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-green-600",
                      },
                      "Schváliť",
                    ),
                  window.isCurrentUserAdmin &&
                    isNotCurrentUser &&
                    !isUserOldestAdmin &&
                    user.role === "hall" &&
                    React.createElement(
                      "button",
                      {
                        onClick: () => setUserToAssignHall(user),
                        className:
                          "flex-1 min-w-[100px] bg-brown-600 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-brown-700",
                      },
                      user.hallId ? "Upraviť halu" : "Priradiť halu",
                    ),
                  window.isCurrentUserAdmin &&
                    isNotCurrentUser &&
                    user.role === "hostel" &&
                    React.createElement(
                      "button",
                      {
                        onClick: () => setUserToAssignAccommodation(user),
                        className:
                          "flex-1 min-w-[100px] bg-green-600 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-green-700",
                      },
                      user.accommodationId
                        ? "Upraviť ubytovňu"
                        : "Priradiť ubytovňu",
                    ),
                  window.isCurrentUserAdmin &&
                    isNotCurrentUser &&
                    user.role === "hall" &&
                    React.createElement(
                      "button",
                      {
                        onClick: () =>
                          handleHallResultEntryModeToggle(user),
                        className: `flex-1 min-w-[100px] text-white px-3 py-2 rounded-md text-sm font-medium transition-colors ${getHallResultEntryMode(user) === "online" ? "bg-green-500 hover:bg-green-600" : "bg-gray-500 hover:bg-gray-600"}`,
                        title: "Zmeniť režim zápisu",
                      },
                      getHallResultEntryMode(user) === "online"
                        ? "Online zápis"
                        : "Manuálne",
                    ),
                  window.isCurrentUserAdmin &&
                    isNotCurrentUser &&
                    isOnline &&
                    user.role === "hall" &&
                    React.createElement(
                      "button",
                      {
                        onClick: () => setUserToRemoteLogout(user),
                        className:
                          "flex-1 min-w-[100px] bg-orange-500 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-orange-600",
                      },
                      "Odhlásiť",
                    ),
                ),
            );
          }),
        ),
    React.createElement(NotificationModal, {
      message: notification.message,
      onClose: () =>
        setNotification({
          message: "",
          type: "info",
        }),
      type: notification.type,
    }),
    userToEdit &&
      React.createElement(ChangeRoleModal, {
        user: userToEdit,
        onClose: () => setUserToEdit(null),
        onRoleChange: handleChangeRole,
      }),
    userToAssignHall &&
      React.createElement(AssignPlaceModal, {
        user: userToAssignHall,
        onClose: () => setUserToAssignHall(null),
        onAssign: handleAssignHall,
      }),
    userToAssignAccommodation &&
      React.createElement(AssignPlaceModal, {
        user: userToAssignAccommodation,
        accommodation: true,
        onClose: () => setUserToAssignAccommodation(null),
        onAssign: handleAssignAccommodation,
      }),
    userToDelete &&
      React.createElement(ConfirmationModal, {
        message: `Naozaj chcete odstrániť používateľa ${userToDelete.firstName} ${userToDelete.lastName}? Táto akcia je nezvratná.`,
        onConfirm: handleDeleteUser,
        onCancel: () => setUserToDelete(null),
        userEmail: userToDelete.email,
      }),
    userToRemoteLogout &&
      React.createElement(ConfirmationModal, {
        message: `Naozaj chcete odhlásiť používateľa ${userToRemoteLogout.firstName} ${userToRemoteLogout.lastName} z jeho zariadenia?`,
        confirmText: "Áno",
        onConfirm: handleRemoteLogout,
        onCancel: () => setUserToRemoteLogout(null),
      }),
    showFilterModal &&
      React.createElement(FilterRolesModal, {
        onClose: () => setShowFilterModal(false),
        onApplyFilter: (roles) => {
          setSelectedRoles(roles);
          setRoleHash(roles);
          setShowFilterModal(false);
        },
        initialRoles: selectedRoles,
      }),
    showDateEditModal &&
      React.createElement(EditDateModal, {
        user: dateToEditUser,
        dateType: dateToEditType,
        currentDate: dateToEditCurrentValue,
        onClose: () => setShowDateEditModal(false),
        onSave: handleDateSave,
      }),
  );
}
const initializeAndRenderApp = () => {
  const rootElement = document.getElementById("users-management-root");
  if (!window.isGlobalAuthReady || !window.globalUserProfileData) return;
  window.removeEventListener("globalDataUpdated", initializeAndRenderApp);
  if (typeof React === "undefined" || typeof ReactDOM === "undefined") {
    if (rootElement)
      rootElement.innerHTML =
        '<div style="color: red; text-align: center; padding: 20px;">Chyba pri načítaní aplikácie. Skúste to prosím neskôr.</div>';
    return;
  }
  const root = ReactDOM.createRoot(rootElement);
  root.render(React.createElement(UsersManagementApp, null));
};
const style = document.createElement("style");
style.textContent = `
  .bg-brown-600 { background-color: #8B4513; }
  .bg-brown-700 { background-color: #5D3A1A; }
  .bg-brown-300 { background-color: #D2B48C; }
  .text-brown-600 { color: #8B4513; }
  .hover\\:bg-brown-700:hover { background-color: #5D3A1A; }
  .disabled\\:bg-brown-300:disabled { background-color: #D2B48C; }
`;
document.head.appendChild(style);
const rootElement = document.getElementById("users-management-root");
if (rootElement) {
  rootElement.innerHTML = `
        <div class="flex justify-center pt-16">
            <div class="animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500"></div>
        </div>
    `;
}
window.addEventListener("globalDataUpdated", initializeAndRenderApp);
if (window.isGlobalAuthReady && window.globalUserProfileData) {
  initializeAndRenderApp();
}
