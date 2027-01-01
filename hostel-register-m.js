import { createUserWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
  collection,
  doc,
  setDoc,
  addDoc,
  serverTimestamp,
  onSnapshot,
  Timestamp,
} from "./firestore.js";
import { CountryCodeModal } from "./register-page1-m.js";
const RECAPTCHA_SITE_KEY = window.recaptchaSiteKey;
const GOOGLE_APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbx7_Bz9yEKegZpq5oFb_HohifBGr12DbW5XaEQP2IsyFafuQk1JSovr4325KjSGwg/exec";
function PasswordInput({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  showPassword,
  toggleShowPassword,
  onCopy,
  onPaste,
  onCut,
  disabled,
  validationStatus,
  onFocus,
}) {
  const EyeIcon = React.createElement(
    "svg",
    {
      className: "h-5 w-5 text-gray-500",
      fill: "none",
      viewBox: "0 0 24 24",
      stroke: "currentColor",
    },
    React.createElement("path", {
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "2",
      d: "M15 12a3 3 0 11-6 0 3 3 0 016 0z",
    }),
    React.createElement("path", {
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "2",
      d: "M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z",
    }),
  );
  const EyeOffIcon = React.createElement(
    "svg",
    {
      className: "h-5 w-5 text-gray-500",
      fill: "none",
      viewBox: "0 0 24 24",
      stroke: "currentColor",
    },
    React.createElement("path", {
      fill: "currentColor",
      stroke: "none",
      d: "M15 12a3 3 0 11-6 0 3 3 0 016 0z",
    }),
    React.createElement("path", {
      fill: "none",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "2",
      d: "M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z",
    }),
    React.createElement("line", {
      x1: "21",
      y1: "3",
      x2: "3",
      y2: "21",
      stroke: "currentColor",
      strokeWidth: "2",
    }),
  );
  return React.createElement(
    "div",
    {
      className: "mb-4",
    },
    React.createElement(
      "label",
      {
        className: "block text-gray-700 text-xs font-bold mb-2",
        htmlFor: id,
      },
      label,
      React.createElement(
        "sup",
        {
          className: "text-red-500 text-[10px] ml-1",
        },
        "*",
      ),
    ),
    React.createElement(
      "div",
      {
        className:
          "relative shadow border rounded-lg w-full focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 transition-all duration-200",
      },
      React.createElement("input", {
        type: showPassword ? "text" : "password",
        id: id,
        className:
          "w-full py-1 px-1.5 text-gray-700 leading-tight focus:outline-none bg-white border-none rounded-none",
        value: value,
        onChange: onChange,
        onCopy: (e) => e.preventDefault(),
        onPaste: (e) => e.preventDefault(),
        onCut: (e) => e.preventDefault(),
        required: true,
        placeholder: placeholder,
        autoComplete: autoComplete,
        disabled: disabled,
        onFocus: onFocus,
      }),
      React.createElement(
        "button",
        {
          type: "button",
          onClick: toggleShowPassword,
          className:
            "absolute inset-y-0 right-0 pr-1.5 flex items-center text-xs leading-5 focus:outline-none",
          disabled: disabled,
        },
        showPassword ? EyeIcon : EyeOffIcon,
      ),
    ),
    validationStatus &&
      React.createElement(
        "div",
        {
          className: "text-gray-600 text-[10px] italic mt-1",
        },
        React.createElement(
          "p",
          {
            className: "font-semibold mb-1",
          },
          "Heslo musí obsahovať:",
        ),
        React.createElement(
          "ul",
          {
            className: "list-none pl-0",
          },
          React.createElement(
            "li",
            {
              className: `flex items-center ${validationStatus.minLength ? "text-green-600" : "text-gray-600"}`,
            },
            React.createElement(
              "span",
              {
                className: "mr-2",
              },
              validationStatus.minLength ? "✔" : "•",
            ),
            "aspoň 10 znakov,",
          ),
          React.createElement(
            "li",
            {
              className: `flex items-center ${validationStatus.hasUpperCase ? "text-green-600" : "text-gray-600"}`,
            },
            React.createElement(
              "span",
              {
                className: "mr-2",
              },
              validationStatus.hasUpperCase ? "✔" : "•",
            ),
            "aspoň jedno veľké písmeno,",
          ),
          React.createElement(
            "li",
            {
              className: `flex items-center ${validationStatus.hasLowerCase ? "text-green-600" : "text-gray-600"}`,
            },
            React.createElement(
              "span",
              {
                className: "mr-2",
              },
              validationStatus.hasLowerCase ? "✔" : "•",
            ),
            "aspoň jedno malé písmeno,",
          ),
          React.createElement(
            "li",
            {
              className: `flex items-center ${validationStatus.hasNumber ? "text-green-600" : "text-gray-600"}`,
            },
            React.createElement(
              "span",
              {
                className: "mr-2",
              },
              validationStatus.hasNumber ? "✔" : "•",
            ),
            "aspoň jednu číslicu.",
          ),
        ),
      ),
  );
}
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
  let bgColorClass;
  if (type === "success") {
    bgColorClass = "bg-green-500";
  } else if (type === "error") {
    bgColorClass = "bg-red-600";
  } else {
    bgColorClass = "bg-blue-500";
  }
  return React.createElement(
    "div",
    {
      className: `fixed top-14 right-4 ${bgColorClass} text-white p-4 rounded-lg shadow-lg transition-transform transform ${show ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"}`,
      style: {
        zIndex: 1000,
      },
    },
    React.createElement(
      "p",
      {
        className: "font-semibold",
      },
      message,
    ),
  );
}
function App() {
  const auth = window.auth;
  const db = window.db;
  const isAuthReady = window.isGlobalAuthReady;
  const [pageLoading, setPageLoading] = React.useState(true);
  const [pageVisible, setPageVisible] = React.useState(false);
  const [registrationLimit, setRegistrationLimit] = React.useState(null);
  const recaptchaWidgetIdRef = React.useRef(null);
  const phoneInputRef = React.useRef(null);
  const [formSubmitting, setFormSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState("");
  const [successMessage, setSuccessMessage] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [contactPhoneNumber, setContactPhoneNumber] = React.useState("");
  const [selectedCountryDialCode, setSelectedCountryDialCode] =
    React.useState("+421");
  const [isCountryCodeModalOpen, setIsCountryCodeModalOpen] =
    React.useState(false);
  const [showPasswordReg, setShowPasswordReg] = React.useState(false);
  const [showConfirmPasswordReg, setShowConfirmPasswordReg] =
    React.useState(false);
  const [passwordValidationStatus, setPasswordValidationStatus] =
    React.useState({
      minLength: false,
      maxLength: false,
      hasUpperCase: false,
      hasLowerCase: false,
      hasNumber: false,
      isValid: false,
    });
  const [isConfirmPasswordMatching, setIsConfirmPasswordMatching] =
    React.useState(false);
  const [confirmPasswordTouched, setConfirmPasswordTouched] =
    React.useState(false);
  const [emailTouched, setEmailTouched] = React.useState(false);
  const [accommodations, setAccommodations] = React.useState([]);
  const [selectedAccommodationId, setSelectedAccommodationId] =
    React.useState("");
  const [accommodationsLoading, setAccommodationsLoading] =
    React.useState(true);
  const [accommodationsError, setAccommodationsError] = React.useState("");
  const [registeredAccommodationIds, setRegisteredAccommodationIds] =
    React.useState(null);
  const [registeredAccommodationsError, setRegisteredAccommodationsError] =
    React.useState("");
  const [dataEditDeadline, setDataEditDeadline] = React.useState(null);

  React.useEffect(() => {
    if (document.querySelector('script[src*="recaptcha/enterprise.js"]')) {
      return;
    }
    const script = document.createElement("script");
    script.src = `https://www.google.com/recaptcha/enterprise.js?render=${RECAPTCHA_SITE_KEY}`;
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }, []);

  React.useEffect(() => {
    if (auth && db && isAuthReady) {
      setPageLoading(false);
      if (window.isRegisteringHostel) return;
      if (auth.currentUser) {
        window.location.href = "logged-in-my-data";
      } else if (
        registrationLimit !== null &&
        (!Number.isFinite(registrationLimit) || registrationLimit <= 0)
      ) {
        window.location.href = "index";
      }
    }
  }, [auth, db, isAuthReady, registrationLimit]);

  React.useEffect(() => {
    if (!db || !isAuthReady) return;
    const unsubscribe = onSnapshot(
      doc(db, "pages", "hostel-register"),
      (docSnap) => {
        const data = docSnap.exists() ? docSnap.data() : {};
        const limit = data.registrationLimit;
        const numericLimit = Number(limit);
        setRegistrationLimit(
          limit === undefined || limit === null ? null : numericLimit,
        );
        setPageVisible(
          docSnap.exists() &&
            data.visible === true &&
            (limit === undefined ||
              limit === null ||
              (Number.isFinite(numericLimit) && numericLimit > 0)),
        );
      },
      () => setPageVisible(false),
    );
    return () => unsubscribe();
  }, [db, isAuthReady]);

  React.useEffect(() => {
    if (!db || !isAuthReady) return;
    const unsubscribe = onSnapshot(
      doc(db, "settings", "registration"),
      (docSnap) => {
        if (!docSnap.exists()) {
          setDataEditDeadline(null);
          return;
        }
        const deadline = docSnap.data().dataEditDeadline;
        let deadlineDate = null;
        if (deadline) {
          if (typeof deadline.toDate === "function") {
            deadlineDate = deadline.toDate();
          } else if (deadline instanceof Date) {
            deadlineDate = deadline;
          } else if (typeof deadline.seconds === "number") {
            deadlineDate = new Date(deadline.seconds * 1000);
          } else {
            deadlineDate = new Date(deadline);
          }
        }
        setDataEditDeadline(deadlineDate);
      },
      () => setDataEditDeadline(null),
    );
    return () => unsubscribe();
  }, [db, isAuthReady]);

  React.useEffect(() => {
    if (!db || !isAuthReady) return;
    setAccommodationsLoading(true);
    const unsubscribe = onSnapshot(
      collection(db, "places"),
      (snapshot) => {
        const items = [];
        snapshot.forEach((placeDoc) => {
          const data = placeDoc.data() || {};
          if (data.type !== "ubytovanie") return;
          const name = String(data.name || "").trim();
          if (!name) return;
          items.push({
            id: placeDoc.id,
            name,
            accommodationType:
              typeof data.accommodationType === "string"
                ? data.accommodationType.trim()
                : "",
          });
        });
        items.sort((a, b) => a.name.localeCompare(b.name, "sk"));
        setAccommodations(items);
        setSelectedAccommodationId((current) =>
          items.some((item) => item.id === current) ? current : "",
        );
        setAccommodationsError("");
        setAccommodationsLoading(false);
      },
      (error) => {
        setAccommodationsError(
          `Ubytovne sa nepodarilo načítať: ${error.message}`,
        );
        setAccommodationsLoading(false);
      },
    );
    return () => unsubscribe();
  }, [db, isAuthReady]);

  React.useEffect(() => {
    if (!db || !isAuthReady) return;
    setRegisteredAccommodationIds(null);
    setRegisteredAccommodationsError("");
    const unsubscribe = onSnapshot(
      collection(db, "users"),
      (snapshot) => {
        const ids = {};
        snapshot.forEach((userDoc) => {
          const data = userDoc.data() || {};
          if (data.role === "hostel" && data.accommodationId) {
            ids[data.accommodationId] = true;
          }
        });
        setRegisteredAccommodationIds(ids);
        setSelectedAccommodationId((current) =>
          current && ids[current] ? "" : current,
        );
        setRegisteredAccommodationsError("");
      },
      (error) => {
        setRegisteredAccommodationIds(null);
        setRegisteredAccommodationsError(
          `Registrácie ubytovní sa nepodarilo načítať: ${error.message}`,
        );
      },
    );
    return () => unsubscribe();
  }, [db, isAuthReady]);

  const getRecaptchaToken = async (action) => {
    if (
      typeof window.grecaptcha === "undefined" ||
      !window.grecaptcha.enterprise ||
      !window.grecaptcha.enterprise.ready
    ) {
      setErrorMessage("reCAPTCHA API nie je načítané alebo pripravené.");
      return null;
    }
    try {
      await new Promise((resolve) =>
        window.grecaptcha.enterprise.ready(resolve),
      );
      if (recaptchaWidgetIdRef.current === null) {
        const container = document.createElement("div");
        container.style.display = "none";
        document.body.appendChild(container);
        recaptchaWidgetIdRef.current = window.grecaptcha.enterprise.render(
          container,
          {
            sitekey: RECAPTCHA_SITE_KEY,
            size: "invisible",
          },
        );
      }
      return await window.grecaptcha.enterprise.execute(
        recaptchaWidgetIdRef.current,
        { action },
      );
    } catch (error) {
      setErrorMessage(`reCAPTCHA chyba: ${error.message}`);
      return null;
    }
  };

  const validatePassword = (pwd) => {
    const status = {
      minLength: pwd.length >= 10,
      maxLength: pwd.length <= 4096,
      hasUpperCase: /[A-Z]/.test(pwd),
      hasLowerCase: /[a-z]/.test(pwd),
      hasNumber: /[0-9]/.test(pwd),
    };
    status.isValid =
      status.minLength &&
      status.maxLength &&
      status.hasUpperCase &&
      status.hasLowerCase &&
      status.hasNumber;
    return status;
  };

  const validateEmail = (value) => {
    const atIndex = value.indexOf("@");
    if (atIndex === -1) return false;
    const domainPart = value.substring(atIndex + 1);
    const dotIndexInDomain = domainPart.indexOf(".");
    if (dotIndexInDomain === -1) return false;
    const lastDotIndex = value.lastIndexOf(".");
    if (lastDotIndex === -1 || lastDotIndex < atIndex) return false;
    return value.substring(lastDotIndex + 1).length >= 2;
  };

  const getFormattedCursorPos = (rawCursorPos, newFormattedValue) => {
    if (rawCursorPos === 0) {
      return 0;
    }
    let currentRawDigits = 0;
    let formattedPos = 0;
    for (let i = 0; i < newFormattedValue.length; i++) {
      if (newFormattedValue[i] !== " ") {
        currentRawDigits++;
      }
      formattedPos = i + 1;
      if (currentRawDigits === rawCursorPos) {
        if (
          formattedPos < newFormattedValue.length &&
          newFormattedValue[formattedPos] === " " &&
          (formattedPos + 1) % 4 === 0
        ) {
          return formattedPos + 1;
        }
        return formattedPos;
      }
    }
    return newFormattedValue.length;
  };

  const handlePhoneNumberInputChange = (event) => {
    const input = event.target;
    const originalValue = input.value;
    const originalCursorPos = input.selectionStart;
    let originalCleanedCursorPos = 0;
    for (let i = 0; i < originalCursorPos; i++) {
      if (originalValue[i] >= "0" && originalValue[i] <= "9") {
        originalCleanedCursorPos++;
      }
    }
    const newCleanedValue = originalValue.replace(/\D/g, "");
    let newFormattedValue = "";
    for (let i = 0; i < newCleanedValue.length; i++) {
      newFormattedValue += newCleanedValue[i];
      if ((i + 1) % 3 === 0 && i + 1 < newCleanedValue.length) {
        newFormattedValue += " ";
      }
    }
    setContactPhoneNumber(newFormattedValue);
    setTimeout(() => {
      if (phoneInputRef.current) {
        const newCursorFormattedPos = getFormattedCursorPos(
          originalCleanedCursorPos,
          newFormattedValue,
        );
        phoneInputRef.current.setSelectionRange(
          newCursorFormattedPos,
          newCursorFormattedPos,
        );
      }
    }, 0);
  };

  const handlePhoneNumberKeyDown = (event) => {
    const input = event.target;
    const value = input.value;
    const cursorPosition = input.selectionStart;
    if (event.key === "Backspace") {
      if (
        cursorPosition > 0 &&
        cursorPosition % 4 === 0 &&
        value.charAt(cursorPosition - 1) === " "
      ) {
        event.preventDefault();
        const newValue =
          value.substring(0, cursorPosition - 2) +
          value.substring(cursorPosition);
        handlePhoneNumberInputChange({
          target: {
            id: "contactPhoneNumber",
            value: newValue,
            selectionStart: cursorPosition - 2,
            selectionEnd: cursorPosition - 2,
          },
        });
      }
    } else if (event.key === "Delete") {
      if (cursorPosition < value.length) {
        event.preventDefault();
        const newValue =
          value.substring(0, cursorPosition) +
          value.substring(cursorPosition + 1);
        handlePhoneNumberInputChange({
          target: {
            id: "contactPhoneNumber",
            value: newValue,
            selectionStart: cursorPosition,
            selectionEnd: cursorPosition,
          },
        });
      }
    }
  };

  React.useEffect(() => {
    const status = validatePassword(password);
    setPasswordValidationStatus(status);
    setIsConfirmPasswordMatching(
      password === confirmPassword && password.length > 0 && status.isValid,
    );
  }, [password, confirmPassword]);

  const selectedAccommodation =
    accommodations.find((item) => item.id === selectedAccommodationId) ||
    null;

  const handleRegisterHostel = async (event) => {
    event.preventDefault();
    if (!auth || !db) {
      setErrorMessage("Firebase Auth alebo Firestore nie je inicializovaný.");
      return;
    }
    if (
      registrationLimit !== null &&
      (!Number.isFinite(registrationLimit) || registrationLimit <= 0)
    ) {
      setPageVisible(false);
      setErrorMessage("Registrácia ubytovne je uzavretá.");
      return;
    }
    if (!dataEditDeadline) {
      setErrorMessage(
        "Dátum na úpravu údajov sa načítava alebo nie je nastavený. Skúste to prosím neskôr.",
      );
      return;
    }
    if (
      !selectedAccommodation ||
      !firstName.trim() ||
      !lastName.trim() ||
      !contactPhoneNumber.trim() ||
      !email.trim() ||
      !password ||
      !confirmPassword
    ) {
      setErrorMessage("Vyplňte prosím všetky povinné polia.");
      return;
    }
    if (!validateEmail(email)) {
      setErrorMessage("Zadajte platnú e-mailovú adresu.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Heslá sa nezhodujú. Skontrolujte ich prosím.");
      return;
    }
    if (!passwordValidationStatus.isValid) {
      setErrorMessage(
        "Heslo nespĺňa všetky požiadavky. Skontrolujte prosím zoznam pod heslom.",
      );
      return;
    }
    if (registeredAccommodationIds === null) {
      setErrorMessage(
        "Registrácie ubytovní sa načítavajú. Skúste to prosím neskôr.",
      );
      return;
    }
    if (registeredAccommodationIds[selectedAccommodation.id]) {
      setErrorMessage("Táto ubytovňa je už registrovaná.");
      return;
    }
    const recaptchaToken = await getRecaptchaToken("hostel_register");
    if (!recaptchaToken) {
      setErrorMessage("Overenie reCAPTCHA zlyhalo. Skúste to prosím znova.");
      return;
    }
    setFormSubmitting(true);
    setErrorMessage("");
    setSuccessMessage("");
    window.isRegisteringHostel = true;
    let emailError = "";
    const fullPhoneNumber = `${selectedCountryDialCode} ${contactPhoneNumber}`;
    try {
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        email,
        password,
      );
      const userDataToSave = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        displayName: `${firstName.trim()} ${lastName.trim()}`,
        role: "hostel",
        approved: false,
        accommodationId: selectedAccommodation.id,
        accommodationName: selectedAccommodation.name,
        accommodationType: selectedAccommodation.accommodationType || "",
        registrationDate: serverTimestamp(),
        displayNotifications: true,
        passwordLastChanged: serverTimestamp(),
        dataEditDeadline: dataEditDeadline
          ? Timestamp.fromDate(dataEditDeadline)
          : null,
      };
      await setDoc(
        doc(db, "users", userCredential.user.uid),
        userDataToSave,
      );
      await setDoc(doc(db, "usersprivate", userCredential.user.uid), {
        email,
        contactPhoneNumber: fullPhoneNumber,
      });
      if (registrationLimit !== null) {
        const newRegistrationLimit = Math.max(0, registrationLimit - 1);
        await setDoc(
          doc(db, "pages", "hostel-register"),
          {
            registrationLimit: newRegistrationLimit,
            visible: newRegistrationLimit > 0,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
        setRegistrationLimit(newRegistrationLimit);
        setPageVisible(newRegistrationLimit > 0);
      }
      try {
        await fetch(GOOGLE_APPS_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          mode: "no-cors",
          body: JSON.stringify({
            action: "sendHostelRegistrationEmail",
            email,
            isAdmin: false,
            isHostel: true,
            role: "hostel",
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            contactPhoneNumber: fullPhoneNumber,
            accommodationId: selectedAccommodation.id,
            accommodationName: selectedAccommodation.name,
            accommodationType: selectedAccommodation.accommodationType || "",
          }),
        });
      } catch (error) {
        emailError = error.message;
      }
      try {
        await addDoc(collection(db, "notifications"), {
          userEmail: email,
          message: `Nová registrácia ubytovne ${selectedAccommodation.name} pre ${email}. Čaká sa na schválenie.`,
          timestamp: serverTimestamp(),
          recipientId: "all_admins",
          performedBy: email,
          read: false,
        });
      } catch (error) {}
      setSuccessMessage(
        `Registrácia ubytovne ${selectedAccommodation.name} pre ${email} bola odoslaná. Čaká sa na schválenie administrátorom.${emailError ? ` Potvrdzovací e-mail sa nepodarilo odoslať: ${emailError}` : ""}`,
      );
      setFormSubmitting(false);
      setTimeout(async () => {
        if (auth.currentUser) {
          try {
            await auth.signOut();
          } catch (error) {}
        }
        window.isRegisteringHostel = false;
        window.location.href = "login?status=unapproved_hostel";
      }, 20000);
    } catch (error) {
      if (auth.currentUser) {
        try {
          await auth.signOut();
        } catch (signOutError) {}
      }
      window.isRegisteringHostel = false;
      if (error.code === "auth/email-already-in-use") {
        setErrorMessage("E-mailová adresa už existuje. Vyberte prosím inú.");
      } else if (error.code === "auth/weak-password") {
        setErrorMessage("Heslo je príliš slabé. " + error.message);
      } else if (error.code === "auth/invalid-email") {
        setErrorMessage("Neplatný formát e-mailovej adresy.");
      } else {
        setErrorMessage(`Chyba pri registrácii: ${error.message}`);
      }
      setFormSubmitting(false);
    }
  };

  const isFormValid =
    (registrationLimit === null ||
      (Number.isFinite(registrationLimit) && registrationLimit > 0)) &&
    selectedAccommodation !== null &&
    registeredAccommodationIds !== null &&
    !registeredAccommodationIds?.[selectedAccommodation?.id] &&
    dataEditDeadline !== null &&
    firstName.trim() !== "" &&
    lastName.trim() !== "" &&
    contactPhoneNumber.trim() !== "" &&
    email.trim() !== "" &&
    validateEmail(email) &&
    passwordValidationStatus.isValid &&
    isConfirmPasswordMatching;

  if (pageLoading) {
    return React.createElement(
      "div",
      { className: "flex items-center justify-center min-h-screen bg-gray-100" },
      React.createElement(
        "div",
        { className: "text-lg font-semibold text-gray-700" },
        "Načítavam...",
      ),
    );
  }
  const allAccommodationsRegistered =
    accommodations.length > 0 &&
    registeredAccommodationIds !== null &&
    accommodations.every(
      (item) => registeredAccommodationIds[item.id] === true,
    );
  const hasUnregisteredAccommodations =
    !accommodationsLoading &&
    registeredAccommodationIds !== null &&
    accommodations.some(
      (item) => registeredAccommodationIds[item.id] !== true,
    );
  if (!pageVisible && !successMessage) return null;
  if (successMessage) {
    return React.createElement(
      "div",
      {
        className:
          "min-h-screen bg-gray-100 flex flex-col items-center justify-center font-inter overflow-y-auto",
      },
      React.createElement(
        "div",
        { className: "w-full max-w-md mt-4 mb-4 p-2" },
        React.createElement(
          "div",
          {
            className:
              "bg-green-700 text-white p-4 rounded-lg shadow-xl w-full text-center text-xs",
          },
          React.createElement(
            "h1",
            { className: "text-xl font-bold text-center mb-3" },
            "Registrácia ubytovne úspešná!",
          ),
          React.createElement("p", { className: "text-white" }, successMessage),
          React.createElement(
            "p",
            { className: "text-gray-200 text-xs mt-2" },
            "Presmerovanie na prihlasovaciu stránku (20s)...",
          ),
        ),
      ),
    );
  }

  if (
    allAccommodationsRegistered &&
    !formSubmitting &&
    !successMessage
  ) {
    return React.createElement(
      "div",
      {
        className:
          "min-h-screen flex flex-col justify-center bg-gray-100 items-center p-4",
      },
      React.createElement(
        "div",
        {
          className: "bg-white rounded-lg shadow-md w-full max-w-md p-8 text-center",
          role: "status",
        },
        "Všetky ubytovne sú už registrované",
      ),
    );
  }

  if (!hasUnregisteredAccommodations) return null;

  const inputClasses =
    "w-full py-1 px-1.5 text-gray-700 leading-tight focus:outline-none bg-white border-none rounded-none";
  const inputWrapperClasses =
    "shadow border rounded-lg w-full focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 transition-all duration-200";
  const withInputWrapper = (input) =>
    React.createElement(
      "div",
      { className: inputWrapperClasses },
      input,
    );
  const labelClasses = "block text-gray-700 text-xs font-bold mb-2";
  const requiredMark = React.createElement(
    "sup",
    { className: "text-red-500 text-[10px] ml-1" },
    "*",
  );
  const chevronDown = React.createElement(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      width: "24",
      height: "24",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      className: "lucide lucide-chevron-down h-5 w-5 ml-2",
    },
    React.createElement("path", { d: "m6 9 6 6 6-6" }),
  );
  const buttonClasses = `font-bold py-2 px-4 rounded-lg focus:outline-none focus:shadow-outline w-full transition-colors duration-200 ${formSubmitting || !isFormValid ? "bg-white text-blue-500 border border-blue-500 cursor-not-allowed" : "bg-blue-500 hover:bg-blue-700 text-white"}`;

  return React.createElement(
    "div",
    {
      className:
        "min-h-screen flex flex-col justify-start bg-gray-100 items-center p-4",
    },
    errorMessage &&
      React.createElement(NotificationModal, {
        message: errorMessage,
        onClose: () => setErrorMessage(""),
        type: "error",
      }),
    React.createElement(
      "div",
      { className: "w-full max-w-md" },
      React.createElement(
        "div",
        {
          className: "bg-white rounded-lg shadow-md w-full p-8",
          style: { paddingBottom: "100px" },
        },
        errorMessage &&
          React.createElement(
            "div",
            {
              className:
                "bg-red-100 border border-red-400 text-red-700 px-2 py-2 rounded relative mb-2 whitespace-pre-wrap text-xs",
              role: "alert",
            },
            errorMessage,
          ),
        React.createElement(
          "h1",
          { className: "text-lg font-bold mb-6 text-center text-gray-800" },
          "Registrácia ubytovne",
        ),
        React.createElement(
          "form",
          { onSubmit: handleRegisterHostel, className: "space-y-4" },
          React.createElement(
            "div",
            {
              className: "border-t border-gray-200 pt-2 mt-4",
            },
            React.createElement(
              "label",
              { className: labelClasses, htmlFor: "reg-accommodation" },
              "Ubytovňa",
              requiredMark,
            ),
            withInputWrapper(React.createElement(
              "select",
              {
                id: "reg-accommodation",
                className: inputClasses,
                value: selectedAccommodationId,
                onChange: (event) =>
                  setSelectedAccommodationId(event.target.value),
                required: true,
                disabled:
                  formSubmitting ||
                  accommodationsLoading ||
                  registeredAccommodationIds === null,
              },
              React.createElement(
                "option",
                { value: "" },
                accommodationsLoading
                  ? "Načítavam ubytovne..."
                  : "Vyberte ubytovňu",
              ),
              accommodations.map((item) => {
                const isRegistered =
                  registeredAccommodationIds?.[item.id] === true;
                return React.createElement(
                  "option",
                  {
                    key: item.id,
                    value: item.id,
                    disabled: isRegistered,
                    className: isRegistered
                      ? "text-gray-400 cursor-not-allowed"
                      : "",
                    style: isRegistered
                      ? { color: "#9ca3af", cursor: "not-allowed" }
                      : undefined,
                  },
                  `${item.name}${isRegistered ? " (registrované)" : ""}`,
                );
              }),
            )),
            accommodationsError &&
              React.createElement(
                "p",
                { className: "text-red-500 text-[10px] italic mt-0.5" },
                accommodationsError,
              ),
            registeredAccommodationsError &&
              React.createElement(
                "p",
                { className: "text-red-500 text-[10px] italic mt-0.5" },
                registeredAccommodationsError,
              ),
            !accommodationsLoading &&
              accommodations.length === 0 &&
              !accommodationsError &&
              React.createElement(
                "p",
                { className: "text-gray-500 text-[10px] italic mt-0.5" },
                "Žiadne ubytovne nie sú k dispozícii.",
              ),
          ),
          React.createElement(
            "div",
            {
              className: "mb-4",
            },
            React.createElement(
              "label",
              { className: labelClasses, htmlFor: "reg-first-name" },
              "Meno",
              requiredMark,
            ),
            withInputWrapper(React.createElement("input", {
              type: "text",
              id: "reg-first-name",
              className: inputClasses,
              value: firstName,
              onChange: (event) => setFirstName(event.target.value),
              required: true,
              placeholder: "Zadajte svoje meno",
              autoComplete: "given-name",
              disabled: formSubmitting,
            })),
          ),
          React.createElement(
            "div",
            {
              className: "mb-4",
            },
            React.createElement(
              "label",
              { className: labelClasses, htmlFor: "reg-last-name" },
              "Priezvisko",
              requiredMark,
            ),
            withInputWrapper(React.createElement("input", {
              type: "text",
              id: "reg-last-name",
              className: inputClasses,
              value: lastName,
              onChange: (event) => setLastName(event.target.value),
              required: true,
              placeholder: "Zadajte svoje priezvisko",
              autoComplete: "family-name",
              disabled: formSubmitting,
            })),
          ),
          React.createElement(
            "div",
            {
              className: "mb-4",
            },
            React.createElement(
              "label",
              { className: labelClasses, htmlFor: "contactPhoneNumber" },
              "Telefónne číslo",
              requiredMark,
            ),
            React.createElement(
              "div",
              {
                className:
                  "flex shadow border rounded-lg focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500 transition-all duration-200",
              },
              React.createElement(
                "button",
                {
                  type: "button",
                  className:
                    "bg-white text-gray-800 font-bold py-1 px-1.5 rounded-l-lg focus:outline-none flex-shrink-0 flex items-center",
                  onClick: () => setIsCountryCodeModalOpen(true),
                  disabled: formSubmitting,
                  "aria-label": "Zmeniť predvoľbu",
                },
                selectedCountryDialCode || "+XXX",
                chevronDown,
              ),
              React.createElement("input", {
                type: "tel",
                id: "contactPhoneNumber",
                className:
                  "w-full py-1 px-1.5 text-gray-700 leading-tight focus:outline-none bg-white rounded-r-lg flex-grow min-w-0 border-none rounded-none",
                value: contactPhoneNumber,
                onChange: handlePhoneNumberInputChange,
                onKeyDown: handlePhoneNumberKeyDown,
                ref: phoneInputRef,
                required: true,
                placeholder: "Zadajte telefónne číslo",
                autoComplete: "tel",
                disabled: formSubmitting,
              }),
            ),
          ),
          React.createElement(
            "div",
            {
              className: "mb-4",
            },
            React.createElement(
              "label",
              { className: labelClasses, htmlFor: "reg-email" },
              "E-mailová adresa",
              requiredMark,
            ),
            withInputWrapper(React.createElement("input", {
              type: "email",
              id: "reg-email",
              className: `${inputClasses} ${emailTouched && email.trim() !== "" && !validateEmail(email) ? "border-red-500" : ""}`,
              value: email,
              onChange: (event) => setEmail(event.target.value),
              onFocus: () => setEmailTouched(true),
              required: true,
              placeholder: "Zadajte svoju e-mailovú adresu",
              autoComplete: "email",
              disabled: formSubmitting,
            })),
            emailTouched &&
              email.trim() !== "" &&
              !validateEmail(email) &&
              React.createElement(
                "p",
                { className: "text-red-500 text-[10px] italic mt-0.5" },
                "Zadajte platnú e-mailovú adresu.",
              ),
          ),
          React.createElement(PasswordInput, {
            id: "reg-password",
            label: "Heslo",
            value: password,
            onChange: (event) => setPassword(event.target.value),
            onCopy: (event) => event.preventDefault(),
            onPaste: (event) => event.preventDefault(),
            onCut: (event) => event.preventDefault(),
            placeholder: "Zvoľte si heslo",
            autoComplete: "new-password",
            showPassword: showPasswordReg,
            toggleShowPassword: () => setShowPasswordReg(!showPasswordReg),
            disabled: formSubmitting,
            validationStatus: passwordValidationStatus,
          }),
          React.createElement(PasswordInput, {
            id: "reg-confirm-password",
            label: "Potvrdiť heslo",
            value: confirmPassword,
            onChange: (event) => {
              setConfirmPassword(event.target.value);
              setConfirmPasswordTouched(true);
            },
            onFocus: () => setConfirmPasswordTouched(true),
            onCopy: (event) => event.preventDefault(),
            onPaste: (event) => event.preventDefault(),
            onCut: (event) => event.preventDefault(),
            placeholder: "Potvrďte heslo",
            autoComplete: "new-password",
            showPassword: showConfirmPasswordReg,
            toggleShowPassword: () =>
              setShowConfirmPasswordReg(!showConfirmPasswordReg),
            disabled: formSubmitting,
          }),
          !isConfirmPasswordMatching &&
            confirmPassword.length > 0 &&
            confirmPasswordTouched &&
            React.createElement(
              "p",
              { className: "text-red-500 text-[10px] italic mt-0.5" },
              "Heslá sa nezhodujú",
            ),
          React.createElement(
            "div",
            {
              className: "flex justify-end mt-6 w-full",
            },
            React.createElement(
              "button",
              {
                type: "submit",
                className: buttonClasses,
                disabled: formSubmitting || !isFormValid,
              },
              formSubmitting ? "Registrujem..." : "Registrovať",
            ),
          ),
        ),
        React.createElement(CountryCodeModal, {
          isOpen: isCountryCodeModalOpen,
          onClose: () => setIsCountryCodeModalOpen(false),
          onSelect: setSelectedCountryDialCode,
          selectedCode: selectedCountryDialCode,
          disabled: formSubmitting,
        }),
      ),
    ),
  );
}
window.App = App;
