import {
  doc,
  getDoc,
  onSnapshot,
  updateDoc,
  addDoc,
  collection,
  Timestamp,
  getDocs,
  setDoc,
  arrayUnion,
  arrayRemove,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
const { useState, useEffect, useRef, useSyncExternalStore, useCallback } =
  React;
const createGroupChangeNotification = async (
  actionType,
  changesArray,
  groupData,
) => {
  if (!window.db || !changesArray?.length) return;
  try {
    const auth = window.auth;
    const currentUser = auth?.currentUser;
    let currentUserEmail = null;
    if (currentUser) {
      const userPrivateRef = doc(window.db, "usersprivate", currentUser.uid);
      const privateSnap = await getDoc(userPrivateRef);
      if (privateSnap.exists()) {
        currentUserEmail = privateSnap.data().email || null;
      }
    }
    await addDoc(collection(window.db, "notifications"), {
      userEmail: currentUserEmail || "",
      performedBy: currentUserEmail || null,
      changes: changesArray,
      timestamp: Timestamp.now(),
      actionType: actionType,
      relatedCategoryId: groupData.categoryId || null,
      relatedCategoryName: groupData.categoryName || null,
      relatedGroupName: groupData.groupName || null,
      relatedGroupType: groupData.groupType || null,
    });
  } catch (err) {}
};
const loadAndLogAllUsersData = async () => {
  try {
    const usersCollectionRef = collection(window.db, "users");
    const querySnapshot = await getDocs(usersCollectionRef);
    let allTeams = [];
    querySnapshot.forEach((docSnap) => {
      const userData = docSnap.data();
      const teams = userData.teams || {};
      Object.keys(teams).forEach((categoryId) => {
        const teamsInCategory = teams[categoryId] || [];
        teamsInCategory.forEach((team) => {
          const teamName = team.teamName || "Názov tímu neznámy";
          const groupName = team.groupName || "Skupina neznáma";
          allTeams.push({
            category: categoryId,
            teamName: teamName,
            groupName: groupName,
            userId: docSnap.id,
            userName:
              `${userData.firstName || ""} ${userData.lastName || ""}`.trim(),
          });
        });
      });
    });
    allTeams.sort((a, b) => {
      if (a.category !== b.category) {
        return a.category.localeCompare(b.category);
      }
      return a.teamName.localeCompare(b.teamName);
    });
    const teamsByCategory = {};
    allTeams.forEach((team) => {
      if (!teamsByCategory[team.category]) {
        teamsByCategory[team.category] = [];
      }
      teamsByCategory[team.category].push(team);
    });
    return {
      querySnapshot,
      allTeams,
      teamsByCategory,
    };
  } catch (error) {
    window.showGlobalNotification(
      "Nastala chyba pri načítavaní údajov z databázy.",
      "error",
    );
    throw error;
  }
};
const loadAndLogSuperstructureTeams = async () => {
  try {
    const superstructureDocRef = doc(
      window.db,
      "settings",
      "superstructureGroups",
    );
    const docSnap = await getDoc(superstructureDocRef);
    if (!docSnap.exists()) {
      const altSuperstructureDocRef = doc(
        window.db,
        "settings",
        "superstructureGroups",
      );
      const altDocSnap = await getDoc(altSuperstructureDocRef);
      if (!altDocSnap.exists()) {
        return [];
      }
      return processSuperstructureData(altDocSnap.data());
    }
    return processSuperstructureData(docSnap.data());
  } catch (error) {
    window.showGlobalNotification(
      "Nastala chyba pri načítavaní superštruktúrových tímov.",
      "error",
    );
    return [];
  }
};
const processSuperstructureData = (superstructureData) => {
  let allSuperstructureTeams = [];
  Object.keys(superstructureData).forEach((categoryId) => {
    const categoryData = superstructureData[categoryId];
    if (Array.isArray(categoryData)) {
      categoryData.forEach((teamItem, index) => {
        if (typeof teamItem === "object" && teamItem !== null) {
          const teamName =
            teamItem.teamName || teamItem.name || `Tím ${index + 1}`;
          const groupName =
            teamItem.groupName || teamItem.group || "Skupina neznáma";
          const order = teamItem.order || teamItem.position || index + 1;
          allSuperstructureTeams.push({
            category: categoryId,
            teamName: teamName,
            groupName: groupName,
            order: order,
            allFields: teamItem,
          });
        }
      });
    } else if (typeof categoryData === "object" && categoryData !== null) {
      Object.keys(categoryData).forEach((key) => {
        const item = categoryData[key];
        if (typeof item === "object" && item !== null) {
          const teamName = item.teamName || item.name || key;
          const groupName = item.groupName || item.group || "Skupina neznáma";
          const order = item.order || item.position || 0;
          allSuperstructureTeams.push({
            category: categoryId,
            subCategory: key,
            teamName: teamName,
            groupName: groupName,
            order: order,
            allFields: item,
          });
        }
      });
    }
  });
  allSuperstructureTeams.sort((a, b) => {
    if (a.category !== b.category) {
      return a.category.localeCompare(b.category);
    }
    if (a.subCategory !== b.subCategory) {
      return (a.subCategory || "").localeCompare(b.subCategory || "");
    }
    if (a.order !== b.order) {
      return a.order - b.order;
    }
    return a.teamName.localeCompare(b.teamName);
  });
  return allSuperstructureTeams;
};
const setupRealTimeUsersListener = () => {
  try {
    const usersCollectionRef = collection(window.db, "users");
    const unsubscribe = onSnapshot(
      usersCollectionRef,
      (snapshot) => {
        let newTeams = [];
        snapshot.forEach((docSnap) => {
          const userData = docSnap.data();
          const teams = userData.teams || {};
          Object.keys(teams).forEach((categoryId) => {
            const teamsInCategory = teams[categoryId] || [];
            teamsInCategory.forEach((team) => {
              const teamName = team.teamName || "Názov tímu neznámy";
              const groupName = team.groupName || "Skupina neznáma";
              newTeams.push({
                category: categoryId,
                teamName: teamName,
                groupName: groupName,
                userId: docSnap.id,
              });
            });
          });
        });
        newTeams.sort((a, b) => {
          if (a.category !== b.category) {
            return a.category.localeCompare(b.category);
          }
          return a.teamName.localeCompare(b.teamName);
        });
      },
      (error) => {},
    );
    return unsubscribe;
  } catch (error) {}
};
window.showGlobalNotification = (message, type = "success") => {
  let notificationElement = document.getElementById("global-notification");
  if (!notificationElement) {
    notificationElement = document.createElement("div");
    notificationElement.id = "global-notification";
    notificationElement.className =
      "fixed top-4 left-1/2 -translate-x-1/2 px-4 py-3 rounded-lg shadow-xl z-[99999] opacity-0 transition-opacity duration-300 text-sm max-w-[90vw] text-center";
    document.body.appendChild(notificationElement);
  }
  const baseClasses =
    "fixed top-4 left-1/2 -translate-x-1/2 px-4 py-3 rounded-lg shadow-xl z-[99999] transition-all duration-500 ease-in-out transform text-sm max-w-[90vw] text-center";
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
};
const EditGroupModal = ({
  isVisible,
  onClose,
  groupToEdit,
  categoryId,
  existingGroups,
  onUpdate,
  categories,
}) => {
  const [groupName, setGroupName] = useState("");
  const [groupType, setGroupType] = useState("základná skupina");
  const [nameError, setNameError] = useState("");
  const [allFieldsFilled, setAllFieldsFilled] = useState(false);
  const handleGroupNameChange = (e) => {
    const input = e.target.value;
    if (input === "") {
      setGroupName("");
      return;
    }
    const lastChar = input.charAt(input.length - 1);
    if (/^[A-Za-z]$/.test(lastChar)) {
      const upperChar = lastChar.toUpperCase();
      setGroupName(`skupina ${upperChar}`);
    }
  };
  useEffect(() => {
    const fieldsFilled = groupName.trim() !== "" && groupType !== "";
    setAllFieldsFilled(fieldsFilled);
  }, [groupName, groupType]);
  useEffect(() => {
    if (groupToEdit) {
      setGroupName(groupToEdit.name);
      setGroupType(groupToEdit.type);
      setNameError("");
    }
  }, [groupToEdit]);
  const isButtonDisabled = !allFieldsFilled || !!nameError;
  const checkGroupNameDuplicate = () => {
    if (!categoryId || !groupName) {
      setNameError("");
      return false;
    }
    const groupsInCategory = existingGroups[categoryId] || [];
    const isDuplicate = groupsInCategory.some(
      (group) =>
        group.name.toLowerCase() === groupName.toLowerCase() &&
        group.name.toLowerCase() !== groupToEdit.name.toLowerCase(),
    );
    if (isDuplicate) {
      setNameError("Názov skupiny už v tejto kategórii existuje.");
      return true;
    } else {
      setNameError("");
      return false;
    }
  };
  useEffect(() => {
    if (groupName && categoryId && groupToEdit) {
      checkGroupNameDuplicate();
    } else {
      setNameError("");
    }
  }, [groupName, categoryId, groupToEdit]);
  if (!isVisible || !groupToEdit) return null;
  const handleUpdateGroup = async () => {
    if (!groupName || !groupType) {
      window.showGlobalNotification("Prosím, vyplňte všetky polia.", "error");
      return;
    }
    const isDuplicate = checkGroupNameDuplicate();
    if (isDuplicate) {
      return;
    }
    try {
      const groupsDocRef = doc(window.db, "settings", "groups");
      const newGroup = {
        name: groupName,
        type: groupType,
      };
      const categoryName =
        categories && categories.find
          ? categories.find((c) => c.id === categoryId)?.name || categoryId
          : categoryId;
      const oldGroupName = groupToEdit.name;
      const oldGroupType = groupToEdit.type;
      await updateDoc(groupsDocRef, {
        [categoryId]: arrayRemove(groupToEdit),
      });
      await updateDoc(groupsDocRef, {
        [categoryId]: arrayUnion(newGroup),
      });
      const changesList = [];
      changesList.push(`Úprava skupiny v kategórii '''${categoryName}'`);
      changesList.push(`Názov: z '${oldGroupName}' na '${groupName}'`);
      changesList.push(`Typ: z '${oldGroupType}' na '${groupType}'`);
      if (oldGroupName === groupName && oldGroupType === groupType) {
        changesList.length = 0;
        changesList.push(
          `Skupina v kategórii '''${categoryName}' bola upravená`,
        );
        changesList.push(`Názov skupiny '''${groupName}'`);
        changesList.push(`Typ skupiny '''${groupType}'`);
      }
      await createGroupChangeNotification("group_updated", changesList, {
        categoryId: categoryId,
        categoryName: categoryName,
        groupName: groupName,
        oldGroupName: oldGroupName,
        groupType: groupType,
        oldGroupType: oldGroupType,
      });
      window.showGlobalNotification("Skupina bola aktualizovaná.", "success");
      onClose();
      onUpdate();
    } catch (e) {
      window.showGlobalNotification(
        "Nastala chyba pri aktualizácii skupiny.",
        "error",
      );
    }
  };
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-start sm:items-center z-50 px-3 py-4",
    },
    React.createElement(
      "div",
      {
        className:
          "relative p-4 sm:p-5 border w-full max-w-sm sm:max-w-md shadow-lg rounded-md bg-white my-auto",
      },
      React.createElement(
        "div",
        {
          className: "mt-1 sm:mt-3 text-center",
        },
        React.createElement(
          "h3",
          {
            className: "text-lg leading-6 font-medium text-gray-900",
          },
          "Upraviť skupinu",
        ),
        React.createElement(
          "div",
          {
            className: "mt-2 px-1 sm:px-4 py-3",
          },
          React.createElement(
            "div",
            {
              className: "mb-4",
            },
            React.createElement(
              "label",
              {
                className:
                  "block text-sm font-medium text-gray-700 mb-1 text-left",
              },
              "Názov skupiny",
            ),
            React.createElement("input", {
              type: "text",
              className: `mt-1 block w-full pl-3 pr-3 py-3 text-base border ${nameError ? "border-red-500 focus:ring-red-500 focus:border-red-500" : "border-gray-300 focus:ring-indigo-500 focus:border-indigo-500"} rounded-md shadow-sm focus:outline-none`,
              value: groupName,
              onChange: handleGroupNameChange,
              placeholder: "Zadajte písmeno (A, B, C...)",
            }),
            React.createElement(
              "p",
              {
                className: "mt-1 text-xs sm:text-sm text-gray-500 text-left",
              },
              groupName ? groupName : "Názov skupiny bude skupina X",
            ),
            nameError &&
              React.createElement(
                "p",
                {
                  className: "mt-1 text-xs sm:text-sm text-red-600 text-left",
                },
                nameError,
              ),
          ),
          React.createElement(
            "div",
            {
              className: "mb-4",
            },
            React.createElement(
              "label",
              {
                className:
                  "block text-sm font-medium text-gray-700 mb-1 text-left",
              },
              "Typ skupiny",
            ),
            React.createElement(
              "select",
              {
                className:
                  "mt-1 block w-full pl-3 pr-10 py-3 text-base border border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 rounded-md",
                value: groupType,
                onChange: (e) => setGroupType(e.target.value),
              },
              React.createElement(
                "option",
                {
                  value: "základná skupina",
                },
                "Základná skupina",
              ),
              React.createElement(
                "option",
                {
                  value: "nadstavbová skupina",
                },
                "Nadstavbová skupina",
              ),
            ),
          ),
        ),
        React.createElement(
          "div",
          {
            className:
              "items-center px-1 sm:px-4 py-3 flex flex-col-reverse gap-2 sm:flex-row-reverse sm:gap-0",
          },
          React.createElement(
            "button",
            {
              className: `w-full px-4 py-3 text-base font-medium rounded-md shadow-sm focus:outline-none focus:ring-2 sm:ml-3 sm:flex-1 ${isButtonDisabled ? "bg-white text-blue-500 border border-blue-500 cursor-not-allowed" : "bg-blue-500 hover:bg-blue-700 text-white focus:ring-blue-500"}`,
              onClick: handleUpdateGroup,
              disabled: isButtonDisabled,
            },
            "Aktualizovať",
          ),
          React.createElement(
            "button",
            {
              className:
                "w-full px-4 py-3 bg-gray-500 text-white text-base font-medium rounded-md shadow-sm hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 sm:flex-1",
              onClick: onClose,
            },
            "Zrušiť",
          ),
        ),
      ),
    ),
  );
};
const DeleteConfirmationModal = ({
  isVisible,
  onClose,
  onConfirm,
  groupName,
}) => {
  if (!isVisible) return null;
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-start sm:items-center z-50 px-3 py-4",
    },
    React.createElement(
      "div",
      {
        className:
          "relative p-4 sm:p-5 border w-full max-w-sm shadow-lg rounded-md bg-white my-auto",
      },
      React.createElement(
        "div",
        {
          className: "mt-1 sm:mt-3 text-center",
        },
        React.createElement(
          "h3",
          {
            className: "text-lg leading-6 font-medium text-gray-900",
          },
          "Potvrdiť zmazanie",
        ),
        React.createElement(
          "div",
          {
            className: "mt-2 px-1 sm:px-4 py-3",
          },
          React.createElement(
            "p",
            {
              className: "text-sm text-gray-500 break-words",
            },
            `Naozaj chcete zmazať skupinu "${groupName}"?`,
          ),
        ),
        React.createElement(
          "div",
          {
            className:
              "items-center px-1 sm:px-4 py-3 flex flex-col-reverse gap-2 sm:flex-row-reverse sm:gap-0",
          },
          React.createElement(
            "button",
            {
              className:
                "w-full px-4 py-3 bg-red-500 text-white text-base font-medium rounded-md shadow-sm hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 sm:ml-3 sm:flex-1",
              onClick: onConfirm,
            },
            "Zmazať",
          ),
          React.createElement(
            "button",
            {
              className:
                "w-full px-4 py-3 bg-gray-500 text-white text-base font-medium rounded-md shadow-sm hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 sm:flex-1",
              onClick: onClose,
            },
            "Zrušiť",
          ),
        ),
      ),
    ),
  );
};
const CreateGroupModal = ({
  isVisible,
  onClose,
  categories,
  existingGroups,
}) => {
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupType, setGroupType] = useState("základná skupina");
  const [nameError, setNameError] = useState("");
  const [allFieldsFilled, setAllFieldsFilled] = useState(false);
  const handleGroupNameChange = (e) => {
    const input = e.target.value;
    if (input === "") {
      setGroupName("");
      return;
    }
    const lastChar = input.charAt(input.length - 1);
    if (/^[A-Za-z]$/.test(lastChar)) {
      const upperChar = lastChar.toUpperCase();
      setGroupName(`skupina ${upperChar}`);
    }
  };
  const checkGroupNameDuplicate = useCallback(() => {
    if (!selectedCategoryId || !groupName) {
      setNameError("");
      return false;
    }
    const groupsInCategory = existingGroups[selectedCategoryId] || [];
    const isDuplicate = groupsInCategory.some(
      (group) => group.name.toLowerCase() === groupName.toLowerCase(),
    );
    if (isDuplicate) {
      setNameError("Názov skupiny už v tejto kategórii existuje.");
      return true;
    } else {
      setNameError("");
      return false;
    }
  }, [selectedCategoryId, groupName, existingGroups]);
  const isButtonDisabled = !allFieldsFilled || !!nameError;
  useEffect(() => {
    const fieldsFilled =
      selectedCategoryId !== "" && groupName !== "" && groupType !== "";
    setAllFieldsFilled(fieldsFilled);
  }, [selectedCategoryId, groupName, groupType]);
  useEffect(() => {
    if (groupName && selectedCategoryId) {
      checkGroupNameDuplicate();
    } else {
      setNameError("");
    }
  }, [groupName, selectedCategoryId, checkGroupNameDuplicate]);
  useEffect(() => {
    if (!isVisible) {
      setSelectedCategoryId("");
      setGroupName("");
      setGroupType("základná skupina");
      setNameError("");
    }
  }, [isVisible]);
  if (!isVisible) return null;
  const handleCreateGroup = async () => {
    if (!selectedCategoryId || !groupName || !groupType) {
      window.showGlobalNotification("Prosím, vyplňte všetky polia.", "error");
      return;
    }
    const isDuplicate = checkGroupNameDuplicate();
    if (isDuplicate) {
      return;
    }
    try {
      const groupsDocRef = doc(window.db, "settings", "groups");
      const newGroup = {
        name: groupName,
        type: groupType,
      };
      await updateDoc(groupsDocRef, {
        [selectedCategoryId]: arrayUnion(newGroup),
      });
      const categoryName =
        categories.find((c) => c.id === selectedCategoryId)?.name ||
        selectedCategoryId;
      await createGroupChangeNotification(
        "group_created",
        [
          `Vytvorená nová skupina: '${groupName} (${groupType})' v kategórii '${categoryName}'`,
        ],
        {
          categoryId: selectedCategoryId,
          categoryName: categoryName,
          groupName: groupName,
          groupType: groupType,
        },
      );
      window.showGlobalNotification("Skupina bola vytvorená.", "success");
      onClose();
    } catch (e) {
      if (e.code === "not-found") {
        const groupsDocRef = doc(window.db, "settings", "groups");
        const newGroup = {
          name: groupName,
          type: groupType,
        };
        await setDoc(groupsDocRef, {
          [selectedCategoryId]: [newGroup],
        });
        const categoryName =
          categories.find((c) => c.id === selectedCategoryId)?.name ||
          selectedCategoryId;
        await createGroupChangeNotification(
          "group_created",
          [
            `Vytvorená nová skupina: '${groupName} (${groupType})' v kategórii '${categoryName}'`,
          ],
          {
            categoryId: selectedCategoryId,
            categoryName: categoryName,
            groupName: groupName,
            groupType: groupType,
          },
        );
        window.showGlobalNotification("Skupina bola vytvorená.", "success");
        onClose();
      } else {
        window.showGlobalNotification(
          "Nastala chyba pri vytváraní skupiny.",
          "error",
        );
      }
    }
  };
  return React.createElement(
    "div",
    {
      className:
        "fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex justify-center items-start sm:items-center z-50 px-3 py-4",
    },
    React.createElement(
      "div",
      {
        className:
          "relative p-4 sm:p-5 border w-full max-w-sm sm:max-w-md shadow-lg rounded-md bg-white my-auto",
      },
      React.createElement(
        "div",
        {
          className: "mt-1 sm:mt-3 text-center",
        },
        React.createElement(
          "h3",
          {
            className: "text-lg leading-6 font-medium text-gray-900",
          },
          "Vytvoriť novú skupinu",
        ),
        React.createElement(
          "div",
          {
            className: "mt-2 px-1 sm:px-4 py-3",
          },
          React.createElement(
            "div",
            {
              className: "mb-4",
            },
            React.createElement(
              "label",
              {
                className:
                  "block text-sm font-medium text-gray-700 mb-1 text-left",
              },
              "Kategória",
            ),
            React.createElement(
              "select",
              {
                className:
                  "mt-1 block w-full pl-3 pr-10 py-3 text-base border border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 rounded-md",
                value: selectedCategoryId,
                onChange: (e) => setSelectedCategoryId(e.target.value),
              },
              React.createElement(
                "option",
                {
                  value: "",
                },
                "Vyberte kategóriu",
              ),
              categories.map((category) =>
                React.createElement(
                  "option",
                  {
                    key: category.id,
                    value: category.id,
                  },
                  category.name,
                ),
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              className: "mb-4",
            },
            React.createElement(
              "label",
              {
                className:
                  "block text-sm font-medium text-gray-700 mb-1 text-left",
              },
              "Názov skupiny",
            ),
            React.createElement("input", {
              type: "text",
              className: `mt-1 block w-full pl-3 pr-3 py-3 text-base border ${nameError ? "border-red-500 focus:ring-red-500 focus:border-red-500" : "border-gray-300 focus:ring-indigo-500 focus:border-indigo-500"} rounded-md shadow-sm focus:outline-none`,
              value: groupName,
              onChange: handleGroupNameChange,
              placeholder: "Zadajte písmeno (A, B, C...)",
            }),
            React.createElement(
              "p",
              {
                className: "mt-1 text-xs sm:text-sm text-gray-500 text-left",
              },
              groupName ? groupName : "Názov skupiny bude skupina X",
            ),
            nameError &&
              React.createElement(
                "p",
                {
                  className: "mt-1 text-xs sm:text-sm text-red-600 text-left",
                },
                nameError,
              ),
          ),
          React.createElement(
            "div",
            {
              className: "mb-4",
            },
            React.createElement(
              "label",
              {
                className:
                  "block text-sm font-medium text-gray-700 mb-1 text-left",
              },
              "Typ skupiny",
            ),
            React.createElement(
              "select",
              {
                className:
                  "mt-1 block w-full pl-3 pr-10 py-3 text-base border border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 rounded-md",
                value: groupType,
                onChange: (e) => setGroupType(e.target.value),
              },
              React.createElement(
                "option",
                {
                  value: "základná skupina",
                },
                "Základná skupina",
              ),
              React.createElement(
                "option",
                {
                  value: "nadstavbová skupina",
                },
                "Nadstavbová skupina",
              ),
            ),
          ),
        ),
        React.createElement(
          "div",
          {
            className:
              "items-center px-1 sm:px-4 py-3 flex flex-col-reverse gap-2 sm:flex-row-reverse sm:gap-0",
          },
          React.createElement(
            "button",
            {
              className: `w-full px-4 py-3 text-base font-medium rounded-md shadow-sm focus:outline-none focus:ring-2 sm:ml-3 sm:flex-1 ${isButtonDisabled ? "bg-white text-blue-500 border border-blue-500 cursor-not-allowed" : "bg-blue-500 hover:bg-blue-700 text-white focus:ring-blue-500"}`,
              onClick: handleCreateGroup,
              disabled: isButtonDisabled,
            },
            "Vytvoriť",
          ),
          React.createElement(
            "button",
            {
              className:
                "w-full px-4 py-3 bg-gray-500 text-white text-base font-medium rounded-md shadow-sm hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 sm:flex-1",
              onClick: () => {
                setSelectedCategoryId("");
                setGroupName("");
                setGroupType("základná skupina");
                setNameError("");
                onClose();
              },
            },
            "Zrušiť",
          ),
        ),
      ),
    ),
  );
};
const AddGroupsApp = ({ userProfileData }) => {
  const [categories, setCategories] = useState([]);
  const [groups, setGroups] = useState({});
  const [isCreateModalVisible, setCreateModalVisible] = useState(false);
  const [isEditModalVisible, setEditModalVisible] = useState(false);
  const [isDeleteModalVisible, setDeleteModalVisible] = useState(false);
  const [groupToEdit, setGroupToEdit] = useState(null);
  const [categoryOfGroupToEdit, setCategoryOfGroupToEdit] = useState("");
  const [groupToDelete, setGroupToDelete] = useState(null);
  const [categoryOfGroupToDelete, setCategoryOfGroupToDelete] = useState("");
  const [usersDataLoaded, setUsersDataLoaded] = useState(false);
  const [realTimeListener, setRealTimeListener] = useState(null);
  const [databaseTeams, setDatabaseTeams] = useState([]);
  const [superstructureTeams, setSuperstructureTeams] = useState([]);
  useEffect(() => {
    const unsubscribeCategories = onSnapshot(
      doc(window.db, "settings", "categories"),
      (docSnap) => {
        if (docSnap.exists()) {
          const categoriesData = docSnap.data();
          const loadedCategories = Object.keys(categoriesData).map((id) => ({
            id: id,
            name: categoriesData[id].name,
          }));
          loadedCategories.sort((a, b) => a.name.localeCompare(b.name));
          setCategories(loadedCategories);
        } else {
          setCategories([]);
        }
      },
      (error) => {},
    );
    const unsubscribeGroups = onSnapshot(
      doc(window.db, "settings", "groups"),
      (docSnap) => {
        if (docSnap.exists()) {
          setGroups(docSnap.data());
        } else {
          setGroups({});
        }
      },
      (error) => {},
    );
    const loadUsersData = async () => {
      try {
        const { allTeams } = await loadAndLogAllUsersData();
        setDatabaseTeams(allTeams);
        setUsersDataLoaded(true);
        const unsubscribe = setupRealTimeUsersListener();
        setRealTimeListener(() => unsubscribe);
      } catch (error) {}
    };
    const loadSuperstructureTeams = async () => {
      try {
        const teams = await loadAndLogSuperstructureTeams();
        setSuperstructureTeams(teams);
      } catch (error) {}
    };
    loadUsersData();
    loadSuperstructureTeams();
    return () => {
      unsubscribeCategories();
      unsubscribeGroups();
      if (realTimeListener) {
        realTimeListener();
      }
    };
  }, []);
  const getCategoryNameById = (categoryId) => {
    const category = categories.find((cat) => cat.id === categoryId);
    return category ? category.name : categoryId;
  };
  const getCategoryIdByName = (categoryName) => {
    const category = categories.find((cat) => cat.name === categoryName);
    return category ? category.id : categoryName;
  };
  const isGroupUsedInDatabase = (categoryId, groupName) => {
    if (!databaseTeams || databaseTeams.length === 0) {
      return false;
    }
    const categoryName = getCategoryNameById(categoryId);
    return databaseTeams.some((team) => {
      return team.category === categoryName && team.groupName === groupName;
    });
  };
  const isGroupInSuperstructure = (categoryId, groupName) => {
    if (!superstructureTeams || superstructureTeams.length === 0) {
      return false;
    }
    const categoryName = getCategoryNameById(categoryId);
    return superstructureTeams.some((team) => {
      return team.category === categoryName && team.groupName === groupName;
    });
  };
  const isGroupUsed = (categoryId, groupName) => {
    return (
      isGroupUsedInDatabase(categoryId, groupName) ||
      isGroupInSuperstructure(categoryId, groupName)
    );
  };
  const handleEditClick = (group, categoryId) => {
    setGroupToEdit(group);
    setCategoryOfGroupToEdit(categoryId);
    setEditModalVisible(true);
  };
  const handleDeleteClick = (group, categoryId) => {
    const isUsed = isGroupUsed(categoryId, group.name);
    if (isUsed) {
      window.showGlobalNotification(
        "Túto skupinu nie je možné zmazať, pretože je priradená k existujúcim tímom.",
        "error",
      );
      return;
    }
    setGroupToDelete(group);
    setCategoryOfGroupToDelete(categoryId);
    setDeleteModalVisible(true);
  };
  const handleConfirmDelete = async () => {
    if (!groupToDelete || !categoryOfGroupToDelete) return;
    const isUsed = isGroupUsed(categoryOfGroupToDelete, groupToDelete.name);
    if (isUsed) {
      window.showGlobalNotification(
        "Túto skupinu nie je možné zmazať, pretože obsahuje aspoň jeden tím.",
        "error",
      );
      setDeleteModalVisible(false);
      setGroupToDelete(null);
      setCategoryOfGroupToDelete("");
      return;
    }
    try {
      const groupsDocRef = doc(window.db, "settings", "groups");
      const categoryName =
        categories.find((c) => c.id === categoryOfGroupToDelete)?.name ||
        categoryOfGroupToDelete;
      await updateDoc(groupsDocRef, {
        [categoryOfGroupToDelete]: arrayRemove(groupToDelete),
      });
      await createGroupChangeNotification(
        "group_deleted",
        [
          `Odstránená skupina: '${groupToDelete.name} (${groupToDelete.type})' z kategórie '${categoryName}'`,
        ],
        {
          categoryId: categoryOfGroupToDelete,
          categoryName: categoryName,
          groupName: groupToDelete.name,
          groupType: groupToDelete.type,
        },
      );
      window.showGlobalNotification("Skupina bola odstránená.", "success");
    } catch (e) {
      window.showGlobalNotification(
        "Nastala chyba pri mazaní skupiny.",
        "error",
      );
    } finally {
      setDeleteModalVisible(false);
      setGroupToDelete(null);
      setCategoryOfGroupToDelete("");
    }
  };
  return React.createElement(
    "div",
    {
      className: "w-full",
    },
    React.createElement(
      "div",
      {
        className: "w-full flex flex-col items-center justify-center mb-4",
      },
      React.createElement(
        "h2",
        {
          className: "text-2xl font-bold tracking-tight text-center",
        },
        "Vytvorenie skupín",
      ),
    ),
    React.createElement(
      "div",
      {
        className: "flex flex-col gap-3 w-full",
      },
      categories.map((category) => {
        const categoryGroups = groups[category.id] || [];
        const zakladneSkupiny = categoryGroups
          .filter((g) => g.type === "základná skupina")
          .sort((a, b) => a.name.localeCompare(b.name));
        const nadstavboveSkupiny = categoryGroups
          .filter((g) => g.type === "nadstavbová skupina")
          .sort((a, b) => a.name.localeCompare(b.name));
        const sortedGroups = [...zakladneSkupiny, ...nadstavboveSkupiny];
        const getGroupColors = (type) => {
          if (type === "nadstavbová skupina") {
            return {
              bg: "bg-blue-100",
              activeBg: "active:bg-blue-200",
            };
          }
          return {
            bg: "bg-green-100",
            activeBg: "active:bg-green-200",
          };
        };
        return React.createElement(
          "div",
          {
            key: category.id,
            className:
              "w-full bg-white rounded-lg shadow-md p-4 flex flex-col items-stretch",
          },
          React.createElement(
            "h3",
            {
              className: "text-lg font-semibold mb-3 text-center",
            },
            category.name,
          ),
          React.createElement(
            "ul",
            {
              className: "w-full",
            },
            sortedGroups.map((group, groupIndex) => {
              const isUsed = isGroupUsed(category.id, group.name);
              const colors = getGroupColors(group.type);
              return React.createElement(
                "li",
                {
                  key: groupIndex,
                  className: `
                                        ${colors.bg} ${colors.activeBg}
                                        rounded-md p-3 my-2 text-base flex justify-between items-center transition-colors duration-200
                                    `.trim(),
                },
                React.createElement(
                  "div",
                  {
                    className: "flex-1 text-left min-w-0 pr-2",
                  },
                  React.createElement(
                    "div",
                    {
                      className: "font-semibold break-words",
                    },
                    group.name,
                  ),
                  React.createElement(
                    "div",
                    {
                      className: "text-gray-500 text-xs",
                    },
                    group.type,
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    className: "flex gap-3 flex-shrink-0",
                  },
                  React.createElement(
                    "button",
                    {
                      className: `${isUsed ? "text-gray-300 cursor-not-allowed" : "text-gray-500 active:text-blue-500"} p-2 -m-1 transition-colors duration-200`,
                      onClick: () => {
                        if (isUsed) {
                          window.showGlobalNotification(
                            `Skupinu "${group.name}" nie je možné upravovať, pretože je priradená k existujúcim tímom.`,
                            "error",
                          );
                        } else {
                          handleEditClick(group, category.id);
                        }
                      },
                      disabled: isUsed,
                      title: isUsed
                        ? `${group.name.charAt(0).toUpperCase() + group.name.slice(1)} obsahuje tímy v databáze a nie je možné ju upravovať.`
                        : `Upraviť skupinu ${group.name}`,
                    },
                    React.createElement(
                      "svg",
                      {
                        xmlns: "http://www.w3.org/2000/svg",
                        className: "h-5 w-5",
                        viewBox: "0 0 20 20",
                        fill: "currentColor",
                      },
                      React.createElement("path", {
                        d: "M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z",
                      }),
                      React.createElement("path", {
                        fillRule: "evenodd",
                        d: "M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z",
                        clipRule: "evenodd",
                      }),
                    ),
                  ),
                  React.createElement(
                    "button",
                    {
                      className: `${isUsed ? "text-gray-300 cursor-not-allowed" : "text-gray-500 active:text-red-500"} p-2 -m-1 transition-colors duration-200`,
                      onClick: () => {
                        if (isUsed) {
                          window.showGlobalNotification(
                            `Skupinu "${group.name}" nie je možné zmazať, pretože je priradená k existujúcim tímom.`,
                            "error",
                          );
                        } else {
                          handleDeleteClick(group, category.id);
                        }
                      },
                      disabled: isUsed,
                      title: isUsed
                        ? `${group.name.charAt(0).toUpperCase() + group.name.slice(1)} obsahuje tímy v databáze a nie je možné ju zmazať.`
                        : `Zmazať skupinu ${group.name}`,
                    },
                    React.createElement(
                      "svg",
                      {
                        xmlns: "http://www.w3.org/2000/svg",
                        className: "h-5 w-5",
                        viewBox: "0 0 20 20",
                        fill: "currentColor",
                      },
                      React.createElement("path", {
                        fillRule: "evenodd",
                        d: "M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z",
                        clipRule: "evenodd",
                      }),
                    ),
                  ),
                ),
              );
            }),
          ),
        );
      }),
    ),
    React.createElement(
      "button",
      {
        className:
          "fixed bottom-8 right-8 z-40 w-16 h-16 bg-green-600 hover:bg-green-700 text-white rounded-full shadow-2xl transition-colors duration-300 flex items-center justify-center focus:outline-none focus:ring-4 focus:ring-green-300",
        onClick: () => setCreateModalVisible(true),
        "aria-label": "Vytvoriť novú skupinu",
      },
      React.createElement(
        "svg",
        {
          xmlns: "http://www.w3.org/2000/svg",
          className: "h-6 w-6",
          fill: "none",
          viewBox: "0 0 24 24",
          stroke: "currentColor",
        },
        React.createElement("path", {
          strokeLinecap: "round",
          strokeLinejoin: "round",
          strokeWidth: 2,
          d: "M12 4v16m8-8H4",
        }),
      ),
    ),
    React.createElement(CreateGroupModal, {
      isVisible: isCreateModalVisible,
      onClose: () => setCreateModalVisible(false),
      categories: categories,
      existingGroups: groups,
    }),
    React.createElement(EditGroupModal, {
      isVisible: isEditModalVisible,
      onClose: () => {
        setEditModalVisible(false);
        setGroupToEdit(null);
      },
      groupToEdit: groupToEdit,
      categoryId: categoryOfGroupToEdit,
      existingGroups: groups,
      categories: categories,
      onUpdate: () => {
        setGroupToEdit(null);
        setCategoryOfGroupToEdit("");
      },
    }),
    React.createElement(DeleteConfirmationModal, {
      isVisible: isDeleteModalVisible,
      onClose: () => setDeleteModalVisible(false),
      onConfirm: handleConfirmDelete,
      groupName: groupToDelete?.name,
    }),
  );
};
window.AddGroupsApp = AddGroupsApp;
const handleDataUpdateAndRender = (event) => {
  const userProfileData = event.detail;
  const rootElement = document.getElementById("root");
  if (userProfileData) {
    if (
      rootElement &&
      typeof ReactDOM !== "undefined" &&
      typeof React !== "undefined"
    ) {
      const root = ReactDOM.createRoot(rootElement);
      root.render(
        React.createElement(AddGroupsApp, {
          userProfileData,
        }),
      );
    }
  }
};
window.addEventListener("globalDataUpdated", handleDataUpdateAndRender);
if (window.globalUserProfileData && !window.AddGroupsApp.__renderedByHtml) {
}
