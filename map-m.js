import {
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  collection,
  Timestamp,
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
  const [places, setPlaces] = useState([]);
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [defaultCenter, setDefaultCenter] = useState(DEFAULT_CENTER);
  const [defaultZoom, setDefaultZoom] = useState(DEFAULT_ZOOM);
  const [activeFilter, setActiveFilter] = useState(null);
  const globalViewRef = doc(window.db, "settings", "mapDefaultView");
  const [hashProcessed, setHashProcessed] = useState(false);
  const markersRef = useRef({});
  const [accommodationTypes, setAccommodationTypes] = useState([]);
  const [allPlaces, setAllPlaces] = useState([]);
  const [tournamentDates, setTournamentDates] = useState({
    start: null,
    end: null,
    days: [],
  });
  const [showAccommodationTypesDropdown, setShowAccommodationTypesDropdown] =
    useState(false);
  const [selectedAccommodationTypeFilter, setSelectedAccommodationTypeFilter] =
    useState(null);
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
              days,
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
              days,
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
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowAccommodationTypesDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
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
  const setPlaceHash = (placeId) => {
    if (placeId) {
      window.history.replaceState(null, "", `#place-${placeId}`);
    } else {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };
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
      () => setAccommodationTypes([]),
    );
    return () => unsubscribe();
  }, []);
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
    setActiveFilter(null);
    setSelectedAccommodationTypeFilter(null);
    setShowAccommodationTypesDropdown(false);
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
    if (type === selectedAccommodationTypeFilter)
      setSelectedAccommodationTypeFilter(null);
    else setSelectedAccommodationTypeFilter(type);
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
            map.setZoom(map.getZoom() + 1, {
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
            map.setZoom(map.getZoom() - 1, {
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
      setTimeout(() => leafletMap.current?.invalidateSize(), 400);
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
            marker.on("click", () => {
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
  const getSelectedAccommodationTypeLabel = () => {
    if (!selectedAccommodationTypeFilter) return "Všetky typy";
    const type = accommodationTypes.find(
      (t) => t.type === selectedAccommodationTypeFilter,
    );
    return type ? type.type : selectedAccommodationTypeFilter;
  };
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
                React.createElement(
                  "p",
                  {
                    className:
                      "text-sm sm:text-base text-gray-600 mb-2 sm:mb-3",
                  },
                  React.createElement("strong", null, "Súradnice: "),
                  `${selectedPlace.lat.toFixed(6)}, ${selectedPlace.lng.toFixed(6)}`,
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
                  className: "p-2.5 sm:p-4 border-t border-gray-200 bg-gray-50",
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
    ),
  );
};
const rootElement = document.getElementById("root");
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    React.createElement(MapApp, {
      userProfileData: window.globalUserProfileData,
    }),
  );
}
