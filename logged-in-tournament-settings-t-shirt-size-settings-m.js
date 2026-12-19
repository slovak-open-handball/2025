import {
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
const parseTshirtSize = (size) => {
  const trimmedSize = size.trim().toUpperCase();
  const childSizeMatch = trimmedSize.match(/^(\d+)\s*-\s*(\d+)$/);
  if (childSizeMatch) {
    return {
      type: "child",
      value: parseInt(childSizeMatch[1], 10),
      original: size,
    };
  }
  const adultSizeMap = {
    XS: 0,
    S: 1,
    M: 2,
    L: 3,
    XL: 4,
    XXL: 5,
    XXXL: 6,
    "3XL": 6,
    XXXXL: 7,
    "4XL": 7,
    XXXXXL: 8,
    "5XL": 8,
  };
  if (adultSizeMap.hasOwnProperty(trimmedSize)) {
    return {
      type: "adult",
      value: adultSizeMap[trimmedSize],
      original: size,
    };
  }
  return {
    type: "unknown",
    value: Infinity,
    original: size,
  };
};
const sortTshirtSizes = (sizes) => {
  return [...sizes].sort((a, b) => {
    const parsedA = parseTshirtSize(a);
    const parsedB = parseTshirtSize(b);
    if (parsedA.type === "child" && parsedB.type !== "child") {
      return -1;
    }
    if (parsedA.type !== "child" && parsedB.type === "child") {
      return 1;
    }
    if (parsedA.type === "child" && parsedB.type === "child") {
      return parsedA.value - parsedB.value;
    }
    if (parsedA.type === "adult" && parsedB.type === "adult") {
      return parsedA.value - parsedB.value;
    }
    return parsedA.value - parsedB.value;
  });
};
export function TShirtSizeSettings({
  db,
  userProfileData,
  showNotification,
  sendAdminNotification,
}) {
  const [tshirtSizes, setTshirtSizes] = React.useState([]);
  const [showSizeModal, setShowSizeModal] = React.useState(false);
  const [currentSizeEdit, setCurrentSizeEdit] = React.useState(null);
  const [newSizeValue, setNewSizeValue] = React.useState("");
  const [modalMode, setModalMode] = React.useState("add");
  const [showConfirmDeleteModal, setShowConfirmDeleteModal] =
    React.useState(false);
  const [sizeToDelete, setSizeToDelete] = React.useState(null);
  React.useEffect(() => {
    let unsubscribeTshirtSizes;
    const fetchTshirtSizes = async () => {
      if (!db || !userProfileData || userProfileData.role !== "admin") {
        return;
      }
      try {
        const tshirtSizesDocRef = doc(db, "settings", "sizeTshirts");
        unsubscribeTshirtSizes = onSnapshot(
          tshirtSizesDocRef,
          (docSnapshot) => {
            if (docSnapshot.exists()) {
              const data = docSnapshot.data();
              setTshirtSizes(sortTshirtSizes(data.sizes || []));
            } else {
              const defaultSizes = [
                "134 - 140",
                "146 - 152",
                "158 - 164",
                "XS",
                "S",
                "M",
                "L",
                "XL",
                "XXL",
                "XXXL",
              ];
              setDoc(tshirtSizesDocRef, {
                sizes: sortTshirtSizes(defaultSizes),
              })
                .then(() => {
                  if (typeof showNotification === "function") {
                    showNotification(
                      "Predvolené veľkosti tričiek boli vytvorené.",
                      "success",
                    );
                  }
                })
                .catch((e) => {
                  if (typeof showNotification === "function") {
                    showNotification(
                      `Chyba pri vytváraní predvolených veľkostí tričiek: ${e.message}`,
                      "error",
                    );
                  } else {
                    console.error(
                      "Chyba pri vytváraní predvolených veľkostí tričiek a showNotification nie je funkcia:",
                      e,
                    );
                  }
                });
              setTshirtSizes([]);
            }
          },
          (error) => {
            if (typeof showNotification === "function") {
              showNotification(
                `Chyba pri načítaní veľkostí tričiek: ${error.message}`,
                "error",
              );
            } else {
              console.error(
                "Chyba pri načítaní veľkostí tričiek a showNotification nie je funkcia:",
                error,
              );
            }
          },
        );
        return () => {
          if (unsubscribeTshirtSizes) {
            unsubscribeTshirtSizes();
          }
        };
      } catch (e) {
        if (typeof showNotification === "function") {
          showNotification(
            `Chyba pri nastavovaní poslucháča pre veľkosti tričiek: ${e.message}`,
            "error",
          );
        } else {
          console.error(
            "Chyba pri nastavovaní poslucháča pre veľkosti tričiek a showNotification nie je funkcia:",
            e,
          );
        }
      }
    };
    fetchTshirtSizes();
  }, [db, userProfileData, showNotification]);
  const handleOpenAddSizeModal = () => {
    setModalMode("add");
    setNewSizeValue("");
    setCurrentSizeEdit(null);
    setShowSizeModal(true);
  };
  const handleOpenEditSizeModal = (size) => {
    setModalMode("edit");
    setNewSizeValue(size);
    setCurrentSizeEdit(size);
    setShowSizeModal(true);
  };
  const handleCloseSizeModal = () => {
    setShowSizeModal(false);
    setNewSizeValue("");
    setCurrentSizeEdit(null);
    setModalMode("add");
  };
  const handleSaveSize = async () => {
    if (typeof showNotification !== "function") {
      console.error(
        "DEBUG: showNotification prop is not a function in handleSaveSize!",
      );
      return;
    }
    if (typeof sendAdminNotification !== "function") {
      console.error(
        "DEBUG: sendAdminNotification prop is not a function in handleSaveSize!",
      );
    }
    if (!db || !userProfileData || userProfileData.role !== "admin") {
      showNotification(
        "Nemáte oprávnenie na zmenu nastavení veľkostí tričiek.",
        "error",
      );
      return;
    }
    const trimmedNewSize = newSizeValue.trim();
    if (!trimmedNewSize) {
      showNotification("Názov veľkosti nemôže byť prázdny.", "error");
      return;
    }
    const tshirtSizesDocRef = doc(db, "settings", "sizeTshirts");
    let updatedSizes = [...tshirtSizes];
    try {
      if (modalMode === "add") {
        if (updatedSizes.includes(trimmedNewSize)) {
          showNotification(`Veľkosť "${trimmedNewSize}" už existuje.`, "error");
          return;
        }
        updatedSizes.push(trimmedNewSize);
        showNotification(
          `Veľkosť "${trimmedNewSize}" úspešne pridaná!`,
          "success",
        );
        if (typeof sendAdminNotification === "function") {
          await sendAdminNotification({
            type: "createSize",
            data: {
              newSizeValue: trimmedNewSize,
            },
          });
        }
      } else if (modalMode === "edit") {
        if (
          trimmedNewSize !== currentSizeEdit &&
          updatedSizes.includes(trimmedNewSize)
        ) {
          showNotification(`Veľkosť "${trimmedNewSize}" už existuje.`, "error");
          return;
        }
        const index = updatedSizes.indexOf(currentSizeEdit);
        if (index > -1) {
          updatedSizes[index] = trimmedNewSize;
          showNotification(
            `Veľkosť "${currentSizeEdit}" úspešne zmenená na "${trimmedNewSize}"!`,
            "success",
          );
          if (typeof sendAdminNotification === "function") {
            await sendAdminNotification({
              type: "editSize",
              data: {
                originalSize: currentSizeEdit,
                newSizeValue: trimmedNewSize,
              },
            });
          }
        } else {
          showNotification(
            `Pôvodná veľkosť "${currentSizeEdit}" sa nenašla.`,
            "error",
          );
          return;
        }
      }
      await updateDoc(tshirtSizesDocRef, {
        sizes: sortTshirtSizes(updatedSizes),
      });
      handleCloseSizeModal();
    } catch (e) {
      showNotification(
        `Chyba pri ukladaní veľkosti trička: ${e.message}`,
        "error",
      );
    }
  };
  const handleOpenConfirmDeleteModal = (size) => {
    setSizeToDelete(size);
    setShowConfirmDeleteModal(true);
  };
  const handleCloseConfirmDeleteModal = () => {
    setShowConfirmDeleteModal(false);
    setSizeToDelete(null);
  };
  const handleDeleteSize = async () => {
    if (typeof showNotification !== "function") {
      console.error(
        "DEBUG: showNotification prop is not a function in handleDeleteSize!",
      );
      console.error(
        "Chyba: Nemáte oprávnenie na zmazanie veľkosti trička (showNotification not available).",
      );
      return;
    }
    if (typeof sendAdminNotification !== "function") {
      console.error(
        "DEBUG: sendAdminNotification prop is not a function in handleDeleteSize!",
      );
    }
    if (!db || !userProfileData || userProfileData.role !== "admin") {
      showNotification(
        "Nemáte oprávnenie na zmazanie veľkosti trička.",
        "error",
      );
      return;
    }
    if (!sizeToDelete) return;
    try {
      const tshirtSizesDocRef = doc(db, "settings", "sizeTshirts");
      const updatedSizes = tshirtSizes.filter((size) => size !== sizeToDelete);
      await updateDoc(tshirtSizesDocRef, {
        sizes: sortTshirtSizes(updatedSizes),
      });
      showNotification(`Veľkosť "${sizeToDelete}" úspešne zmazaná!`, "success");
      if (typeof sendAdminNotification === "function") {
        await sendAdminNotification({
          type: "deleteSize",
          data: {
            deletedSize: sizeToDelete,
          },
        });
      }
      handleCloseConfirmDeleteModal();
    } catch (e) {
      showNotification(
        `Chyba pri mazaní veľkosti trička: ${e.message}`,
        "error",
      );
    }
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
        "Nastavenia veľkostí tričiek",
      ),
      React.createElement(
        "div",
        {
          className: "space-y-2 sm:space-y-3",
        },
        tshirtSizes.length > 0
          ? tshirtSizes.map((size, index) =>
              React.createElement(
                "div",
                {
                  key: size,
                  className:
                    "flex justify-between items-center gap-2 bg-gray-50 p-2.5 sm:p-3 rounded-md shadow-sm",
                },
                React.createElement(
                  "span",
                  {
                    className:
                      "text-sm sm:text-base text-gray-800 font-medium truncate min-w-0",
                  },
                  size,
                ),
                React.createElement(
                  "div",
                  {
                    className: "flex gap-1.5 sm:gap-2 shrink-0",
                  },
                  React.createElement(
                    "button",
                    {
                      type: "button",
                      onClick: () => handleOpenEditSizeModal(size),
                      className:
                        "bg-yellow-500 hover:bg-yellow-600 active:bg-yellow-700 text-white text-xs sm:text-sm font-bold py-1 px-2.5 sm:py-1 sm:px-3 rounded-md sm:rounded-lg transition-colors duration-200 touch-manipulation",
                    },
                    "Upraviť",
                  ),
                  React.createElement(
                    "button",
                    {
                      type: "button",
                      onClick: () => handleOpenConfirmDeleteModal(size),
                      className:
                        "bg-red-500 hover:bg-red-600 active:bg-red-700 text-white text-xs sm:text-sm font-bold py-1 px-2.5 sm:py-1 sm:px-3 rounded-md sm:rounded-lg transition-colors duration-200 touch-manipulation",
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
              "Zatiaľ nie sú definované žiadne veľkosti tričiek.",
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
            onClick: handleOpenAddSizeModal,
            className:
              "bg-green-500 hover:bg-green-600 active:bg-green-700 text-white font-bold rounded-full shadow-lg transition-colors duration-200 w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center touch-manipulation",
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
    showSizeModal &&
      React.createElement(
        "div",
        {
          className:
            "fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-4",
          onClick: (e) => {
            if (e.target === e.currentTarget) handleCloseSizeModal();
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
              className: "text-base sm:text-xl font-bold mb-3 sm:mb-4",
            },
            modalMode === "add"
              ? "Pridať novú veľkosť"
              : `Upraviť veľkosť: ${currentSizeEdit}`,
          ),
          React.createElement("input", {
            type: "text",
            className:
              "shadow-sm appearance-none border rounded-md w-full py-2 px-2.5 sm:px-3 text-sm text-gray-700 leading-tight focus:outline-none focus:border-blue-500 mb-4",
            placeholder: "Zadajte názov veľkosti (napr. S, M, 134-140)",
            value: newSizeValue,
            onChange: (e) => setNewSizeValue(e.target.value),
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
                onClick: handleCloseSizeModal,
                className:
                  "w-full sm:w-auto bg-gray-300 hover:bg-gray-400 active:bg-gray-500 text-gray-800 text-sm font-bold py-2 px-4 rounded-md transition-colors duration-200 touch-manipulation",
              },
              "Zrušiť",
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleSaveSize,
                className:
                  "w-full sm:w-auto bg-blue-500 hover:bg-blue-700 active:bg-blue-800 text-white text-sm font-bold py-2 px-4 rounded-md transition-colors duration-200 touch-manipulation",
              },
              modalMode === "add" ? "Pridať" : "Uložiť",
            ),
          ),
        ),
      ),
    showConfirmDeleteModal &&
      React.createElement(
        "div",
        {
          className:
            "fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-4",
          onClick: (e) => {
            if (e.target === e.currentTarget) handleCloseConfirmDeleteModal();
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
              className: "text-base sm:text-xl font-bold mb-3 sm:mb-4",
            },
            "Potvrdiť zmazanie",
          ),
          React.createElement(
            "p",
            {
              className: "text-sm text-gray-700 mb-4 leading-snug",
            },
            `Naozaj chcete zmazať veľkosť "${sizeToDelete}"?`,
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
                onClick: handleCloseConfirmDeleteModal,
                className:
                  "w-full sm:w-auto bg-gray-300 hover:bg-gray-400 active:bg-gray-500 text-gray-800 text-sm font-bold py-2 px-4 rounded-md transition-colors duration-200 touch-manipulation",
              },
              "Zrušiť",
            ),
            React.createElement(
              "button",
              {
                type: "button",
                onClick: handleDeleteSize,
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
