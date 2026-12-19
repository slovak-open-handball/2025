import {
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  arrayUnion,
  arrayRemove,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
export function AccommodationSettings({
  db,
  userProfileData,
  showNotification,
  sendAdminNotification,
}) {
  const [accommodations, setAccommodations] = React.useState([]);
  const [showAccommodationModal, setShowAccommodationModal] =
    React.useState(false);
  const [currentAccommodationEdit, setCurrentAccommodationEdit] =
    React.useState(null);
  const [newAccommodationType, setNewAccommodationType] = React.useState("");
  const [newAccommodationCapacity, setNewAccommodationCapacity] =
    React.useState(0);
  const [newAccommodationIsPublic, setNewAccommodationIsPublic] =
    React.useState(true);
  const [accommodationModalMode, setAccommodationModalMode] =
    React.useState("add");
  const [
    showConfirmDeleteAccommodationModal,
    setShowConfirmDeleteAccommodationModal,
  ] = React.useState(false);
  const [accommodationToDelete, setAccommodationToDelete] =
    React.useState(null);
  const [isUpdating, setIsUpdating] = React.useState(false);
  const [globalIsPublic, setGlobalIsPublic] = React.useState(true);
  React.useEffect(() => {
    let unsubscribeAccommodation;
    const fetchAccommodation = async () => {
      if (!db || !userProfileData || userProfileData.role !== "admin") {
        return;
      }
      try {
        const accommodationDocRef = doc(db, "settings", "accommodation");
        unsubscribeAccommodation = onSnapshot(
          accommodationDocRef,
          (docSnapshot) => {
            if (docSnapshot.exists()) {
              const data = docSnapshot.data();
              const sortedAccommodations = (data.types || []).sort((a, b) =>
                a.type.localeCompare(b.type),
              );
              setAccommodations(sortedAccommodations);
              if (
                sortedAccommodations.length > 0 &&
                sortedAccommodations[0].isPublic !== undefined
              ) {
                setGlobalIsPublic(sortedAccommodations[0].isPublic);
              }
            } else {
              setDoc(accommodationDocRef, {
                types: [],
              }).catch((e) => {
                showNotification(
                  `Chyba pri vytváraní predvolených typov ubytovania: ${e.message}`,
                  "error",
                );
              });
              setAccommodations([]);
            }
          },
          (error) => {
            showNotification(
              `Chyba pri načítaní ubytovania: ${error.message}`,
              "error",
            );
          },
        );
        return () => {
          if (unsubscribeAccommodation) {
            unsubscribeAccommodation();
          }
        };
      } catch (e) {
        showNotification(
          `Chyba pri nastavovaní poslucháča pre ubytovanie: ${e.message}`,
          "error",
        );
      }
    };
    fetchAccommodation();
  }, [db, userProfileData, showNotification]);
  const handleOpenAddAccommodationModal = () => {
    setAccommodationModalMode("add");
    setNewAccommodationType("");
    setNewAccommodationCapacity(0);
    setNewAccommodationIsPublic(globalIsPublic);
    setCurrentAccommodationEdit(null);
    setShowAccommodationModal(true);
  };
  const handleOpenEditAccommodationModal = (accommodation) => {
    setAccommodationModalMode("edit");
    setNewAccommodationType(accommodation.type);
    setNewAccommodationCapacity(accommodation.capacity);
    setNewAccommodationIsPublic(
      accommodation.isPublic !== undefined
        ? accommodation.isPublic
        : globalIsPublic,
    );
    setCurrentAccommodationEdit(accommodation);
    setShowAccommodationModal(true);
  };
  const handleCloseAccommodationModal = () => {
    setShowAccommodationModal(false);
    setNewAccommodationType("");
    setNewAccommodationCapacity(0);
    setNewAccommodationIsPublic(globalIsPublic);
    setCurrentAccommodationEdit(null);
    setAccommodationModalMode("add");
  };
  const handleSaveAccommodation = async () => {
    if (!db || !userProfileData || userProfileData.role !== "admin") {
      showNotification(
        "Nemáte oprávnenie na zmenu nastavení ubytovania.",
        "error",
      );
      return;
    }
    const trimmedType = newAccommodationType.trim();
    if (!trimmedType) {
      showNotification("Názov typu ubytovania nemôže byť prázdny.", "error");
      return;
    }
    if (newAccommodationCapacity < 0) {
      showNotification("Kapacita ubytovania nemôže byť záporná.", "error");
      return;
    }
    const accommodationDocRef = doc(db, "settings", "accommodation");
    try {
      if (accommodationModalMode === "add") {
        if (accommodations.some((acc) => acc.type === trimmedType)) {
          showNotification(
            `Typ ubytovania "${trimmedType}" už existuje.`,
            "error",
          );
          return;
        }
        await updateDoc(accommodationDocRef, {
          types: arrayUnion({
            type: trimmedType,
            capacity: newAccommodationCapacity,
            isPublic: globalIsPublic,
          }),
        });
        showNotification(`Typ ubytovania ${trimmedType} pridaný!`, "success");
        if (sendAdminNotification) {
          await sendAdminNotification({
            type: "createAccommodation",
            data: {
              type: trimmedType,
              capacity: newAccommodationCapacity,
            },
          });
        }
      } else if (accommodationModalMode === "edit") {
        if (
          trimmedType !== currentAccommodationEdit.type &&
          accommodations.some((acc) => acc.type === trimmedType)
        ) {
          showNotification(
            `Typ ubytovania "${trimmedType}" už existuje.`,
            "error",
          );
          return;
        }
        await updateDoc(accommodationDocRef, {
          types: arrayRemove(currentAccommodationEdit),
        });
        await updateDoc(accommodationDocRef, {
          types: arrayUnion({
            type: trimmedType,
            capacity: newAccommodationCapacity,
            isPublic: globalIsPublic,
          }),
        });
        showNotification(
          `Typ ubytovania ${currentAccommodationEdit.type} zmenený na ${trimmedType}.`,
          "success",
        );
        if (sendAdminNotification) {
          await sendAdminNotification({
            type: "editAccommodation",
            data: {
              originalType: currentAccommodationEdit.type,
              originalCapacity: currentAccommodationEdit.capacity,
              newType: trimmedType,
              newCapacity: newAccommodationCapacity,
            },
          });
        }
      }
      handleCloseAccommodationModal();
    } catch (e) {
      showNotification(`Chyba pri ukladaní ubytovania: ${e.message}`, "error");
    }
  };
  const handleOpenConfirmDeleteAccommodationModal = (accommodation) => {
    setAccommodationToDelete(accommodation);
    setShowConfirmDeleteAccommodationModal(true);
  };
  const handleCloseConfirmDeleteAccommodationModal = () => {
    setShowConfirmDeleteAccommodationModal(false);
    setAccommodationToDelete(null);
  };
  const handleDeleteAccommodation = async () => {
    if (!db || !userProfileData || userProfileData.role !== "admin") {
      showNotification("Nemáte oprávnenie na zmazanie ubytovania.", "error");
      return;
    }
    if (!accommodationToDelete) return;
    try {
      const accommodationDocRef = doc(db, "settings", "accommodation");
      await updateDoc(accommodationDocRef, {
        types: arrayRemove(accommodationToDelete),
      });
      showNotification(
        `Typ ubytovania ${accommodationToDelete.type} bol zmazaný.`,
        "success",
      );
      if (sendAdminNotification) {
        await sendAdminNotification({
          type: "deleteAccommodation",
          data: {
            deletedType: accommodationToDelete.type,
            deletedCapacity: accommodationToDelete.capacity,
          },
        });
      }
      handleCloseConfirmDeleteAccommodationModal();
    } catch (e) {
      showNotification(`Chyba pri mazaní ubytovania: ${e.message}`, "error");
    }
  };
  const ToggleSwitch = ({ isOn, onToggle, disabled, label }) => {
    return React.createElement(
      "div",
      {
        className: "flex items-center gap-2",
      },
      label &&
        React.createElement(
          "span",
          {
            className: "text-xs text-gray-600",
          },
          label,
        ),
      React.createElement(
        "button",
        {
          type: "button",
          onClick: onToggle,
          disabled: disabled,
          className: `
            relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
            ${isOn ? "bg-green-500" : "bg-gray-300"}
            ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}
          `,
        },
        React.createElement("span", {
          className: `
            inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform duration-200
            ${isOn ? "translate-x-[18px]" : "translate-x-1"}
          `,
        }),
      ),
    );
  };
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "div",
      {
        className:
          "space-y-3 p-3 sm:p-6 border border-gray-200 rounded-lg shadow-sm mt-4 sm:mt-8",
      },
      React.createElement(
        "h2",
        {
          className:
            "text-lg sm:text-2xl font-semibold text-gray-700 mb-2 sm:mb-4",
        },
        "Nastavenia ubytovania",
      ),
      React.createElement(
        "div",
        {
          className: "space-y-2 sm:space-y-3",
        },
        accommodations.length > 0
          ? accommodations.map((acc, index) =>
              React.createElement(
                "div",
                {
                  key: acc.type,
                  className:
                    "flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 bg-gray-50 p-2.5 sm:p-3 rounded-md shadow-sm",
                },
                React.createElement(
                  "div",
                  {
                    className: "flex items-center gap-2 flex-1 min-w-0",
                  },
                  React.createElement(
                    "span",
                    {
                      className:
                        "text-sm sm:text-base text-gray-800 font-medium truncate",
                    },
                    `${acc.type} (kapacita: ${acc.capacity})`,
                  ),
                ),
                React.createElement(
                  "div",
                  {
                    className: "flex items-center gap-2 shrink-0",
                  },
                  React.createElement(
                    "button",
                    {
                      type: "button",
                      onClick: () => handleOpenEditAccommodationModal(acc),
                      className:
                        "flex-1 sm:flex-none bg-yellow-500 hover:bg-yellow-600 active:bg-yellow-700 text-white text-xs sm:text-sm font-bold py-1.5 px-2.5 sm:py-1 sm:px-3 rounded-md sm:rounded-lg transition-colors duration-200 focus:outline-none touch-manipulation",
                    },
                    "Upraviť",
                  ),
                  React.createElement(
                    "button",
                    {
                      type: "button",
                      onClick: () =>
                        handleOpenConfirmDeleteAccommodationModal(acc),
                      className:
                        "flex-1 sm:flex-none bg-red-500 hover:bg-red-600 active:bg-red-700 text-white text-xs sm:text-sm font-bold py-1.5 px-2.5 sm:py-1 sm:px-3 rounded-md sm:rounded-lg transition-colors duration-200 focus:outline-none touch-manipulation",
                    },
                    "Vymazať",
                  ),
                ),
              ),
            )
          : React.createElement(
              "p",
              {
                className: "text-sm text-gray-500 text-center py-3",
              },
              "Zatiaľ nie sú definované žiadne typy ubytovania.",
            ),
      ),
      React.createElement(
        "div",
        {
          className: "flex justify-center mt-3 sm:mt-4",
        },
        React.createElement(
          "button",
          {
            type: "button",
            onClick: handleOpenAddAccommodationModal,
            className:
              "bg-green-500 hover:bg-green-600 active:bg-green-700 text-white font-bold rounded-full shadow-lg transition-colors duration-200 focus:outline-none w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center touch-manipulation",
          },
          React.createElement(
            "span",
            {
              className: "text-lg sm:text-xl",
            },
            "+",
          ),
        ),
      ),
    ),
    showAccommodationModal &&
      React.createElement(
        "div",
        {
          className:
            "fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-4",
          onClick: (e) => {
            if (e.target === e.currentTarget) handleCloseAccommodationModal();
          },
        },
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-lg shadow-xl w-full max-w-md p-4 sm:p-6 max-h-[90vh] overflow-y-auto",
          },
          React.createElement(
            "h3",
            {
              className: "text-base sm:text-xl font-bold mb-3",
            },
            accommodationModalMode === "add"
              ? "Pridať nový typ ubytovania"
              : `Upraviť typ ubytovania: ${currentAccommodationEdit?.type}`,
          ),
          React.createElement(
            "label",
            {
              className:
                "block text-xs sm:text-sm font-medium text-gray-700 mb-1",
            },
            "Názov typu ubytovania:",
          ),
          React.createElement("input", {
            type: "text",
            className:
              "shadow appearance-none border rounded-md w-full py-2 px-2.5 text-sm text-gray-700 leading-tight focus:outline-none focus:border-blue-500 mb-3",
            placeholder: "Zadajte typ ubytovania (napr. Hotel, Škola)",
            value: newAccommodationType,
            onChange: (e) => setNewAccommodationType(e.target.value),
          }),
          React.createElement(
            "label",
            {
              className:
                "block text-xs sm:text-sm font-medium text-gray-700 mb-1",
            },
            "Kapacita (počet miest):",
          ),
          React.createElement("input", {
            type: "number",
            className:
              "shadow appearance-none border rounded-md w-full py-2 px-2.5 text-sm text-gray-700 leading-tight focus:outline-none focus:border-blue-500 mb-4",
            placeholder: "Zadajte kapacitu",
            value: newAccommodationCapacity,
            onChange: (e) =>
              setNewAccommodationCapacity(parseInt(e.target.value) || 0),
            min: 0,
          }),
          React.createElement(
            "div",
            {
              className:
                "flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3",
            },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleCloseAccommodationModal,
                className:
                  "w-full sm:w-auto bg-gray-300 hover:bg-gray-400 active:bg-gray-500 text-gray-800 text-sm font-bold py-2 px-4 rounded-md transition-colors duration-200 touch-manipulation",
              },
              "Zrušiť",
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleSaveAccommodation,
                className:
                  "w-full sm:w-auto bg-blue-500 hover:bg-blue-700 active:bg-blue-800 text-white text-sm font-bold py-2 px-4 rounded-md transition-colors duration-200 touch-manipulation",
              },
              accommodationModalMode === "add" ? "Pridať" : "Uložiť",
            ),
          ),
        ),
      ),
    showConfirmDeleteAccommodationModal &&
      React.createElement(
        "div",
        {
          className:
            "fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-4",
          onClick: (e) => {
            if (e.target === e.currentTarget)
              handleCloseConfirmDeleteAccommodationModal();
          },
        },
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-lg shadow-xl w-full max-w-md p-4 sm:p-6 max-h-[90vh] overflow-y-auto",
          },
          React.createElement(
            "h3",
            {
              className: "text-base sm:text-xl font-bold mb-3",
            },
            "Potvrdiť zmazanie",
          ),
          React.createElement(
            "p",
            {
              className: "text-sm text-gray-700 mb-4",
            },
            `Naozaj chcete zmazať typ ubytovania "${accommodationToDelete?.type}" (kapacita: ${accommodationToDelete?.capacity})?`,
          ),
          React.createElement(
            "div",
            {
              className:
                "flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3",
            },
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleCloseConfirmDeleteAccommodationModal,
                className:
                  "w-full sm:w-auto bg-gray-300 hover:bg-gray-400 active:bg-gray-500 text-gray-800 text-sm font-bold py-2 px-4 rounded-md transition-colors duration-200 touch-manipulation",
              },
              "Zrušiť",
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleDeleteAccommodation,
                className:
                  "w-full sm:w-auto bg-red-500 hover:bg-red-700 active:bg-red-800 text-white text-sm font-bold py-2 px-4 rounded-md transition-colors duration-200 touch-manipulation",
              },
              "Zmazať",
            ),
          ),
        ),
      ),
  );
}
