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
  documentId,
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
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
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
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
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
      .catch((err) => {
        fallbackCopyTextToClipboard(text);
      });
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
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-center z-50",
    },
    React.createElement(
      "div",
      {
        className: "bg-white p-8 rounded-lg shadow-xl w-96",
      },
      React.createElement(
        "h2",
        {
          className: "text-xl font-bold mb-4",
        },
        "Potvrdenie",
      ),
      React.createElement(
        "p",
        {
          className: "mb-4",
        },
        message,
      ),
      userEmail &&
        React.createElement(
          "div",
          {
            className: "mb-4 p-3 bg-blue-50 rounded border border-blue-200",
          },
          React.createElement(
            "p",
            {
              className: "text-sm text-blue-800 font-semibold",
            },
            "E-mail bude skopírovaný:",
          ),
          React.createElement(
            "p",
            {
              className: "text-sm text-blue-600 break-all",
            },
            userEmail,
          ),
        ),
      React.createElement(
        "div",
        {
          className: "flex justify-end",
        },
        React.createElement(
          "button",
          {
            onClick: onCancel,
            className:
              "bg-gray-300 text-gray-800 px-4 py-2 rounded-md mr-2 hover:bg-gray-400 transition-colors",
          },
          "Zrušiť",
        ),
        React.createElement(
          "button",
          {
            onClick: onConfirm,
            className:
              "bg-red-500 text-white px-4 py-2 rounded-md hover:bg-red-600 transition-colors",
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
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-center z-50",
    },
    React.createElement(
      "div",
      {
        className: "bg-white p-8 rounded-lg shadow-xl w-96",
      },
      React.createElement(
        "h2",
        {
          className: "text-2xl font-bold mb-4",
        },
        `Zmeniť rolu pre ${user.firstName} ${user.lastName}`,
      ),
      React.createElement(
        "div",
        {
          className: "mb-4",
        },
        ["admin", "club", "hall", "hostel", "volunteer"].map((role) =>
          React.createElement(
            "div",
            {
              key: role,
              className: "flex items-center mb-2",
            },
            React.createElement("input", {
              type: "radio",
              id: role,
              name: "role",
              value: role,
              checked: selectedRole === role,
              onChange: (e) => setSelectedRole(e.target.value),
              className:
                "form-radio h-4 w-4 text-indigo-600 transition duration-150 ease-in-out",
            }),
            React.createElement(
              "label",
              {
                htmlFor: role,
                className: "ml-2 text-gray-700",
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
          className: "flex justify-end",
        },
        React.createElement(
          "button",
          {
            onClick: onClose,
            className: "bg-gray-300 text-gray-800 px-4 py-2 rounded-md mr-2",
          },
          "Zrušiť",
        ),
        React.createElement(
          "button",
          {
            onClick: handleSave,
            className:
              "bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700",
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
        const placesRef = collection(window.db, "places");
        const q = query(placesRef);
        const querySnapshot = await getDocs(q);
        const hallsList = [];
        querySnapshot.forEach((doc) => {
          const data = doc.data();
          if (data.type === (accommodation ? "ubytovanie" : "sportova_hala")) {
            hallsList.push({
              id: doc.id,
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
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-center z-50",
    },
    React.createElement(
      "div",
      {
        className:
          "bg-white p-8 rounded-lg shadow-xl w-96 max-h-[80vh] overflow-y-auto",
      },
      React.createElement(
        "h2",
        {
          className: "text-2xl font-bold mb-4",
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
              className: "mb-4",
            },
            halls.length === 0
              ? React.createElement(
                  "p",
                  {
                    className: "text-gray-500 text-center py-4",
                  },
                  accommodation
                    ? "Žiadne ubytovne nie sú k dispozícii"
                    : "Žiadne športové haly nie sú k dispozícii",
                )
              : React.createElement(
                  "div",
                  {
                    className: "space-y-2",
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
                      className: "form-radio h-4 w-4 text-brown-600 mr-3",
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
                        className: "form-radio h-4 w-4 text-brown-600 mr-3",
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
          className: "flex justify-end mt-6",
        },
        React.createElement(
          "button",
          {
            onClick: onClose,
            className:
              "bg-gray-300 text-gray-800 px-4 py-2 rounded-md mr-2 hover:bg-gray-400 transition-colors",
          },
          "Zrušiť",
        ),
        React.createElement(
          "button",
          {
            onClick: handleSave,
            disabled: loading,
            className:
              "bg-brown-600 text-white px-4 py-2 rounded-md hover:bg-brown-700 transition-colors disabled:bg-brown-300",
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
    setSelectedRoles((prevRoles) =>
      prevRoles.includes(role)
        ? prevRoles.filter((r) => r !== role)
        : [...prevRoles, role],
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
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-center z-50",
    },
    React.createElement(
      "div",
      {
        className: "bg-white p-8 rounded-lg shadow-xl w-96",
      },
      React.createElement(
        "h2",
        {
          className: "text-2xl font-bold mb-4",
        },
        "Filtrovať podľa roly",
      ),
      React.createElement(
        "div",
        {
          className: "mb-4",
        },
        React.createElement(
          "div",
          {
            className: "flex items-center mb-2",
          },
          React.createElement("input", {
            type: "checkbox",
            id: "filter-admin",
            checked: selectedRoles.includes("admin"),
            onChange: () => handleRoleChange("admin"),
            className: "form-checkbox h-4 w-4 text-indigo-600",
          }),
          React.createElement(
            "label",
            {
              htmlFor: "filter-admin",
              className: "ml-2 text-gray-700",
            },
            "Administrátor",
          ),
        ),
        React.createElement(
          "div",
          {
            className: "flex items-center mb-2",
          },
          React.createElement("input", {
            type: "checkbox",
            id: "filter-hall",
            checked: selectedRoles.includes("hall"),
            onChange: () => handleRoleChange("hall"),
            className: "form-checkbox h-4 w-4 text-indigo-600",
          }),
          React.createElement(
            "label",
            {
              htmlFor: "filter-hall",
              className: "ml-2 text-gray-700",
            },
            "Športová hala",
          ),
        ),
        React.createElement(
          "div",
          {
            className: "flex items-center mb-2",
          },
          React.createElement("input", {
            type: "checkbox",
            id: "filter-club",
            checked: selectedRoles.includes("club"),
            onChange: () => handleRoleChange("club"),
            className: "form-checkbox h-4 w-4 text-indigo-600",
          }),
          React.createElement(
            "label",
            {
              htmlFor: "filter-club",
              className: "ml-2 text-gray-700",
            },
            "Klub",
          ),
        ),
        React.createElement(
          "div",
          {
            className: "flex items-center mb-2",
          },
          React.createElement("input", {
            type: "checkbox",
            id: "filter-hostel",
            checked: selectedRoles.includes("hostel"),
            onChange: () => handleRoleChange("hostel"),
            className: "form-checkbox h-4 w-4 text-indigo-600",
          }),
          React.createElement(
            "label",
            {
              htmlFor: "filter-hostel",
              className: "ml-2 text-gray-700",
            },
            "Ubytovňa",
          ),
        ),
        React.createElement(
          "div",
          {
            className: "flex items-center mb-2",
          },
          React.createElement("input", {
            type: "checkbox",
            id: "filter-volunteer",
            checked: selectedRoles.includes("volunteer"),
            onChange: () => handleRoleChange("volunteer"),
            className: "form-checkbox h-4 w-4 text-indigo-600",
          }),
          React.createElement(
            "label",
            {
              htmlFor: "filter-volunteer",
              className: "ml-2 text-gray-700",
            },
            "Dobrovoľník",
          ),
        ),
      ),
      React.createElement(
        "div",
        {
          className: "flex justify-end",
        },
        React.createElement(
          "button",
          {
            onClick: handleClear,
            className: "bg-red-500 text-white px-4 py-2 rounded-md mr-2",
          },
          "Vymazať filter",
        ),
        React.createElement(
          "button",
          {
            onClick: onClose,
            className: "bg-gray-300 text-gray-800 px-4 py-2 rounded-md mr-2",
          },
          "Zrušiť",
        ),
        React.createElement(
          "button",
          {
            onClick: handleApply,
            className:
              "bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700",
          },
          "Potvrdiť",
        ),
      ),
    ),
  );
}
function EditDateModal({ user, dateType, currentDate, onClose, onSave }) {
  const formatDateForInput = (dateValue) => {
    if (!dateValue) return "";
    let date;
    if (dateValue && typeof dateValue.toDate === "function") {
      date = dateValue.toDate();
    } else if (dateValue && typeof dateValue.seconds === "number") {
      date = new Date(dateValue.seconds * 1000);
    } else if (dateValue instanceof Date) {
      date = dateValue;
    } else {
      date = new Date(dateValue);
    }
    if (!(date instanceof Date) || isNaN(date.getTime())) {
      return "";
    }
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  };
  const [selectedDate, setSelectedDate] = useState(
    formatDateForInput(currentDate),
  );
  const handleSave = () => {
    if (!selectedDate) return;
    const newDate = new Date(selectedDate);
    onSave(user, dateType, newDate);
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
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-center z-50",
    },
    React.createElement(
      "div",
      {
        className: "bg-white p-8 rounded-lg shadow-xl max-w-fit",
      },
      React.createElement(
        "h2",
        {
          className: "text-2xl font-bold mb-4 whitespace-nowrap",
        },
        title,
      ),
      React.createElement(
        "p",
        {
          className: "mb-4",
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
            className: "block text-gray-700 text-sm font-bold mb-2",
          },
          "Vyberte dátum a čas:",
        ),
        React.createElement("input", {
          type: "datetime-local",
          id: "date-input",
          value: selectedDate,
          onChange: (e) => setSelectedDate(e.target.value),
          className:
            "shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline",
        }),
      ),
      React.createElement(
        "div",
        {
          className: "flex justify-end space-x-2",
        },
        React.createElement(
          "button",
          {
            onClick: onClose,
            className: "bg-gray-300 text-gray-800 px-4 py-2 rounded-md",
          },
          "Zrušiť",
        ),
        React.createElement(
          "button",
          {
            onClick: handleSave,
            className:
              "bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700",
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
  const appId = window.appId;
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
          if (hallDoc.exists()) {
            newHallNames[hallId] = hallDoc.data().name || "Neznámy názov";
          } else {
            newHallNames[hallId] = "Neznáma hala";
          }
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
      if (!auth.currentUser || !globalUserProfileData || !db) {
        return;
      }
      const notificationsRef = collection(db, `notifications`);
      const privateSnap = await getDoc(
        doc(db, "usersprivate", globalUserProfileData.id),
      );
      const privateEmail = privateSnap.exists()
        ? privateSnap.data().email || null
        : null;
      await addDoc(notificationsRef, {
        changes: changes,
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
      const adminCountRef = doc(db, "settings", "adminCount");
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
              if (userData.hasOwnProperty("email")) {
                delete userData.email;
              }
              if (
                userData.role === "admin" ||
                userData.role === "hall"
              ) {
                const updateData = {};
                if (userData.hasOwnProperty("dataEditDeadline")) {
                  updateData.dataEditDeadline = deleteField();
                }
                if (userData.hasOwnProperty("rosterEditDeadline")) {
                  updateData.rosterEditDeadline = deleteField();
                }
                delete userData.dataEditDeadline;
                delete userData.rosterEditDeadline;
                if (Object.keys(updateData).length > 0) {
                  await updateDoc(doc(db, "users", userData.id), updateData);
                }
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
                } else if (userData.role !== "club") {
                  if (userData.hasOwnProperty("rosterEditDeadline")) {
                    updateData.rosterEditDeadline = deleteField();
                    needsUpdate = true;
                  }
                }
                if (needsUpdate) {
                  await updateDoc(doc(db, "users", userData.id), updateData);
                }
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
            (user) => user.role === "admin" && user.approved === true,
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
          const hallIds = usersList
            .map((user) => user.hallId)
            .filter((id) => id);
          if (hallIds.length > 0) {
            fetchHallNames(hallIds);
          }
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
        const newCount = Math.max(1, currentAdminCount - 1);
        await updateDoc(adminCountRef, {
          count: newCount,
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
      if (hallId) {
        updateData.hallId = hallId;
      } else {
        updateData.hallId = deleteField();
      }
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
        const newCount = Math.max(1, currentAdminCount - 1);
        await updateDoc(adminCountRef, {
          count: newCount,
        });
      }
      await deleteDoc(userDocRef);
      try {
        const privateDocSnapshot = await getDoc(userPrivateDocRef);
        if (privateDocSnapshot.exists()) {
          await deleteDoc(userPrivateDocRef);
        }
      } catch (privateError) {}
      if (window.firebaseConfig && window.firebaseConfig.projectId) {
        const projectId = window.firebaseConfig.projectId;
        const firebaseConsoleUrl = `https://console.firebase.google.com/project/${projectId}/authentication/users`;
        window.open(firebaseConsoleUrl, "_blank");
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
      const response = await fetch(googleScriptUrl_for_email, {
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
        if (adminCountSnap.exists()) {
          await updateDoc(adminCountRef, {
            count: increment(1),
          });
        } else {
          await setDoc(adminCountRef, {
            count: 1,
          });
        }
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
  const getTranslatedRoleForDisplay = (
    role,
    isUserOldestAdmin,
    isCurrentUserOldestAdmin,
  ) => {
    if (isUserOldestAdmin) {
      return "Superadministrátor";
    }
    switch (role) {
      case "admin":
        return "Administrátor";
      case "hall":
        return "Športová hala";
      case "club":
        return "Klub";
      case "hostel":
        return "Ubytovňa";
      case "volunteer":
        return "Dobrovoľník";
      default:
        return role;
    }
  };
  const formatDate = (dateValue) => {
    if (!dateValue) return "-";
    let date;
    if (dateValue && typeof dateValue.toDate === "function") {
      date = dateValue.toDate();
    } else if (dateValue instanceof Date) {
      date = dateValue;
    } else if (dateValue && typeof dateValue.seconds === "number") {
      date = new Date(dateValue.seconds * 1000);
    } else {
      date = new Date(dateValue);
    }
    if (!(date instanceof Date) || isNaN(date.getTime())) {
      return "-";
    }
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
      const oldDate = userToUpdate[dateType];
      const formattedOldDate = formatDate(oldDate);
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
      const change = `Aktualizácia dátumu pre úpravu ${dateTypeString} pre ${userToUpdate.firstName} ${userToUpdate.lastName} z: '${formattedOldDate} hod.' na '${formattedNewDate} hod.'`;
      await logChanges([change]);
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
        className: "flex items-center justify-center h-full",
      },
      React.createElement(
        "h1",
        {
          className: "text-3xl font-bold text-gray-700",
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
      const lastNameComparison = a.lastName.localeCompare(b.lastName, "sk");
      if (lastNameComparison !== 0) {
        return lastNameComparison;
      }
      return a.firstName.localeCompare(b.firstName, "sk");
    });
    const sortedList = [];
    if (oldestAdmin) {
      sortedList.push(oldestAdmin);
    }
    if (currentUser && currentUser.id !== oldestAdminId) {
      sortedList.push(currentUser);
    }
    return [...sortedList, ...otherUsers];
  };
  const sortedUsers = sortUsers(users);
  const filteredUsers =
    selectedRoles.length > 0
      ? sortedUsers.filter((user) => selectedRoles.includes(user.role))
      : sortedUsers;
  const isSingleRoleFilter = (role) =>
    selectedRoles.length === 1 && selectedRoles[0] === role;
  const hideDataEditColumn =
    isSingleRoleFilter("admin") || isSingleRoleFilter("hall");
  const hideRosterColumn =
    isSingleRoleFilter("admin") || isSingleRoleFilter("volunteer");
  return React.createElement(
    "div",
    {
      className: "flex-grow p-4 md:p-8 bg-gray-100 rounded-lg shadow-inner",
    },
    React.createElement(
      "h1",
      {
        className: "text-3xl font-bold text-gray-800 mb-6 text-center",
      },
      "Správa používateľov",
    ),
    React.createElement(
      "div",
      {
        className: "overflow-x-auto bg-white rounded-lg shadow",
      },
      React.createElement(
        "table",
        {
          className: "min-w-full divide-y divide-gray-200",
        },
        React.createElement(
          "thead",
          {
            className: "bg-gray-50",
          },
          React.createElement(
            "tr",
            null,
            React.createElement(
              "th",
              {
                className:
                  "px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider",
              },
              "Stav",
            ),
            React.createElement(
              "th",
              {
                className:
                  "px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider",
              },
              "Meno",
            ),
            React.createElement(
              "th",
              {
                className:
                  "px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider",
              },
              "E-mail",
            ),
            React.createElement(
              "th",
              {
                className:
                  "px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer",
                onClick: () => setShowFilterModal(true),
              },
              React.createElement(
                "span",
                { className: "inline-flex items-center gap-1" },
                "Rola",
                selectedRoles.length > 0 &&
                  React.createElement(
                    "svg",
                    {
                      className: "w-4 h-4 text-indigo-600",
                      fill: "none",
                      viewBox: "0 0 24 24",
                      stroke: "currentColor",
                      role: "img",
                      "aria-label": "Filter rolí je aktívny",
                    },
                    React.createElement("path", {
                      strokeLinecap: "round",
                      strokeLinejoin: "round",
                      strokeWidth: "2",
                      d: "M3 4h18l-7 8v6l-4 2v-8L3 4z",
                    }),
                  ),
              ),
            ),
            window.isCurrentUserAdmin &&
              !hideDataEditColumn &&
              React.createElement(
                "th",
                {
                  className:
                    "px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider",
                },
                "Úprava údajov",
              ),
            window.isCurrentUserAdmin &&
              !hideRosterColumn &&
              React.createElement(
                "th",
                {
                  className:
                    "px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider",
                },
                selectedRoles.length === 0
                  ? "Úprava súpisiek/názov haly/názov ubytovne"
                  : selectedRoles.length === 1 && selectedRoles[0] === "hostel"
                    ? "Názov ubytovne"
                    : selectedRoles.length === 1 && selectedRoles[0] === "club"
                      ? "Úprava súpisiek"
                      : "Názov haly",
              ),
            React.createElement(
              "th",
              {
                className:
                  "px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider",
              },
              "Akcie",
            ),
          ),
        ),
        React.createElement(
          "tbody",
          {
            className: "bg-white divide-y divide-gray-200",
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
            const canEditRosterDeadline = ["club"].includes(user.role);
            const isHall = user.role === "hall";
            const isHostel = user.role === "hostel";
            const isOnline = getLoginStatus(user);
            const lastLoginDate = toDateSafe(user.lastLoginAt);
            const lastLogoutDate = getLastLogoutDate(user);
            const statusTitle = isOnline
              ? `Posledné prihlásenie: ${lastLoginDate ? lastLoginDate.toLocaleString("sk-SK") : "—"}`
              : [
                  `Posledné prihlásenie: ${lastLoginDate ? lastLoginDate.toLocaleString("sk-SK") : "—"}`,
                  `Posledné odhlásenie: ${lastLogoutDate ? lastLogoutDate.toLocaleString("sk-SK") : "—"}`,
                ].join("\n");
            return React.createElement(
              "tr",
              {
                key: user.id,
              },
              React.createElement(
                "td",
                {
                  className: "px-3 py-4 whitespace-nowrap",
                },
                React.createElement("span", {
                  title: statusTitle,
                  className: "inline-block w-3 h-3 rounded-full",
                  style: {
                    backgroundColor: isOnline ? "#22c55e" : "#ef4444",
                  },
                }),
              ),
              React.createElement(
                "td",
                {
                  className:
                    "px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900",
                },
                `${user.firstName} ${user.lastName}`,
              ),
              React.createElement(
                "td",
                {
                  className:
                    "px-6 py-4 whitespace-nowrap text-sm text-gray-500",
                },
                user.email,
              ),
              React.createElement(
                "td",
                {
                  className: "px-6 py-4 whitespace-nowrap text-sm",
                },
                React.createElement(
                  "span",
                  {
                    style: {
                      color: getRoleColor(user.role),
                    },
                    className: "font-semibold",
                  },
                  getTranslatedRoleForDisplay(
                    user.role,
                    isUserOldestAdmin,
                    isCurrentUserOldestAdmin,
                  ),
                ),
              ),
              window.isCurrentUserAdmin &&
                !hideDataEditColumn &&
                React.createElement(
                  "td",
                  {
                    className: `px-6 py-4 whitespace-nowrap text-sm text-gray-500 ${canEditDataDeadline ? "cursor-pointer hover:bg-gray-50" : ""}`,
                    onClick: () =>
                      canEditDataDeadline &&
                      handleEditDateClick(
                        user,
                        "dataEditDeadline",
                        user.dataEditDeadline,
                      ),
                  },
                  formatDate(user.dataEditDeadline),
                ),
              window.isCurrentUserAdmin &&
                !hideRosterColumn &&
                (isHall || isHostel) &&
                React.createElement(
                  "td",
                  {
                    className:
                      "px-6 py-4 whitespace-nowrap text-sm text-gray-500 font-medium",
                  },
                  isHall
                    ? user.hallId
                      ? hallNames[user.hallId] || ""
                      : "Žiadna priradená hala"
                    : getAccommodationDisplay(user),
                ),
              window.isCurrentUserAdmin &&
                !hideRosterColumn &&
                !isHall &&
                !isHostel &&
                React.createElement(
                  "td",
                  {
                    className: `px-6 py-4 whitespace-nowrap text-sm text-gray-500 ${canEditRosterDeadline ? "cursor-pointer hover:bg-gray-50" : ""}`,
                    onClick: () =>
                      canEditRosterDeadline &&
                      handleEditDateClick(
                        user,
                        "rosterEditDeadline",
                        user.rosterEditDeadline,
                      ),
                  },
                  formatDate(user.rosterEditDeadline),
                ),
              React.createElement(
                "td",
                {
                  className: "px-6 py-4 whitespace-nowrap text-sm font-medium",
                },
                isNotCurrentUser
                  ? React.createElement(
                      React.Fragment,
                      null,
                      isCurrentUserOldestAdmin &&
                        user.id !== window.currentUserId &&
                        React.createElement(
                          "button",
                          {
                            onClick: () => setUserToDelete(user),
                            className:
                              "bg-red-500 text-white px-4 py-2 rounded-full shadow-md hover:bg-red-600 transition-colors duration-200 ease-in-out mr-2",
                          },
                          "Odstrániť",
                        ),
                      canChangeRole &&
                        React.createElement(
                          "button",
                          {
                            onClick: () => setUserToEdit(user),
                            className:
                              "bg-blue-500 text-white px-4 py-2 rounded-full shadow-md hover:bg-blue-600 transition-colors duration-200 ease-in-out mr-2",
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
                              "bg-green-500 text-white px-4 py-2 rounded-full shadow-md hover:bg-green-600 transition-colors duration-200 ease-in-out mr-2",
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
                              "bg-brown-600 text-white px-4 py-2 rounded-full shadow-md hover:bg-brown-700 transition-colors duration-200 ease-in-out mr-2",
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
                              "bg-green-600 text-white px-4 py-2 rounded-full shadow-md hover:bg-green-700 transition-colors duration-200 ease-in-out mr-2",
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
                            className: `px-4 py-2 rounded-full shadow-md transition-colors duration-200 ease-in-out mr-2 text-white ${getHallResultEntryMode(user) === "online" ? "bg-green-500 hover:bg-green-600" : "bg-gray-500 hover:bg-gray-600"}`,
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
                              "bg-orange-500 text-white px-4 py-2 rounded-full shadow-md hover:bg-orange-600 transition-colors duration-200 ease-in-out mr-2",
                          },
                          "Odhlásiť",
                        ),
                    )
                  : null,
              ),
            );
          }),
          selectedRoles.length > 0 &&
            filteredUsers.length === 0 &&
            React.createElement(
              "tr",
              { key: "empty-role-filter" },
              React.createElement(
                "td",
                {
                  colSpan:
                    5 +
                    (window.isCurrentUserAdmin
                      ? (hideDataEditColumn ? 0 : 1) +
                        (hideRosterColumn ? 0 : 1)
                      : 0),
                  className: "px-6 py-8 text-center text-sm text-gray-500",
                },
                "Pre zvolený filter role neexistuje žiadny používateľ.",
              ),
            ),
        ),
      ),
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
  if (!window.isGlobalAuthReady || !window.globalUserProfileData) {
    return;
  }
  window.removeEventListener("globalDataUpdated", initializeAndRenderApp);
  if (typeof React === "undefined" || typeof ReactDOM === "undefined") {
    if (rootElement) {
      rootElement.innerHTML =
        '<div style="color: red; text-align: center; padding: 20px;">Chyba pri načítaní aplikácie. Skúste to prosím neskôr.</div>';
    }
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
