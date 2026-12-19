import {
  doc,
  getFirestore,
  updateDoc,
  collection,
  addDoc,
  serverTimestamp,
  deleteField,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
const { useState, useEffect, useRef } = React;
export const ChangeBillingModal = ({
  show,
  onClose,
  userProfileData,
  roleColor,
  privateData,
}) => {
  if (
    userProfileData?.role === "admin" ||
    userProfileData?.role === "hall" ||
    userProfileData?.role === "referee" ||
    userProfileData?.role === "volunteer"
  ) {
    return null;
  }
  const db = window.db;
  const [clubName, setClubName] = useState("");
  const [street, setStreet] = useState("");
  const [houseNumber, setHouseNumber] = useState("");
  const [city, setCity] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [country, setCountry] = useState("");
  const [ico, setIco] = useState("");
  const [dic, setDic] = useState("");
  const [icDph, setIcDph] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const originalDataRef = useRef({});
  const isInitialLoad = useRef(true);
  useEffect(() => {
    if (show && userProfileData) {
      const address = userProfileData.address || {};
      originalDataRef.current = {
        clubName: userProfileData.billing?.clubName || "",
        street: address.street || "",
        houseNumber: address.houseNumber || "",
        city: address.city || "",
        postalCode: address.postalCode || "",
        country: address.country || "",
        ico: userProfileData.billing?.ico || "",
        dic: userProfileData.billing?.dic || "",
        icDph: userProfileData.billing?.icDph || "",
      };
      setClubName(userProfileData.billing?.clubName || "");
      setStreet(address.street || "");
      setHouseNumber(address.houseNumber || "");
      setCity(address.city || "");
      setPostalCode(address.postalCode || "");
      setCountry(address.country || "");
      setIco(userProfileData.billing?.ico || "");
      setDic(userProfileData.billing?.dic || "");
      setIcDph(userProfileData.billing?.icDph || "");
      setError(null);
      isInitialLoad.current = true;
    }
  }, [show, userProfileData]);
  const getNormalizedValue = (value) => {
    return String(value || "").replace(/\s/g, "");
  };
  const isFormChanged = () => {
    if (isInitialLoad.current) {
      return false;
    }
    const originalData = originalDataRef.current;
    if (
      !originalData.clubName &&
      !originalData.street &&
      !originalData.houseNumber &&
      !originalData.city &&
      !originalData.postalCode &&
      !originalData.country &&
      !originalData.ico &&
      !originalData.dic &&
      !originalData.icDph
    ) {
      return false;
    }
    return (
      getNormalizedValue(clubName) !==
        getNormalizedValue(originalData.clubName) ||
      getNormalizedValue(street) !== getNormalizedValue(originalData.street) ||
      getNormalizedValue(houseNumber) !==
        getNormalizedValue(originalData.houseNumber) ||
      getNormalizedValue(city) !== getNormalizedValue(originalData.city) ||
      getNormalizedValue(postalCode) !==
        getNormalizedValue(originalData.postalCode) ||
      getNormalizedValue(country) !==
        getNormalizedValue(originalData.country) ||
      getNormalizedValue(ico) !== getNormalizedValue(originalData.ico) ||
      getNormalizedValue(dic) !== getNormalizedValue(originalData.dic) ||
      getNormalizedValue(icDph) !== getNormalizedValue(originalData.icDph)
    );
  };
  const createUpdateObject = (data, originalData, prefix) => {
    const updateObj = {};
    for (const [key, value] of Object.entries(data)) {
      const originalValue = originalData[key] || "";
      const newValue = value || "";
      if (getNormalizedValue(newValue) !== getNormalizedValue(originalValue)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (newValue === "") {
          updateObj[path] = deleteField();
        } else {
          updateObj[path] = newValue;
        }
      }
    }
    return updateObj;
  };
  const formatPostalCodeDisplay = (code) => {
    if (!code) {
      return "";
    }
    const sanitized = code.replace(/\s/g, "").replace(/[^0-9]/g, "");
    if (sanitized.length > 3) {
      return sanitized.substring(0, 3) + " " + sanitized.substring(3, 5);
    }
    return sanitized;
  };
  const handleValueChange = (setter, value) => {
    isInitialLoad.current = false;
    setter(value);
  };
  const handlePostalCodeChange = (e) => {
    isInitialLoad.current = false;
    const input = e.target.value.replace(/\s/g, "");
    const sanitized = input.replace(/[^0-9]/g, "");
    let formatted = "";
    if (sanitized.length > 3) {
      formatted = sanitized.substring(0, 3) + " " + sanitized.substring(3, 5);
    } else {
      formatted = sanitized;
    }
    setPostalCode(formatted);
  };
  const handleIcDphChange = (e) => {
    isInitialLoad.current = false;
    const input = e.target.value;
    const sanitized = input.replace(/[^a-zA-Z0-9]/g, "");
    let formatted = "";
    const letters = sanitized
      .substring(0, 2)
      .toUpperCase()
      .replace(/[^A-Z]/g, "");
    const digits = sanitized.substring(2).replace(/[^0-9]/g, "");
    formatted = letters + digits;
    setIcDph(formatted);
  };
  const handleCloseWithCheck = () => {
    if (isFormChanged()) {
      onClose();
      setTimeout(() => {
        window.showGlobalNotification(
          "Fakturačné údaje neboli aktualizované!",
          "error",
        );
      }, 50);
    } else {
      onClose();
    }
  };
  const handleUpdateBilling = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const user = window.auth.currentUser;
    if (!user) {
      window.showGlobalNotification("Používateľ nie je prihlásený.", "error");
      setLoading(false);
      return;
    }
    if (!isFormChanged()) {
      window.showGlobalNotification("Žiadne zmeny na uloženie.", "info");
      setLoading(false);
      onClose();
      return;
    }
    if (icDph && !/^[A-Z]{2}\d+$/.test(icDph)) {
      setError(
        "IČ DPH musí začínať dvoma veľkými písmenami a obsahovať iba číslice.",
      );
      setLoading(false);
      return;
    }
    try {
      const normalizedPostalCode = postalCode.replace(/\s/g, "");
      const originalData = originalDataRef.current;
      const billingData = {
        clubName: clubName,
        ico: ico,
        dic: dic,
        icDph: icDph,
      };
      const userUpdate = createUpdateObject(
        billingData,
        {
          clubName: originalData.clubName,
          ico: originalData.ico,
          dic: originalData.dic,
          icDph: originalData.icDph,
        },
        "billing",
      );
      const addressData = {
        street: street,
        houseNumber: houseNumber,
        city: city,
        postalCode: normalizedPostalCode,
        country: country,
      };
      const privateUpdate = createUpdateObject(
        addressData,
        {
          street: originalData.street,
          houseNumber: originalData.houseNumber,
          city: originalData.city,
          postalCode: originalData.postalCode,
          country: originalData.country,
        },
        "address",
      );
      if (
        Object.keys(userUpdate).length === 0 &&
        Object.keys(privateUpdate).length === 0
      ) {
        window.showGlobalNotification("Žiadne zmeny na uloženie.", "info");
        setLoading(false);
        onClose();
        return;
      }
      const changeMessages = [];
      const fieldNames = {
        clubName: "Názov klubu",
        ico: "IČO",
        dic: "DIČ",
        icDph: "IČ DPH",
        street: "Ulica",
        houseNumber: "Číslo domu",
        city: "Mesto",
        postalCode: "PSČ",
        country: "Krajina",
      };
      for (const [key, value] of Object.entries(billingData)) {
        const originalValue = originalData[key] || "";
        const newValue = value || "";
        if (
          getNormalizedValue(newValue) !== getNormalizedValue(originalValue)
        ) {
          const fieldName = fieldNames[key] || key;
          const oldVal = originalValue || "prázdne";
          const newVal = newValue || "prázdne";
          changeMessages.push(
            `Zmena ${fieldName}: z '${oldVal}' na '${newVal}'`,
          );
        }
      }
      for (const [key, value] of Object.entries(addressData)) {
        const originalValue = originalData[key] || "";
        const newValue = value || "";
        if (
          getNormalizedValue(newValue) !== getNormalizedValue(originalValue)
        ) {
          const fieldName = fieldNames[key] || key;
          const oldVal = originalValue || "prázdne";
          const newVal = newValue || "prázdne";
          changeMessages.push(
            `Zmena ${fieldName}: z '${oldVal}' na '${newVal}'`,
          );
        }
      }
      if (changeMessages.length > 0) {
        await addDoc(collection(db, "notifications"), {
          userEmail: privateData?.email || "",
          changes: changeMessages,
          timestamp: serverTimestamp(),
        });
      }
      if (Object.keys(userUpdate).length > 0) {
        await updateDoc(doc(db, "users", user.uid), userUpdate);
      }
      if (Object.keys(privateUpdate).length > 0) {
        await updateDoc(doc(db, "usersprivate", user.uid), privateUpdate);
      }
      window.showGlobalNotification(
        "Fakturačné údaje boli aktualizované!",
        "success",
      );
      onClose();
    } catch (e) {
      setError(
        "Nepodarilo sa aktualizovať fakturačné údaje. Skúste to prosím neskôr.",
      );
      window.showGlobalNotification(
        "Nepodarilo sa aktualizovať fakturačné údaje. Skúste to prosím neskôr.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };
  const ModalHeader = React.createElement(
    "div",
    {
      className:
        "flex justify-between items-center px-4 py-3 border-b rounded-t-xl sticky top-0 z-10",
      style: {
        backgroundColor: roleColor,
      },
    },
    React.createElement(
      "h3",
      {
        className: "text-lg font-bold text-white",
      },
      "Upraviť fakturačné údaje",
    ),
    React.createElement(
      "button",
      {
        onClick: handleCloseWithCheck,
        className: "text-white hover:text-gray-200",
      },
      React.createElement(
        "svg",
        {
          className: "h-5 w-5",
          fill: "none",
          viewBox: "0 0 24 24",
          stroke: "currentColor",
        },
        React.createElement("path", {
          strokeLinecap: "round",
          strokeLinejoin: "round",
          strokeWidth: "2",
          d: "M6 18L18 6M6 6l12 12",
        }),
      ),
    ),
  );
  const isButtonEnabled = isFormChanged();
  const buttonStyle = {
    backgroundColor: isButtonEnabled ? roleColor : "white",
    color: isButtonEnabled ? "white" : roleColor,
    border: isButtonEnabled ? "none" : `2px solid ${roleColor}`,
    cursor: isButtonEnabled && !loading ? "pointer" : "not-allowed",
    boxShadow: isButtonEnabled
      ? "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)"
      : "none",
  };
  const ModalContent = React.createElement(
    "div",
    {
      className: "p-3 sm:p-4 h-full overflow-y-auto",
    },
    error &&
      React.createElement(
        "div",
        {
          className:
            "bg-red-100 border border-red-400 text-red-700 px-3 py-2 text-xs rounded relative mb-3",
          role: "alert",
        },
        error,
      ),
    React.createElement(
      "form",
      {
        onSubmit: handleUpdateBilling,
      },
      React.createElement(
        "div",
        {
          className: "mb-2 sm:mb-3",
        },
        React.createElement(
          "label",
          {
            className: "block text-gray-700 text-xs font-bold mb-1",
            htmlFor: "clubName",
          },
          "Oficiálny názov klubu",
        ),
        React.createElement("input", {
          type: "text",
          id: "clubName",
          value: clubName,
          onChange: (e) => handleValueChange(setClubName, e.target.value),
          placeholder: userProfileData.billing?.clubName || "-",
          className:
            "focus:outline-none shadow appearance-none border rounded-lg w-full py-1.5 px-2 text-sm text-gray-700 leading-tight",
          style: {
            borderColor: roleColor,
            boxShadow: "none",
          },
        }),
      ),
      React.createElement(
        "div",
        {
          className: "flex mb-2 sm:mb-3 space-x-2",
        },
        React.createElement(
          "div",
          {
            className: "w-2/3",
          },
          React.createElement(
            "label",
            {
              className: "block text-gray-700 text-xs font-bold mb-1",
              htmlFor: "street",
            },
            "Ulica",
          ),
          React.createElement("input", {
            type: "text",
            id: "street",
            value: street,
            onChange: (e) => handleValueChange(setStreet, e.target.value),
            placeholder: userProfileData.address?.street || "-",
            className:
              "focus:outline-none shadow appearance-none border rounded-lg w-full py-1.5 px-2 text-sm text-gray-700 leading-tight",
            style: {
              borderColor: roleColor,
              boxShadow: "none",
            },
          }),
        ),
        React.createElement(
          "div",
          {
            className: "w-1/3",
          },
          React.createElement(
            "label",
            {
              className: "block text-gray-700 text-xs font-bold mb-1",
              htmlFor: "houseNumber",
            },
            "Číslo domu",
          ),
          React.createElement("input", {
            type: "text",
            id: "houseNumber",
            value: houseNumber,
            onChange: (e) => handleValueChange(setHouseNumber, e.target.value),
            placeholder: userProfileData.address?.houseNumber || "-",
            className:
              "focus:outline-none shadow appearance-none border rounded-lg w-full py-1.5 px-2 text-sm text-gray-700 leading-tight",
            style: {
              borderColor: roleColor,
              boxShadow: "none",
            },
          }),
        ),
      ),
      React.createElement(
        "div",
        {
          className: "flex mb-2 sm:mb-3 space-x-2",
        },
        React.createElement(
          "div",
          {
            className: "w-2/3",
          },
          React.createElement(
            "label",
            {
              className: "block text-gray-700 text-xs font-bold mb-1",
              htmlFor: "city",
            },
            "Mesto",
          ),
          React.createElement("input", {
            type: "text",
            id: "city",
            value: city,
            onChange: (e) => handleValueChange(setCity, e.target.value),
            placeholder: userProfileData.address?.city || "-",
            className:
              "focus:outline-none shadow appearance-none border rounded-lg w-full py-1.5 px-2 text-sm text-gray-700 leading-tight",
            style: {
              borderColor: roleColor,
              boxShadow: "none",
            },
          }),
        ),
        React.createElement(
          "div",
          {
            className: "w-1/3",
          },
          React.createElement(
            "label",
            {
              className: "block text-gray-700 text-xs font-bold mb-1",
              htmlFor: "postalCode",
            },
            "PSČ",
          ),
          React.createElement("input", {
            type: "text",
            id: "postalCode",
            value: postalCode,
            onChange: handlePostalCodeChange,
            placeholder: userProfileData.address?.postalCode
              ? formatPostalCodeDisplay(userProfileData.address.postalCode)
              : "-",
            className:
              "focus:outline-none shadow appearance-none border rounded-lg w-full py-1.5 px-2 text-sm text-gray-700 leading-tight",
            style: {
              borderColor: roleColor,
              boxShadow: "none",
            },
          }),
        ),
      ),
      React.createElement(
        "div",
        {
          className: "mb-2 sm:mb-3",
        },
        React.createElement(
          "label",
          {
            className: "block text-gray-700 text-xs font-bold mb-1",
            htmlFor: "country",
          },
          "Krajina",
        ),
        React.createElement("input", {
          type: "text",
          id: "country",
          value: country,
          onChange: (e) => handleValueChange(setCountry, e.target.value),
          placeholder: userProfileData.address?.country || "-",
          className:
            "focus:outline-none shadow appearance-none border rounded-lg w-full py-1.5 px-2 text-sm text-gray-700 leading-tight",
          style: {
            borderColor: roleColor,
            boxShadow: "none",
          },
        }),
      ),
      React.createElement(
        "div",
        {
          className: "flex mb-2 sm:mb-3 space-x-2",
        },
        React.createElement(
          "div",
          {
            className: "w-1/3",
          },
          React.createElement(
            "label",
            {
              className: "block text-gray-700 text-xs font-bold mb-1",
              htmlFor: "ico",
            },
            "IČO",
          ),
          React.createElement("input", {
            type: "text",
            id: "ico",
            value: ico,
            onChange: (e) =>
              handleValueChange(setIco, e.target.value.replace(/[^0-9]/g, "")),
            placeholder: userProfileData.billing?.ico || "-",
            className:
              "focus:outline-none shadow appearance-none border rounded-lg w-full py-1.5 px-2 text-sm text-gray-700 leading-tight",
            style: {
              borderColor: roleColor,
              boxShadow: "none",
            },
          }),
        ),
        React.createElement(
          "div",
          {
            className: "w-1/3",
          },
          React.createElement(
            "label",
            {
              className: "block text-gray-700 text-xs font-bold mb-1",
              htmlFor: "dic",
            },
            "DIČ",
          ),
          React.createElement("input", {
            type: "text",
            id: "dic",
            value: dic,
            onChange: (e) =>
              handleValueChange(setDic, e.target.value.replace(/[^0-9]/g, "")),
            placeholder: userProfileData.billing?.dic || "-",
            className:
              "focus:outline-none shadow appearance-none border rounded-lg w-full py-1.5 px-2 text-sm text-gray-700 leading-tight",
            style: {
              borderColor: roleColor,
              boxShadow: "none",
            },
          }),
        ),
        React.createElement(
          "div",
          {
            className: "w-1/3",
          },
          React.createElement(
            "label",
            {
              className: "block text-gray-700 text-xs font-bold mb-1",
              htmlFor: "icDph",
            },
            "IČ DPH",
          ),
          React.createElement("input", {
            type: "text",
            id: "icDph",
            value: icDph,
            onChange: handleIcDphChange,
            placeholder: userProfileData.billing?.icDph || "-",
            className:
              "focus:outline-none shadow appearance-none border rounded-lg w-full py-1.5 px-2 text-sm text-gray-700 leading-tight",
            style: {
              borderColor: roleColor,
              boxShadow: "none",
            },
          }),
        ),
      ),
      React.createElement(
        "div",
        {
          className: "flex justify-end mt-4",
        },
        React.createElement(
          "button",
          {
            type: "submit",
            className: `px-5 py-2 rounded-full font-bold text-sm transition-all duration-300 ${isButtonEnabled ? "hover:scale-105" : "cursor-not-allowed"} focus:outline-none`,
            disabled: !isButtonEnabled || loading,
            style: buttonStyle,
          },
          loading ? "Ukladám..." : "Uložiť zmeny",
        ),
      ),
    ),
  );
  const modal = show
    ? React.createElement(
        "div",
        {
          className:
            "fixed inset-0 bg-gray-900 bg-opacity-50 flex items-center justify-center z-[10000] p-2 sm:p-4",
          onClick: (e) => {
            if (e.target === e.currentTarget) {
              handleCloseWithCheck();
            }
          },
        },
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-xl shadow-xl w-full max-w-md sm:max-w-lg mx-auto flex flex-col max-h-[90vh]",
          },
          ModalHeader,
          React.createElement(
            "div",
            {
              className: "flex-grow overflow-y-auto",
            },
            ModalContent,
          ),
        ),
      )
    : null;
  return ReactDOM.createPortal(modal, document.body);
};
