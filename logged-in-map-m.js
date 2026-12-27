import {
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  updateDoc,
  addDoc,
  collection,
  Timestamp,
  deleteDoc,
  GeoPoint,
  setDoc,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
const { useState, useEffect, useRef, useCallback, useMemo } = React;
const leafletCSS = document.createElement("link");
leafletCSS.rel = "stylesheet";
leafletCSS.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
document.head.appendChild(leafletCSS);
const leafletJS = document.createElement("script");
leafletJS.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
document.head.appendChild(leafletJS);
const faCSS = document.createElement("link");
faCSS.rel = "stylesheet";
faCSS.href =
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css";
document.head.appendChild(faCSS);
const DEFAULT_CENTER = [49.19534, 18.786106];
const DEFAULT_ZOOM = 13;
const typeIcons = {
  sportova_hala: {
    icon: "fa-futbol",
    color: "#dc2626",
  },
  stravovanie: {
    icon: "fa-utensils",
    color: "#16a34a",
  },
  ubytovanie: {
    icon: "fa-bed",
    color: "#6b7280",
  },
  zastavka: {
    icon: "fa-bus",
    color: "#2563eb",
  },
};
const typeLabels = {
  sportova_hala: "Športová hala",
  ubytovanie: "Ubytovanie",
  stravovanie: "Stravovanie",
  zastavka: "Zastávka",
};
window.showGlobalNotification = (message, type = "success") => {
  let el = document.getElementById("global-notification");
  if (!el) {
    el = document.createElement("div");
    el.id = "global-notification";
    el.className =
      "fixed top-4 left-1/2 -translate-x-1/2 px-6 py-3 rounded-lg shadow-xl z-[99999]";
    document.body.appendChild(el);
  }
  const base =
    "fixed top-4 left-1/2 -translate-x-1/2 px-6 py-3 rounded-lg shadow-xl z-[99999]";
  let cls =
    type === "success"
      ? "bg-green-500 text-white"
      : type === "error"
        ? "bg-red-500 text-white"
        : type === "info"
          ? "bg-blue-500 text-white"
          : "bg-gray-700 text-white";
  el.className = `${base} ${cls} opacity-0 scale-95`;
  el.textContent = message;
  setTimeout(() => (el.className = `${base} ${cls} opacity-100 scale-100`), 10);
  setTimeout(() => (el.className = `${base} ${cls} opacity-0 scale-95`), 5000);
};
const MapApp = ({ userProfileData }) => {
  const mapRef = useRef(null);
  const leafletMap = useRef(null);
  const placesLayerRef = useRef(null);
  const editMarkerRef = useRef(null);
  const [showModal, setShowModal] = useState(false);
  const [newPlaceName, setNewPlaceName] = useState("");
  const [newPlaceType, setNewPlaceType] = useState("");
  const [newStopType, setNewStopType] = useState("");
  const [places, setPlaces] = useState([]);
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [addressSearch, setAddressSearch] = useState("");
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [isEditingLocation, setIsEditingLocation] = useState(false);
  const [tempLocation, setTempLocation] = useState(null);
  const [isEditingNameAndType, setIsEditingNameAndType] = useState(false);
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState("");
  const [editStopType, setEditStopType] = useState("");
  const [defaultCenter, setDefaultCenter] = useState(DEFAULT_CENTER);
  const [defaultZoom, setDefaultZoom] = useState(DEFAULT_ZOOM);
  const [activeFilter, setActiveFilter] = useState(null);
  const globalViewRef = doc(window.db, "settings", "mapDefaultView");
  const [hashProcessed, setHashProcessed] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const markersRef = useRef({});
  const currentSelectedIdRef = useRef(null);
  const [newCapacity, setNewCapacity] = useState("");
  const [isAddingPlace, setIsAddingPlace] = useState(false);
  const [tempAddPosition, setTempAddPosition] = useState(null);
  const tempMarkerRef = useRef(null);
  const moveHandlerRef = useRef(null);
  const addClickHandlerRef = useRef(null);
  const [selectedAddPosition, setSelectedAddPosition] = useState(null);
  const [editCapacity, setEditCapacity] = useState("");
  const [nameTypeError, setNameTypeError] = useState(null);
  const [accommodationTypes, setAccommodationTypes] = useState([]);
  const [selectedAccommodationType, setSelectedAccommodationType] =
    useState("");
  const [editAccommodationType, setEditAccommodationType] = useState("");
  const [capacityError, setCapacityError] = useState(null);
  const [allPlaces, setAllPlaces] = useState([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [placeToDelete, setPlaceToDelete] = useState(null);
  const [isModalOpening, setIsModalOpening] = useState(false);
  const [newPlaceNote, setNewPlaceNote] = useState("");
  const [editNote, setEditNote] = useState("");
  const [newPricePerNight, setNewPricePerNight] = useState("");
  const [editPricePerNight, setEditPricePerNight] = useState("");
  const [newCostPerNight, setNewCostPerNight] = useState("");
  const [editCostPerNight, setEditCostPerNight] = useState("");
  const [priceError, setPriceError] = useState(null);
  const [newBreakfastPrice, setNewBreakfastPrice] = useState("");
  const [newLunchPrice, setNewLunchPrice] = useState("");
  const [newDinnerPrice, setNewDinnerPrice] = useState("");
  const [editBreakfastPrice, setEditBreakfastPrice] = useState("");
  const [editLunchPrice, setEditLunchPrice] = useState("");
  const [editDinnerPrice, setEditDinnerPrice] = useState("");
  const [mealPriceError, setMealPriceError] = useState(null);
  const [hallRentalPrices, setHallRentalPrices] = useState({});
  const [editHallRentalPrices, setEditHallRentalPrices] = useState({});
  const [tournamentDates, setTournamentDates] = useState({
    start: null,
    end: null,
    days: [],
  });
  const [showAccommodationTypesDropdown, setShowAccommodationTypesDropdown] =
    useState(false);
  const [selectedAccommodationTypeFilter, setSelectedAccommodationTypeFilter] =
    useState(null);
  const [isPlaceAssigned, setIsPlaceAssigned] = useState(false);
  const [isSportHallAssigned, setIsSportHallAssigned] = useState(false);
  const [isCateringPlaceAssigned, setIsCateringPlaceAssigned] = useState(false);
  const [isStopAssigned, setIsStopAssigned] = useState(false);
  const [newHeaderColor, setNewHeaderColor] = useState("#1e40af");
  const [editHeaderColor, setEditHeaderColor] = useState("#1e40af");
  const [newHeaderTextColor, setNewHeaderTextColor] = useState("#000000");
  const [editHeaderTextColor, setEditHeaderTextColor] = useState("#000000");
  const formatDateForDisplay = (dateStr) => {
    if (!dateStr) return "";
    const [year, month, day] = dateStr.split("-");
    return `${day}. ${month}. ${year}`;
  };
  const formatPrice = (price) => {
    if (price == null) return "";
    return price.toFixed(2).replace(".", ",");
  };
  const waitForMarkerRender = () => {
    return new Promise((resolve) => {
      const check = () => {
        if (tempMarkerRef.current && mapRef.current && leafletMap.current) {
          requestAnimationFrame(() => {
            resolve();
          });
        } else {
          setTimeout(check, 50);
        }
      };
      check();
    });
  };
  const accommodationAvailabilityEdit = useMemo(() => {
    if (!accommodationTypes.length || !selectedPlace) return {};
    const result = {};
    accommodationTypes.forEach((accType) => {
      const total = accType.capacity || 0;
      let occupied = places
        .filter(
          (p) =>
            p.type === "ubytovanie" && p.accommodationType === accType.type,
        )
        .reduce((sum, p) => sum + (p.capacity || 0), 0);
      if (
        selectedPlace?.type === "ubytovanie" &&
        selectedPlace?.accommodationType === accType.type
      ) {
        occupied -= selectedPlace?.capacity || 0;
      }
      const free = total - occupied;
      result[accType.type] = {
        free,
        isFull: free <= 0,
        total,
      };
    });
    return result;
  }, [accommodationTypes, places, selectedPlace]);
  const accommodationAvailabilityAdd = useMemo(() => {
    if (!accommodationTypes.length) return {};
    const result = {};
    accommodationTypes.forEach((accType) => {
      const total = accType.capacity || 0;
      const occupied = places
        .filter(
          (p) =>
            p.type === "ubytovanie" && p.accommodationType === accType.type,
        )
        .reduce((sum, p) => sum + (p.capacity || 0), 0);
      const free = total - occupied;
      result[accType.type] = {
        free,
        isFull: free <= 0,
        total,
      };
    });
    return result;
  }, [accommodationTypes, places]);
  const placesListRef = useRef(null);
  const dropdownRef = useRef(null);
  useEffect(() => {
    if (!window.db) return;
    const fetchTournamentDates = async () => {
      try {
        const settingsRef = doc(window.db, "settings", "registration");
        const settingsSnap = await getDoc(settingsRef);
        if (settingsSnap.exists()) {
          const data = settingsSnap.data();
          const startDate = data.tournamentStart?.toDate();
          const endDate = data.tournamentEnd?.toDate();
          if (startDate && endDate && startDate <= endDate) {
            const days = [];
            const currentDate = new Date(startDate);
            currentDate.setHours(0, 0, 0, 0);
            const endDateTime = new Date(endDate);
            endDateTime.setHours(0, 0, 0, 0);
            while (currentDate <= endDateTime) {
              const dateStr = currentDate.toISOString().split("T")[0];
              days.push(dateStr);
              currentDate.setDate(currentDate.getDate() + 1);
            }
            setTournamentDates({
              start: startDate,
              end: endDate,
              days: days,
            });
          } else {
            setTournamentDates({
              start: null,
              end: null,
              days: [],
            });
          }
        }
      } catch (err) {}
    };
    fetchTournamentDates();
    const unsubscribe = onSnapshot(
      doc(window.db, "settings", "registration"),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          const startDate = data.tournamentStart?.toDate();
          const endDate = data.tournamentEnd?.toDate();
          if (startDate && endDate && startDate <= endDate) {
            const days = [];
            const currentDate = new Date(startDate);
            currentDate.setHours(0, 0, 0, 0);
            const endDateTime = new Date(endDate);
            endDateTime.setHours(0, 0, 0, 0);
            while (currentDate <= endDateTime) {
              const dateStr = currentDate.toISOString().split("T")[0];
              days.push(dateStr);
              currentDate.setDate(currentDate.getDate() + 1);
            }
            setTournamentDates({
              start: startDate,
              end: endDate,
              days: days,
            });
          } else {
            setTournamentDates({
              start: null,
              end: null,
              days: [],
            });
          }
        }
      },
    );
    return () => unsubscribe();
  }, []);
  useEffect(() => {
    const checkIfSportHallHasMatches = async () => {
      if (
        !selectedPlace ||
        !window.db ||
        selectedPlace.type !== "sportova_hala"
      ) {
        setIsSportHallAssigned(false);
        return;
      }
      try {
        const matchesRef = collection(window.db, "matches");
        const matchesSnapshot = await getDocs(matchesRef);
        let hasMatches = false;
        matchesSnapshot.forEach((matchDoc) => {
          const matchData = matchDoc.data();
          if (matchData.hallId === selectedPlace.id) {
            hasMatches = true;
          }
        });
        setIsSportHallAssigned(hasMatches);
      } catch (err) {
        setIsSportHallAssigned(false);
      }
    };
    checkIfSportHallHasMatches();
  }, [selectedPlace, places]);
  useEffect(() => {
    const checkIfCateringPlaceIsAssigned = async () => {
      if (
        !selectedPlace ||
        !window.db ||
        selectedPlace.type !== "stravovanie"
      ) {
        setIsCateringPlaceAssigned(false);
        return;
      }
      try {
        const cateringRef = collection(window.db, "catering");
        const cateringSnapshot = await getDocs(cateringRef);
        let hasAssignments = false;
        cateringSnapshot.forEach((docSnap) => {
          const data = docSnap.data() || {};
          if (data.placeId === selectedPlace.id) {
            hasAssignments = true;
          }
        });
        setIsCateringPlaceAssigned(hasAssignments);
      } catch (err) {
        setIsCateringPlaceAssigned(false);
      }
    };
    checkIfCateringPlaceIsAssigned();
  }, [selectedPlace, places]);
  useEffect(() => {
    const checkIfStopIsAssigned = async () => {
      if (!selectedPlace || !window.db || selectedPlace.type !== "zastavka") {
        setIsStopAssigned(false);
        return;
      }
      try {
        const transportRef = collection(window.db, "transport");
        const transportSnapshot = await getDocs(transportRef);
        let isAssigned = false;
        const stopId = selectedPlace.id;
        transportSnapshot.forEach((docSnap) => {
          if (isAssigned) return;
          const data = docSnap.data() || {};
          if (data.type !== "busRow") return;
          const placeFromId = data.placeFromId || null;
          const placeToId = data.placeToId || null;
          if (placeFromId === stopId || placeToId === stopId) {
            isAssigned = true;
          }
        });
        setIsStopAssigned(isAssigned);
      } catch (err) {
        setIsStopAssigned(false);
      }
    };
    checkIfStopIsAssigned();
  }, [selectedPlace, places]);
  useEffect(() => {
    const checkIfPlaceIsAssigned = async () => {
      if (!selectedPlace || !window.db) return;
      try {
        const allUsers = await getDocs(collection(window.db, "users"));
        let assigned = false;
        for (const userDoc of allUsers.docs) {
          const userData = userDoc.data();
          const teams = userData.teams || {};
          for (const category in teams) {
            const teamArray = teams[category];
            if (!Array.isArray(teamArray)) continue;
            for (const team of teamArray) {
              if (team.accommodation?.name === selectedPlace.name) {
                assigned = true;
                break;
              }
            }
            if (assigned) break;
          }
          if (assigned) break;
        }
        setIsPlaceAssigned(assigned);
      } catch (err) {
        setIsPlaceAssigned(false);
      }
    };
    checkIfPlaceIsAssigned();
  }, [selectedPlace, places]);
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowAccommodationTypesDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);
  useEffect(() => {
    window.goToDefaultView = () => {
      if (leafletMap.current) {
        leafletMap.current.setView(defaultCenter, defaultZoom, {
          animate: true,
        });
      }
    };
    return () => {
      delete window.goToDefaultView;
    };
  }, [defaultCenter, defaultZoom]);
  const handlePlaceClick = useCallback(
    (place) => {
      setSelectedPlace(place);
      setPlaceHash(place.id);
      if (activeFilter !== place.type) {
        setActiveFilter(null);
        setSelectedAccommodationTypeFilter(null);
        setShowAccommodationTypesDropdown(false);
      }
      if (leafletMap.current) {
        leafletMap.current.setView([place.lat, place.lng], 18, {
          animate: true,
        });
      }
    },
    [activeFilter],
  );
  const handleAddClick = useCallback(async (e) => {
    const pos = {
      lat: e.latlng.lat,
      lng: e.latlng.lng,
    };
    setSelectedAddPosition(pos);
    setTempAddPosition(pos);
    leafletMap.current?.off("mousemove", moveHandlerRef.current);
    leafletMap.current?.off("click", addClickHandlerRef.current);
    moveHandlerRef.current = null;
    addClickHandlerRef.current = null;
    if (tempMarkerRef.current) {
      tempMarkerRef.current.remove();
      tempMarkerRef.current = null;
    }
    setNewPlaceName("");
    setNewPlaceType("");
    setNewStopType("");
    setNewCapacity("");
    setSelectedAccommodationType("");
    setNameTypeError(null);
    setCapacityError(null);
    setNewPricePerNight("");
    setNewCostPerNight("");
    setPriceError(null);
    setNewBreakfastPrice("");
    setNewLunchPrice("");
    setNewDinnerPrice("");
    setMealPriceError(null);
    setIsAddingPlace(false);
    window.lastAddedPosition = pos;
    if (leafletMap.current) {
      tempMarkerRef.current = L.marker([pos.lat, pos.lng], {
        icon: L.divIcon({
          className: "adding-marker",
          html: `
              <div style="
                background: #ef4444;
                width: 36px;
                height: 36px;
                border-radius: 50%;
                border: 5px solid white;
                box-shadow: 0 0 15px rgba(0,0,0,0.7);
                z-index: 99999 !important;
                position: relative;
              "></div>
            `,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        }),
        pane: "markerPane",
        interactive: false,
        keyboard: false,
        riseOnHover: false,
      }).addTo(leafletMap.current);
      await waitForMarkerRender();
      requestAnimationFrame(() => {
        if (leafletMap.current) {
          leafletMap.current.invalidateSize(false);
        }
        setShowModal(true);
      });
    } else {
      setShowModal(true);
    }
  }, []);
  useEffect(() => {
    if (!showModal || !tempAddPosition || !leafletMap.current) return;
    if (tempMarkerRef.current) {
      tempMarkerRef.current.remove();
      tempMarkerRef.current = null;
    }
    tempMarkerRef.current = L.marker(
      [tempAddPosition.lat, tempAddPosition.lng],
      {
        icon: L.divIcon({
          className: "adding-marker",
          html: `
            <div style="
              background: #ef4444;
              width: 36px;
              height: 36px;
              border-radius: 50%;
              border: 5px solid white;
              box-shadow: 0 0 15px rgba(0,0,0,0.7);
              z-index: 99999 !important;
              position: relative;
            "></div>
          `,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        }),
        pane: "markerPane",
        interactive: false,
        keyboard: false,
        riseOnHover: false,
      },
    ).addTo(leafletMap.current);
    setIsModalOpening(true);
    const timeoutId = setTimeout(() => {
      if (leafletMap.current) {
        leafletMap.current.invalidateSize(false);
      }
      setTimeout(() => {
        setIsModalOpening(false);
        setShowModal(true);
      }, 500);
    }, 500);
    return () => {
      clearTimeout(timeoutId);
      if (tempMarkerRef.current) {
        tempMarkerRef.current.remove();
        tempMarkerRef.current = null;
      }
    };
  }, [showModal, tempAddPosition]);
  const startAddingPlace = () => {
    if (isAddingPlace) return;
    setIsAddingPlace(true);
    setTempAddPosition(null);
    setShowModal(false);
    if (moveHandlerRef.current) {
      leafletMap.current?.off("mousemove", moveHandlerRef.current);
      moveHandlerRef.current = null;
    }
    const onMouseMove = (e) => {
      setTempAddPosition({
        lat: e.latlng.lat,
        lng: e.latlng.lng,
      });
    };
    leafletMap.current.on("mousemove", onMouseMove);
    moveHandlerRef.current = onMouseMove;
    if (addClickHandlerRef.current) {
      leafletMap.current.off("click", addClickHandlerRef.current);
    }
    addClickHandlerRef.current = handleAddClick;
    leafletMap.current.on("click", handleAddClick);
  };
  const cancelAddingPlace = () => {
    setIsAddingPlace(false);
    setTempAddPosition(null);
    setShowModal(false);
    setSelectedAddPosition(null);
    window.lastAddedPosition = null;
    if (moveHandlerRef.current) {
      leafletMap.current?.off("mousemove", moveHandlerRef.current);
      moveHandlerRef.current = null;
    }
    if (leafletMap.current && addClickHandlerRef.current) {
      leafletMap.current.off("click", addClickHandlerRef.current);
      addClickHandlerRef.current = null;
    }
    if (tempMarkerRef.current) {
      tempMarkerRef.current.remove();
      tempMarkerRef.current = null;
    }
  };
  const setPlaceHash = (placeId) => {
    if (placeId) {
      window.history.replaceState(null, "", `#place-${placeId}`);
    } else {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };
  const findAssignedStop = (flag, currentPlaceId) => {
    return (
      allPlaces.find(
        (p) =>
          p.id !== currentPlaceId &&
          p.type === "zastavka" &&
          p[flag] === true,
      ) || null
    );
  };
  const getStopType = (place) => {
    if (place?.isExternalArrivalStop === true) return "external";
    if (place?.isMeetingPointStop === true) return "meeting";
    return "";
  };
  const renderStopTypeBadge = (place, inline = false) => {
    if (place?.type !== "zastavka") return null;
    const isExternal = place.isExternalArrivalStop === true;
    const isMeeting = place.isMeetingPointStop === true;
    if (!isExternal && !isMeeting) return null;
    const wrapperProps = inline
      ? {
          className: "inline-flex flex-wrap items-center gap-1 ml-1 sm:gap-2",
        }
      : {
          className: "mb-2 sm:mb-3 flex flex-wrap gap-2",
        };
    return React.createElement(
      inline ? "span" : "div",
      wrapperProps,
      isExternal &&
        React.createElement(
          "span",
          {
            className:
              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-semibold bg-amber-100 text-amber-800 border border-amber-300",
            title: "Nástupná/výstupná zastávka pre externé tímy",
          },
          React.createElement("i", {
            className: "fa-solid fa-right-to-bracket",
          }),
          "NÁSTUPNÁ/VÝSTUPNÁ",
        ),
      isMeeting &&
        React.createElement(
          "span",
          {
            className:
              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300",
            title: "Miesto zrazu",
          },
          React.createElement("i", {
            className: "fa-solid fa-people-group",
          }),
          "MIESTO ZRAZU",
        ),
    );
  };
  const renderSpecialStopSelect = ({ value, onChange, currentPlaceId }) => {
    const assignedExternalStop = findAssignedStop(
      "isExternalArrivalStop",
      currentPlaceId,
    );
    const assignedMeetingStop = findAssignedStop(
      "isMeetingPointStop",
      currentPlaceId,
    );
    const isExternalOptionDisabled = Boolean(assignedExternalStop);
    const isMeetingOptionDisabled = Boolean(assignedMeetingStop);
    const isSelectDisabled =
      isExternalOptionDisabled && isMeetingOptionDisabled;
    const getOptionProps = (disabled) => ({
      disabled,
      className: disabled ? "cursor-not-allowed text-gray-400" : "",
      style: disabled ? { cursor: "not-allowed" } : undefined,
    });
    const blockedText = [
      assignedExternalStop
        ? `Nástupná/výstupná zastávka je už priradená k zastávke '${assignedExternalStop.name}'`
        : null,
      assignedMeetingStop
        ? `Miesto zrazu je už priradené k zastávke '${assignedMeetingStop.name}'`
        : null,
    ]
      .filter(Boolean)
      .join(". ");
    return React.createElement(
      "div",
      {
        className: "mb-5",
      },
      React.createElement(
        "label",
        {
          className: "block text-sm font-medium text-gray-700 mb-1.5",
        },
        "Označenie",
      ),
      React.createElement(
        "select",
        {
          value: value,
          onChange: (e) => onChange(e.target.value),
          disabled: isSelectDisabled,
          className: `w-full px-4 py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition bg-white ${isSelectDisabled ? "cursor-not-allowed bg-gray-100 opacity-70" : ""}`,
          style: isSelectDisabled ? { cursor: "not-allowed" } : undefined,
        },
        React.createElement(
          "option",
          {
            value: "",
            ...getOptionProps(isSelectDisabled),
          },
          "Bez označenia",
        ),
        React.createElement(
          "option",
          {
            value: "external",
            ...getOptionProps(isExternalOptionDisabled || isSelectDisabled),
          },
          "Nástupná/výstupná zastávka",
        ),
        React.createElement(
          "option",
          {
            value: "meeting",
            ...getOptionProps(isMeetingOptionDisabled || isSelectDisabled),
          },
          "Miesto zrazu",
        ),
      ),
      blockedText &&
        React.createElement(
          "p",
          {
            className: "mt-2 text-sm text-gray-500",
          },
          `${blockedText}. Najprv odoberte toto označenie z existujúcej zastávky.`,
        ),
    );
  };
  const handleAddPlace = async () => {
    if (!newPlaceName.trim() || !newPlaceType) return;
    let position = selectedAddPosition;
    if (!position && window.lastAddedPosition) {
      position = window.lastAddedPosition;
    }
    if (!position) {
      window.showGlobalNotification(
        "Najprv kliknite na mapu pre výber polohy",
        "error",
      );
      return;
    }
    const nameTrimmed = newPlaceName.trim();
    const alreadyExists = allPlaces.some(
      (p) =>
        p.name.trim().toLowerCase() === nameTrimmed.toLowerCase() &&
        p.type === newPlaceType,
    );
    if (alreadyExists) {
      setNameTypeError(
        React.createElement(
          "span",
          null,
          "Miesto s názvom ",
          React.createElement(
            "strong",
            {
              className: "font-bold text-red-900",
            },
            nameTrimmed,
          ),
          " a typom ",
          React.createElement(
            "strong",
            {
              className: "font-bold text-red-900",
            },
            typeLabels[newPlaceType] || newPlaceType,
          ),
          " už existuje.",
        ),
      );
      window.showGlobalNotification("Duplicitné miesto – nepridávam", "error");
      return;
    }
    setNameTypeError(null);
    try {
      const placeData = {
        name: newPlaceName.trim(),
        type: newPlaceType,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        lat: position.lat,
        lng: position.lng,
      };
      if (newPlaceType === "zastavka") {
        const assignedExternalStop = findAssignedStop(
          "isExternalArrivalStop",
          null,
        );
        if (newStopType === "external" && assignedExternalStop) {
          window.showGlobalNotification(
            `Nástupná/výstupná zastávka je už priradená k zastávke '${assignedExternalStop.name}'.`,
            "error",
          );
          return;
        }
        const assignedMeetingStop = findAssignedStop(
          "isMeetingPointStop",
          null,
        );
        if (newStopType === "meeting" && assignedMeetingStop) {
          window.showGlobalNotification(
            `Miesto zrazu je už priradené k zastávke '${assignedMeetingStop.name}'.`,
            "error",
          );
          return;
        }
        placeData.isExternalArrivalStop = newStopType === "external";
        placeData.isMeetingPointStop = newStopType === "meeting";
      }
      if (newPlaceType === "ubytovanie") {
        if (!selectedAccommodationType) {
          window.showGlobalNotification("Vyberte typ ubytovania", "error");
          return;
        }
        placeData.accommodationType = selectedAccommodationType;
        const price = parseFloat(newPricePerNight);
        if (isNaN(price) || price <= 0) {
          setPriceError("Cena musí byť kladné číslo");
          return;
        }
        placeData.pricePerNight = price;
        const cost = parseFloat(newCostPerNight);
        if (isNaN(cost) || cost <= 0) {
          setPriceError("Náklady musia byť kladné číslo");
          return;
        }
        placeData.costPerNight = cost;
        placeData.headerColor = newHeaderColor || "#1e40af";
        placeData.headerTextColor = newHeaderTextColor || "#000000";
      }
      if (newPlaceType === "stravovanie") {
        placeData.headerColor = newHeaderColor || "#1e40af";
        placeData.headerTextColor = newHeaderTextColor || "#000000";
      }
      if (newPlaceType === "sportova_hala" && tournamentDates.days.length > 0) {
        const prices = {};
        tournamentDates.days.forEach((date) => {
          const price = hallRentalPrices[date];
          if (price && !isNaN(parseFloat(price)) && parseFloat(price) > 0) {
            prices[date] = parseFloat(price);
          }
        });
        if (Object.keys(prices).length > 0) {
          placeData.hallRentalPrices = prices;
        }
      }
      if (newPlaceType === "stravovanie") {
        const breakfastPrice = newBreakfastPrice
          ? parseFloat(newBreakfastPrice)
          : null;
        const lunchPrice = newLunchPrice ? parseFloat(newLunchPrice) : null;
        const dinnerPrice = newDinnerPrice ? parseFloat(newDinnerPrice) : null;
        if (
          breakfastPrice !== null &&
          (isNaN(breakfastPrice) || breakfastPrice < 0)
        ) {
          setMealPriceError("Cena za raňajky musí byť kladné číslo");
          return;
        }
        if (lunchPrice !== null && (isNaN(lunchPrice) || lunchPrice < 0)) {
          setMealPriceError("Cena za obed musí byť kladné číslo");
          return;
        }
        if (dinnerPrice !== null && (isNaN(dinnerPrice) || dinnerPrice < 0)) {
          setMealPriceError("Cena za večeru musí byť kladné číslo");
          return;
        }
        if (breakfastPrice !== null) placeData.breakfastPrice = breakfastPrice;
        if (lunchPrice !== null) placeData.lunchPrice = lunchPrice;
        if (dinnerPrice !== null) placeData.dinnerPrice = dinnerPrice;
      }
      let cap = parseInt(newCapacity, 10);
      if (newPlaceType === "ubytovanie" || newPlaceType === "stravovanie") {
        if (isNaN(cap) || cap <= 0) {
          window.showGlobalNotification(
            "Kapacita musí byť kladné číslo",
            "error",
          );
          return;
        }
        placeData.capacity = cap;
      }
      if (newPlaceType === "ubytovanie" && selectedAccommodationType) {
        const selectedTypeConfig = accommodationTypes.find(
          (t) => t.type === selectedAccommodationType,
        );
        const total = selectedTypeConfig ? selectedTypeConfig.capacity || 0 : 0;
        const occupied = places
          .filter(
            (p) =>
              p.type === "ubytovanie" &&
              p.accommodationType === selectedAccommodationType,
          )
          .reduce((sum, p) => sum + (p.capacity || 0), 0);
        const free = total - occupied;
        if (cap > free) {
          window.showGlobalNotification(
            `Prekročená dostupná kapacita pre typ ${selectedAccommodationType} (max ${free})`,
            "error",
          );
          return;
        }
      }
      if (!isNaN(cap) && cap > 0) {
        placeData.capacity = cap;
      }
      if (newPlaceNote.trim()) {
        placeData.note = newPlaceNote.trim();
      }
      const newPlaceDoc = await addDoc(
        collection(window.db, "places"),
        placeData,
      );
      let addMessage = `Vytvorené nové miesto: '''${newPlaceName.trim()} (${typeLabels[newPlaceType] || newPlaceType})'`;
      if (placeData.capacity != null) {
        addMessage += `, kapacita: ${placeData.capacity}`;
      }
      if (placeData.accommodationType) {
        addMessage += `, typ ubytovania: ${placeData.accommodationType}`;
      }
      if (placeData.pricePerNight != null) {
        addMessage += `, cena pre kluby: ${formatPrice(placeData.pricePerNight)} €/os/noc`;
      }
      if (placeData.costPerNight != null) {
        addMessage += `, náklady: ${formatPrice(placeData.costPerNight)} €/os/noc`;
      }
      if (newPlaceType === "stravovanie") {
        const mealPrices = [];
        if (placeData.breakfastPrice != null)
          mealPrices.push(`raňajky: ${formatPrice(placeData.breakfastPrice)}€`);
        if (placeData.lunchPrice != null)
          mealPrices.push(`obed: ${formatPrice(placeData.lunchPrice)}€`);
        if (placeData.dinnerPrice != null)
          mealPrices.push(`večera: ${formatPrice(placeData.dinnerPrice)}€`);
        if (mealPrices.length > 0) {
          addMessage += `, ceny: ${mealPrices.join(", ")}`;
        }
      }
      if (placeData.note) {
        addMessage += `, poznámka: ${placeData.note}`;
      }
      if (newPlaceType === "sportova_hala" && placeData.hallRentalPrices) {
        addMessage += `, ceny prenájmu: ${Object.entries(
          placeData.hallRentalPrices,
        )
          .map(([date, price]) => `${date}: ${formatPrice(price)}€/h`)
          .join(", ")}`;
      }
      await createPlaceChangeNotification("place_created", [addMessage], {
        id: newPlaceDoc.id,
        name: newPlaceName.trim(),
        type: newPlaceType,
      });
      window.showGlobalNotification("Miesto bolo pridané", "success");
      setShowModal(false);
      setNewPlaceName("");
      setNewPlaceType("");
      setNewStopType("");
      setNewCapacity("");
      setSelectedAccommodationType("");
      setTempAddPosition(null);
      setSelectedAddPosition(null);
      window.lastAddedPosition = null;
      setNewPricePerNight("");
      setNewBreakfastPrice("");
      setNewLunchPrice("");
      setNewDinnerPrice("");
      setNewPlaceNote("");
      if (tempMarkerRef.current) {
        tempMarkerRef.current.remove();
        tempMarkerRef.current = null;
      }
    } catch (err) {
      window.showGlobalNotification("Nepodarilo sa pridať miesto", "error");
    }
  };
  useEffect(() => {
    if (newPlaceType !== "ubytovanie") {
      setPriceError(null);
      return;
    }
    const price = parseFloat(newPricePerNight);
    const cost = parseFloat(newCostPerNight);
    if (!newPricePerNight || !newCostPerNight) {
      setPriceError(null);
      return;
    }
    if (isNaN(price) || price <= 0) {
      setPriceError("Cena pre kluby musí byť kladné číslo");
    } else if (isNaN(cost) || cost <= 0) {
      setPriceError("Náklady musia byť kladné číslo");
    } else {
      setPriceError(null);
    }
  }, [newPricePerNight, newCostPerNight, newPlaceType]);
  useEffect(() => {
    if (!isEditingNameAndType || editType !== "ubytovanie") {
      setPriceError(null);
      return;
    }
    const price = parseFloat(editPricePerNight);
    const cost = parseFloat(editCostPerNight);
    if (!editPricePerNight || !editCostPerNight) {
      setPriceError(null);
      return;
    }
    if (isNaN(price) || price <= 0) {
      setPriceError("Cena pre kluby musí byť kladné číslo");
    } else if (isNaN(cost) || cost <= 0) {
      setPriceError("Náklady musia byť kladné číslo");
    } else {
      setPriceError(null);
    }
  }, [editPricePerNight, editCostPerNight, editType, isEditingNameAndType]);
  useEffect(() => {
    if (
      newPlaceType !== "ubytovanie" ||
      !selectedAccommodationType ||
      !newCapacity
    ) {
      setCapacityError(null);
      return;
    }
    const cap = parseInt(newCapacity, 10);
    if (isNaN(cap) || cap <= 0) {
      setCapacityError("Kapacita musí byť kladné číslo");
      return;
    }
    const avail = accommodationAvailabilityAdd[selectedAccommodationType];
    if (!avail) {
      setCapacityError("Neviem zistiť dostupnú kapacitu");
      return;
    }
    if (cap > avail.free) {
      setCapacityError(
        `Maximálne môžete zadať ${avail.free} lôžok (voľných je ${avail.free}/${avail.total})`,
      );
    } else {
      setCapacityError(null);
    }
  }, [
    newCapacity,
    selectedAccommodationType,
    newPlaceType,
    accommodationAvailabilityAdd,
  ]);
  useEffect(() => {
    if (!isEditingNameAndType) {
      setCapacityError(null);
      return;
    }
    if (editType !== "ubytovanie" || !editAccommodationType || !editCapacity) {
      setCapacityError(null);
      return;
    }
    const cap = parseInt(editCapacity, 10);
    if (isNaN(cap) || cap <= 0) {
      setCapacityError("Kapacita musí byť kladné číslo");
      return;
    }
    const avail = accommodationAvailabilityEdit[editAccommodationType];
    if (!avail) {
      setCapacityError("Neviem zistiť dostupnú kapacitu");
      return;
    }
    if (cap > avail.free) {
      setCapacityError(
        `Maximálne môžete zadať ${avail.free} lôžok (voľných je ${avail.free}/${avail.total})`,
      );
    } else {
      setCapacityError(null);
    }
  }, [
    editCapacity,
    editAccommodationType,
    editType,
    isEditingNameAndType,
    accommodationAvailabilityEdit,
  ]);
  useEffect(() => {
    if (newPlaceType !== "stravovanie") {
      setMealPriceError(null);
      return;
    }
    const breakfastPrice = newBreakfastPrice
      ? parseFloat(newBreakfastPrice)
      : null;
    const lunchPrice = newLunchPrice ? parseFloat(newLunchPrice) : null;
    const dinnerPrice = newDinnerPrice ? parseFloat(newDinnerPrice) : null;
    let error = null;
    if (
      breakfastPrice !== null &&
      (isNaN(breakfastPrice) || breakfastPrice < 0)
    ) {
      error = "Cena za raňajky musí byť kladné číslo";
    } else if (lunchPrice !== null && (isNaN(lunchPrice) || lunchPrice < 0)) {
      error = "Cena za obed musí byť kladné číslo";
    } else if (
      dinnerPrice !== null &&
      (isNaN(dinnerPrice) || dinnerPrice < 0)
    ) {
      error = "Cena za večeru musí byť kladné číslo";
    }
    setMealPriceError(error);
  }, [newBreakfastPrice, newLunchPrice, newDinnerPrice, newPlaceType]);
  useEffect(() => {
    if (!isEditingNameAndType || editType !== "stravovanie") {
      setMealPriceError(null);
      return;
    }
    const breakfastPrice = editBreakfastPrice
      ? parseFloat(editBreakfastPrice)
      : null;
    const lunchPrice = editLunchPrice ? parseFloat(editLunchPrice) : null;
    const dinnerPrice = editDinnerPrice ? parseFloat(editDinnerPrice) : null;
    let error = null;
    if (
      breakfastPrice !== null &&
      (isNaN(breakfastPrice) || breakfastPrice < 0)
    ) {
      error = "Cena za raňajky musí byť kladné číslo";
    } else if (lunchPrice !== null && (isNaN(lunchPrice) || lunchPrice < 0)) {
      error = "Cena za obed musí byť kladné číslo";
    } else if (
      dinnerPrice !== null &&
      (isNaN(dinnerPrice) || dinnerPrice < 0)
    ) {
      error = "Cena za večeru musí byť kladné číslo";
    }
    setMealPriceError(error);
  }, [
    editBreakfastPrice,
    editLunchPrice,
    editDinnerPrice,
    editType,
    isEditingNameAndType,
  ]);
  useEffect(() => {
    if (!window.db) return;
    const unsubscribe = onSnapshot(
      doc(window.db, "settings", "accommodation"),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          const typesArray = Array.isArray(data.types) ? data.types : [];
          const validTypes = typesArray
            .filter(
              (item) =>
                item &&
                typeof item === "object" &&
                typeof item.type === "string",
            )
            .map((item) => ({
              type: item.type.trim(),
              capacity: Number(item.capacity) || 0,
            }));
          setAccommodationTypes(validTypes);
        } else {
          setAccommodationTypes([]);
        }
      },
      (error) => {
        setAccommodationTypes([]);
      },
    );
    return () => unsubscribe();
  }, []);
  useEffect(() => {
    if (!showModal && !isAddingPlace) {
      if (tempMarkerRef.current) {
        tempMarkerRef.current.remove();
        tempMarkerRef.current = null;
      }
      setNewPlaceName("");
      setNewPlaceType("");
      setNewStopType("");
      setNewCapacity("");
      setSelectedAccommodationType("");
      setNameTypeError(null);
      setCapacityError(null);
      setNewPlaceNote("");
      setNewPricePerNight("");
      setNewCostPerNight("");
      setPriceError(null);
      setNewBreakfastPrice("");
      setNewLunchPrice("");
      setNewDinnerPrice("");
      setMealPriceError(null);
    }
  }, [showModal, isAddingPlace]);
  useEffect(() => {
    if (!newPlaceName.trim() || !newPlaceType || !showModal) {
      setNameTypeError(null);
      return;
    }
    const nameTrimmed = newPlaceName.trim();
    const duplicate = allPlaces.some(
      (p) =>
        p.name.trim().toLowerCase() === nameTrimmed.toLowerCase() &&
        p.type === newPlaceType,
    );
    if (duplicate) {
      setNameTypeError(
        React.createElement(
          "span",
          null,
          "Miesto s názvom ",
          React.createElement(
            "strong",
            {
              className: "font-bold text-red-900",
            },
            nameTrimmed,
          ),
          " a typom ",
          React.createElement(
            "strong",
            {
              className: "font-bold text-red-900",
            },
            typeLabels[newPlaceType] || newPlaceType,
          ),
          " už existuje.",
        ),
      );
    } else {
      setNameTypeError(null);
    }
  }, [newPlaceName, newPlaceType, showModal, allPlaces]);
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (!hash || !hash.startsWith("#place-")) return;
      const placeId = hash.replace("#place-", "");
      if (!placeId) return;
      const place = places.find((p) => p.id === placeId);
      if (!place) return;
      setSelectedPlace(place);
      setHashProcessed(true);
    };
    handleHashChange();
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, [places]);
  useEffect(() => {
    const loadGlobalView = async () => {
      try {
        const snap = await getDoc(globalViewRef);
        if (snap.exists()) {
          const data = snap.data();
          if (data.center && typeof data.zoom === "number") {
            const newCenter = [data.center.lat, data.center.lng - 0.03];
            const newZoom = Math.max(0, data.zoom - 1);
            setDefaultCenter(newCenter);
            setDefaultZoom(newZoom);
            if (leafletMap.current) {
              leafletMap.current.setView(newCenter, newZoom, {
                animate: true,
              });
            }
          }
        }
      } catch (err) {}
    };
    loadGlobalView();
  }, []);
  const closeDetail = () => {
    setSelectedPlace(null);
    setIsEditingLocation(false);
    setTempLocation(null);
    setIsEditingNameAndType(false);
    setEditCapacity("");
    setEditNote("");
    setEditPricePerNight("");
    setEditCostPerNight("");
    setEditBreakfastPrice("");
    setEditLunchPrice("");
    setEditDinnerPrice("");
    setMealPriceError(null);
    setActiveFilter(null);
    setSelectedAccommodationTypeFilter(null);
    setShowAccommodationTypesDropdown(false);
    setHallRentalPrices({});
    setEditHallRentalPrices({});
    if (editMarkerRef.current) {
      if (editMarkerRef.current._clickHandler) {
        leafletMap.current.off("click", editMarkerRef.current._clickHandler);
      }
      editMarkerRef.current.remove();
      editMarkerRef.current = null;
    }
    if (leafletMap.current) {
      leafletMap.current.setView(defaultCenter, defaultZoom, {
        animate: true,
      });
    }
    setPlaceHash(null);
    Object.keys(markersRef.current).forEach((placeId) => {
      const markerObj = markersRef.current[placeId];
      if (markerObj && markerObj.marker) {
        markerObj.marker.setIcon(markerObj.normalIcon);
        markerObj.marker.setZIndexOffset(0);
      }
    });
  };
  const handleSaveNameAndType = async () => {
    if (!selectedPlace || !window.db) return;
    if (!editName.trim() || !editType) {
      window.showGlobalNotification("Názov a typ musia byť vyplnené", "error");
      return;
    }
    const oldName = selectedPlace.name;
    const newName = editName.trim();
    let totalTransferredTeams = 0;
    const updates = {
      name: newName,
      type: editType,
      updatedAt: Timestamp.now(),
    };
    if (editType === "zastavka") {
      const assignedExternalStop = findAssignedStop(
        "isExternalArrivalStop",
        selectedPlace.id,
      );
      if (editStopType === "external" && assignedExternalStop) {
        window.showGlobalNotification(
          `Nástupná/výstupná zastávka je už priradená k zastávke '${assignedExternalStop.name}'.`,
          "error",
        );
        return;
      }
      const assignedMeetingStop = findAssignedStop(
        "isMeetingPointStop",
        selectedPlace.id,
      );
      if (editStopType === "meeting" && assignedMeetingStop) {
        window.showGlobalNotification(
          `Miesto zrazu je už priradené k zastávke '${assignedMeetingStop.name}'.`,
          "error",
        );
        return;
      }
      updates.isExternalArrivalStop = editStopType === "external";
      updates.isMeetingPointStop = editStopType === "meeting";
    } else {
      updates.isExternalArrivalStop = false;
      updates.isMeetingPointStop = false;
    }
    if (editType === "ubytovanie" && !editAccommodationType) {
      window.showGlobalNotification("Vyberte typ ubytovania", "error");
      return;
    }
    if (editType === "ubytovanie") {
      updates.accommodationType = editAccommodationType || null;
      const price = parseFloat(editPricePerNight);
      const cost = parseFloat(editCostPerNight);
      if (!isNaN(price) && price > 0) {
        updates.pricePerNight = price;
      }
      if (!isNaN(cost) && cost > 0) {
        updates.costPerNight = cost;
      }
      if (editHeaderColor) {
        updates.headerColor = editHeaderColor;
      }
      if (editHeaderTextColor) {
        updates.headerTextColor = editHeaderTextColor;
      }
    } else {
      updates.accommodationType = null;
      updates.pricePerNight = null;
      updates.costPerNight = null;
    }
    if (editType === "stravovanie") {
      if (editHeaderColor) {
        updates.headerColor = editHeaderColor;
      }
      if (editHeaderTextColor) {
        updates.headerTextColor = editHeaderTextColor;
      }
    }
    if (editType === "sportova_hala" && tournamentDates.days.length > 0) {
      const prices = {};
      tournamentDates.days.forEach((date) => {
        const price = editHallRentalPrices[date];
        if (price && !isNaN(parseFloat(price)) && parseFloat(price) > 0) {
          prices[date] = parseFloat(price);
        }
      });
      if (Object.keys(prices).length > 0) {
        updates.hallRentalPrices = prices;
      } else {
        updates.hallRentalPrices = null;
      }
    } else {
      updates.hallRentalPrices = null;
    }
    if (editType === "stravovanie") {
      const breakfastPrice = editBreakfastPrice
        ? parseFloat(editBreakfastPrice)
        : null;
      const lunchPrice = editLunchPrice ? parseFloat(editLunchPrice) : null;
      const dinnerPrice = editDinnerPrice ? parseFloat(editDinnerPrice) : null;
      if (
        breakfastPrice !== null &&
        (isNaN(breakfastPrice) || breakfastPrice < 0)
      ) {
        setMealPriceError("Cena za raňajky musí byť kladné číslo");
        return;
      }
      if (lunchPrice !== null && (isNaN(lunchPrice) || lunchPrice < 0)) {
        setMealPriceError("Cena za obed musí byť kladné číslo");
        return;
      }
      if (dinnerPrice !== null && (isNaN(dinnerPrice) || dinnerPrice < 0)) {
        setMealPriceError("Cena za večeru musí byť kladné číslo");
        return;
      }
    }
    try {
      if (oldName !== newName && editType === "ubytovanie") {
        const allUsers = await getDocs(collection(window.db, "users"));
        const userUpdates = [];
        for (const userDoc of allUsers.docs) {
          const userData = userDoc.data();
          const teams = userData.teams || {};
          let userTransferredCount = 0;
          let needsUpdate = false;
          const updatedTeams = {
            ...teams,
          };
          for (const category in teams) {
            const teamArray = teams[category];
            if (!Array.isArray(teamArray)) continue;
            const updatedTeamArray = teamArray.map((team) => {
              if (team.accommodation?.name === oldName) {
                needsUpdate = true;
                userTransferredCount++;
                return {
                  ...team,
                  accommodation: {
                    ...team.accommodation,
                    name: newName,
                  },
                };
              }
              return team;
            });
            if (needsUpdate) {
              updatedTeams[category] = updatedTeamArray;
            }
          }
          if (needsUpdate) {
            userUpdates.push({
              userId: userDoc.id,
              teams: updatedTeams,
              transferredCount: userTransferredCount,
            });
            totalTransferredTeams += userTransferredCount;
          }
        }
        for (const update of userUpdates) {
          await updateDoc(doc(window.db, "users", update.userId), {
            teams: update.teams,
          });
        }
      }
      if (editType === "ubytovanie") {
        updates.accommodationType = editAccommodationType || null;
        const price = parseFloat(editPricePerNight);
        const cost = parseFloat(editCostPerNight);
        if (!isNaN(price) && price > 0) {
          updates.pricePerNight = price;
        }
        if (!isNaN(cost) && cost > 0) {
          updates.costPerNight = cost;
        }
      } else {
        updates.accommodationType = null;
        updates.pricePerNight = null;
        updates.costPerNight = null;
      }
      if (editType === "stravovanie") {
        const breakfastPrice = editBreakfastPrice
          ? parseFloat(editBreakfastPrice)
          : null;
        const lunchPrice = editLunchPrice ? parseFloat(editLunchPrice) : null;
        const dinnerPrice = editDinnerPrice
          ? parseFloat(editDinnerPrice)
          : null;
        if (breakfastPrice !== null) {
          updates.breakfastPrice = breakfastPrice;
        } else {
          updates.breakfastPrice = null;
        }
        if (lunchPrice !== null) {
          updates.lunchPrice = lunchPrice;
        } else {
          updates.lunchPrice = null;
        }
        if (dinnerPrice !== null) {
          updates.dinnerPrice = dinnerPrice;
        } else {
          updates.dinnerPrice = null;
        }
      } else {
        updates.breakfastPrice = null;
        updates.lunchPrice = null;
        updates.dinnerPrice = null;
      }
      let cap = parseInt(editCapacity, 10);
      if (editType === "ubytovanie" || editType === "stravovanie") {
        if (isNaN(cap) || cap <= 0) {
          window.showGlobalNotification(
            "Kapacita musí byť kladné číslo",
            "error",
          );
          return;
        }
      }
      if (editType === "ubytovanie" && editAccommodationType) {
        const selectedTypeConfig = accommodationTypes.find(
          (t) => t.type === editAccommodationType,
        );
        const total = selectedTypeConfig ? selectedTypeConfig.capacity || 0 : 0;
        let occupied = places
          .filter(
            (p) =>
              p.type === "ubytovanie" &&
              p.accommodationType === editAccommodationType,
          )
          .reduce((sum, p) => sum + (p.capacity || 0), 0);
        const oldType = selectedPlace.type;
        const oldAccType = selectedPlace.accommodationType;
        const oldCap = selectedPlace.capacity || 0;
        if (oldType === "ubytovanie" && oldAccType === editAccommodationType) {
          occupied -= oldCap;
        }
        const free = total - occupied;
        if (cap > free) {
          window.showGlobalNotification(
            `Prekročená dostupná kapacita pre typ ${editAccommodationType} (max ${free})`,
            "error",
          );
          return;
        }
      }
      if (!isNaN(cap) && cap > 0) {
        updates.capacity = cap;
      } else {
        updates.capacity = null;
      }
      updates.note = editNote.trim() || null;
      const placeRef = doc(window.db, "places", selectedPlace.id);
      const original = {
        name: selectedPlace.name || "",
        type: selectedPlace.type || "",
        isExternalArrivalStop: selectedPlace.isExternalArrivalStop === true,
        isMeetingPointStop: selectedPlace.isMeetingPointStop === true,
        capacity:
          selectedPlace.capacity != null ? selectedPlace.capacity : null,
        accommodationType: selectedPlace.accommodationType || null,
        pricePerNight:
          selectedPlace.pricePerNight != null
            ? selectedPlace.pricePerNight
            : null,
        costPerNight:
          selectedPlace.costPerNight != null
            ? selectedPlace.costPerNight
            : null,
        breakfastPrice:
          selectedPlace.breakfastPrice != null
            ? selectedPlace.breakfastPrice
            : null,
        lunchPrice:
          selectedPlace.lunchPrice != null ? selectedPlace.lunchPrice : null,
        dinnerPrice:
          selectedPlace.dinnerPrice != null ? selectedPlace.dinnerPrice : null,
        hallRentalPrices: selectedPlace.hallRentalPrices || null,
        note: selectedPlace.note || null,
        headerColor: selectedPlace.headerColor || "#1e40af",
        headerTextColor: selectedPlace.headerTextColor || "#000000",
      };
      await updateDoc(placeRef, updates);
      const changesList = [];
      const placeTypeLabel =
        typeLabels[original.type] || original.type || "neznámy typ";
      changesList.push(
        `Úprava miesta: '''${original.name || "(bez názvu)"} (${placeTypeLabel})'`,
      );
      if (original.name.trim() !== updates.name.trim()) {
        changesList.push(
          `Zmena názvu miesta z '${original.name}' na '${updates.name}'`,
        );
        if (editType === "ubytovanie" && totalTransferredTeams > 0) {
          changesList.push(
            `Automaticky prenesených ${totalTransferredTeams} tímov z ubytovne '${original.name}' na '${updates.name}'`,
          );
        }
      }
      if (original.type !== updates.type) {
        changesList.push(
          `Zmena typu miesta z '${typeLabels[original.type] || original.type}' na '${typeLabels[updates.type] || updates.type}'`,
        );
      }
      if (original.isExternalArrivalStop !== updates.isExternalArrivalStop) {
        changesList.push(
          `Zmena označenia nástupnej/výstupnej zastávky z '${original.isExternalArrivalStop ? "áno" : "nie"}' na '${updates.isExternalArrivalStop ? "áno" : "nie"}'`,
        );
      }
      if (original.isMeetingPointStop !== updates.isMeetingPointStop) {
        changesList.push(
          `Zmena označenia miesta zrazu z '${original.isMeetingPointStop ? "áno" : "nie"}' na '${updates.isMeetingPointStop ? "áno" : "nie"}'`,
        );
      }
      if (original.capacity !== updates.capacity) {
        const oldCapStr = original.capacity != null ? original.capacity : "–";
        const newCapStr = updates.capacity != null ? updates.capacity : "–";
        changesList.push(`Zmena kapacity z '${oldCapStr}' na '${newCapStr}'`);
      }
      if (original.accommodationType !== updates.accommodationType) {
        const oldAcc = original.accommodationType || "-";
        const newAcc = updates.accommodationType || "-";
        changesList.push(`Zmena typu ubytovania z '${oldAcc}' na '${newAcc}'`);
      }
      if (original.pricePerNight !== updates.pricePerNight) {
        const oldPriceStr =
          original.pricePerNight != null
            ? `${formatPrice(original.pricePerNight)}€`
            : "–";
        const newPriceStr =
          updates.pricePerNight != null
            ? `${formatPrice(updates.pricePerNight)}€`
            : "–";
        changesList.push(
          `Zmena ceny pre kluby z '${oldPriceStr}/os/noc' na '${newPriceStr}/os/noc'`,
        );
      }
      if (original.costPerNight !== updates.costPerNight) {
        const oldCostStr =
          original.costPerNight != null
            ? `${formatPrice(original.costPerNight)}€`
            : "–";
        const newCostStr =
          updates.costPerNight != null
            ? `${formatPrice(updates.costPerNight)}€`
            : "–";
        changesList.push(
          `Zmena nákladov z '${oldCostStr}/os/noc' na '${newCostStr}/os/noc'`,
        );
      }
      if (original.breakfastPrice !== updates.breakfastPrice) {
        const oldPriceStr =
          original.breakfastPrice != null
            ? `${formatPrice(original.breakfastPrice)}€`
            : "–";
        const newPriceStr =
          updates.breakfastPrice != null
            ? `${formatPrice(updates.breakfastPrice)}€`
            : "–";
        changesList.push(
          `Zmena ceny za raňajky z '${oldPriceStr}' na '${newPriceStr}'`,
        );
      }
      if (original.lunchPrice !== updates.lunchPrice) {
        const oldPriceStr =
          original.lunchPrice != null
            ? `${formatPrice(original.lunchPrice)}€`
            : "–";
        const newPriceStr =
          updates.lunchPrice != null
            ? `${formatPrice(updates.lunchPrice)}€`
            : "–";
        changesList.push(
          `Zmena ceny za obed z '${oldPriceStr}' na '${newPriceStr}'`,
        );
      }
      if (original.dinnerPrice !== updates.dinnerPrice) {
        const oldPriceStr =
          original.dinnerPrice != null
            ? `${formatPrice(original.dinnerPrice)}€`
            : "–";
        const newPriceStr =
          updates.dinnerPrice != null
            ? `${formatPrice(updates.dinnerPrice)}€`
            : "–";
        changesList.push(
          `Zmena ceny za večeru z '${oldPriceStr}' na '${newPriceStr}'`,
        );
      }
      if (original.note !== updates.note) {
        const oldNote = original.note ? `${original.note}` : "–";
        const newNote = updates.note ? `${updates.note}` : "–";
        changesList.push(`Zmena poznámky z '${oldNote}' na '${newNote}'`);
      }
      if (
        updates.headerColor !== undefined &&
        original.headerColor !== updates.headerColor
      ) {
        const oldColor = original.headerColor || "#1e40af";
        const newColor = updates.headerColor || "#1e40af";
        changesList.push(
          `Zmena farby pozadia z '${oldColor}' na '${newColor}'`,
        );
      }
      if (
        updates.headerTextColor !== undefined &&
        original.headerTextColor !== updates.headerTextColor
      ) {
        const oldColor = original.headerTextColor || "#000000";
        const newColor = updates.headerTextColor || "#000000";
        changesList.push(`Zmena farby textu z '${oldColor}' na '${newColor}'`);
      }
      const originalHallPrices = original.hallRentalPrices || {};
      const newHallPrices = updates.hallRentalPrices || {};
      const hallPriceDates = new Set([
        ...Object.keys(originalHallPrices),
        ...Object.keys(newHallPrices),
      ]);
      hallPriceDates.forEach((date) => {
        const oldPrice = originalHallPrices[date] ?? null;
        const newPrice = newHallPrices[date] ?? null;
        if (oldPrice !== newPrice) {
          const oldPriceStr =
            oldPrice != null ? `${formatPrice(oldPrice)}€` : "–";
          const newPriceStr =
            newPrice != null ? `${formatPrice(newPrice)}€` : "–";
          changesList.push(
            `Zmena ceny prenájmu haly (${formatDateForDisplay(date)}) z '${oldPriceStr}' na '${newPriceStr}'`,
          );
        }
      });
      if (changesList.length > 1) {
        await createPlaceChangeNotification(
          "place_field_updated",
          changesList,
          {
            id: selectedPlace.id,
            name: updates.name,
            type: updates.type,
          },
        );
      }
      if (totalTransferredTeams > 0) {
        await createPlaceChangeNotification(
          "accommodation_name_updated",
          [
            `Automatická aktualizácia tímov: ${totalTransferredTeams} tímov bolo prenesených z ubytovne '${oldName}' do ubytovne '${newName}'`,
          ],
          {
            id: selectedPlace.id,
            name: newName,
            type: editType,
          },
        );
      }
      setSelectedPlace((prev) => ({
        ...prev,
        name: updates.name,
        type: updates.type,
        capacity: updates.capacity,
        accommodationType: updates.accommodationType || undefined,
        pricePerNight: updates.pricePerNight || undefined,
        costPerNight: updates.costPerNight || undefined,
        breakfastPrice: updates.breakfastPrice || undefined,
        lunchPrice: updates.lunchPrice || undefined,
        dinnerPrice: updates.dinnerPrice || undefined,
        note: updates.note || undefined,
        isExternalArrivalStop: updates.isExternalArrivalStop === true,
        isMeetingPointStop: updates.isMeetingPointStop === true,
      }));
      setPlaces((prevPlaces) =>
        prevPlaces.map((p) =>
          p.id === selectedPlace.id
            ? {
                ...p,
                name: updates.name,
                type: updates.type,
                capacity: updates.capacity,
                accommodationType: updates.accommodationType || undefined,
                pricePerNight: updates.pricePerNight || undefined,
                costPerNight: updates.costPerNight || undefined,
                breakfastPrice: updates.breakfastPrice || undefined,
                lunchPrice: updates.lunchPrice || undefined,
                dinnerPrice: updates.dinnerPrice || undefined,
                note: updates.note || undefined,
                isExternalArrivalStop: updates.isExternalArrivalStop === true,
                isMeetingPointStop: updates.isMeetingPointStop === true,
              }
            : p,
        ),
      );
      setAllPlaces((prevPlaces) =>
        prevPlaces.map((p) =>
          p.id === selectedPlace.id
            ? {
                ...p,
                name: updates.name,
                type: updates.type,
                capacity: updates.capacity,
                accommodationType: updates.accommodationType || undefined,
                pricePerNight: updates.pricePerNight || undefined,
                costPerNight: updates.costPerNight || undefined,
                breakfastPrice: updates.breakfastPrice || undefined,
                lunchPrice: updates.lunchPrice || undefined,
                dinnerPrice: updates.dinnerPrice || undefined,
                note: updates.note || undefined,
                isExternalArrivalStop: updates.isExternalArrivalStop === true,
                isMeetingPointStop: updates.isMeetingPointStop === true,
              }
            : p,
        ),
      );
      let successMessage = "Údaje boli aktualizované";
      if (totalTransferredTeams > 0) {
        successMessage += ` a ${totalTransferredTeams} tímov bolo automaticky prenesených`;
      }
      window.showGlobalNotification(successMessage, "success");
      setIsEditingNameAndType(false);
      setEditCapacity("");
      setEditNote("");
      setEditPricePerNight("");
      setEditCostPerNight("");
      setEditBreakfastPrice("");
      setEditLunchPrice("");
      setEditDinnerPrice("");
      setMealPriceError(null);
    } catch (err) {
      window.showGlobalNotification("Nepodarilo sa uložiť zmeny", "error");
    }
  };
  const handleSaveNewLocation = async () => {
    if (!selectedPlace || !tempLocation || !window.db) return;
    try {
      const placeRef = doc(window.db, "places", selectedPlace.id);
      const originalLocation = {
        lat: selectedPlace.lat,
        lng: selectedPlace.lng,
      };
      const newLocation = {
        lat: tempLocation.lat,
        lng: tempLocation.lng,
      };
      await updateDoc(placeRef, {
        location: new GeoPoint(tempLocation.lat, tempLocation.lng),
        lat: tempLocation.lat,
        lng: tempLocation.lng,
        updatedAt: Timestamp.now(),
      });
      if (
        originalLocation.lat !== newLocation.lat ||
        originalLocation.lng !== newLocation.lng
      ) {
        const changesList = [];
        const placeTypeLabel =
          typeLabels[selectedPlace.type] || selectedPlace.type || "neznámy typ";
        changesList.push(
          `Úprava miesta: '''${selectedPlace.name || "(bez názvu)"} (${placeTypeLabel})'`,
        );
        changesList.push(
          `Zmena polohy z '[${originalLocation.lat?.toFixed(6)}, ${originalLocation.lng?.toFixed(6)}]' na '[${newLocation.lat?.toFixed(6)}, ${newLocation.lng?.toFixed(6)}]'`,
        );
        await createPlaceChangeNotification(
          "place_field_updated",
          changesList,
          {
            id: selectedPlace.id,
            name: selectedPlace.name,
            type: selectedPlace.type,
          },
        );
      }
      setSelectedPlace((prev) =>
        prev
          ? {
              ...prev,
              lat: tempLocation.lat,
              lng: tempLocation.lng,
            }
          : null,
      );
      window.showGlobalNotification("Poloha bola aktualizovaná", "success");
      setIsEditingLocation(false);
      setTempLocation(null);
      if (editMarkerRef.current) {
        if (editMarkerRef.current._clickHandler) {
          leafletMap.current.off("click", editMarkerRef.current._clickHandler);
        }
        editMarkerRef.current.remove();
        editMarkerRef.current = null;
      }
    } catch (err) {
      window.showGlobalNotification(
        "Nepodarilo sa uložiť novú polohu",
        "error",
      );
    }
  };
  const handleCancelEditLocation = () => {
    setIsEditingLocation(false);
    setTempLocation(null);
    if (editMarkerRef.current) {
      if (editMarkerRef.current._clickHandler) {
        leafletMap.current.off("click", editMarkerRef.current._clickHandler);
      }
      editMarkerRef.current.remove();
      editMarkerRef.current = null;
    }
  };
  const confirmDeletePlace = async () => {
    if (!placeToDelete || !window.db) return;
    try {
      const place = {
        ...placeToDelete,
      };
      await deleteDoc(doc(window.db, "places", place.id));
      let deleteMessage = `Odstránené miesto: '''${place.name} (${typeLabels[place.type] || place.type})'`;
      if (place.capacity != null) {
        deleteMessage += `, kapacita: ${place.capacity}`;
      }
      if (place.accommodationType) {
        deleteMessage += `, typ ubytovania: ${place.accommodationType}`;
      }
      if (place.pricePerNight != null) {
        deleteMessage += `, cena: ${formatPrice(place.pricePerNight)} €/os/noc`;
      }
      if (place.type === "stravovanie") {
        const mealPrices = [];
        if (place.breakfastPrice != null)
          mealPrices.push(`raňajky: ${formatPrice(place.breakfastPrice)}€`);
        if (place.lunchPrice != null)
          mealPrices.push(`obed: ${formatPrice(place.lunchPrice)}€`);
        if (place.dinnerPrice != null)
          mealPrices.push(`večera: ${formatPrice(place.dinnerPrice)}€`);
        if (mealPrices.length > 0) {
          deleteMessage += `, ceny: ${mealPrices.join(", ")}`;
        }
      }
      if (place.note) {
        deleteMessage += `, poznámka: ${place.note}`;
      }
      await createPlaceChangeNotification("place_deleted", [deleteMessage], {
        id: place.id,
        name: place.name,
        type: place.type,
      });
      window.showGlobalNotification("Miesto bolo odstránené", "success");
      closeDetail();
    } catch (err) {
      window.showGlobalNotification("Nepodarilo sa odstrániť miesto", "error");
    }
    setShowDeleteConfirm(false);
    setPlaceToDelete(null);
  };
  const handleDeletePlace = () => {
    if (!selectedPlace) return;
    setPlaceToDelete(selectedPlace);
    setShowDeleteConfirm(true);
  };
  const handleAccommodationButtonClick = () => {
    if (activeFilter === "ubytovanie") {
      setActiveFilter(null);
      setSelectedAccommodationTypeFilter(null);
      setShowAccommodationTypesDropdown(false);
      setSelectedPlace(null);
      setPlaceHash(null);
      window.goToDefaultView?.();
    } else {
      setActiveFilter("ubytovanie");
      setSelectedAccommodationTypeFilter(null);
      setShowAccommodationTypesDropdown(false);
      setSelectedPlace(null);
      setPlaceHash(null);
      window.goToDefaultView?.();
    }
  };
  const handleAccommodationArrowClick = (e) => {
    e.stopPropagation();
    if (activeFilter !== "ubytovanie") {
      setActiveFilter("ubytovanie");
      setSelectedAccommodationTypeFilter(null);
      setSelectedPlace(null);
      setPlaceHash(null);
      window.goToDefaultView?.();
    }
    setShowAccommodationTypesDropdown(!showAccommodationTypesDropdown);
  };
  const handleSelectAllAccommodations = () => {
    setSelectedAccommodationTypeFilter(null);
    setActiveFilter("ubytovanie");
    setShowAccommodationTypesDropdown(false);
    setSelectedPlace(null);
    setPlaceHash(null);
    window.goToDefaultView?.();
  };
  const handleSelectAccommodationTypeFilter = (type) => {
    if (type === selectedAccommodationTypeFilter) {
      setSelectedAccommodationTypeFilter(null);
    } else {
      setSelectedAccommodationTypeFilter(type);
    }
    setSelectedPlace(null);
    setPlaceHash(null);
    window.goToDefaultView?.();
  };
  const getAccommodationCountByType = (type) => {
    return allPlaces.filter(
      (p) => p.type === "ubytovanie" && p.accommodationType === type,
    ).length;
  };
  useEffect(() => {
    if (leafletMap.current) return;
    const initMap = () => {
      const initialCenter = defaultCenter;
      const initialZoom = defaultZoom;
      leafletMap.current = L.map(mapRef.current, {
        zoomControl: false,
        zoomDelta: 0.25,
        wheelPxPerZoomLevel: 100,
      }).setView(defaultCenter, defaultZoom);
      const mainLayer = L.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxZoom: 19,
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
          detectRetina: false,
          crossOrigin: "anonymous",
          noWrap: true,
          errorTileUrl: "",
          updateWhenIdle: true,
          reuseTiles: false,
          updateWhenZooming: false,
        },
      );
      const fallbackLayer = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxZoom: 19,
          attribution: "© OpenStreetMap contributors",
          subdomains: ["a", "b", "c"],
          detectRetina: false,
        },
      );
      mainLayer.addTo(leafletMap.current);
      mainLayer.on("tileerror", function (e) {
        const errorImg = e.tile;
        errorImg.onload = null;
        errorImg.onerror = null;
        const originalSrc = e.tile.src;
        const altSrc = originalSrc.replace(
          "tile.openstreetmap.org",
          "{s}.tile.openstreetmap.org",
        );
        e.tile.src = altSrc.replace("{s}", "a");
      });
      L.Control.ZoomHome = L.Control.extend({
        options: {
          position: "topleft",
        },
        onAdd: function (map) {
          const container = L.DomUtil.create(
            "div",
            "leaflet-control-zoom leaflet-bar",
          );
          this._zoomIn = L.DomUtil.create(
            "a",
            "leaflet-control-zoom-in",
            container,
          );
          this._zoomIn.innerHTML = "+";
          this._zoomIn.href = "#";
          this._zoomIn.title = "Priblížiť";
          L.DomEvent.on(this._zoomIn, "click", L.DomEvent.stopPropagation);
          L.DomEvent.on(this._zoomIn, "click", () => {
            const current = map.getZoom();
            map.setZoom(current + 1, {
              animate: true,
            });
          });
          this._home = L.DomUtil.create(
            "a",
            "leaflet-control-zoom-home",
            container,
          );
          this._home.innerHTML = "🏠";
          this._home.href = "#";
          this._home.title = "Pôvodné zobrazenie (z databázy)";
          L.DomEvent.on(this._home, "click", L.DomEvent.stopPropagation);
          L.DomEvent.on(this._home, "click", () => {
            window.goToDefaultView?.();
          });
          this._zoomOut = L.DomUtil.create(
            "a",
            "leaflet-control-zoom-out",
            container,
          );
          this._zoomOut.innerHTML = "−";
          this._zoomOut.href = "#";
          this._zoomOut.title = "Oddialiť";
          L.DomEvent.on(this._zoomOut, "click", L.DomEvent.stopPropagation);
          L.DomEvent.on(this._zoomOut, "click", () => {
            const current = map.getZoom();
            map.setZoom(current - 1, {
              animate: true,
            });
          });
          return container;
        },
      });
      L.control.zoomHome = function (options) {
        return new L.Control.ZoomHome(options);
      };
      L.control.zoomHome().addTo(leafletMap.current);
      const setGlobalHome = L.control({
        position: "topright",
      });
      setGlobalHome.onAdd = function (map) {
        const div = L.DomUtil.create("div", "leaflet-bar leaflet-control");
        div.innerHTML =
          '<a href="#" title="Nastaviť aktuálne zobrazenie ako východzie pre všetkých" style="width:26px;height:26px;line-height:26px;text-align:center;font-size:16px;">★</a>';
        div.firstChild.onclick = async function (e) {
          e.preventDefault();
          e.stopPropagation();
          const center = map.getCenter();
          const zoom = map.getZoom();
          try {
            await setDoc(
              globalViewRef,
              {
                center: {
                  lat: center.lat,
                  lng: center.lng,
                },
                zoom: zoom,
                updatedAt: Timestamp.now(),
              },
              {
                merge: true,
              },
            );
            setDefaultCenter([center.lat, center.lng]);
            setDefaultZoom(zoom);
            map.setView([center.lat, center.lng], zoom, {
              animate: true,
            });
            window.showGlobalNotification(
              "Globálne východzie uložené a nastavené!",
              "success",
            );
          } catch (err) {
            window.showGlobalNotification("Nepodarilo sa uložiť", "error");
          }
        };
        return div;
      };
      setGlobalHome.addTo(leafletMap.current);
      leafletMap.current.on("moveend zoomend resize", () => {
        const c = leafletMap.current.getCenter();
      });
      setTimeout(() => leafletMap.current?.invalidateSize(), 400);
      leafletMap.current.on("click", (e) => {});
    };
    if (defaultCenter !== DEFAULT_CENTER || defaultZoom !== DEFAULT_ZOOM) {
      leafletMap.current.setView(defaultCenter, defaultZoom, {
        animate: true,
      });
    }
    if (window.L) {
      initMap();
    } else {
      leafletJS.onload = () => {
        setTimeout(() => {
          if (window.L) initMap();
        }, 100);
      };
    }
    return () => {
      if (leafletMap.current) {
        leafletMap.current.eachLayer((layer) =>
          leafletMap.current.removeLayer(layer),
        );
        leafletMap.current.off();
        leafletMap.current.remove();
        leafletMap.current = null;
      }
      if (placesLayerRef.current) {
        placesLayerRef.current.clearLayers();
        placesLayerRef.current = null;
      }
      if (editMarkerRef.current) {
        editMarkerRef.current.remove();
        editMarkerRef.current = null;
      }
    };
  }, []);
  useEffect(() => {
    if (!leafletMap.current || !selectedPlace) return;
    const { lat, lng } = selectedPlace;
    const timer = setTimeout(() => {
      if (leafletMap.current) {
        leafletMap.current.setView([lat, lng], 18, {
          animate: true,
          duration: 1.0,
          easeLinearity: 0.25,
        });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [selectedPlace, leafletMap.current]);
  useEffect(() => {
    let unsubscribePlaces = null;
    if (window.db) {
      unsubscribePlaces = onSnapshot(
        collection(window.db, "places"),
        (snapshot) => {
          const loadedPlaces = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            const loc = data.location;
            loadedPlaces.push({
              id: docSnap.id,
              name: data.name,
              type: data.type,
              isExternalArrivalStop: data.isExternalArrivalStop === true,
              isMeetingPointStop: data.isMeetingPointStop === true,
              lat: loc?.latitude ?? data.lat,
              lng: loc?.longitude ?? data.lng,
              createdAt: data.createdAt,
              capacity: data.capacity || null,
              accommodationType: data.accommodationType || null,
              pricePerNight: data.pricePerNight || null,
              costPerNight: data.costPerNight || null,
              breakfastPrice: data.breakfastPrice || null,
              lunchPrice: data.lunchPrice || null,
              dinnerPrice: data.dinnerPrice || null,
              note: data.note || null,
              hallRentalPrices: data.hallRentalPrices || null,
              headerColor: data.headerColor || "#1e40af",
              headerTextColor: data.headerTextColor || "#000000",
            });
          });
          setAllPlaces(loadedPlaces);
          let filteredPlaces = loadedPlaces;
          if (activeFilter) {
            if (
              activeFilter === "ubytovanie" &&
              selectedAccommodationTypeFilter
            ) {
              filteredPlaces = loadedPlaces.filter(
                (place) =>
                  place.type === "ubytovanie" &&
                  place.accommodationType === selectedAccommodationTypeFilter,
              );
            } else {
              filteredPlaces = loadedPlaces.filter(
                (place) => place.type === activeFilter,
              );
            }
          }
          setPlaces(filteredPlaces);
          if (!leafletMap.current || selectedPlace) return;
          if (placesLayerRef.current) {
            placesLayerRef.current.clearLayers();
          } else {
            placesLayerRef.current = L.layerGroup().addTo(leafletMap.current);
          }
          filteredPlaces.forEach((place) => {
            if (typeof place.lat !== "number" || typeof place.lng !== "number")
              return;
            const typeConfig = typeIcons[place.type] || {
              icon: "fa-map-pin",
              color: "#6b7280",
            };
            const normalHtml = `
                          <div style="
                            background: white;
                            width: 38px;
                            height: 38px;
                            border-radius: 50%;
                            border: 3px solid ${typeConfig.color};
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            box-shadow: 0 3px 8px rgba(0,0,0,0.30);
                            color: ${typeConfig.color};
                            font-size: 18px;
                            transition: all 0.2s ease;
                          ">
                            <i class="fa-solid ${typeConfig.icon}"></i>
                          </div>
                        `;
            const normalIcon = L.divIcon({
              html: normalHtml,
              className: "custom-marker-no-border",
              iconSize: [38, 38],
              iconAnchor: [19, 19],
            });
            const selectedHtml = `
                          <div style="
                            background: ${typeConfig.color};
                            width: 38px;
                            height: 38px;
                            border-radius: 50%;
                            border: 3px solid white;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            box-shadow: 0 3px 8px rgba(0,0,0,0.30);
                            color: white;
                            font-size: 18px;
                            transition: all 0.2s ease;
                          ">
                            <i class="fa-solid ${typeConfig.icon}"></i>
                          </div>
                        `;
            const selectedIcon = L.divIcon({
              html: selectedHtml,
              className: "custom-marker-no-border",
              iconSize: [38, 38],
              iconAnchor: [19, 19],
            });
            const marker = L.marker([place.lat, place.lng], {
              icon: normalIcon,
              zIndexOffset: 0,
            });
            marker.on("click", (e) => {
              handlePlaceClick(place);
            });
            placesLayerRef.current.addLayer(marker);
            markersRef.current[place.id] = {
              marker,
              normalIcon,
              selectedIcon,
            };
          });
          if (selectedPlace && markersRef.current[selectedPlace.id]) {
            const selectedMarker = markersRef.current[selectedPlace.id];
            if (selectedMarker && selectedMarker.marker) {
              selectedMarker.marker.setIcon(selectedMarker.selectedIcon);
              selectedMarker.marker.setZIndexOffset(1000);
            }
          }
        },
        (err) => {},
      );
    }
    return () => {
      if (unsubscribePlaces) unsubscribePlaces();
      if (placesLayerRef.current && !selectedPlace) {
        placesLayerRef.current.clearLayers();
      }
    };
  }, [activeFilter, selectedAccommodationTypeFilter]);
  useEffect(() => {
    if (!leafletMap.current || !placesLayerRef.current || !selectedPlace)
      return;
    Object.keys(markersRef.current).forEach((placeId) => {
      const markerObj = markersRef.current[placeId];
      if (markerObj && markerObj.marker) {
        markerObj.marker.setIcon(markerObj.normalIcon);
        markerObj.marker.setZIndexOffset(0);
      }
    });
    if (selectedPlace && markersRef.current[selectedPlace.id]) {
      const selectedMarker = markersRef.current[selectedPlace.id];
      if (selectedMarker && selectedMarker.marker) {
        selectedMarker.marker.setIcon(selectedMarker.selectedIcon);
        selectedMarker.marker.setZIndexOffset(1000);
      }
    }
  }, [selectedPlace]);
  const addFreeCapacity = useMemo(() => {
    if (newPlaceType !== "ubytovanie" || !selectedAccommodationType)
      return null;
    const selectedTypeConfig = accommodationTypes.find(
      (t) => t.type === selectedAccommodationType,
    );
    if (!selectedTypeConfig) return 0;
    const total = selectedTypeConfig.capacity || 0;
    const occupied = places
      .filter(
        (p) =>
          p.type === "ubytovanie" &&
          p.accommodationType === selectedAccommodationType,
      )
      .reduce((sum, p) => sum + (p.capacity || 0), 0);
    return total - occupied;
  }, [newPlaceType, selectedAccommodationType, accommodationTypes, places]);
  const editFreeCapacity = useMemo(() => {
    if (editType !== "ubytovanie" || !editAccommodationType) return null;
    const selectedTypeConfig = accommodationTypes.find(
      (t) => t.type === editAccommodationType,
    );
    if (!selectedTypeConfig) return 0;
    const total = selectedTypeConfig.capacity || 0;
    let occupied = places
      .filter(
        (p) =>
          p.type === "ubytovanie" &&
          p.accommodationType === editAccommodationType,
      )
      .reduce((sum, p) => sum + (p.capacity || 0), 0);
    const oldType = selectedPlace?.type;
    const oldAccType = selectedPlace?.accommodationType;
    const oldCap = selectedPlace?.capacity || 0;
    if (oldType === "ubytovanie" && oldAccType === editAccommodationType) {
      occupied -= oldCap;
    }
    return total - occupied;
  }, [
    editType,
    editAccommodationType,
    accommodationTypes,
    places,
    selectedPlace,
  ]);
  const getSelectedAccommodationTypeLabel = () => {
    if (!selectedAccommodationTypeFilter) return "Všetky typy";
    const type = accommodationTypes.find(
      (t) => t.type === selectedAccommodationTypeFilter,
    );
    return type ? type.type : selectedAccommodationTypeFilter;
  };
  const isNameAndTypeLocked =
    (selectedPlace?.type === "ubytovanie" && isPlaceAssigned) ||
    (selectedPlace?.type === "sportova_hala" && isSportHallAssigned) ||
    (selectedPlace?.type === "stravovanie" && isCateringPlaceAssigned) ||
    (selectedPlace?.type === "zastavka" && isStopAssigned);
  const isStopDesignationLocked =
    selectedPlace?.type === "zastavka" &&
    Boolean(
      findAssignedStop("isExternalArrivalStop", selectedPlace.id) &&
        findAssignedStop("isMeetingPointStop", selectedPlace.id),
    );
  const canEditStopDesignation =
    selectedPlace?.type === "zastavka" && !isStopDesignationLocked;
  return React.createElement(
    "div",
    {
      className:
        "flex-grow flex justify-center items-start sm:items-center p-0 sm:p-2 relative",
    },
    React.createElement(
      "div",
      {
        className:
          "w-full max-w-[1920px] mx-auto bg-white rounded-lg sm:rounded-xl shadow-2xl p-1.5 sm:p-4 lg:p-6",
      },
      React.createElement(
        "div",
        {
          className:
            "flex flex-col items-center justify-center mb-1 md:mb-2 p-1.5 sm:p-3 -mx-1.5 sm:-mx-4 -mt-1.5 sm:-mt-4 rounded-t-lg sm:rounded-t-xl bg-white text-black",
        },
        React.createElement(
          "h2",
          {
            className:
              "text-xl sm:text-3xl md:text-4xl font-bold tracking-tight text-center mb-2 sm:mb-3",
          },
          "Mapa",
        ),
        React.createElement(
          "div",
          {
            className: "w-full mb-1.5 sm:mb-2",
          },
          React.createElement(
            "div",
            {
              className: "grid grid-cols-2 gap-1 sm:gap-3",
            },
            React.createElement(
              "button",
              {
                onClick: () => {
                  setActiveFilter(
                    activeFilter === "sportova_hala" ? null : "sportova_hala",
                  );
                  setSelectedAccommodationTypeFilter(null);
                  setShowAccommodationTypesDropdown(false);
                  setSelectedPlace(null);
                  setPlaceHash(null);
                  window.goToDefaultView?.();
                },
                className: `p-2 sm:p-3 rounded-xl border transition-all duration-200 flex items-center shadow-sm hover:shadow-md h-14 sm:h-16 ${activeFilter === "sportova_hala" ? "bg-red-50 border-red-400 ring-2 ring-red-200 shadow-md" : "bg-white border-gray-200 hover:bg-red-50/60 hover:border-red-300"}`,
              },
              React.createElement(
                "div",
                {
                  className: "flex items-center w-full",
                },
                React.createElement(
                  "div",
                  {
                    className:
                      "w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-red-100 flex items-center justify-center mr-2 sm:mr-3 flex-shrink-0 ring-1 ring-red-200/60",
                  },
                  React.createElement("i", {
                    className:
                      "fa-solid fa-futbol text-red-600 text-base sm:text-lg",
                  }),
                ),
                React.createElement(
                  "div",
                  {
                    className: "flex-1 text-left min-w-0",
                  },
                  React.createElement(
                    "p",
                    {
                      className:
                        "text-lg sm:text-xl font-bold text-gray-800 leading-none",
                    },
                    allPlaces.filter((p) => p.type === "sportova_hala").length,
                  ),
                  React.createElement(
                    "p",
                    {
                      className: `text-[11px] sm:text-sm font-medium mt-0.5 leading-tight ${activeFilter === "sportova_hala" ? "text-red-700" : "text-gray-600"}`,
                    },
                    "Športové haly",
                  ),
                ),
              ),
            ),
            React.createElement(
              "div",
              {
                ref: dropdownRef,
                className: "relative",
              },
              React.createElement(
                "button",
                {
                  onClick: handleAccommodationButtonClick,
                  className: `p-2 sm:p-3 rounded-xl border transition-all duration-200 flex items-center shadow-sm hover:shadow-md h-14 sm:h-16 w-full ${activeFilter === "ubytovanie" ? "bg-gray-50 border-gray-400 ring-2 ring-gray-200 shadow-md" : "bg-white border-gray-200 hover:bg-gray-50 hover:border-gray-300"}`,
                },
                React.createElement(
                  "div",
                  {
                    className: "flex items-center w-full",
                  },
                  React.createElement(
                    "div",
                    {
                      className:
                        "w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-gray-100 flex items-center justify-center mr-2 sm:mr-3 flex-shrink-0 ring-1 ring-gray-200/60",
                    },
                    React.createElement("i", {
                      className:
                        "fa-solid fa-bed text-gray-600 text-base sm:text-lg",
                    }),
                  ),
                  React.createElement(
                    "div",
                    {
                      className: "flex-1 text-left min-w-0",
                    },
                    React.createElement(
                      "p",
                      {
                        className:
                          "text-lg sm:text-xl font-bold text-gray-800 leading-none",
                      },
                      selectedAccommodationTypeFilter
                        ? allPlaces.filter(
                            (p) =>
                              p.type === "ubytovanie" &&
                              p.accommodationType ===
                                selectedAccommodationTypeFilter,
                          ).length
                        : allPlaces.filter((p) => p.type === "ubytovanie")
                            .length,
                    ),
                    React.createElement(
                      "div",
                      {
                        className: "flex justify-between items-center",
                      },
                      React.createElement(
                        "p",
                        {
                          className: `text-[11px] sm:text-sm font-medium mt-0.5 leading-tight truncate ${activeFilter === "ubytovanie" ? "text-gray-700" : "text-gray-600"}`,
                        },
                        selectedAccommodationTypeFilter
                          ? `Ubytovanie (${getSelectedAccommodationTypeLabel()})`
                          : "Ubytovanie",
                      ),
                      React.createElement(
                        "button",
                        {
                          onClick: handleAccommodationArrowClick,
                          className: `ml-1 sm:ml-1.5 w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-full hover:bg-gray-200/80 transition-colors flex-shrink-0 ${activeFilter === "ubytovanie" ? "text-gray-700" : "text-gray-600"}`,
                        },
                        React.createElement("i", {
                          className: `fas fa-chevron-down text-xs sm:text-lg transition-transform ${showAccommodationTypesDropdown ? "transform rotate-180" : ""}`,
                        }),
                      ),
                    ),
                  ),
                ),
              ),
              showAccommodationTypesDropdown &&
                React.createElement(
                  "div",
                  {
                    className:
                      "absolute left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-50 max-h-60 overflow-y-auto",
                  },
                  React.createElement(
                    "button",
                    {
                      onClick: () => {
                        handleSelectAllAccommodations();
                        setShowAccommodationTypesDropdown(false);
                      },
                      className: `w-full px-3 sm:px-4 py-2 sm:py-3 text-left hover:bg-gray-50 flex justify-between items-center ${!selectedAccommodationTypeFilter ? "bg-gray-100" : ""}`,
                    },
                    React.createElement(
                      "span",
                      {
                        className: `text-sm sm:text-lg font-medium ${!selectedAccommodationTypeFilter ? "text-gray-800" : "text-gray-600"}`,
                      },
                      "Všetky typy",
                    ),
                    React.createElement(
                      "span",
                      {
                        className: "text-gray-500 text-sm sm:text-lg",
                      },
                      allPlaces.filter((p) => p.type === "ubytovanie").length,
                    ),
                  ),
                  React.createElement("div", {
                    className: "border-t border-gray-200",
                  }),
                  accommodationTypes.map((item, index) => {
                    const count = getAccommodationCountByType(item.type);
                    const isSelected =
                      selectedAccommodationTypeFilter === item.type;
                    return React.createElement(
                      "button",
                      {
                        key: index,
                        onClick: () => {
                          handleSelectAccommodationTypeFilter(item.type);
                          setShowAccommodationTypesDropdown(false);
                        },
                        className: `w-full px-3 sm:px-4 py-2 sm:py-3 text-left hover:bg-gray-50 flex justify-between items-center ${isSelected ? "bg-gray-100" : ""}`,
                      },
                      React.createElement(
                        "span",
                        {
                          className: `text-sm sm:text-lg font-medium ${isSelected ? "text-gray-800" : "text-gray-600"}`,
                        },
                        item.type,
                      ),
                      React.createElement(
                        "span",
                        {
                          className: "text-gray-500 text-sm sm:text-base",
                        },
                        count,
                      ),
                    );
                  }),
                ),
            ),
            React.createElement(
              "button",
              {
                onClick: () => {
                  setActiveFilter(
                    activeFilter === "stravovanie" ? null : "stravovanie",
                  );
                  setSelectedAccommodationTypeFilter(null);
                  setShowAccommodationTypesDropdown(false);
                  setSelectedPlace(null);
                  setPlaceHash(null);
                  window.goToDefaultView?.();
                },
                className: `p-2 sm:p-3 rounded-xl border transition-all duration-200 flex items-center shadow-sm hover:shadow-md h-14 sm:h-16 ${activeFilter === "stravovanie" ? "bg-green-50 border-green-400 ring-2 ring-green-200 shadow-md" : "bg-white border-gray-200 hover:bg-green-50/60 hover:border-green-300"}`,
              },
              React.createElement(
                "div",
                {
                  className: "flex items-center w-full",
                },
                React.createElement(
                  "div",
                  {
                    className:
                      "w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-green-100 flex items-center justify-center mr-2 sm:mr-3 flex-shrink-0 ring-1 ring-green-200/60",
                  },
                  React.createElement("i", {
                    className:
                      "fa-solid fa-utensils text-green-600 text-base sm:text-lg",
                  }),
                ),
                React.createElement(
                  "div",
                  {
                    className: "flex-1 text-left min-w-0",
                  },
                  React.createElement(
                    "p",
                    {
                      className:
                        "text-lg sm:text-xl font-bold text-gray-800 leading-none",
                    },
                    allPlaces.filter((p) => p.type === "stravovanie").length,
                  ),
                  React.createElement(
                    "p",
                    {
                      className: `text-[11px] sm:text-sm font-medium mt-0.5 leading-tight ${activeFilter === "stravovanie" ? "text-green-700" : "text-gray-600"}`,
                    },
                    "Stravovanie",
                  ),
                ),
              ),
            ),
            React.createElement(
              "button",
              {
                onClick: () => {
                  setActiveFilter(
                    activeFilter === "zastavka" ? null : "zastavka",
                  );
                  setSelectedAccommodationTypeFilter(null);
                  setShowAccommodationTypesDropdown(false);
                  setSelectedPlace(null);
                  setPlaceHash(null);
                  window.goToDefaultView?.();
                },
                className: `p-2 sm:p-3 rounded-xl border transition-all duration-200 flex items-center shadow-sm hover:shadow-md h-14 sm:h-16 ${activeFilter === "zastavka" ? "bg-blue-50 border-blue-400 ring-2 ring-blue-200 shadow-md" : "bg-white border-gray-200 hover:bg-blue-50/60 hover:border-blue-300"}`,
              },
              React.createElement(
                "div",
                {
                  className: "flex items-center w-full",
                },
                React.createElement(
                  "div",
                  {
                    className:
                      "w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-blue-100 flex items-center justify-center mr-2 sm:mr-3 flex-shrink-0 ring-1 ring-blue-200/60",
                  },
                  React.createElement("i", {
                    className:
                      "fa-solid fa-bus text-blue-600 text-base sm:text-lg",
                  }),
                ),
                React.createElement(
                  "div",
                  {
                    className: "flex-1 text-left min-w-0",
                  },
                  React.createElement(
                    "p",
                    {
                      className:
                        "text-lg sm:text-xl font-bold text-gray-800 leading-none",
                    },
                    allPlaces.filter((p) => p.type === "zastavka").length,
                  ),
                  React.createElement(
                    "p",
                    {
                      className: `text-[11px] sm:text-sm font-medium mt-0.5 leading-tight ${activeFilter === "zastavka" ? "text-blue-700" : "text-gray-600"}`,
                    },
                    "Zastávky",
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
      React.createElement(
        "div",
        {
          className: "flex flex-col lg:flex-row gap-2 sm:gap-3 lg:gap-4",
        },
        React.createElement(
          "div",
          {
            className: "lg:w-3/4",
          },
          React.createElement("div", {
            id: "map",
            ref: mapRef,
            className:
              "w-full rounded-lg sm:rounded-xl shadow-inner border border-gray-200 h-[50vh] sm:h-[60vh] md:h-[68vh] min-h-[320px] sm:min-h-[450px] z-0",
          }),
          selectedPlace &&
            React.createElement(
              "div",
              {
                key: selectedPlace.id,
                className:
                  "mt-2 sm:mt-3 bg-white shadow-2xl rounded-lg sm:rounded-xl border border-gray-200 overflow-hidden flex flex-col transition-all duration-300",
              },
              React.createElement(
                "div",
                {
                  className:
                    "p-2.5 sm:p-4 border-b border-gray-200 flex justify-between items-center bg-gray-50",
                },
                React.createElement(
                  "h3",
                  {
                    className: "text-base sm:text-lg font-bold text-gray-800",
                  },
                  "Detail miesta",
                ),
                React.createElement(
                  "button",
                  {
                    onClick: closeDetail,
                    className:
                      "text-gray-500 hover:text-gray-800 text-2xl leading-none",
                  },
                  "×",
                ),
              ),
              React.createElement(
                "div",
                {
                  className: "p-3 sm:p-5 flex-1 overflow-y-auto",
                },
                React.createElement(
                  "h4",
                  {
                    className:
                      "text-base sm:text-xl font-semibold mb-2 sm:mb-4",
                  },
                  selectedPlace.name || "(bez názvu)",
                ),
                React.createElement(
                  "p",
                  {
                    className:
                      "text-sm sm:text-base text-gray-600 mb-2 sm:mb-3",
                  },
                  React.createElement("strong", null, "Typ: "),
                  selectedPlace.type === "ubytovanie" &&
                    selectedPlace.accommodationType
                    ? `${typeLabels[selectedPlace.type]} (${selectedPlace.accommodationType})`
                    : typeLabels[selectedPlace.type] ||
                        selectedPlace.type ||
                        "(nevyplnený)",
                ),
                renderStopTypeBadge(selectedPlace),
                selectedPlace.capacity &&
                  (selectedPlace.type === "ubytovanie" ||
                    selectedPlace.type === "stravovanie") &&
                  React.createElement(
                    "p",
                    {
                      className:
                        "text-sm sm:text-base text-gray-600 mb-2 sm:mb-3 flex items-center gap-2",
                    },
                    React.createElement(
                      "strong",
                      null,
                      selectedPlace.type === "ubytovanie"
                        ? "Počet lôžok:"
                        : "Kapacita:",
                    ),
                    selectedPlace.capacity,
                  ),
                selectedPlace.pricePerNight &&
                  selectedPlace.type === "ubytovanie" &&
                  React.createElement(
                    "p",
                    {
                      className:
                        "text-sm sm:text-base text-gray-600 mb-2 sm:mb-3 flex items-center gap-2",
                    },
                    React.createElement("strong", null, "Cena pre kluby: "),
                    `${formatPrice(selectedPlace.pricePerNight)} €/os/noc`,
                  ),
                (selectedPlace.type === "ubytovanie" ||
                  selectedPlace.type === "stravovanie") &&
                  React.createElement(
                    "div",
                    {
                      className:
                        "mb-2 sm:mb-3 flex items-center gap-2 sm:gap-3",
                    },
                    React.createElement(
                      "strong",
                      {
                        className: "text-gray-700 text-sm sm:text-base",
                      },
                      "Farba:",
                    ),
                    React.createElement(
                      "div",
                      {
                        className:
                          "px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium shadow-sm",
                        style: {
                          backgroundColor:
                            selectedPlace.headerColor || "#1e40af",
                          color: selectedPlace.headerTextColor || "#000000",
                        },
                      },
                      "",
                    ),
                  ),
                selectedPlace.costPerNight &&
                  selectedPlace.type === "ubytovanie" &&
                  React.createElement(
                    "p",
                    {
                      className:
                        "text-sm sm:text-base text-gray-600 mb-2 sm:mb-3 flex items-center gap-2",
                    },
                    React.createElement("strong", null, "Náklady: "),
                    `${formatPrice(selectedPlace.costPerNight)} €/os/noc`,
                  ),
                selectedPlace.type === "stravovanie" &&
                  React.createElement(
                    "div",
                    {
                      className: "mb-2 sm:mb-3",
                    },
                    React.createElement(
                      "strong",
                      {
                        className:
                          "block text-gray-700 mb-1 text-sm sm:text-base",
                      },
                      "Ceny:",
                    ),
                    selectedPlace.breakfastPrice != null &&
                      React.createElement(
                        "p",
                        {
                          className: "text-gray-600 text-sm sm:text-base",
                        },
                        `• Raňajky: ${formatPrice(selectedPlace.breakfastPrice)} €`,
                      ),
                    selectedPlace.lunchPrice != null &&
                      React.createElement(
                        "p",
                        {
                          className: "text-gray-600 text-sm sm:text-base",
                        },
                        `• Obed: ${formatPrice(selectedPlace.lunchPrice)} €`,
                      ),
                    selectedPlace.dinnerPrice != null &&
                      React.createElement(
                        "p",
                        {
                          className: "text-gray-600 text-sm sm:text-base",
                        },
                        `• Večera: ${formatPrice(selectedPlace.dinnerPrice)} €`,
                      ),
                    selectedPlace.breakfastPrice == null &&
                      selectedPlace.lunchPrice == null &&
                      selectedPlace.dinnerPrice == null &&
                      React.createElement(
                        "p",
                        {
                          className:
                            "text-gray-500 italic text-sm sm:text-base",
                        },
                        "Ceny nie sú nastavené",
                      ),
                  ),
                selectedPlace.type === "sportova_hala" &&
                  selectedPlace.hallRentalPrices &&
                  Object.keys(selectedPlace.hallRentalPrices).length > 0 &&
                  React.createElement(
                    "div",
                    {
                      className: "mb-2 sm:mb-3",
                    },
                    React.createElement(
                      "strong",
                      {
                        className:
                          "block text-gray-700 mb-1 sm:mb-2 text-sm sm:text-base",
                      },
                      "Ceny prenájmu haly (€/hodinu):",
                    ),
                    React.createElement(
                      "div",
                      {
                        className: "space-y-0.5 sm:space-y-1 pl-1 sm:pl-2",
                      },
                      Object.entries(selectedPlace.hallRentalPrices)
                        .sort(([a], [b]) => a.localeCompare(b))
                        .map(([date, price]) =>
                          React.createElement(
                            "p",
                            {
                              key: date,
                              className: "text-gray-600 text-xs sm:text-sm",
                            },
                            `${formatDateForDisplay(date)}: ${formatPrice(price)} €/hodinu`,
                          ),
                        ),
                    ),
                  ),
                React.createElement(
                  "p",
                  {
                    className:
                      "text-sm sm:text-base text-gray-600 mb-2 sm:mb-3",
                  },
                  React.createElement("strong", null, "Súradnice: "),
                  tempLocation
                    ? `${tempLocation.lat.toFixed(6)}, ${tempLocation.lng.toFixed(6)} (dočasné)`
                    : `${selectedPlace.lat.toFixed(6)}, ${selectedPlace.lng.toFixed(6)}`,
                ),
                selectedPlace.note &&
                  React.createElement(
                    "div",
                    {
                      className: "mb-2 sm:mb-3",
                    },
                    React.createElement(
                      "strong",
                      {
                        className:
                          "block text-gray-700 mb-1 text-sm sm:text-base",
                      },
                      "Poznámka:",
                    ),
                    React.createElement(
                      "p",
                      {
                        className:
                          "text-gray-600 whitespace-pre-line text-sm sm:text-base",
                      },
                      selectedPlace.note,
                    ),
                  ),
              ),
              React.createElement(
                "div",
                {
                  className:
                    "p-2.5 sm:p-4 border-t border-gray-200 bg-gray-50 space-y-2 sm:space-y-3",
                },
                React.createElement(
                  "button",
                  {
                    onClick: () => {
                      if (selectedPlace?.lat && selectedPlace?.lng) {
                        const url = `https://www.google.com/maps/dir/?api=1&destination=${selectedPlace.lat},${selectedPlace.lng}`;
                        window.open(url, "_blank", "noopener,noreferrer");
                      } else {
                        window.showGlobalNotification(
                          "Poloha miesta nie je dostupná",
                          "error",
                        );
                      }
                    },
                    className:
                      "w-full py-2.5 sm:py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition flex items-center justify-center gap-2 text-sm sm:text-base",
                  },
                  React.createElement("i", {
                    className: "fa-solid fa-directions text-base sm:text-lg",
                  }),
                  "Navigovať",
                ),
                React.createElement(
                  "button",
                  {
                    onClick: () => {
                      setIsEditingNameAndType(true);
                      setEditName(selectedPlace.name || "");
                      setEditType(selectedPlace.type || "");
                      setEditStopType(getStopType(selectedPlace));
                      setEditCapacity(
                        selectedPlace.capacity != null
                          ? String(selectedPlace.capacity)
                          : "",
                      );
                      setEditAccommodationType(
                        selectedPlace.accommodationType || "",
                      );
                      setEditPricePerNight(
                        selectedPlace.pricePerNight != null
                          ? Number(selectedPlace.pricePerNight).toFixed(2)
                          : "",
                      );
                      setEditCostPerNight(
                        selectedPlace.costPerNight != null
                          ? Number(selectedPlace.costPerNight).toFixed(2)
                          : "",
                      );
                      setEditBreakfastPrice(
                        selectedPlace.breakfastPrice != null
                          ? Number(selectedPlace.breakfastPrice).toFixed(2)
                          : "",
                      );
                      setEditLunchPrice(
                        selectedPlace.lunchPrice != null
                          ? Number(selectedPlace.lunchPrice).toFixed(2)
                          : "",
                      );
                      setEditDinnerPrice(
                        selectedPlace.dinnerPrice != null
                          ? Number(selectedPlace.dinnerPrice).toFixed(2)
                          : "",
                      );
                      setEditNote(selectedPlace.note || "");
                      setEditHeaderColor(
                        selectedPlace.headerColor || "#1e40af",
                      );
                      setEditHeaderTextColor(
                        selectedPlace.headerTextColor || "#000000",
                      );
                      if (selectedPlace.type === "sportova_hala") {
                        const prices = {};
                        tournamentDates.days.forEach((date) => {
                          prices[date] =
                            selectedPlace.hallRentalPrices?.[date] != null
                              ? Number(
                                  selectedPlace.hallRentalPrices[date],
                                ).toFixed(2)
                              : "";
                        });
                        setEditHallRentalPrices(prices);
                      } else {
                        setEditHallRentalPrices({});
                      }
                    },
                    className:
                      "w-full py-2.5 sm:py-3 bg-purple-600 hover:bg-purple-700 text-white font-medium rounded-lg transition text-sm sm:text-base",
                  },
                  (() => {
                    if (selectedPlace?.type === "ubytovanie") {
                      return isPlaceAssigned
                        ? "Upraviť názov/kapacitu/cenu/farbu/poznámku"
                        : "Upraviť názov/typ/kapacitu/cenu/farbu/poznámku";
                    } else if (selectedPlace?.type === "stravovanie") {
                      return isCateringPlaceAssigned
                        ? "Upraviť názov/kapacitu/cenu/farbu/poznámku"
                        : "Upraviť názov/typ/kapacitu/cenu/farbu/poznámku";
                    } else if (selectedPlace?.type === "sportova_hala") {
                      return isSportHallAssigned
                        ? "Upraviť názov, cenu, poznámku"
                        : "Upraviť názov/typ/cenu/poznámku";
                    } else if (selectedPlace?.type === "zastavka") {
                      if (!canEditStopDesignation) {
                        return isStopAssigned
                          ? "Upraviť poznámku"
                          : "Upraviť názov/typ/poznámku";
                      }
                      return isStopAssigned
                        ? "Upraviť označenie/poznámku"
                        : "Upraviť názov/typ/označenie/poznámku";
                    } else {
                      return "Upraviť názov/typ/poznámku";
                    }
                  })(),
                ),
                isEditingLocation
                  ? React.createElement(
                      "div",
                      {
                        className: "flex gap-2",
                      },
                      React.createElement(
                        "button",
                        {
                          onClick: handleSaveNewLocation,
                          className:
                            "flex-1 py-2.5 sm:py-3 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg transition text-sm sm:text-base",
                        },
                        "Uložiť novú polohu",
                      ),
                      React.createElement(
                        "button",
                        {
                          onClick: handleCancelEditLocation,
                          className:
                            "flex-1 py-2.5 sm:py-3 bg-gray-500 hover:bg-gray-600 text-white font-medium rounded-lg transition text-sm sm:text-base",
                        },
                        "Zrušiť",
                      ),
                    )
                  : React.createElement(
                      "button",
                      {
                        onClick: () => {
                          setIsEditingLocation(true);
                          setTempLocation({
                            lat: selectedPlace.lat,
                            lng: selectedPlace.lng,
                          });
                          if (leafletMap.current) {
                            editMarkerRef.current = L.marker(
                              [selectedPlace.lat, selectedPlace.lng],
                              {
                                draggable: true,
                                icon: L.divIcon({
                                  className: "editing-marker",
                                  html: '<div style="background:red;width:20px;height:20px;border-radius:50%;border:3px solid white;"></div>',
                                }),
                              },
                            ).addTo(leafletMap.current);
                            editMarkerRef.current.on("dragend", (e) => {
                              const pos = e.target.getLatLng();
                              setTempLocation({
                                lat: pos.lat,
                                lng: pos.lng,
                              });
                            });
                            const clickHandler = (e) => {
                              setTempLocation({
                                lat: e.latlng.lat,
                                lng: e.latlng.lng,
                              });
                              if (editMarkerRef.current)
                                editMarkerRef.current.setLatLng(e.latlng);
                            };
                            leafletMap.current.on("click", clickHandler);
                            editMarkerRef.current._clickHandler = clickHandler;
                          }
                        },
                        className:
                          "w-full py-2.5 sm:py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg transition text-sm sm:text-base",
                      },
                      "Upraviť polohu",
                    ),
                (() => {
                  const isDeleteBlocked =
                    (selectedPlace?.type === "ubytovanie" && isPlaceAssigned) ||
                    (selectedPlace?.type === "sportova_hala" &&
                      isSportHallAssigned) ||
                    (selectedPlace?.type === "stravovanie" &&
                      isCateringPlaceAssigned) ||
                    (selectedPlace?.type === "zastavka" && isStopAssigned);
                  let deleteTitle = "Odstrániť miesto";
                  if (selectedPlace?.type === "ubytovanie" && isPlaceAssigned) {
                    deleteTitle =
                      "Miesto nie je možné odstrániť (priradené tímy)";
                  } else if (
                    selectedPlace?.type === "sportova_hala" &&
                    isSportHallAssigned
                  ) {
                    deleteTitle =
                      "Halu nie je možné odstrániť (priradené zápasy)";
                  } else if (
                    selectedPlace?.type === "stravovanie" &&
                    isCateringPlaceAssigned
                  ) {
                    deleteTitle =
                      "Miesto nie je možné odstrániť (priradené tímy)";
                  } else if (
                    selectedPlace?.type === "zastavka" &&
                    isStopAssigned
                  ) {
                    deleteTitle =
                      "Zastávku nie je možné odstrániť (priradená v trase autobusu)";
                  }
                  return React.createElement(
                    "button",
                    {
                      onClick: isDeleteBlocked ? null : handleDeletePlace,
                      disabled: isDeleteBlocked,
                      className: `w-full py-2.5 sm:py-3 font-medium rounded-lg transition flex items-center justify-center gap-2 text-sm sm:text-base
                 ${isDeleteBlocked ? "bg-white text-red-600 border-2 border-red-600 opacity-100 hover:cursor-not-allowed" : "bg-red-600 hover:bg-red-700 text-white"}`,
                      title: deleteTitle,
                    },
                    React.createElement("i", {
                      className: "fa-solid fa-trash-alt mr-2",
                    }),
                    "Odstrániť miesto",
                  );
                })(),
              ),
            ),
        ),
        React.createElement(
          "div",
          {
            className: "lg:w-1/4",
          },
          React.createElement(
            "div",
            {
              className:
                "bg-gray-50 rounded-lg sm:rounded-xl p-2.5 sm:p-6 shadow-inner h-full flex flex-col",
            },
            React.createElement(
              "div",
              {
                className: "flex-1",
              },
              React.createElement(
                "h3",
                {
                  className:
                    "text-base sm:text-2xl font-bold mb-2 sm:mb-4 text-gray-800 border-b pb-2 sm:pb-3",
                },
                React.createElement("i", {
                  className: "fa-solid fa-list mr-1.5 sm:mr-3",
                }),
                "Zoznam miest",
                React.createElement(
                  "span",
                  {
                    className:
                      "ml-1.5 sm:ml-3 text-xs sm:text-lg font-normal text-gray-600",
                  },
                  `(${allPlaces.length} ${allPlaces.length === 1 ? "miesto" : allPlaces.length < 5 ? "miesta" : "miest"})`,
                ),
              ),
              allPlaces.length === 0
                ? React.createElement(
                    "div",
                    {
                      className: "text-center py-8 text-gray-500",
                    },
                    React.createElement("i", {
                      className: "fa-solid fa-map-pin text-4xl mb-3 opacity-50",
                    }),
                    React.createElement(
                      "p",
                      null,
                      "Žiadne miesta na zobrazenie",
                    ),
                  )
                : React.createElement(
                    "div",
                    {
                      ref: placesListRef,
                      className:
                        "overflow-y-auto h-[40vh] sm:h-[50vh] md:h-[60vh] min-h-[200px] sm:min-h-[300px] pr-1 sm:pr-2",
                    },
                    (() => {
                      let filtered = allPlaces;
                      if (activeFilter) {
                        filtered = filtered.filter(
                          (p) => p.type === activeFilter,
                        );
                        if (
                          activeFilter === "ubytovanie" &&
                          selectedAccommodationTypeFilter
                        ) {
                          filtered = filtered.filter(
                            (p) =>
                              p.accommodationType ===
                              selectedAccommodationTypeFilter,
                          );
                        }
                      }
                      return filtered
                        .sort((a, b) => a.name.localeCompare(b.name))
                        .map((place) => {
                          const typeConfig = typeIcons[place.type] || {
                            icon: "fa-map-pin",
                            color: "#6b7280",
                          };
                          return React.createElement(
                            "div",
                            {
                              key: place.id,
                              "data-place-id": place.id,
                              className: `mb-1.5 sm:mb-3 rounded-lg border shadow-sm hover:shadow-md transition-all cursor-pointer overflow-hidden ${selectedPlace?.id === place.id ? "ring-2 ring-blue-400 border-blue-400" : "border-gray-200"}`,
                              onClick: () => handlePlaceClick(place),
                            },
                            React.createElement(
                              "div",
                              {
                                className: "p-2 sm:p-4",
                              },
                              React.createElement(
                                "div",
                                {
                                  className: "flex justify-between items-start",
                                },
                                React.createElement(
                                  "div",
                                  {
                                    className: "min-w-0 flex-1",
                                  },
                                  React.createElement(
                                    "div",
                                    {
                                      className:
                                        "flex items-center mb-1 sm:mb-2",
                                    },
                                    React.createElement(
                                      "div",
                                      {
                                        className:
                                          "w-6 h-6 sm:w-8 sm:h-8 rounded-full flex items-center justify-center mr-2 sm:mr-3 flex-shrink-0",
                                        style: {
                                          backgroundColor:
                                            (typeIcons[place.type]?.color ||
                                              "#6b7280") + "20",
                                          color:
                                            typeIcons[place.type]?.color ||
                                            "#6b7280",
                                          border: `2px solid ${typeIcons[place.type]?.color || "#6b7280"}`,
                                        },
                                      },
                                      React.createElement("i", {
                                        className: `fa-solid ${typeIcons[place.type]?.icon || "fa-map-pin"} text-[10px] sm:text-sm`,
                                      }),
                                    ),
                                    React.createElement(
                                      "div",
                                      {
                                        className: "min-w-0",
                                      },
                                      React.createElement(
                                        "h4",
                                        {
                                          className:
                                            "font-bold text-gray-800 text-xs sm:text-base truncate",
                                        },
                                        place.name,
                                      ),
                                      React.createElement(
                                        "span",
                                        {
                                          className:
                                            "text-[9px] sm:text-xs px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full font-medium inline-block",
                                          style: {
                                            backgroundColor:
                                              (typeIcons[place.type]?.color ||
                                                "#6b7280") + "20",
                                            color:
                                              typeIcons[place.type]?.color ||
                                              "#6b7280",
                                          },
                                        },
                                        place.type === "ubytovanie" &&
                                          place.accommodationType
                                          ? `${typeLabels[place.type]} (${place.accommodationType})`
                                          : typeLabels[place.type] ||
                                              place.type,
                                      ),
                                      renderStopTypeBadge(place, true),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            React.createElement(
                              "div",
                              {
                                className: "px-2 sm:px-4 pb-2 sm:pb-4",
                              },
                              React.createElement(
                                "div",
                                {
                                  className:
                                    "text-[10px] sm:text-sm text-gray-600 space-y-0.5 sm:space-y-1",
                                },
                                place.capacity &&
                                  (place.type === "ubytovanie" ||
                                    place.type === "stravovanie") &&
                                  React.createElement(
                                    "div",
                                    null,
                                    React.createElement(
                                      "span",
                                      {
                                        className: "font-medium",
                                      },
                                      place.type === "ubytovanie"
                                        ? "Lôžok: "
                                        : "Kapacita: ",
                                    ),
                                    place.capacity,
                                  ),
                                place.type === "ubytovanie" &&
                                  place.pricePerNight &&
                                  React.createElement(
                                    "div",
                                    null,
                                    React.createElement(
                                      "span",
                                      {
                                        className: "font-medium",
                                      },
                                      "Cena pre kluby: ",
                                    ),
                                    `${formatPrice(place.pricePerNight)} €/os/noc`,
                                  ),
                                place.type === "ubytovanie" &&
                                  place.costPerNight &&
                                  React.createElement(
                                    "div",
                                    null,
                                    React.createElement(
                                      "span",
                                      {
                                        className: "font-medium",
                                      },
                                      "Náklady: ",
                                    ),
                                    `${formatPrice(place.costPerNight)} €/os/noc`,
                                  ),
                                place.type === "stravovanie" &&
                                  React.createElement(
                                    "div",
                                    null,
                                    React.createElement(
                                      "span",
                                      {
                                        className: "font-medium",
                                      },
                                      "Ceny: ",
                                    ),
                                    place.breakfastPrice ||
                                      place.lunchPrice ||
                                      place.dinnerPrice
                                      ? React.createElement(
                                          "span",
                                          null,
                                          place.breakfastPrice
                                            ? `Raňajky: ${formatPrice(place.breakfastPrice)}€ `
                                            : "",
                                          place.lunchPrice
                                            ? `Obed: ${formatPrice(place.lunchPrice)}€ `
                                            : "",
                                          place.dinnerPrice
                                            ? `Večera: ${formatPrice(place.dinnerPrice)}€`
                                            : "",
                                        )
                                      : React.createElement(
                                          "span",
                                          {
                                            className: "text-gray-400",
                                          },
                                          "–",
                                        ),
                                  ),
                              ),
                            ),
                          );
                        });
                    })(),
                  ),
            ),
          ),
        ),
      ),
      isEditingNameAndType &&
        React.createElement(
          "div",
          {
            className:
              "fixed inset-0 z-[2100] flex items-start sm:items-center justify-center bg-black/60 backdrop-blur-sm overflow-y-auto py-2 sm:py-0",
          },
          React.createElement(
            "div",
            {
              className:
                "bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-md mx-2 sm:mx-4 p-3 sm:p-6 transform transition-all duration-300 scale-100 relative my-auto",
            },
            React.createElement(
              "h3",
              {
                className:
                  "text-base sm:text-xl font-bold mb-3 sm:mb-5 text-gray-800",
              },
              "Upraviť údaje miesta",
            ),
            React.createElement(
              "div",
              {
                className: "mb-3 sm:mb-5",
              },
              React.createElement(
                "label",
                {
                  className:
                    "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                },
                "Názov miesta",
              ),
              React.createElement("input", {
                type: "text",
                value: editName,
                onChange: (e) => setEditName(e.target.value),
                disabled: isNameAndTypeLocked,
                className: `w-full px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition text-sm sm:text-base ${isNameAndTypeLocked ? "bg-gray-100 opacity-70 cursor-not-allowed" : ""}`,
              }),
            ),
            React.createElement(
              "div",
              {
                className: "mb-3 sm:mb-5",
              },
              React.createElement(
                "label",
                {
                  className:
                    "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                },
                "Typ miesta",
              ),
              isNameAndTypeLocked &&
                React.createElement("input", {
                  type: "text",
                  value: typeLabels[editType] || editType || "",
                  disabled: true,
                  className:
                    "w-full px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 bg-gray-100 opacity-70 cursor-not-allowed outline-none text-sm sm:text-base",
                }),
              !isNameAndTypeLocked &&
                React.createElement(
                "select",
                {
                  value: editType,
                  onChange: (e) => setEditType(e.target.value),
                  className:
                    "w-full px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition bg-white text-sm sm:text-base",
                },
                React.createElement(
                  "option",
                  {
                    value: "",
                  },
                  "Vyberte typ",
                ),
                React.createElement(
                  "option",
                  {
                    value: "sportova_hala",
                  },
                  "Športová hala",
                ),
                React.createElement(
                  "option",
                  {
                    value: "ubytovanie",
                  },
                  "Ubytovanie",
                ),
                React.createElement(
                  "option",
                  {
                    value: "stravovanie",
                  },
                  "Stravovanie",
                ),
                React.createElement(
                  "option",
                  {
                    value: "zastavka",
                  },
                  "Zastávka",
                ),
              ),
            ),
            editType === "zastavka" &&
              renderSpecialStopSelect({
                value: editStopType,
                onChange: setEditStopType,
                currentPlaceId: selectedPlace?.id,
              }),
            editType === "ubytovanie" &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  "Typ ubytovania",
                ),
                React.createElement(
                  "select",
                  {
                    value: editAccommodationType,
                    onChange: (e) => setEditAccommodationType(e.target.value),
                    disabled: isPlaceAssigned,
                    className: `w-full px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition bg-white text-sm sm:text-base ${isPlaceAssigned ? "cursor-not-allowed bg-gray-100 opacity-70" : ""}`,
                  },
                  React.createElement(
                    "option",
                    {
                      value: "",
                    },
                    "Vyberte typ ubytovania",
                  ),
                  accommodationTypes.map((item, i) => {
                    const avail = accommodationAvailabilityEdit[item.type] || {
                      isFull: false,
                      free: 0,
                    };
                    const isDisabled =
                      avail.isFull &&
                      item.type !== selectedPlace?.accommodationType;
                    return React.createElement(
                      "option",
                      {
                        key: i,
                        value: item.type,
                        disabled: isDisabled,
                        className: isDisabled
                          ? "text-gray-400 cursor-not-allowed"
                          : "",
                      },
                      `${item.type} (${item.capacity} lôžok celkom)${isDisabled ? " (naplnená kapacita)" : ""}`,
                    );
                  }),
                ),
                editAccommodationType &&
                  accommodationAvailabilityEdit[editAccommodationType] &&
                  (() => {
                    const avail =
                      accommodationAvailabilityEdit[editAccommodationType];
                    const capNum = parseInt(editCapacity, 10) || 0;
                    const occupiedWithoutThis = avail.total - avail.free;
                    const predictedOccupied = occupiedWithoutThis + capNum;
                    const predictedFree = avail.total - predictedOccupied;
                    const isFull = predictedFree <= 0;
                    return React.createElement(
                      "div",
                      {
                        className:
                          "mt-2 sm:mt-3 text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 flex-wrap",
                      },
                      React.createElement(
                        "span",
                        {
                          className: "font-medium text-gray-700",
                        },
                        "Obsadenosť:",
                      ),
                      React.createElement(
                        "span",
                        {
                          className: isFull
                            ? "text-red-600 font-semibold"
                            : "text-gray-700",
                        },
                        `${predictedOccupied} / ${avail.total} lôžok`,
                      ),
                      React.createElement(
                        "span",
                        {
                          className: "text-gray-500",
                        },
                        `(voľných: ${predictedFree})`,
                      ),
                    );
                  })(),
              ),
            (editType === "ubytovanie" || editType === "stravovanie") &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  editType === "ubytovanie"
                    ? "Počet lôžok"
                    : "Kapacita (miesta / porcie)",
                ),
                React.createElement("input", {
                  type: "number",
                  min: "1",
                  value: editCapacity,
                  onChange: (e) => setEditCapacity(e.target.value),
                  placeholder:
                    editType === "ubytovanie" ? "napr. 48" : "napr. 120",
                  className:
                    "w-full px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition text-sm sm:text-base",
                }),
                capacityError &&
                  React.createElement(
                    "p",
                    {
                      className:
                        "mt-1.5 sm:mt-2 text-xs sm:text-sm text-red-600",
                    },
                    capacityError,
                  ),
              ),
            editType === "ubytovanie" &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  "Cena pre kluby os/noc (€)",
                ),
                React.createElement(
                  "div",
                  {
                    className: "relative",
                  },
                  React.createElement("input", {
                    type: "number",
                    step: "0.01",
                    min: "0.01",
                    value: editPricePerNight,
                    onChange: (e) => setEditPricePerNight(e.target.value),
                    placeholder: "napr. 25.50",
                    className:
                      "w-full px-3 sm:px-4 py-2 sm:py-3 pl-8 sm:pl-10 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition text-sm sm:text-base",
                  }),
                  React.createElement(
                    "span",
                    {
                      className:
                        "absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-gray-500 font-medium text-sm sm:text-base",
                    },
                    "€",
                  ),
                ),
                priceError &&
                  React.createElement(
                    "p",
                    {
                      className:
                        "mt-1.5 sm:mt-2 text-xs sm:text-sm text-red-600",
                    },
                    priceError,
                  ),
              ),
            (editType === "ubytovanie" || editType === "stravovanie") &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  "Farba pozadia štítku",
                ),
                React.createElement(
                  "div",
                  {
                    className: "flex gap-2 sm:gap-3 items-center",
                  },
                  React.createElement("input", {
                    type: "color",
                    value: editHeaderColor,
                    onChange: (e) => setEditHeaderColor(e.target.value),
                    className:
                      "w-12 h-8 sm:w-16 sm:h-10 rounded border border-gray-300 cursor-pointer flex-shrink-0",
                  }),
                  React.createElement("input", {
                    type: "text",
                    value: editHeaderColor,
                    onChange: (e) => setEditHeaderColor(e.target.value),
                    placeholder: "#1e40af",
                    className:
                      "flex-1 px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition font-mono text-xs sm:text-sm",
                  }),
                ),
              ),
            (editType === "ubytovanie" || editType === "stravovanie") &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  "Farba textu štítku",
                ),
                React.createElement(
                  "div",
                  {
                    className: "flex gap-2 sm:gap-3 items-center",
                  },
                  React.createElement("input", {
                    type: "color",
                    value: editHeaderTextColor,
                    onChange: (e) => setEditHeaderTextColor(e.target.value),
                    className:
                      "w-12 h-8 sm:w-16 sm:h-10 rounded border border-gray-300 cursor-pointer flex-shrink-0",
                  }),
                  React.createElement("input", {
                    type: "text",
                    value: editHeaderTextColor,
                    onChange: (e) => setEditHeaderTextColor(e.target.value),
                    placeholder: "#000000",
                    className:
                      "flex-1 px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition font-mono text-xs sm:text-sm",
                  }),
                ),
                React.createElement(
                  "div",
                  {
                    className: "mt-2 sm:mt-3 p-2 sm:p-3 rounded-lg",
                    style: {
                      backgroundColor: editHeaderColor,
                      color: editHeaderTextColor,
                    },
                  },
                  React.createElement(
                    "span",
                    {
                      className: "text-xs sm:text-sm font-medium",
                    },
                    "Ukážka: ",
                    editName || "(názov miesta)",
                  ),
                ),
              ),
            editType === "ubytovanie" &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  "Cena nákladov os/noc (€)",
                ),
                React.createElement(
                  "div",
                  {
                    className: "relative",
                  },
                  React.createElement("input", {
                    type: "number",
                    step: "0.01",
                    min: "0.01",
                    value: editCostPerNight,
                    onChange: (e) => setEditCostPerNight(e.target.value),
                    placeholder: "napr. 20.00",
                    className:
                      "w-full px-3 sm:px-4 py-2 sm:py-3 pl-8 sm:pl-10 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition text-sm sm:text-base",
                  }),
                  React.createElement(
                    "span",
                    {
                      className:
                        "absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-gray-500 font-medium text-sm sm:text-base",
                    },
                    "€",
                  ),
                ),
              ),
            editType === "stravovanie" &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  "Ceny za jedlá (€)",
                ),
                React.createElement(
                  "div",
                  {
                    className: "space-y-2 sm:space-y-3",
                  },
                  React.createElement(
                    "div",
                    {
                      className: "flex items-center gap-1.5 sm:gap-2",
                    },
                    React.createElement(
                      "span",
                      {
                        className:
                          "w-16 sm:w-20 text-xs sm:text-sm text-gray-600",
                      },
                      "Raňajky:",
                    ),
                    React.createElement(
                      "div",
                      {
                        className: "flex-1 relative",
                      },
                      React.createElement("input", {
                        type: "number",
                        step: "0.01",
                        min: "0",
                        value: editBreakfastPrice,
                        onChange: (e) => setEditBreakfastPrice(e.target.value),
                        placeholder: "napr. 5.50",
                        className:
                          "w-full px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition pl-7 sm:pl-8 text-sm",
                      }),
                      React.createElement(
                        "span",
                        {
                          className:
                            "absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs sm:text-sm",
                        },
                        "€",
                      ),
                    ),
                  ),
                  React.createElement(
                    "div",
                    {
                      className: "flex items-center gap-1.5 sm:gap-2",
                    },
                    React.createElement(
                      "span",
                      {
                        className:
                          "w-16 sm:w-20 text-xs sm:text-sm text-gray-600",
                      },
                      "Obed:",
                    ),
                    React.createElement(
                      "div",
                      {
                        className: "flex-1 relative",
                      },
                      React.createElement("input", {
                        type: "number",
                        step: "0.01",
                        min: "0",
                        value: editLunchPrice,
                        onChange: (e) => setEditLunchPrice(e.target.value),
                        placeholder: "napr. 8.90",
                        className:
                          "w-full px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition pl-7 sm:pl-8 text-sm",
                      }),
                      React.createElement(
                        "span",
                        {
                          className:
                            "absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs sm:text-sm",
                        },
                        "€",
                      ),
                    ),
                  ),
                  React.createElement(
                    "div",
                    {
                      className: "flex items-center gap-1.5 sm:gap-2",
                    },
                    React.createElement(
                      "span",
                      {
                        className:
                          "w-16 sm:w-20 text-xs sm:text-sm text-gray-600",
                      },
                      "Večera:",
                    ),
                    React.createElement(
                      "div",
                      {
                        className: "flex-1 relative",
                      },
                      React.createElement("input", {
                        type: "number",
                        step: "0.01",
                        min: "0",
                        value: editDinnerPrice,
                        onChange: (e) => setEditDinnerPrice(e.target.value),
                        placeholder: "napr. 7.50",
                        className:
                          "w-full px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition pl-7 sm:pl-8 text-sm",
                      }),
                      React.createElement(
                        "span",
                        {
                          className:
                            "absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs sm:text-sm",
                        },
                        "€",
                      ),
                    ),
                  ),
                ),
                mealPriceError &&
                  React.createElement(
                    "p",
                    {
                      className:
                        "mt-1.5 sm:mt-2 text-xs sm:text-sm text-red-600",
                    },
                    mealPriceError,
                  ),
              ),
            editType === "sportova_hala" &&
              tournamentDates.days.length > 0 &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1.5 sm:mb-2",
                  },
                  "Ceny prenájmu haly (€/hodinu) podľa dní",
                ),
                React.createElement(
                  "div",
                  {
                    className:
                      "space-y-1.5 sm:space-y-2 max-h-40 sm:max-h-60 overflow-y-auto border border-gray-200 rounded-lg p-2 sm:p-3 bg-gray-50",
                  },
                  tournamentDates.days.map((date) =>
                    React.createElement(
                      "div",
                      {
                        key: date,
                        className: "flex items-center gap-2 sm:gap-3",
                      },
                      React.createElement(
                        "span",
                        {
                          className:
                            "w-24 sm:w-32 text-xs sm:text-sm text-gray-600 font-medium",
                        },
                        formatDateForDisplay(date),
                      ),
                      React.createElement(
                        "div",
                        {
                          className: "flex-1 relative",
                        },
                        React.createElement("input", {
                          type: "number",
                          step: "1",
                          min: "0",
                          value: editHallRentalPrices[date] || "",
                          onChange: (e) =>
                            setEditHallRentalPrices((prev) => ({
                              ...prev,
                              [date]: e.target.value,
                            })),
                          placeholder: "cena v €/hod",
                          className:
                            "w-full px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition pl-7 sm:pl-8 text-sm",
                        }),
                        React.createElement(
                          "span",
                          {
                            className:
                              "absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs sm:text-sm",
                          },
                          "€",
                        ),
                      ),
                    ),
                  ),
                ),
                React.createElement(
                  "p",
                  {
                    className:
                      "text-[10px] sm:text-xs text-gray-500 mt-1.5 sm:mt-2",
                  },
                  "Nastavte cenu prenájmu haly za hodinu pre každý deň turnaja.",
                ),
              ),
            React.createElement(
              "div",
              {
                className: "mb-4 sm:mb-6",
              },
              React.createElement(
                "label",
                {
                  className:
                    "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                },
                "Poznámka",
              ),
              React.createElement("textarea", {
                value: editNote,
                onChange: (e) => setEditNote(e.target.value),
                placeholder: "text poznámky, informácia...",
                rows: 6,
                className:
                  "w-full px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition resize-none text-sm sm:text-base",
              }),
            ),
            React.createElement(
              "div",
              {
                className: "flex justify-end gap-2 sm:gap-3 mt-4 sm:mt-6",
              },
              React.createElement(
                "button",
                {
                  onClick: () => setIsEditingNameAndType(false),
                  className:
                    "px-3 sm:px-5 py-2 sm:py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 transition text-sm sm:text-base",
                },
                "Zrušiť",
              ),
              React.createElement(
                "button",
                {
                  onClick: handleSaveNameAndType,
                  disabled:
                    !editName.trim() ||
                    !editType ||
                    !!capacityError ||
                    !!priceError ||
                    !!mealPriceError ||
                    (editType === "ubytovanie" && !editAccommodationType),
                  className:
                    "px-4 sm:px-6 py-2 sm:py-2.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:bg-white disabled:text-blue-600 disabled:border-2 disabled:border-blue-600 disabled:hover:bg-white disabled:cursor-not-allowed transition font-medium text-sm sm:text-base",
                },
                "Uložiť zmeny",
              ),
            ),
          ),
        ),
      showModal &&
        !isModalOpening &&
        React.createElement(
          "div",
          {
            className:
              "fixed inset-0 z-[2000] flex items-start sm:items-center justify-center bg-black/60 backdrop-blur-sm overflow-y-auto py-2 sm:py-0",
          },
          React.createElement(
            "div",
            {
              className:
                "bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-md mx-2 sm:mx-4 p-3 sm:p-6 transform transition-all duration-300 scale-100 relative my-auto",
            },
            React.createElement(
              "h3",
              {
                className:
                  "text-base sm:text-xl font-bold mb-3 sm:mb-5 text-gray-800",
              },
              "Pridať nové miesto",
            ),
            tempAddPosition &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5 text-xs sm:text-sm text-gray-600",
                },
                React.createElement("strong", null, "Vybraná poloha: "),
                `${tempAddPosition.lat.toFixed(6)}, ${tempAddPosition.lng.toFixed(6)}`,
              ),
            React.createElement(
              "div",
              {
                className: "mb-3 sm:mb-5",
              },
              React.createElement(
                "label",
                {
                  className:
                    "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                },
                "Názov miesta",
              ),
              React.createElement("input", {
                type: "text",
                value: newPlaceName,
                onChange: (e) => setNewPlaceName(e.target.value),
                placeholder: "napr. Rosinská",
                className:
                  "w-full px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition text-sm sm:text-base",
              }),
            ),
            React.createElement(
              "div",
              {
                className: "mb-3 sm:mb-5",
              },
              React.createElement(
                "label",
                {
                  className:
                    "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                },
                "Typ miesta",
              ),
              React.createElement(
                "select",
                {
                  value: newPlaceType,
                  onChange: (e) => setNewPlaceType(e.target.value),
                  className:
                    "w-full px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition bg-white text-sm sm:text-base",
                },
                React.createElement(
                  "option",
                  {
                    value: "",
                  },
                  "Vyberte typ",
                ),
                React.createElement(
                  "option",
                  {
                    value: "sportova_hala",
                  },
                  "Športová hala",
                ),
                React.createElement(
                  "option",
                  {
                    value: "ubytovanie",
                  },
                  "Ubytovanie",
                ),
                React.createElement(
                  "option",
                  {
                    value: "stravovanie",
                  },
                  "Stravovanie",
                ),
                React.createElement(
                  "option",
                  {
                    value: "zastavka",
                  },
                  "Zastávka",
                ),
              ),
            ),
            newPlaceType === "zastavka" &&
              renderSpecialStopSelect({
                value: newStopType,
                onChange: setNewStopType,
                currentPlaceId: null,
              }),
            newPlaceType === "ubytovanie" &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  "Typ ubytovania",
                ),
                React.createElement(
                  "select",
                  {
                    value: selectedAccommodationType,
                    onChange: (e) =>
                      setSelectedAccommodationType(e.target.value),
                    className:
                      "w-full px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition bg-white text-sm sm:text-base",
                  },
                  React.createElement(
                    "option",
                    {
                      value: "",
                    },
                    "Vyberte typ ubytovania",
                  ),
                  accommodationTypes.map((item) => {
                    const avail = accommodationAvailabilityAdd[item.type] || {
                      isFull: false,
                      free: 0,
                      total: 0,
                    };
                    const isDisabled = avail.isFull;
                    const label = `${item.type} (${item.capacity} lôžok celkom)${isDisabled ? " (naplnená kapacita)" : ""}`;
                    return React.createElement(
                      "option",
                      {
                        key: item.type,
                        value: item.type,
                        disabled: isDisabled,
                        className: isDisabled
                          ? "text-gray-400 cursor-not-allowed"
                          : "",
                      },
                      label,
                    );
                  }),
                ),
                selectedAccommodationType &&
                  accommodationAvailabilityAdd[selectedAccommodationType] &&
                  React.createElement(
                    "div",
                    {
                      className:
                        "mt-2 sm:mt-3 text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 flex-wrap",
                    },
                    React.createElement(
                      "span",
                      {
                        className: "font-medium text-gray-700",
                      },
                      "Obsadenosť:",
                    ),
                    React.createElement(
                      "span",
                      {
                        className: accommodationAvailabilityAdd[
                          selectedAccommodationType
                        ].isFull
                          ? "text-red-600 font-semibold"
                          : "text-gray-700",
                      },
                      `${accommodationAvailabilityAdd[selectedAccommodationType].total - accommodationAvailabilityAdd[selectedAccommodationType].free} / ${accommodationAvailabilityAdd[selectedAccommodationType].total} lôžok`,
                    ),
                    React.createElement(
                      "span",
                      {
                        className: "text-gray-500",
                      },
                      `(voľných: ${accommodationAvailabilityAdd[selectedAccommodationType].free})`,
                    ),
                  ),
              ),
            nameTypeError &&
              React.createElement(
                "div",
                {
                  className:
                    "mt-2 sm:mt-3 p-2 sm:p-3 bg-red-50 border border-red-300 text-red-700 rounded-lg text-xs sm:text-sm",
                },
                nameTypeError,
              ),
            (newPlaceType === "ubytovanie" || newPlaceType === "stravovanie") &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  newPlaceType === "ubytovanie" ? "Počet lôžok" : "Kapacita",
                ),
                React.createElement("input", {
                  type: "number",
                  min: "1",
                  value: newCapacity,
                  onChange: (e) => setNewCapacity(e.target.value),
                  placeholder:
                    newPlaceType === "ubytovanie" ? "napr. 48" : "napr. 120",
                  className:
                    "w-full px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition text-sm sm:text-base",
                }),
                capacityError &&
                  React.createElement(
                    "p",
                    {
                      className:
                        "mt-1.5 sm:mt-2 text-xs sm:text-sm text-red-600",
                    },
                    capacityError,
                  ),
              ),
            newPlaceType === "ubytovanie" &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  "Cena pre kluby os/noc (€)",
                ),
                React.createElement(
                  "div",
                  {
                    className: "relative",
                  },
                  React.createElement("input", {
                    type: "number",
                    step: "0.01",
                    min: "0.01",
                    value: newPricePerNight,
                    onChange: (e) => setNewPricePerNight(e.target.value),
                    placeholder: "napr. 25.50",
                    className:
                      "w-full px-3 sm:px-4 py-2 sm:py-3 pl-8 sm:pl-10 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition text-sm sm:text-base",
                  }),
                  React.createElement(
                    "span",
                    {
                      className:
                        "absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-gray-500 font-medium text-sm sm:text-base",
                    },
                    "€",
                  ),
                ),
                priceError &&
                  React.createElement(
                    "p",
                    {
                      className:
                        "mt-1.5 sm:mt-2 text-xs sm:text-sm text-red-600",
                    },
                    priceError,
                  ),
              ),
            newPlaceType === "ubytovanie" &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  "Cena nákladov os/noc (€)",
                ),
                React.createElement(
                  "div",
                  {
                    className: "relative",
                  },
                  React.createElement("input", {
                    type: "number",
                    step: "0.01",
                    min: "0.01",
                    value: newCostPerNight,
                    onChange: (e) => setNewCostPerNight(e.target.value),
                    placeholder: "napr. 20.00",
                    className:
                      "w-full px-3 sm:px-4 py-2 sm:py-3 pl-8 sm:pl-10 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition text-sm sm:text-base",
                  }),
                  React.createElement(
                    "span",
                    {
                      className:
                        "absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-gray-500 font-medium text-sm sm:text-base",
                    },
                    "€",
                  ),
                ),
              ),
            (newPlaceType === "ubytovanie" || newPlaceType === "stravovanie") &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  "Farba pozadia štítku",
                ),
                React.createElement(
                  "div",
                  {
                    className: "flex gap-2 sm:gap-3 items-center",
                  },
                  React.createElement("input", {
                    type: "color",
                    value: newHeaderColor,
                    onChange: (e) => setNewHeaderColor(e.target.value),
                    className:
                      "w-12 h-8 sm:w-16 sm:h-10 rounded border border-gray-300 cursor-pointer flex-shrink-0",
                  }),
                  React.createElement("input", {
                    type: "text",
                    value: newHeaderColor,
                    onChange: (e) => setNewHeaderColor(e.target.value),
                    placeholder: "#1e40af",
                    className:
                      "flex-1 px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition font-mono text-xs sm:text-sm",
                  }),
                ),
              ),
            (newPlaceType === "ubytovanie" || newPlaceType === "stravovanie") &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  "Farba textu štítku",
                ),
                React.createElement(
                  "div",
                  {
                    className: "flex gap-2 sm:gap-3 items-center",
                  },
                  React.createElement("input", {
                    type: "color",
                    value: newHeaderTextColor,
                    onChange: (e) => setNewHeaderTextColor(e.target.value),
                    className:
                      "w-12 h-8 sm:w-16 sm:h-10 rounded border border-gray-300 cursor-pointer flex-shrink-0",
                  }),
                  React.createElement("input", {
                    type: "text",
                    value: newHeaderTextColor,
                    onChange: (e) => setNewHeaderTextColor(e.target.value),
                    placeholder: "#000000",
                    className:
                      "flex-1 px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition font-mono text-xs sm:text-sm",
                  }),
                ),
                React.createElement(
                  "div",
                  {
                    className: "mt-2 sm:mt-3 p-2 sm:p-3 rounded-lg",
                    style: {
                      backgroundColor: newHeaderColor,
                      color: newHeaderTextColor,
                    },
                  },
                  React.createElement(
                    "span",
                    {
                      className: "text-xs sm:text-sm font-medium",
                    },
                    "Ukážka: ",
                    newPlaceName || "(názov miesta)",
                  ),
                ),
              ),
            newPlaceType === "stravovanie" &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                  },
                  "Ceny za jedlá (€) - voliteľné",
                ),
                React.createElement(
                  "div",
                  {
                    className: "space-y-2 sm:space-y-3",
                  },
                  React.createElement(
                    "div",
                    {
                      className: "flex items-center gap-1.5 sm:gap-2",
                    },
                    React.createElement(
                      "span",
                      {
                        className:
                          "w-16 sm:w-20 text-xs sm:text-sm text-gray-600",
                      },
                      "Raňajky:",
                    ),
                    React.createElement(
                      "div",
                      {
                        className: "flex-1 relative",
                      },
                      React.createElement("input", {
                        type: "number",
                        step: "0.01",
                        min: "0",
                        value: newBreakfastPrice,
                        onChange: (e) => setNewBreakfastPrice(e.target.value),
                        placeholder: "napr. 5.50",
                        className:
                          "w-full px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition pl-7 sm:pl-8 text-sm",
                      }),
                      React.createElement(
                        "span",
                        {
                          className:
                            "absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs sm:text-sm",
                        },
                        "€",
                      ),
                    ),
                  ),
                  React.createElement(
                    "div",
                    {
                      className: "flex items-center gap-1.5 sm:gap-2",
                    },
                    React.createElement(
                      "span",
                      {
                        className:
                          "w-16 sm:w-20 text-xs sm:text-sm text-gray-600",
                      },
                      "Obed:",
                    ),
                    React.createElement(
                      "div",
                      {
                        className: "flex-1 relative",
                      },
                      React.createElement("input", {
                        type: "number",
                        step: "0.01",
                        min: "0",
                        value: newLunchPrice,
                        onChange: (e) => setNewLunchPrice(e.target.value),
                        placeholder: "napr. 8.90",
                        className:
                          "w-full px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition pl-7 sm:pl-8 text-sm",
                      }),
                      React.createElement(
                        "span",
                        {
                          className:
                            "absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs sm:text-sm",
                        },
                        "€",
                      ),
                    ),
                  ),
                  React.createElement(
                    "div",
                    {
                      className: "flex items-center gap-1.5 sm:gap-2",
                    },
                    React.createElement(
                      "span",
                      {
                        className:
                          "w-16 sm:w-20 text-xs sm:text-sm text-gray-600",
                      },
                      "Večera:",
                    ),
                    React.createElement(
                      "div",
                      {
                        className: "flex-1 relative",
                      },
                      React.createElement("input", {
                        type: "number",
                        step: "0.01",
                        min: "0",
                        value: newDinnerPrice,
                        onChange: (e) => setNewDinnerPrice(e.target.value),
                        placeholder: "napr. 7.50",
                        className:
                          "w-full px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition pl-7 sm:pl-8 text-sm",
                      }),
                      React.createElement(
                        "span",
                        {
                          className:
                            "absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs sm:text-sm",
                        },
                        "€",
                      ),
                    ),
                  ),
                ),
                mealPriceError &&
                  React.createElement(
                    "p",
                    {
                      className:
                        "mt-1.5 sm:mt-2 text-xs sm:text-sm text-red-600",
                    },
                    mealPriceError,
                  ),
              ),
            newPlaceType === "sportova_hala" &&
              tournamentDates.days.length > 0 &&
              React.createElement(
                "div",
                {
                  className: "mb-3 sm:mb-5",
                },
                React.createElement(
                  "label",
                  {
                    className:
                      "block text-xs sm:text-sm font-medium text-gray-700 mb-1.5 sm:mb-2",
                  },
                  "Ceny prenájmu haly (€/hodinu) podľa dní",
                ),
                React.createElement(
                  "div",
                  {
                    className:
                      "space-y-1.5 sm:space-y-2 max-h-40 sm:max-h-60 overflow-y-auto border border-gray-200 rounded-lg p-2 sm:p-3 bg-gray-50",
                  },
                  tournamentDates.days.map((date) =>
                    React.createElement(
                      "div",
                      {
                        key: date,
                        className: "flex items-center gap-2 sm:gap-3",
                      },
                      React.createElement(
                        "span",
                        {
                          className:
                            "w-24 sm:w-32 text-xs sm:text-sm text-gray-600 font-medium",
                        },
                        formatDateForDisplay(date),
                      ),
                      React.createElement(
                        "div",
                        {
                          className: "flex-1 relative",
                        },
                        React.createElement("input", {
                          type: "number",
                          step: "1",
                          min: "0",
                          value: hallRentalPrices[date] || "",
                          onChange: (e) =>
                            setHallRentalPrices((prev) => ({
                              ...prev,
                              [date]: e.target.value,
                            })),
                          placeholder: "cena v €/hod",
                          className:
                            "w-full px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition pl-7 sm:pl-8 text-sm",
                        }),
                        React.createElement(
                          "span",
                          {
                            className:
                              "absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs sm:text-sm",
                          },
                          "€",
                        ),
                      ),
                    ),
                  ),
                ),
                React.createElement(
                  "p",
                  {
                    className:
                      "text-[10px] sm:text-xs text-gray-500 mt-1.5 sm:mt-2",
                  },
                  "Nastavte cenu prenájmu haly za hodinu pre každý deň turnaja.",
                ),
              ),
            React.createElement(
              "div",
              {
                className: "mb-4 sm:mb-6",
              },
              React.createElement(
                "label",
                {
                  className:
                    "block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5",
                },
                "Poznámka",
              ),
              React.createElement("textarea", {
                value: newPlaceNote,
                onChange: (e) => setNewPlaceNote(e.target.value),
                placeholder: "text poznámky, informácia...",
                rows: 3,
                className:
                  "w-full px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition resize-none text-sm sm:text-base",
              }),
            ),
            React.createElement(
              "div",
              {
                className: "flex justify-end gap-2 sm:gap-3 mt-4 sm:mt-6",
              },
              React.createElement(
                "button",
                {
                  onClick: () => {
                    cancelAddingPlace();
                  },
                  className:
                    "px-3 sm:px-5 py-2 sm:py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 transition text-sm sm:text-base",
                },
                "Zrušiť",
              ),
              React.createElement(
                "button",
                {
                  onClick: handleAddPlace,
                  disabled:
                    !newPlaceName.trim() ||
                    !newPlaceType ||
                    !!nameTypeError ||
                    !!capacityError ||
                    !!priceError ||
                    !!mealPriceError ||
                    (newPlaceType === "ubytovanie" &&
                      (!selectedAccommodationType ||
                        !newPricePerNight ||
                        !newCostPerNight)) ||
                    ((newPlaceType === "ubytovanie" ||
                      newPlaceType === "stravovanie") &&
                      !newCapacity),
                  className:
                    "px-4 sm:px-6 py-2 sm:py-2.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:bg-white disabled:text-blue-600 disabled:border-2 disabled:border-blue-600 disabled:hover:bg-white disabled:cursor-not-allowed transition font-medium text-sm sm:text-base",
                },
                "Pridať miesto",
              ),
            ),
          ),
        ),
      showDeleteConfirm &&
        React.createElement(
          "div",
          {
            className:
              "fixed inset-0 z-[3000] flex items-center justify-center bg-black/60 backdrop-blur-sm px-2",
          },
          React.createElement(
            "div",
            {
              className:
                "bg-white rounded-xl sm:rounded-2xl shadow-2xl w-full max-w-sm mx-2 sm:mx-4 p-4 sm:p-6",
            },
            React.createElement(
              "h3",
              {
                className:
                  "text-base sm:text-xl font-bold mb-2 sm:mb-4 text-gray-800",
              },
              "Potvrdenie odstránenia",
            ),
            React.createElement(
              "p",
              {
                className: "text-sm sm:text-base text-gray-600 mb-4 sm:mb-6",
              },
              "Naozaj chcete odstrániť miesto ",
              React.createElement("strong", null, placeToDelete?.name || ""),
              "?",
            ),
            React.createElement(
              "div",
              {
                className: "flex justify-end gap-2 sm:gap-3",
              },
              React.createElement(
                "button",
                {
                  onClick: () => {
                    setShowDeleteConfirm(false);
                    setPlaceToDelete(null);
                  },
                  className:
                    "px-3 sm:px-5 py-2 sm:py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 transition text-sm sm:text-base",
                },
                "Zrušiť",
              ),
              React.createElement(
                "button",
                {
                  onClick: confirmDeletePlace,
                  className:
                    "px-4 sm:px-6 py-2 sm:py-2.5 rounded-lg bg-red-600 text-white hover:bg-red-700 transition font-medium text-sm sm:text-base",
                },
                "Odstrániť",
              ),
            ),
          ),
        ),
      React.createElement(
        "button",
        {
          onClick: isAddingPlace ? cancelAddingPlace : startAddingPlace,
          className: `fixed bottom-8 right-8 z-[1500] w-16 h-16 rounded-full shadow-2xl flex items-center justify-center text-white text-4xl font-bold transition-all duration-200 focus:outline-none focus:ring-4 ${isAddingPlace ? "bg-red-600 hover:bg-red-700 focus:ring-red-300" : "bg-green-600 hover:bg-green-700 focus:ring-green-300"}`,
          title: isAddingPlace ? "Zrušiť pridávanie" : "Pridať nové miesto",
        },
        React.createElement("i", {
          className: `fa-solid ${isAddingPlace ? "fa-times" : "fa-plus"}`,
        }),
      ),
    ),
  );
};
const createPlaceChangeNotification = async (
  actionType,
  changesArray,
  placeData,
) => {
  if (!window.db || !changesArray?.length) return;
  let currentUserEmail = null;
  const placeType = placeData?.type
    ? typeLabels[placeData.type] || placeData.type
    : "neznámy typ";
  try {
    const auth = window.auth;
    const currentUser = auth?.currentUser;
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
      relatedPlaceId: placeData.id || null,
      relatedPlaceName: placeData.name || null,
      relatedPlaceType: placeData.type || null,
    });
  } catch (err) {}
};
const handleDataUpdateAndRender = (event) => {
  const userProfileData = event.detail;
  const root = document.getElementById("root");
  if (!root || typeof ReactDOM === "undefined" || typeof React === "undefined")
    return;
  if (userProfileData) {
    ReactDOM.createRoot(root).render(
      React.createElement(MapApp, {
        userProfileData,
      }),
    );
  } else {
    ReactDOM.createRoot(root).render(
      React.createElement(
        "div",
        {
          className: "flex justify-center items-center h-full pt-16",
        },
        React.createElement("div", {
          className:
            "animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500",
        }),
      ),
    );
  }
};
window.addEventListener("globalDataUpdated", handleDataUpdateAndRender);
if (window.globalUserProfileData) {
  handleDataUpdateAndRender({
    detail: window.globalUserProfileData,
  });
} else if (document.getElementById("root")) {
  ReactDOM.createRoot(document.getElementById("root")).render(
    React.createElement(
      "div",
      {
        className: "flex justify-center items-center h-full pt-16",
      },
      React.createElement("div", {
        className:
          "animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500",
      }),
    ),
  );
}
