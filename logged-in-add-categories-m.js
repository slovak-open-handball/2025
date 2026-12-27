import {
  getFirestore,
  doc,
  onSnapshot,
  setDoc,
  collection,
  addDoc,
  getDoc,
  deleteField,
  updateDoc,
  arrayUnion,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
function showLocalNotification(message, type = "success") {
  let notificationElement = document.getElementById("local-notification");
  if (!notificationElement) {
    notificationElement = document.createElement("div");
    notificationElement.id = "local-notification";
    notificationElement.className =
      "fixed top-2 left-1/2 -translate-x-1/2 px-3 py-2 rounded-lg shadow-xl z-[99999] opacity-0 transition-opacity duration-300 text-xs max-w-[90vw] text-center";
    document.body.appendChild(notificationElement);
  }
  const baseClasses =
    "fixed top-2 left-1/2 -translate-x-1/2 px-3 py-2 rounded-lg shadow-xl z-[99999] transition-all duration-500 ease-in-out transform text-xs max-w-[90vw] text-center";
  let typeClasses = "";
  switch (type) {
    case "success":
      typeClasses = "bg-green-500 text-white";
      break;
    case "error":
      typeClasses = "bg-red-500 text-white";
      break;
    case "info":
      typeClasses = "bg-blue-500 text-white";
      break;
    default:
      typeClasses = "bg-gray-700 text-white";
  }
  notificationElement.className = `${baseClasses} ${typeClasses} opacity-0 scale-95`;
  notificationElement.textContent = message;
  setTimeout(() => {
    notificationElement.className = `${baseClasses} ${typeClasses} opacity-100 scale-100`;
  }, 10);
  setTimeout(() => {
    notificationElement.className = `${baseClasses} ${typeClasses} opacity-0 scale-95`;
  }, 5000);
}
const getModalButtonClasses = (originalBgColorClass, disabledState) => {
  const baseClasses =
    "py-1.5 px-3 text-sm rounded-lg transition-colors duration-200";
  const colorMatch = originalBgColorClass.match(/bg-(.+)-(\d+)/);
  if (disabledState && colorMatch) {
    const colorName = colorMatch[1];
    const colorShade = colorMatch[2];
    return `${baseClasses} bg-white border border-${colorName}-${colorShade} text-${colorName}-${colorShade} opacity-50 cursor-not-allowed hover:cursor-not-allowed`;
  } else {
    if (originalBgColorClass.includes("bg-gray-")) {
      return `${baseClasses} ${originalBgColorClass} ${originalBgColorClass.replace("bg-", "hover:bg-")} text-gray-800`;
    } else {
      return `${baseClasses} ${originalBgColorClass} ${originalBgColorClass.replace("bg-", "hover:bg-")} text-white`;
    }
  }
};
const getTableButtonClasses = (originalBgColorClass, disabledState) => {
  const baseClasses =
    "py-1 px-2 text-xs rounded-lg transition-colors duration-200";
  const colorMatch = originalBgColorClass.match(/bg-(.+)-(\d+)/);
  if (disabledState && colorMatch) {
    const colorName = colorMatch[1];
    const colorShade = colorMatch[2];
    return `${baseClasses} bg-white border border-${colorName}-${colorShade} text-${colorName}-${colorShade} opacity-50 cursor-not-allowed hover:cursor-not-allowed`;
  } else {
    const hoverBgClass = originalBgColorClass.replace("bg-", "hover:bg-");
    return `${baseClasses} ${originalBgColorClass} ${hoverBgClass} text-white`;
  }
};
function AddCategoryModal({ show, onClose, onAddCategory, loading }) {
  const [newCategoryName, setNewCategoryName] = React.useState("");
  React.useEffect(() => {
    if (show) {
      setNewCategoryName("");
    }
  }, [show]);
  if (!show) return null;
  const handleSubmit = async () => {
    if (newCategoryName.trim() === "") {
      showLocalNotification("Prosím vyplňte názov kategórie.", "error");
      return;
    }
    const success = await onAddCategory(newCategoryName);
    if (success) {
      onClose();
    }
  };
  const isDisabled = loading || newCategoryName.trim() === "";
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 bg-gray-600 bg-opacity-50 flex justify-center items-center z-50 p-3",
    },
    React.createElement(
      "div",
      {
        className: "bg-white p-4 rounded-lg shadow-xl max-w-xs w-full",
      },
      React.createElement(
        "h2",
        {
          className: "text-base font-bold mb-3",
        },
        "Pridať novú kategóriu",
      ),
      React.createElement(
        "div",
        {
          className: "mb-3",
        },
        React.createElement(
          "label",
          {
            className: "block text-gray-700 text-xs font-bold mb-1",
            htmlFor: "new-category-name",
          },
          "Názov kategórie",
        ),
        React.createElement("input", {
          type: "text",
          id: "new-category-name",
          className:
            "shadow appearance-none border rounded-lg w-full py-1.5 px-2 text-sm text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500",
          value: newCategoryName,
          onChange: (e) => setNewCategoryName(e.target.value),
          required: true,
          disabled: loading,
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
            className: getModalButtonClasses("bg-gray-300", loading),
            disabled: loading,
          },
          "Zrušiť",
        ),
        React.createElement(
          "button",
          {
            onClick: handleSubmit,
            className: getModalButtonClasses("bg-blue-500", isDisabled),
            disabled: isDisabled,
          },
          loading ? "Ukladám..." : "Pridať",
        ),
      ),
    ),
  );
}
function EditCategoryModal({
  show,
  onClose,
  onSaveCategory,
  loading,
  category,
  existingCategories,
}) {
  const [editedCategoryName, setEditedCategoryName] = React.useState(
    category ? category.name : "",
  );
  React.useEffect(() => {
    if (category) {
      setEditedCategoryName(category.name);
    }
  }, [category]);
  const categoryExists = React.useMemo(() => {
    if (!category) {
      return false;
    }
    const trimmedName = editedCategoryName.trim().toLowerCase();
    const currentCategoryId = category.id;
    if (!Array.isArray(existingCategories)) {
      return false;
    }
    return existingCategories.some(
      (cat) =>
        cat.id !== currentCategoryId && cat.name.toLowerCase() === trimmedName,
    );
  }, [editedCategoryName, existingCategories, category]);
  if (!show || !category) return null;
  const handleSubmit = () => {
    if (editedCategoryName.trim() === "") {
      showLocalNotification("Prosím vyplňte názov kategórie.", "error");
      return;
    }
    onSaveCategory(category.id, editedCategoryName);
  };
  const isDisabled =
    loading || editedCategoryName.trim() === "" || categoryExists;
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 bg-gray-600 bg-opacity-50 flex justify-center items-center z-50 p-3",
    },
    React.createElement(
      "div",
      {
        className: "bg-white p-4 rounded-lg shadow-xl max-w-xs w-full",
      },
      React.createElement(
        "h2",
        {
          className: "text-base font-bold mb-3",
        },
        `Upraviť kategóriu: ${category.name}`,
      ),
      React.createElement(
        "div",
        {
          className: "mb-3",
        },
        React.createElement(
          "label",
          {
            className: "block text-gray-700 text-xs font-bold mb-1",
            htmlFor: "edit-category-name",
          },
          "Nový názov kategórie",
        ),
        React.createElement("input", {
          type: "text",
          id: "edit-category-name",
          className:
            "shadow appearance-none border rounded-lg w-full py-1.5 px-2 text-sm text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500",
          value: editedCategoryName,
          onChange: (e) => setEditedCategoryName(e.target.value),
          required: true,
          disabled: loading,
        }),
        categoryExists &&
          React.createElement(
            "p",
            {
              className: "text-red-500 text-[10px] italic mt-1",
            },
            `Kategória s názvom ${editedCategoryName.trim()} už existuje.`,
          ),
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
            className: getModalButtonClasses("bg-gray-300", loading),
            disabled: loading,
          },
          "Zrušiť",
        ),
        React.createElement(
          "button",
          {
            onClick: handleSubmit,
            className: getModalButtonClasses("bg-blue-500", isDisabled),
            disabled: isDisabled,
          },
          loading ? "Ukladám..." : "Uložiť",
        ),
      ),
    ),
  );
}
function ConfirmationModal({ show, message, onConfirm, onCancel, loading }) {
  if (!show) return null;
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 bg-gray-600 bg-opacity-50 flex justify-center items-center z-50 p-3",
    },
    React.createElement(
      "div",
      {
        className: "bg-white p-4 rounded-lg shadow-xl max-w-xs w-full",
      },
      React.createElement(
        "h2",
        {
          className: "text-base font-bold mb-2 text-center",
        },
        "Potvrdenie",
      ),
      React.createElement(
        "p",
        {
          className: "mb-4 text-center text-sm",
        },
        message,
      ),
      React.createElement(
        "div",
        {
          className: "flex justify-center space-x-2",
        },
        React.createElement(
          "button",
          {
            onClick: onCancel,
            className: getModalButtonClasses("bg-gray-300", loading),
            disabled: loading,
          },
          "Zrušiť",
        ),
        React.createElement(
          "button",
          {
            onClick: onConfirm,
            className: getModalButtonClasses("bg-red-500", loading),
            disabled: loading,
          },
          loading ? "Potvrdzujem..." : "Potvrdiť",
        ),
      ),
    ),
  );
}
function AddCategoriesApp() {
  const auth = getAuth();
  const db = getFirestore();
  const [user, setUser] = React.useState(null);
  const [userProfileData, setUserProfileData] = React.useState(null);
  const [isAuthReady, setIsAuthReady] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [categories, setCategories] = React.useState([]);
  const [showAddCategoryModal, setShowAddCategoryModal] = React.useState(false);
  const [showEditCategoryModal, setShowEditCategoryModal] =
    React.useState(false);
  const [categoryToEdit, setCategoryToEdit] = React.useState(null);
  const [showConfirmDeleteModal, setShowConfirmDeleteModal] =
    React.useState(false);
  const [categoryToDelete, setCategoryToDelete] = React.useState(null);
  const [registrationStartDate, setRegistrationStartDate] =
    React.useState(null);
  const [privateData, setPrivateData] = React.useState({});
  const [currentTime, setCurrentTime] = React.useState(new Date());
  const appId = typeof __app_id !== "undefined" ? __app_id : "default-app-id";
  React.useEffect(() => {
    const unsubscribeAuth = auth.onAuthStateChanged((currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
      if (!currentUser) {
        window.location.href = "login";
      }
    });
    const handleGlobalDataUpdated = (event) => {
      setUserProfileData(event.detail);
      if (window.hideGlobalLoader) {
        window.hideGlobalLoader();
      }
    };
    window.addEventListener("globalDataUpdated", handleGlobalDataUpdated);
    if (window.isGlobalAuthReady) {
      setIsAuthReady(true);
      setUser(auth.currentUser);
      if (window.globalUserProfileData) {
        setUserProfileData(window.globalUserProfileData);
        if (window.hideGlobalLoader) {
          window.hideGlobalLoader();
        }
      }
    }
    return () => {
      unsubscribeAuth();
      window.removeEventListener("globalDataUpdated", handleGlobalDataUpdated);
    };
  }, []);
  React.useEffect(() => {
    let unsubscribeUserDoc;
    if (user && db && isAuthReady) {
      setLoading(true);
      try {
        const userDocRef = doc(db, "users", user.uid);
        unsubscribeUserDoc = onSnapshot(
          userDocRef,
          (docSnapshot) => {
            if (docSnapshot.exists()) {
              const userData = docSnapshot.data();
              setUserProfileData(userData);
              setLoading(false);
              if (userData.role !== "admin") {
                window.location.href = "logged-in-my-data";
              }
            } else {
              showLocalNotification(
                "Chyba: Používateľský profil sa nenašiel.",
                "error",
              );
              setLoading(false);
              auth.signOut();
              setUser(null);
              setUserProfileData(null);
            }
          },
          (error) => {
            showLocalNotification(
              `Chyba pri načítaní používateľských dát: ${error.message}`,
              "error",
            );
            setLoading(false);
            auth.signOut();
            setUser(null);
            setUserProfileData(null);
          },
        );
      } catch (e) {
        showLocalNotification(
          `Chyba pri nastavovaní poslucháča: ${e.message}`,
          "error",
        );
        setLoading(false);
      }
    } else if (isAuthReady && user === null) {
      setLoading(false);
      setUserProfileData(null);
    }
    return () => {
      if (unsubscribeUserDoc) {
        unsubscribeUserDoc();
      }
    };
  }, [user, db, isAuthReady, auth]);
  React.useEffect(() => {
    let unsubscribePrivate;
    if (user && db && isAuthReady) {
      const privateDocRef = doc(db, "usersprivate", user.uid);
      unsubscribePrivate = onSnapshot(
        privateDocRef,
        (docSnap) => {
          setPrivateData(docSnap.exists() ? docSnap.data() : {});
        },
        () => setPrivateData({}),
      );
    }
    return () => {
      if (unsubscribePrivate) unsubscribePrivate();
    };
  }, [user, db, isAuthReady]);
  React.useEffect(() => {
    let unsubscribeRegistration;
    if (db) {
      const registrationDocRef = doc(db, "settings", "registration");
      unsubscribeRegistration = onSnapshot(
        registrationDocRef,
        (docSnapshot) => {
          if (docSnapshot.exists()) {
            const data = docSnapshot.data();
            setRegistrationStartDate(data.registrationStartDate || null);
          } else {
            setRegistrationStartDate(null);
          }
        },
        (error) => {
          showLocalNotification(
            `Chyba pri načítaní dátumu registrácie: ${error.message}`,
            "error",
          );
          setRegistrationStartDate(null);
        },
      );
    }
    return () => {
      if (unsubscribeRegistration) {
        unsubscribeRegistration();
      }
    };
  }, [db]);
  React.useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  const areAllButtonsDisabledByDate = React.useMemo(() => {
    if (
      !registrationStartDate ||
      typeof registrationStartDate.seconds === "undefined"
    ) {
      return false;
    }
    const startDate = new Date(registrationStartDate.seconds * 1000);
    return currentTime >= startDate;
  }, [registrationStartDate, currentTime]);
  const getCategoriesDocRef = React.useCallback(() => {
    if (!db) return null;
    return doc(db, "settings", "categories");
  }, [db]);
  React.useEffect(() => {
    let unsubscribeCategories;
    const categoriesDocRef = getCategoriesDocRef();
    if (
      db &&
      userProfileData &&
      userProfileData.role === "admin" &&
      categoriesDocRef
    ) {
      setLoading(true);
      try {
        unsubscribeCategories = onSnapshot(
          categoriesDocRef,
          (docSnapshot) => {
            if (docSnapshot.exists()) {
              const data = docSnapshot.data();
              let fetchedCategories = Object.entries(data).map(
                ([id, categoryValue]) => {
                  let name = "";
                  if (
                    typeof categoryValue === "object" &&
                    categoryValue !== null &&
                    categoryValue.name
                  ) {
                    name = categoryValue.name;
                  } else if (typeof categoryValue === "string") {
                    name = categoryValue;
                  } else {
                    name = `Neznáma kategória (${id})`;
                  }
                  return {
                    id,
                    name,
                  };
                },
              );
              fetchedCategories.sort((a, b) => {
                const nameA = a.name.toLowerCase();
                const nameB = b.name.toLowerCase();
                const numA = parseFloat(nameA);
                const numB = parseFloat(nameB);
                if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
                if (nameA < nameB) return -1;
                if (nameA > nameB) return 1;
                return 0;
              });
              setCategories(fetchedCategories);
            } else {
              setCategories([]);
            }
            setLoading(false);
          },
          (error) => {
            showLocalNotification(
              `Chyba pri načítaní kategórií: ${error.message}`,
              "error",
            );
            setLoading(false);
          },
        );
      } catch (e) {
        showLocalNotification(
          `Chyba pri nastavovaní poslucháča: ${e.message}`,
          "error",
        );
        setLoading(false);
      }
    } else {
      setCategories([]);
    }
    return () => {
      if (unsubscribeCategories) {
        unsubscribeCategories();
      }
    };
  }, [db, userProfileData, getCategoriesDocRef]);
  const sendAdminNotification = async (notificationData) => {
    if (!db) return;
    try {
      const notificationsCollectionRef = collection(db, "notifications");
      const userEmail = privateData?.email || "";
      const currentTimestamp = new Date().toISOString();
      const changesToAdd = [];
      if (notificationData.type === "create") {
        changesToAdd.push(
          `Vytvorenie kategórie: '''${notificationData.data.newCategoryName}'`,
        );
      } else if (notificationData.type === "edit") {
        const { originalCategoryName, newCategoryName } = notificationData.data;
        if (originalCategoryName !== newCategoryName) {
          changesToAdd.push(
            `Zmena názvu kategórie: z '${originalCategoryName}' na '${newCategoryName}'`,
          );
        }
      } else if (notificationData.type === "delete") {
        changesToAdd.push(
          `Zmazanie kategórie: '''${notificationData.data.categoryName}'`,
        );
      }
      if (changesToAdd.length > 0) {
        await addDoc(notificationsCollectionRef, {
          userEmail: userEmail,
          timestamp: currentTimestamp,
          changes: arrayUnion(...changesToAdd),
        });
      }
    } catch (e) {
      showLocalNotification(
        `Chyba pri ukladaní notifikácie: ${e.message}`,
        "error",
      );
    }
  };
  const handleAddCategorySubmit = async (categoryName) => {
    if (!db || !user || !userProfileData || userProfileData.role !== "admin") {
      showLocalNotification("Nemáte oprávnenie.", "error");
      return false;
    }
    const trimmed = categoryName.trim();
    if (trimmed === "") {
      showLocalNotification("Názov nemôže byť prázdny.", "error");
      return false;
    }
    setLoading(true);
    try {
      const categoriesDocRef = getCategoriesDocRef();
      if (!categoriesDocRef) throw new Error("Chýba referencia.");
      const docSnapshot = await getDoc(categoriesDocRef);
      const currentCategoriesData = docSnapshot.exists()
        ? docSnapshot.data()
        : {};
      if (
        Object.values(currentCategoriesData).some(
          (cat) =>
            (
              (typeof cat === "object" && cat !== null && cat.name) ||
              ""
            ).toLowerCase() === trimmed.toLowerCase(),
        )
      ) {
        showLocalNotification(`Kategória "${trimmed}" už existuje.`, "error");
        setLoading(false);
        return false;
      }
      const newFieldId = doc(collection(db, "settings")).id;
      await setDoc(
        categoriesDocRef,
        {
          [newFieldId]: {
            name: trimmed,
          },
        },
        {
          merge: true,
        },
      );
      showLocalNotification(`Kategória "${trimmed}" pridaná.`, "success");
      await sendAdminNotification({
        type: "create",
        data: {
          newCategoryName: trimmed,
        },
      });
      return true;
    } catch (e) {
      showLocalNotification(`Chyba: ${e.message}`, "error");
      return false;
    } finally {
      setLoading(false);
    }
  };
  const handleEditCategorySubmit = async (categoryId, newName) => {
    if (!db || !user || !userProfileData || userProfileData.role !== "admin") {
      showLocalNotification("Nemáte oprávnenie.", "error");
      return;
    }
    const trimmed = newName.trim();
    if (trimmed === "") {
      showLocalNotification("Názov nemôže byť prázdny.", "error");
      return;
    }
    setLoading(true);
    try {
      const categoriesDocRef = getCategoriesDocRef();
      if (!categoriesDocRef) throw new Error("Chýba referencia.");
      const docSnapshot = await getDoc(categoriesDocRef);
      const currentCategoriesData = docSnapshot.exists()
        ? docSnapshot.data()
        : {};
      if (
        Object.entries(currentCategoriesData).some(
          ([id, catData]) =>
            (
              (typeof catData === "object" &&
                catData !== null &&
                catData.name) ||
              ""
            ).toLowerCase() === trimmed.toLowerCase() && id !== categoryId,
        )
      ) {
        showLocalNotification(`Kategória "${trimmed}" už existuje.`, "error");
        setLoading(false);
        return;
      }
      const originalCategoryName = currentCategoriesData[categoryId].name;
      await setDoc(
        categoriesDocRef,
        {
          [categoryId]: {
            name: trimmed,
          },
        },
        {
          merge: true,
        },
      );
      showLocalNotification("Kategória aktualizovaná!", "success");
      setShowEditCategoryModal(false);
      setCategoryToEdit(null);
      await sendAdminNotification({
        type: "edit",
        data: {
          originalCategoryName,
          newCategoryName: trimmed,
        },
      });
    } catch (e) {
      showLocalNotification(`Chyba: ${e.message}`, "error");
    } finally {
      setLoading(false);
    }
  };
  const confirmDeleteCategory = (category) => {
    setCategoryToDelete(category);
    setShowConfirmDeleteModal(true);
  };
  const handleDeleteCategory = async () => {
    if (
      !db ||
      !user ||
      !userProfileData ||
      userProfileData.role !== "admin" ||
      !categoryToDelete
    ) {
      showLocalNotification("Nemáte oprávnenie.", "error");
      return;
    }
    setLoading(true);
    setShowConfirmDeleteModal(false);
    try {
      const categoriesDocRef = getCategoriesDocRef();
      if (!categoriesDocRef) throw new Error("Chýba referencia.");
      await setDoc(
        categoriesDocRef,
        {
          [categoryToDelete.id]: deleteField(),
        },
        {
          merge: true,
        },
      );
      showLocalNotification(
        `Kategória "${categoryToDelete.name}" zmazaná.`,
        "success",
      );
      await sendAdminNotification({
        type: "delete",
        data: {
          categoryName: categoryToDelete.name,
        },
      });
      setCategoryToDelete(null);
    } catch (e) {
      showLocalNotification(`Chyba: ${e.message}`, "error");
    } finally {
      setLoading(false);
    }
  };
  if (!isAuthReady || !userProfileData) {
    return null;
  }
  return React.createElement(
    "div",
    {
      className: "w-full bg-gray-100 flex flex-col items-center font-inter",
    },
    React.createElement(AddCategoryModal, {
      show: showAddCategoryModal,
      onClose: () => setShowAddCategoryModal(false),
      onAddCategory: handleAddCategorySubmit,
      loading: loading,
    }),
    React.createElement(EditCategoryModal, {
      show: showEditCategoryModal,
      onClose: () => {
        setShowEditCategoryModal(false);
        setCategoryToEdit(null);
      },
      onSaveCategory: handleEditCategorySubmit,
      loading: loading,
      category: categoryToEdit,
      existingCategories: categories,
    }),
    React.createElement(ConfirmationModal, {
      show: showConfirmDeleteModal,
      message: categoryToDelete
        ? `Naozaj chcete zmazať kategóriu "${categoryToDelete.name}"?`
        : "",
      onConfirm: handleDeleteCategory,
      onCancel: () => {
        setShowConfirmDeleteModal(false);
        setCategoryToDelete(null);
      },
      loading: loading,
    }),
    React.createElement(
      "div",
      {
        className: "w-full max-w-md p-2",
      },
      React.createElement(
        "div",
        {
          className: "bg-white p-4 rounded-lg shadow-xl w-full",
        },
        React.createElement(
          "h1",
          {
            className: "text-xl font-bold text-center text-gray-800 mb-3",
          },
          "Vytvorenie kategórií",
        ),
        categories.length === 0 && !loading
          ? React.createElement(
              "p",
              {
                className: "text-center text-gray-600 text-sm",
              },
              "Žiadne kategórie.",
            )
          : React.createElement(
              "div",
              {
                className: "overflow-x-auto",
              },
              React.createElement(
                "table",
                {
                  className: "min-w-full bg-white rounded-lg shadow-md",
                },
                React.createElement(
                  "thead",
                  null,
                  React.createElement(
                    "tr",
                    {
                      className:
                        "w-full bg-gray-200 text-gray-600 uppercase text-[11px] leading-normal",
                    },
                    React.createElement(
                      "th",
                      {
                        scope: "col",
                        className: "py-2 px-3 text-left",
                      },
                      "Názov",
                    ),
                    React.createElement(
                      "th",
                      {
                        scope: "col",
                        className: "py-2 px-3 text-center",
                      },
                      "Akcie",
                    ),
                  ),
                ),
                React.createElement(
                  "tbody",
                  {
                    className: "text-gray-600 text-xs font-light",
                  },
                  categories.map((cat) =>
                    React.createElement(
                      "tr",
                      {
                        key: cat.id,
                        className: "border-b border-gray-200 hover:bg-gray-100",
                      },
                      React.createElement(
                        "td",
                        {
                          className:
                            "py-2 px-3 text-left break-words max-w-[140px]",
                        },
                        cat.name,
                      ),
                      React.createElement(
                        "td",
                        {
                          className: "py-2 px-2 text-center",
                        },
                        React.createElement(
                          "div",
                          {
                            className: "flex items-center justify-center gap-1",
                          },
                          React.createElement(
                            "button",
                            {
                              onClick: () => {
                                setCategoryToEdit(cat);
                                setShowEditCategoryModal(true);
                              },
                              className: getTableButtonClasses(
                                "bg-yellow-500",
                                loading || areAllButtonsDisabledByDate,
                              ),
                              disabled: loading || areAllButtonsDisabledByDate,
                            },
                            "Upraviť",
                          ),
                          React.createElement(
                            "button",
                            {
                              onClick: () => confirmDeleteCategory(cat),
                              className: getTableButtonClasses(
                                "bg-red-500",
                                loading || areAllButtonsDisabledByDate,
                              ),
                              disabled: loading || areAllButtonsDisabledByDate,
                            },
                            "Zmazať",
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
      ),
    ),
    React.createElement(
      "button",
      {
        className: `fixed bottom-8 right-8 z-40 w-16 h-16 flex items-center justify-center rounded-full text-4xl font-bold shadow-2xl transition-colors duration-200 focus:outline-none focus:ring-4 ${loading || areAllButtonsDisabledByDate ? "bg-white border border-green-500 text-green-500 opacity-50 cursor-not-allowed hover:cursor-not-allowed focus:ring-green-300" : "bg-green-600 hover:bg-green-700 text-white focus:ring-green-300"}`,
        onClick: () => setShowAddCategoryModal(true),
        disabled: loading || areAllButtonsDisabledByDate,
      },
      "+",
    ),
  );
}
window.AddCategoriesApp = AddCategoriesApp;
