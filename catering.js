// catering.js
import {
    doc,
    getDoc,
    onSnapshot,
    collection,
    getDocs
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
const {
    useState,
    useEffect,
    useRef
} = React;
window.showGlobalNotification = (message, type = 'success') => {
    let notificationElement = document.getElementById('global-notification');
    if (!notificationElement) {
        notificationElement = document.createElement('div');
        notificationElement.id = 'global-notification';
        notificationElement.className = 'fixed top-4 left-1/2 -translate-x-1/2 px-6 py-3 rounded-lg shadow-xl z-[99999] opacity-0 transition-opacity duration-300';
        document.body.appendChild(notificationElement);
    }
    const baseClasses = 'fixed top-4 left-1/2 -translate-x-1/2 px-6 py-3 rounded-lg shadow-xl z-[99999] transition-all duration-500 ease-in-out transform';
    let typeClasses = '';
    switch (type) {
        case 'success':
            typeClasses = 'bg-green-500 text-white';
            break;
        case 'error':
            typeClasses = 'bg-red-500 text-white';
            break;
        case 'info':
            typeClasses = 'bg-blue-500 text-white';
            break;
        default:
            typeClasses = 'bg-gray-700 text-white';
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
const buildTournamentDays = (arrivalDate, tournamentEnd) => {
    if (!arrivalDate || !tournamentEnd) return [];
    const start = new Date(arrivalDate);
    const end = new Date(tournamentEnd);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return [];
    start.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);
    if (start > end) return [];
    const days = [];
    const current = new Date(start);
    while (current <= end) {
        const y = current.getFullYear();
        const m = String(current.getMonth() + 1).padStart(2, '0');
        const d = String(current.getDate()).padStart(2, '0');
        const key = `${y}-${m}-${d}`;
        days.push({
            date: new Date(current),
            key,
            label: current.toLocaleDateString('sk-SK', {
                weekday: 'short',
                day: 'numeric',
                month: 'numeric'
            }),
            fullLabel: current.toLocaleDateString('sk-SK', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            }),
            fullLabelNumeric: `${d}. ${m}. ${y}`,
        });
        current.setDate(current.getDate() + 1);
    }
    return days;
};
const cleanCategory = (cat) => String(cat || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
const getLastLetterFromTeamName = (teamName) => {
    if (!teamName) return null;
    const trimmed = String(teamName).trim();
    if (trimmed.length === 0) return null;
    const lastChar = trimmed[trimmed.length - 1];
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÁÄČĎÉÍĽĹŇÓÔŘŠŤÚÝŽabcdefghijklmnopqrstuvwxyzáäčďéíĺľňóôřšťúýž';
    return letters.includes(lastChar) ? lastChar.toUpperCase() : null;
};
const findGroupsByLastLetter = (teamName, categoryId, groupsData) => {
    const lastLetter = getLastLetterFromTeamName(teamName);
    if (!lastLetter) return [];
    if (!groupsData || !categoryId) return [];
    const categoryGroups = groupsData[categoryId] || [];
    return categoryGroups.filter(g => {
        if (!g || !g.name) return false;
        return g.name.trim().slice(-1).toUpperCase() === lastLetter;
    });
};
const isGroupFullyCompleted = (groupName, categoryName, allMatchesList) => {
    if (!groupName || !categoryName || !Array.isArray(allMatchesList) || allMatchesList.length === 0) {
        return true;
    }
    const groupLastLetter = String(groupName).trim().slice(-1).toUpperCase();
    if (!groupLastLetter) return true;
    const cleanCat = String(categoryName).replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
    const cleanCatLower = cleanCat.toLowerCase();
    const groupMatches = allMatchesList.filter(m => {
        if (!m || m.isPlacementMatch) return false;
        const mCat = String(m.categoryName || m.category || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
        if (mCat !== cleanCatLower) return false;
        const mGroup = String(m.groupName || '').trim();
        if (!mGroup) return false;
        return mGroup.slice(-1).toUpperCase() === groupLastLetter;
    });
    if (groupMatches.length === 0) {
        return false;
    }
    const completedCount = groupMatches.filter(m => m.status === 'completed').length;
    return completedCount === groupMatches.length;
};
const getUnfinishedPriorityGroupsForDayMeal = (
    dayKey,
    mealType,
    cateringAssignments,
    categoriesData,
    groupsData,
    allMatchesList
) => {
    const result = [];
    if (!Array.isArray(cateringAssignments) || cateringAssignments.length === 0) return result;
    if (!categoriesData || !groupsData) return result;
    const ssForDayMeal = cateringAssignments.filter(a =>
        a && a.isSuperstructure === true &&
        a.dayKey === dayKey &&
        a.mealType === mealType
    );
    if (ssForDayMeal.length === 0) return result;
    const seen = new Set();
    for (const ss of ssForDayMeal) {
        const ssCategory = String(ss.category || ss.categoryName || '')
            .replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
        const priorityTeamName = String(ss.teamName || '').trim();
        if (!priorityTeamName) continue;
        const priorityCategoryId = Object.keys(categoriesData).find(
            id => categoriesData[id] === ssCategory
        );
        if (!priorityCategoryId) continue;
        let priorityGroupNames = [];
        if (ss.groupName) {
            priorityGroupNames = [String(ss.groupName).trim()];
        } else {
            const groups = findGroupsByLastLetter(priorityTeamName, priorityCategoryId, groupsData);
            priorityGroupNames = (groups || []).map(g => String(g.name || '').trim());
        }
        priorityGroupNames = priorityGroupNames.filter(Boolean);
        if (priorityGroupNames.length === 0) continue;
        for (const groupNameToCheck of priorityGroupNames) {
            const isCompleted = isGroupFullyCompleted(groupNameToCheck, ssCategory, allMatchesList);
            if (!isCompleted) {
                const key = `${ssCategory}||${groupNameToCheck}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    result.push({
                        categoryName: ssCategory,
                        groupName: groupNameToCheck
                    });
                }
            }
        }
    }
    return result;
};
const memberHasMeal = (member, dayKey, mealType, teamPackageDetails) => {
    const memberMealSetting = member?.packageDetails?.meals?.[dayKey]?.[mealType];
    if (memberMealSetting !== undefined) return memberMealSetting === 1 || memberMealSetting === true;
    const teamMealSetting = teamPackageDetails?.meals?.[dayKey]?.[mealType];
    if (teamMealSetting !== undefined) return teamMealSetting === 1 || teamMealSetting === true;
    return true;
};
const countMembersWithMeal = (teamData, dayKey, mealType) => {
    if (!teamData) return {
        players: 0,
        others: 0
    };
    const teamPackageDetails = teamData.packageDetails || null;
    const countInArray = (arr) => {
        if (!Array.isArray(arr)) return 0;
        return arr.filter((member) => memberHasMeal(member, dayKey, mealType, teamPackageDetails)).length;
    };
    const players = countInArray(teamData.playerDetails);
    const menTeamMembers = countInArray(teamData.menTeamMemberDetails);
    const womenTeamMembers = countInArray(teamData.womenTeamMemberDetails);
    const menDrivers = countInArray(teamData.driverDetailsMale);
    const womenDrivers = countInArray(teamData.driverDetailsFemale);
    return {
        players,
        others: menTeamMembers + womenTeamMembers + menDrivers + womenDrivers
    };
};
const loadUserTeams = async (db) => {
    if (!db) return [];
    const usersRef = collection(db, 'users');
    const snapshot = await getDocs(usersRef);
    const teams = [];
    snapshot.forEach((userDoc) => {
        const userData = userDoc.data() || {};
        const userTeams = userData.teams;
        if (!userTeams || typeof userTeams !== 'object') return;
        Object.entries(userTeams).forEach(([categoryName, teamArray]) => {
            if (!Array.isArray(teamArray)) return;
            teamArray.forEach((team, teamIndex) => {
                if (!team?.teamName) return;
                const playersCount = Array.isArray(team.playerDetails) ? team.playerDetails.length : 0;
                const menTeamMembersCount = Array.isArray(team.menTeamMemberDetails) ? team.menTeamMemberDetails.length : 0;
                const womenTeamMembersCount = Array.isArray(team.womenTeamMemberDetails) ? team.womenTeamMemberDetails.length : 0;
                const menDriversCount = Array.isArray(team.driverDetailsMale) ? team.driverDetailsMale.length : 0;
                const womenDriversCount = Array.isArray(team.driverDetailsFemale) ? team.driverDetailsFemale.length : 0;
                const cleanCat = cleanCategory(categoryName);
                teams.push({
                    uid: userDoc.id,
                    teamIndex: teamIndex,
                    id: team.id || `${userDoc.id}-${cleanCat}-${teamIndex}`,
                    teamName: team.teamName,
                    category: cleanCat,
                    playersCount,
                    othersCount: menTeamMembersCount + womenTeamMembersCount + menDriversCount + womenDriversCount,
                    rawTeamData: team,
                    accommodationName: team.accommodation?.name || null,
                    packageName: team.packageDetails?.name || null,
                    groupName: team.groupName || null,
                });
            });
        });
    });
    teams.sort((a, b) => {
        const catCompare = (a.category || '').localeCompare(b.category || '', 'sk', {
            sensitivity: 'base'
        });
        if (catCompare !== 0) return catCompare;
        return (a.teamName || '').localeCompare(b.teamName || '', 'sk', {
            sensitivity: 'base'
        });
    });
    return teams;
};
const timeToMinutes = (t) => {
    if (!t || typeof t !== 'string') return null;
    const parts = t.split(':');
    if (parts.length < 2) return null;
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (isNaN(h) || isNaN(m)) return null;
    return h * 60 + m;
};
const minutesToTime = (mins) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};
const hasValidMealRange = (mealTimes, unitMinutes) => {
    if (!mealTimes) return false;
    const fromMin = timeToMinutes(mealTimes.from);
    const toMin = timeToMinutes(mealTimes.to);
    const unit = parseInt(unitMinutes, 10);
    if (fromMin == null || toMin == null) return false;
    if (isNaN(unit) || unit <= 0) return false;
    if (toMin - fromMin < unit) return false;
    return true;
};
const buildMealSlots = (from, to, unitMinutes) => {
    const fromMin = timeToMinutes(from);
    const toMin = timeToMinutes(to);
    const unit = parseInt(unitMinutes, 10);
    if (fromMin == null || toMin == null) return [];
    if (isNaN(unit) || unit <= 0) return [];
    const total = toMin - fromMin;
    if (total <= 0) return [];
    const count = Math.floor(total / unit);
    if (count <= 0) return [];
    const slots = [];
    for (let i = 0; i < count; i++) {
        const slotFrom = fromMin + i * unit;
        const slotTo = slotFrom + unit;
        slots.push({
            from: minutesToTime(slotFrom),
            to: minutesToTime(slotTo),
            label: minutesToTime(slotFrom)
        });
    }
    return slots;
};
const getMappedNameForTeam = async (categoryName, teamName) => {
    if (!teamName) return teamName;
    const candidates = [];
    if (categoryName && !teamName.includes(categoryName)) {
        candidates.push(`${categoryName} ${teamName}`);
    }
    candidates.push(teamName);
    const isValidMappedValue = (val, input) => {
        if (val === null || val === undefined) return false;
        const s = String(val).trim();
        if (!s) return false;
        if (s === 'null' || s === 'undefined') return false;
        if (s === String(input)) return false;
        return true;
    };
    if (window.teamNames && typeof window.teamNames === 'object') {
        for (const key of candidates) {
            const val = window.teamNames[key];
            if (isValidMappedValue(val, key)) return val;
        }
    }
    if (window.matchTracker && typeof window.matchTracker.getTeamNameByDisplayId === 'function') {
        for (const key of candidates) {
            try {
                const mapped = await window.matchTracker.getTeamNameByDisplayId(key);
                if (isValidMappedValue(mapped, key)) return mapped;
            } catch (e) {}
        }
    }
    return teamName;
};
const cateringApp = ({
    userProfileData
}) => {
    const [tournamentDays, setTournamentDays] = useState([]);
    const [userTeams, setUserTeams] = useState([]);
    const [cateringTimes, setCateringTimes] = useState({});
    const [unitMinutes, setUnitMinutes] = useState('');
    const [loading, setLoading] = useState(true);
    const [cateringPlaces, setCateringPlaces] = useState([]);
    const [cateringAssignments, setCateringAssignments] = useState([]);
    const [filterCategory, setFilterCategory] = useState('');
    const [filterDayKey, setFilterDayKey] = useState('');
    const [filterMealType, setFilterMealType] = useState('');
    const [sortMode, setSortMode] = useState('chronological');
    const [packagesList, setPackagesList] = useState([]);
    const [teamNameMap, setTeamNameMap] = useState({});
    const [categoryDrawColors, setCategoryDrawColors] = useState({});
    const [groupsData, setGroupsData] = useState({});
    const [allMatchesList, setAllMatchesList] = useState([]);
    const [categoriesData, setCategoriesData] = useState({});
    const cateringAssignmentsRef = useRef([]);
    useEffect(() => {
        cateringAssignmentsRef.current = cateringAssignments;
    }, [cateringAssignments]);
    const availableCategories = React.useMemo(() => {
        return Array.from(new Set(userTeams.map((t) => t.category).filter(Boolean)))
            .sort((a, b) => a.localeCompare(b, 'sk', {
                sensitivity: 'base'
            }));
    }, [userTeams]);
    const visibleDays = React.useMemo(() => {
        if (!tournamentDays || tournamentDays.length === 0) return [];
        return tournamentDays.filter((day) => {
            const t = cateringTimes[day.key] || {};
            const lunchTimes = t.lunch || null;
            const dinnerTimes = t.dinner || null;
            const lunchSlots = hasValidMealRange(lunchTimes, unitMinutes) ? buildMealSlots(lunchTimes.from, lunchTimes.to, unitMinutes) : [];
            const dinnerSlots = hasValidMealRange(dinnerTimes, unitMinutes) ? buildMealSlots(dinnerTimes.from, dinnerTimes.to, unitMinutes) : [];
            return lunchSlots.length + dinnerSlots.length > 0;
        });
    }, [tournamentDays, cateringTimes, unitMinutes]);
    const loadFiltersFromURL = () => {
        const params = new URLSearchParams(window.location.search);
        const categoryRaw = params.get('category') || '';
        const categoryName = categoryRaw ? categoryRaw.replace(/-/g, ' ') : '';
        const dayKey = params.get('day') || '';
        const mealType = params.get('mealType') || '';
        const sort = params.get('sort') || 'chronological';
        return {
            category: categoryName,
            day: dayKey,
            mealType,
            sort
        };
    };
    const updateURLWithFilters = (filters) => {
        const params = new URLSearchParams();
        if (filters.category) params.set('category', filters.category.replace(/\s+/g, '-'));
        if (filters.day) params.set('day', filters.day);
        if (filters.mealType) params.set('mealType', filters.mealType);
        if (filters.sort && filters.sort !== 'chronological') params.set('sort', filters.sort);
        const newUrl = `${window.location.pathname}${params.toString() ? '?' + params.toString() : ''}${window.location.hash}`;
        window.history.replaceState({}, '', newUrl);
    };
    useEffect(() => {
        if (!window.db) return;
        const settingsRef = doc(window.db, 'settings', 'categories');
        const unsubscribe = onSnapshot(settingsRef, (snap) => {
            if (snap.exists()) {
                const data = snap.data();
                const colors = {};
                const categories = {};
                Object.entries(data).forEach(([catId, catData]) => {
                    if (catData.drawColor) {
                        colors[catId] = catData.drawColor;
                    }
                    if (catData.name) {
                        categories[catId] = catData.name;
                    }
                });
                setCategoryDrawColors(colors);
                setCategoriesData(categories);
                window.categoryDrawColors = colors;
                window.categoriesData = categories;
            }
        }, () => {});
        return () => unsubscribe();
    }, []);
    useEffect(() => {
        if (availableCategories.length === 0 && tournamentDays.length === 0) return;
        if (!unitMinutes && Object.keys(cateringTimes).length === 0) return;
        const filters = loadFiltersFromURL();
        if (filters.category && availableCategories.includes(filters.category)) setFilterCategory(filters.category);
        if (filters.day && tournamentDays.some((d) => d.key === filters.day)) setFilterDayKey(filters.day);
        if (filters.mealType === 'lunch' || filters.mealType === 'dinner') setFilterMealType(filters.mealType);
        if (filters.sort === 'team' || filters.sort === 'chronological') setSortMode(filters.sort);
    }, [availableCategories, tournamentDays, cateringTimes, unitMinutes]);
    useEffect(() => {
        if (availableCategories.length === 0 && tournamentDays.length === 0) return;
        const timeoutId = setTimeout(() => {
            updateURLWithFilters({
                category: filterCategory,
                day: filterDayKey,
                mealType: filterMealType,
                sort: sortMode
            });
        }, 300);
        return () => clearTimeout(timeoutId);
    }, [filterCategory, filterDayKey, filterMealType, sortMode, availableCategories, tournamentDays]);
    useEffect(() => {
        if (!window.db) {
            setLoading(false);
            return;
        }
        const settingsDocRef = doc(window.db, 'settings', 'registration');
        const unsubscribe = onSnapshot(settingsDocRef, (docSnapshot) => {
            if (docSnapshot.exists()) {
                const data = docSnapshot.data();
                const arrivalDate = data.arrivalDate ? data.arrivalDate.toDate() : null;
                const tournamentEnd = data.tournamentEnd ? data.tournamentEnd.toDate() : null;
                setTournamentDays(buildTournamentDays(arrivalDate, tournamentEnd));
            } else {
                setTournamentDays([]);
            }
            setLoading(false);
        }, (error) => {
            window.showGlobalNotification('Nepodarilo sa načítať nastavenia turnaja.', 'error');
            setLoading(false);
        });
        return () => unsubscribe();
    }, []);
    useEffect(() => {
        if (!window.db) return;
        const cateringDocRef = doc(window.db, 'settings', 'catering');
        const unsubscribe = onSnapshot(cateringDocRef, (snap) => {
            if (snap.exists()) {
                const data = snap.data() || {};
                setCateringTimes(data.times || {});
                setUnitMinutes(data.unitMinutes != null ? String(data.unitMinutes) : '');
            } else {
                setCateringTimes({});
                setUnitMinutes('');
            }
        }, (error) => {
            window.showGlobalNotification('Nepodarilo sa načítať nastavenia stravovania.', 'error');
        });
        return () => unsubscribe();
    }, []);
    useEffect(() => {
        if (!window.db) return;
        const usersRef = collection(window.db, 'users');
        const unsubscribe = onSnapshot(usersRef, async () => {
            try {
                const teams = await loadUserTeams(window.db);
                setUserTeams(teams);
            } catch (err) {
                window.showGlobalNotification('Nepodarilo sa načítať tímy.', 'error');
            }
        }, (error) => {});
        return () => unsubscribe();
    }, []);
    useEffect(() => {
        if (!window.db) return;
        const unsubscribe = onSnapshot(collection(window.db, 'places'), (snapshot) => {
            const places = [];
            snapshot.forEach((docSnap) => {
                const data = docSnap.data();
                if (data.type !== 'stravovanie') return;
                places.push({
                    id: docSnap.id,
                    name: data.name || '(bez názvu)',
                    headerColor: data.headerColor || '#1e40af',
                    headerTextColor: data.headerTextColor || '#000000',
                    capacity: data.capacity != null ? Number(data.capacity) : null,
                });
            });
            places.sort((a, b) => a.name.localeCompare(b.name, 'sk', {
                sensitivity: 'base'
            }));
            setCateringPlaces(places);
        }, (error) => {});
        return () => unsubscribe();
    }, []);
    useEffect(() => {
        if (!window.db) return;
        const loadGroups = async () => {
            try {
                const groupsRef = doc(window.db, 'settings', 'groups');
                const groupsSnap = await getDoc(groupsRef);
                if (groupsSnap.exists()) {
                    const data = groupsSnap.data();
                    setGroupsData(data);
                    window.groupsData = data;
                }
            } catch (err) {}
        };
        loadGroups();
    }, []);
    useEffect(() => {
        if (!window.db) return;
        const matchesRef = collection(window.db, 'matches');
        const unsubscribe = onSnapshot(matchesRef, (snap) => {
            const allMatches = [];
            snap.forEach((d) => allMatches.push({
                id: d.id,
                ...d.data()
            }));
            setAllMatchesList(allMatches);
        }, () => {});
        return () => unsubscribe();
    }, []);
    useEffect(() => {
        if (!window.db) return;
        const packagesCollectionRef = collection(window.db, 'settings', 'packages', 'list');
        const unsubscribe = onSnapshot(packagesCollectionRef, (snapshot) => {
            const items = [];
            snapshot.forEach((docSnap) => {
                const data = docSnap.data() || {};
                items.push({
                    id: docSnap.id,
                    name: data.name || '',
                    price: data.price || 0,
                    meals: data.meals || {},
                    accommodationTypes: data.accommodationTypes || [],
                });
            });
            setPackagesList(items);
        }, (error) => {});
        return () => unsubscribe();
    }, []);
    useEffect(() => {
        if (!window.db) return;
        const unsubscribe = onSnapshot(collection(window.db, 'catering'), (snapshot) => {
            const items = [];
            snapshot.forEach((docSnap) => {
                const data = docSnap.data();
                items.push({
                    id: docSnap.id,
                    ...data
                });
            });
            setCateringAssignments(items);
        }, (error) => {});
        return () => unsubscribe();
    }, []);
    const getCategoryDrawColor = (categoryId) => {
        if (!window.categoryDrawColors || !categoryId) return '#3B82F6';
        const color = window.categoryDrawColors[categoryId];
        if (color && color !== '#3B82F6') return color;
        return '#3B82F6';
    };
    const getLighterColor = (color) => {
        const hex = color.replace('#', '');
        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);
        const lighterR = Math.min(255, Math.floor(r + (255 - r) * 0.8));
        const lighterG = Math.min(255, Math.floor(g + (255 - g) * 0.8));
        const lighterB = Math.min(255, Math.floor(b + (255 - b) * 0.8));
        return `#${lighterR.toString(16).padStart(2, '0')}${lighterG.toString(16).padStart(2, '0')}${lighterB.toString(16).padStart(2, '0')}`;
    };
    const triggerTeamNameRemap = async () => {
        const assignments = cateringAssignmentsRef.current || [];
        const pairsMap = new Map();
        assignments.forEach((a) => {
            if (a.isSuperstructure !== true) return;
            const cat = cleanCategory(a.category || a.categoryName || '');
            const tn = String(a.teamName || '').trim();
            if (!cat || !tn) return;
            const key = `${cat}||${tn}`;
            if (!pairsMap.has(key)) pairsMap.set(key, {
                category: cat,
                teamName: tn
            });
        });
        if (pairsMap.size === 0) return;
        const newMap = {};
        for (const [key, pair] of pairsMap.entries()) {
            try {
                const mapped = await getMappedNameForTeam(pair.category, pair.teamName);
                if (mapped && mapped !== pair.teamName) newMap[key] = mapped;
            } catch (e) {}
        }
        if (Object.keys(newMap).length > 0) {
            setTeamNameMap((prev) => {
                let changed = false;
                for (const k of Object.keys(newMap)) {
                    if (prev[k] !== newMap[k]) {
                        changed = true;
                        break;
                    }
                }
                if (!changed) return prev;
                return {
                    ...prev,
                    ...newMap
                };
            });
        }
    };
    useEffect(() => {
        const runRemap = () => {
            triggerTeamNameRemap();
        };
        runRemap();
        const intervalId = setInterval(runRemap, 800);
        return () => clearInterval(intervalId);
    }, []);
    const prevMatchStatusesRef = useRef({});
    useEffect(() => {
        if (!window.db) return;
        const matchesRef = collection(window.db, 'matches');
        const unsubscribe = onSnapshot(matchesRef, (snapshot) => {
            let shouldRemap = false;
            snapshot.docChanges().forEach((change) => {
                const matchId = change.doc.id;
                const data = change.doc.data() || {};
                const newStatus = data.status || 'scheduled';
                const oldStatus = prevMatchStatusesRef.current[matchId];
                if (newStatus === 'completed' && oldStatus !== 'completed') shouldRemap = true;
                prevMatchStatusesRef.current[matchId] = newStatus;
            });
            if (shouldRemap) triggerTeamNameRemap();
        }, (error) => {});
        return () => unsubscribe();
    }, []);
    useEffect(() => {
        const handleMappingReady = () => {
            triggerTeamNameRemap();
        };
        window.addEventListener('teamNameMappingReady', handleMappingReady);
        window.addEventListener('teamNamesReplaced', handleMappingReady);
        return () => {
            window.removeEventListener('teamNameMappingReady', handleMappingReady);
            window.removeEventListener('teamNamesReplaced', handleMappingReady);
        };
    }, []);
    const assignmentsBySlot = React.useMemo(() => {
        const map = new Map();
        (cateringAssignments || []).forEach((a) => {
            if (a.isSuperstructure === true) return;
            const cat = cleanCategory(a.category || a.categoryName || '');
            const key = `${a.teamUid}|${a.teamIndex}|${cat}|${a.dayKey}|${a.mealType}|${a.slotFrom}`;
            if (!map.has(key)) map.set(key, a);
        });
        return map;
    }, [cateringAssignments]);
    const daySlots = React.useMemo(() => {
        const result = {};
        (tournamentDays || []).forEach((day) => {
            const t = cateringTimes[day.key] || {};
            const lunchTimes = t.lunch || null;
            const dinnerTimes = t.dinner || null;
            result[day.key] = {
                lunch: hasValidMealRange(lunchTimes, unitMinutes) ? buildMealSlots(lunchTimes.from, lunchTimes.to, unitMinutes) : [],
                dinner: hasValidMealRange(dinnerTimes, unitMinutes) ? buildMealSlots(dinnerTimes.from, dinnerTimes.to, unitMinutes) : [],
            };
        });
        return result;
    }, [tournamentDays, cateringTimes, unitMinutes]);
    const findCateringAssignment = (team, dayKey, mealType, slotFrom) => {
        const cat = cleanCategory(team.category);
        const key = `${team.uid}|${team.teamIndex}|${cat}|${dayKey}|${mealType}|${slotFrom}`;
        return assignmentsBySlot.get(key) || null;
    };
    const findSuperstructureAssignmentForCell = (team, dayKey, mealType, slotFrom) => {
        const teamCat = cleanCategory(team.category);
        return cateringAssignments.find(
            (a) =>
            a.isSuperstructure === true &&
            a.clickedTeamUid === team.uid &&
            a.clickedTeamIndex === team.teamIndex &&
            cleanCategory(a.clickedTeamCategory) === teamCat &&
            a.dayKey === dayKey &&
            a.mealType === mealType &&
            a.slotFrom === slotFrom
        );
    };
    const getMappedTeamName = (category, teamName) => {
        if (!teamName) return teamName;
        const key = `${category}||${teamName}`;
        const val = teamNameMap[key];
        if (val === null || val === undefined) return teamName;
        const s = String(val).trim();
        if (!s || s === 'null' || s === 'undefined') return teamName;
        return val;
    };
    const shouldShowMealType = (mealType) => {
        if (!filterMealType) return true;
        return filterMealType === mealType;
    };
    const filteredTeams = filterCategory ?
        userTeams.filter((t) => t.category === filterCategory) :
        userTeams;
    const findSsTeamInUserTeamsByName = (ssCategory, searchName) => {
        if (!ssCategory || !searchName) return null;
        const catClean = cleanCategory(ssCategory);
        const searchClean = String(searchName).trim();
        let found = userTeams.find(t =>
            cleanCategory(t.category) === catClean &&
            String(t.teamName).trim() === searchClean
        );
        if (found) return found;
        if (searchClean.startsWith(catClean + ' ')) {
            const stripped = searchClean.substring(catClean.length + 1).trim();
            found = userTeams.find(t =>
                cleanCategory(t.category) === catClean &&
                String(t.teamName).trim() === stripped
            );
            if (found) return found;
        }
        found = userTeams.find(t => String(t.teamName).trim() === searchClean);
        if (found) return found;
        return null;
    };
    const teamHasMealInPackage = (team, dayKey, mealType) => {
        if (!team) return false;
        if (!team.packageName) return true;
        const pkg = packagesList.find(p => p.name === team.packageName);
        if (!pkg) return true;
        const mealsForDay = pkg.meals?.[dayKey];
        if (!mealsForDay) return false;
        const val = mealsForDay[mealType];
        return val === 1 || val === true;
    };
    const assignmentRows = React.useMemo(() => {
        const rows = [];
        const daysToUse = filterDayKey ? visibleDays.filter((d) => d.key === filterDayKey) : visibleDays;
        const blockedGroupDayMealKeys = new Set();
        const daysToCheck = filterDayKey ?
            visibleDays.filter((d) => d.key === filterDayKey) :
            visibleDays;
        daysToCheck.forEach((day) => {
            ['lunch', 'dinner'].forEach((mealType) => {
                const blockedGroups = getUnfinishedPriorityGroupsForDayMeal(
                    day.key,
                    mealType,
                    cateringAssignments,
                    window.categoriesData || {},
                    groupsData,
                    allMatchesList
                );
                blockedGroups.forEach(({
                    categoryName,
                    groupName
                }) => {
                    blockedGroupDayMealKeys.add(`${day.key}|${mealType}|${categoryName}|${groupName}`);
                });
            });
        });
        filteredTeams.forEach((team) => {
            daysToUse.forEach((day) => {
                ['lunch', 'dinner'].forEach((mealType) => {
                    if (!shouldShowMealType(mealType)) return;
                    const slots = daySlots[day.key]?.[mealType] || [];
                    slots.forEach((slot) => {
                        const existing = findCateringAssignment(team, day.key, mealType, slot.from);
                        const ss = findSuperstructureAssignmentForCell(team, day.key, mealType, slot.from);
                        if (existing) {
                            if (!teamHasMealInPackage(team, day.key, mealType)) return;
                            const teamCategoryClean = cleanCategory(team.category);
                            const teamNameClean = String(team.teamName || '').trim();
                            const teamCatId = Object.keys(window.categoriesData || {}).find(
                                id => window.categoriesData[id] === teamCategoryClean
                            );
                            if (teamCatId && groupsData) {
                                let teamGroupNames = [];
                                if (team.groupName) {
                                    teamGroupNames = [String(team.groupName).trim()];
                                } else {
                                    const teamGroups = findGroupsByLastLetter(teamNameClean, teamCatId, groupsData);
                                    teamGroupNames = (teamGroups || []).map(g => String(g.name || '').trim());
                                }
                                teamGroupNames = teamGroupNames.filter(Boolean);
                                const isBlocked = teamGroupNames.some(gName =>
                                    blockedGroupDayMealKeys.has(
                                        `${day.key}|${mealType}|${teamCategoryClean}|${gName}`
                                    )
                                );
                                if (isBlocked) return;
                            }
                            rows.push({
                                key: `${team.id}-${day.key}-${mealType}-${slot.from}-cl`,
                                category: team.category,
                                teamName: team.teamName,
                                dayKey: day.key,
                                dayLabel: day.fullLabelNumeric,
                                daySort: day.date.getTime(),
                                mealType,
                                mealTypeLabel: mealType === 'lunch' ? 'Obed' : 'Večera',
                                slotFrom: slot.from,
                                slotTo: slot.to,
                                placeId: existing.placeId,
                                placeName: existing.placeName || '',
                                type: 'classic',
                            });
                            return;
                        }
                        if (ss) {
                            const ssCategory = cleanCategory(ss.category || ss.categoryName || '');
                            const ssOriginalTeamName = String(ss.teamName || '').trim();
                            let ssMappedName = getMappedTeamName(ssCategory, ssOriginalTeamName);
                            if (
                                ssMappedName === null ||
                                ssMappedName === undefined ||
                                String(ssMappedName).trim() === '' ||
                                String(ssMappedName).trim() === 'null' ||
                                String(ssMappedName).trim() === 'undefined'
                            ) {
                                ssMappedName = ssOriginalTeamName;
                            }
                            const wasMapped = String(ssMappedName).trim() !== ssOriginalTeamName;
                            if (wasMapped) {
                                const ssTeam = findSsTeamInUserTeamsByName(ssCategory, ssMappedName);
                                if (!ssTeam) {
                                    return;
                                }
                                if (!teamHasMealInPackage(ssTeam, day.key, mealType)) {
                                    return;
                                }
                            } else {
                                const ssTeam = findSsTeamInUserTeamsByName(ssCategory, ssOriginalTeamName);
                                if (ssTeam) {
                                    if (!teamHasMealInPackage(ssTeam, day.key, mealType)) {
                                        return;
                                    }
                                }
                            }
                            const ssCategoryClean = cleanCategory(ss.category || ss.categoryName || '');
                            const ssPriorityTeamName = String(ss.teamName || '').trim();
                            const ssPriorityCatId = Object.keys(window.categoriesData || {}).find(
                                id => window.categoriesData[id] === ssCategoryClean
                            );
                            if (ssPriorityCatId && groupsData) {
                                let priorityGroupNames = [];
                                if (ss.groupName) {
                                    priorityGroupNames = [String(ss.groupName).trim()];
                                } else {
                                    const priorityGroups = findGroupsByLastLetter(ssPriorityTeamName, ssPriorityCatId, groupsData);
                                    priorityGroupNames = (priorityGroups || []).map(g => String(g.name || '').trim());
                                }
                                priorityGroupNames = priorityGroupNames.filter(Boolean);
                                const isBlocked = priorityGroupNames.some(gName =>
                                    blockedGroupDayMealKeys.has(
                                        `${day.key}|${mealType}|${ssCategoryClean}|${gName}`
                                    )
                                );
                                if (isBlocked) return;
                            }
                            rows.push({
                                key: `${team.id}-${day.key}-${mealType}-${slot.from}-ss`,
                                category: team.category,
                                teamName: ssMappedName,
                                dayKey: day.key,
                                dayLabel: day.fullLabelNumeric,
                                daySort: day.date.getTime(),
                                mealType,
                                mealTypeLabel: mealType === 'lunch' ? 'Obed' : 'Večera',
                                slotFrom: slot.from,
                                slotTo: slot.to,
                                placeId: ss.placeId,
                                placeName: ss.placeName || '',
                                type: 'superstructure',
                                isPriority: ss.isPriority === true,
                            });
                        }
                    });
                });
            });
        });
        const dedupMap = new Map();
        rows.forEach((row) => {
            const key = `${cleanCategory(row.category)}||${String(row.teamName).trim()}||${row.dayKey}||${row.mealType}`;
            const existing = dedupMap.get(key);
            if (!existing) {
                dedupMap.set(key, row);
                return;
            }
            if (existing.isPriority === true && row.isPriority !== true) return;
            if (row.isPriority === true && existing.isPriority !== true) {
                dedupMap.set(key, row);
                return;
            }
        });
        const dedupedRows = Array.from(dedupMap.values());
        if (sortMode === 'team') {
            dedupedRows.sort((a, b) => {
                const catCmp = (a.category || '').localeCompare(b.category || '', 'sk', {
                    sensitivity: 'base'
                });
                if (catCmp !== 0) return catCmp;
                const teamCmp = (a.teamName || '').localeCompare(b.teamName || '', 'sk', {
                    sensitivity: 'base'
                });
                if (teamCmp !== 0) return teamCmp;
                if (a.daySort !== b.daySort) return a.daySort - b.daySort;
                const am = timeToMinutes(a.slotFrom);
                const bm = timeToMinutes(b.slotFrom);
                if (am != null && bm != null && am !== bm) return am - bm;
                if (a.mealType !== b.mealType) return a.mealType === 'lunch' ? -1 : 1;
                return 0;
            });
        } else {
            dedupedRows.sort((a, b) => {
                if (a.daySort !== b.daySort) return a.daySort - b.daySort;
                const am = timeToMinutes(a.slotFrom);
                const bm = timeToMinutes(b.slotFrom);
                if (am != null && bm != null && am !== bm) return am - bm;
                const catCmp = (a.category || '').localeCompare(b.category || '', 'sk', {
                    sensitivity: 'base'
                });
                if (catCmp !== 0) return catCmp;
                return (a.teamName || '').localeCompare(b.teamName || '', 'sk', {
                    sensitivity: 'base'
                });
            });
        }
        return dedupedRows;
    }, [
        filteredTeams, filterDayKey, visibleDays, daySlots, filterMealType,
        cateringAssignments, sortMode, teamNameMap, packagesList, userTeams,
        groupsData, allMatchesList,
    ]);
    if (loading) {
        return React.createElement('div', {
                className: 'flex justify-center items-center h-full pt-16'
            },
            React.createElement('div', {
                className: 'animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500'
            }));
    }
    if (tournamentDays.length === 0) {
        return React.createElement('div', {
                className: 'flex-grow flex justify-center items-start p-6'
            },
            React.createElement('div', {
                    className: 'w-full max-w-7xl bg-white rounded-xl shadow-xl p-8'
                },
                React.createElement('h2', {
                    className: 'text-3xl font-bold tracking-tight text-center mb-6'
                }, 'Stravovanie'),
                React.createElement('p', {
                        className: 'text-center text-gray-500'
                    },
                    'Nie sú dostupné žiadne dátumy turnaja. Nastavte prosím dátum príchodu a koniec turnaja.')));
    }
    const groupRowsByDay = (rows) => {
        const groups = {};
        rows.forEach((row) => {
            if (!groups[row.dayKey]) {
                groups[row.dayKey] = {
                    dayKey: row.dayKey,
                    dayLabel: row.dayLabel,
                    daySort: row.daySort,
                    rows: []
                };
            }
            groups[row.dayKey].rows.push(row);
        });
        return Object.values(groups).sort((a, b) => a.daySort - b.daySort);
    };
    const groupedRows = groupRowsByDay(assignmentRows);
    return React.createElement(
        'div', {
            className: 'max-w-7xl mx-auto px-4 py-6'
        },
        React.createElement(
            'div', {
                className: 'mb-8 text-center'
            },
            React.createElement('h1', {
                className: 'text-2xl font-bold text-gray-800'
            }, 'Stravovanie')
        ),
        React.createElement(
            'div', {
                className: 'mb-3 flex flex-wrap gap-2 justify-center'
            },
            React.createElement('div', {
                    className: 'flex items-center gap-2'
                },
                React.createElement('label', {
                    className: 'text-sm font-medium text-gray-700'
                }, 'Kategória:'),
                React.createElement('select', {
                        value: filterCategory,
                        onChange: (e) => setFilterCategory(e.target.value),
                        className: 'px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition',
                    },
                    React.createElement('option', {
                        value: ''
                    }, 'Všetky'),
                    availableCategories.map((cat) => React.createElement('option', {
                        key: cat,
                        value: cat
                    }, cat)))),
            React.createElement('div', {
                    className: 'flex items-center gap-2'
                },
                React.createElement('label', {
                    className: 'text-sm font-medium text-gray-700'
                }, 'Dátum:'),
                React.createElement('select', {
                        value: filterDayKey,
                        onChange: (e) => setFilterDayKey(e.target.value),
                        className: 'px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition',
                    },
                    React.createElement('option', {
                        value: ''
                    }, 'Všetky'),
                    visibleDays.map((day) => React.createElement('option', {
                        key: day.key,
                        value: day.key
                    }, day.label)))),
            React.createElement('div', {
                    className: 'flex items-center gap-2'
                },
                React.createElement('label', {
                    className: 'text-sm font-medium text-gray-700'
                }, 'Typ:'),
                React.createElement('select', {
                        value: filterMealType,
                        onChange: (e) => setFilterMealType(e.target.value),
                        className: 'px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition',
                    },
                    React.createElement('option', {
                        value: ''
                    }, 'Všetky'),
                    React.createElement('option', {
                        value: 'lunch'
                    }, 'Obed'),
                    React.createElement('option', {
                        value: 'dinner'
                    }, 'Večera')))
        ),
        React.createElement(
            'div', {
                className: 'mb-3 flex flex-wrap gap-2 justify-center border-t border-gray-200 pt-3'
            },
            React.createElement('div', {
                    className: 'flex items-center justify-center gap-1 bg-gray-100 rounded-lg p-1 w-fit mx-auto'
                },
                React.createElement('button', {
                    type: 'button',
                    onClick: () => setSortMode('chronological'),
                    className: 'px-4 py-2 rounded-md text-sm font-medium transition ' +
                        (sortMode === 'chronological' ? 'bg-white text-gray-900 shadow' : 'text-gray-600 hover:text-gray-900'),
                }, 'Chronologicky'),
                React.createElement('button', {
                    type: 'button',
                    onClick: () => setSortMode('team'),
                    className: 'px-4 py-2 rounded-md text-sm font-medium transition ' +
                        (sortMode === 'team' ? 'bg-white text-gray-900 shadow' : 'text-gray-600 hover:text-gray-900'),
                }, 'Podľa názvu tímu'))
        ),
        assignmentRows.length === 0 ?
        React.createElement(
            'div', {
                className: 'text-center py-12 bg-gray-50 rounded-xl border border-gray-200'
            },
            React.createElement('i', {
                className: 'fa-solid fa-utensils text-4xl mb-4 text-gray-400'
            }),
            React.createElement('p', {
                className: 'text-lg font-medium text-gray-700'
            }, 'Žiadne priradenia stravovania pre zvolené filtre.')
        ) :
        React.createElement(
            'div', {
                className: 'overflow-x-auto border border-gray-200 rounded-lg bg-white'
            },
            React.createElement(
                'table', {
                    className: 'min-w-full divide-y divide-gray-200'
                },
                React.createElement(
                    'thead', {
                        className: 'bg-gray-50'
                    },
                    React.createElement(
                        'tr',
                        null,
                        React.createElement('th', {
                            className: 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-24'
                        }, 'Čas'),
                        React.createElement('th', {
                            className: 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'
                        }, 'Tím'),
                        React.createElement('th', {
                            className: 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-32'
                        }, 'Typ'),
                        React.createElement('th', {
                            className: 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-48'
                        }, 'Miesto'),
                        React.createElement('th', {
                            className: 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-48'
                        }, 'Info')
                    )
                ),
                React.createElement(
                    'tbody', {
                        className: 'divide-y divide-gray-100'
                    },
                    groupedRows.map((dayGroup, dayIndex) => {
                        const dayRows = [];
                        dayRows.push(
                            React.createElement(
                                'tr', {
                                    key: `day-${dayIndex}`,
                                    className: 'bg-blue-50'
                                },
                                React.createElement(
                                    'td', {
                                        colSpan: 5,
                                        className: 'px-4 py-4 text-left'
                                    },
                                    React.createElement(
                                        'div', {
                                            className: 'flex items-center gap-2'
                                        },
                                        React.createElement('i', {
                                            className: 'fa-regular fa-calendar text-blue-500 text-lg'
                                        }),
                                        React.createElement('span', {
                                            className: 'font-semibold text-gray-800 text-base'
                                        }, dayGroup.dayLabel)
                                    )
                                )
                            )
                        );
                        dayGroup.rows.forEach((row, rowIndex) => {
                            const infoTags = [];
                            if (row.category) {
                                const categoryId = Object.keys(window.categoriesData || {}).find(
                                    id => window.categoriesData[id] === row.category
                                );
                                const categoryColor = getCategoryDrawColor(categoryId);
                                const lighterCategoryColor = getLighterColor(categoryColor);
                                infoTags.push(
                                    React.createElement('span', {
                                        key: 'category',
                                        className: 'inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap',
                                        style: {
                                            backgroundColor: lighterCategoryColor,
                                            color: categoryColor,
                                            fontWeight: '500'
                                        }
                                    }, row.category)
                                );
                            }
                            if (row.isPriority === true) {
                                infoTags.push(
                                    React.createElement('span', {
                                        key: 'priority',
                                        className: 'inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap',
                                        style: {
                                            backgroundColor: '#FEF3C7',
                                            color: '#92400E',
                                            fontWeight: '500'
                                        }
                                    }, 'Priorita')
                                );
                            }
                            dayRows.push(
                                React.createElement(
                                    'tr', {
                                        key: row.key,
                                        className: 'hover:bg-gray-50 transition-colors'
                                    },
                                    React.createElement(
                                        'td', {
                                            className: 'px-4 py-3 whitespace-nowrap'
                                        },
                                        React.createElement(
                                            'div', {
                                                className: 'flex items-center gap-1'
                                            },
                                            React.createElement('i', {
                                                className: 'fa-regular fa-clock text-gray-400 text-xs'
                                            }),
                                            React.createElement('span', {
                                                className: 'font-mono font-medium text-gray-700 text-sm'
                                            }, `${row.slotFrom}`)
                                        )
                                    ),
                                    React.createElement(
                                        'td', {
                                            className: 'px-4 py-3 whitespace-nowrap'
                                        },
                                        React.createElement('span', {
                                            className: 'font-medium text-gray-800 text-sm'
                                        }, row.teamName)
                                    ),
                                    React.createElement(
                                        'td', {
                                            className: 'px-4 py-3 whitespace-nowrap'
                                        },
                                        React.createElement(
                                            'span', {
                                                className: 'inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap',
                                                style: {
                                                    backgroundColor: '#E5E7EB',
                                                    color: '#374151',
                                                    fontWeight: '500'
                                                }
                                            },
                                            row.mealTypeLabel
                                        )
                                    ),
                                    React.createElement(
                                        'td', {
                                            className: 'px-4 py-3 whitespace-nowrap'
                                        },
                                        React.createElement(
                                            'div', {
                                                className: 'flex items-center gap-1'
                                            },
                                            React.createElement('i', {
                                                className: 'fa-solid fa-location-dot text-blue-400 text-xs'
                                            }),
                                            React.createElement('span', {
                                                className: 'text-gray-600 text-sm'
                                            }, row.placeName || '–')
                                        )
                                    ),
                                    React.createElement(
                                        'td', {
                                            className: 'px-4 py-3'
                                        },
                                        React.createElement(
                                            'div', {
                                                className: 'flex flex-col gap-1'
                                            },
                                            infoTags
                                        )
                                    )
                                )
                            );
                        });
                        return dayRows;
                    }).flat()
                )
            )
        )
    );
};
const renderCateringApp = () => {
    const rootElement = document.getElementById('root');
    if (!rootElement) return;
    if (typeof ReactDOM === 'undefined' || typeof React === 'undefined') return;
    const userProfileData = window.globalUserProfileData || null;
    const root = ReactDOM.createRoot(rootElement);
    root.render(React.createElement(cateringApp, {
        userProfileData
    }));
};
window.addEventListener('globalDataUpdated', renderCateringApp);
renderCateringApp();
