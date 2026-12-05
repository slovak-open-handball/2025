import { doc, onSnapshot, getDoc, collection } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
window.registrationDates = null;
let timerId = null;
let countdownIntervalId = null;
let hasCategories = false;
let anyPagePublic = false;
let tooltipHideTimeout = null;
let tooltipShowTimeout = null;
let activeTooltip = null;
const TOOLTIP_DELAY_MS = 450;
const TOOLTIP_WIDTH = 480;
const TOOLTIP_HEIGHT = 320;
const PREVIEW_SCALE = 0.25;
const PREVIEW_VIEWPORT_WIDTH = 1920;
const PREVIEW_VIEWPORT_HEIGHT = 1080;
const PREVIEW_HIDE_CSS = `
    #header-placeholder,
    #header-placeholder > header,
    header#main-header,
    header.site-header,
    .site-header,
    #main-header {
        display: none !important;
    }
    body {
        padding-top: 0 !important;
        margin-top: 0 !important;
    }
`;
const EXCLUDED_PAGES_FROM_HIDING = ['category-creation'];
const PAGE_BUTTON_DEFINITIONS = [
    { id: 'teams-in-groups', label: 'Skupiny', href: 'teams-in-groups' },
    { id: 'matches',         label: 'Zápasy',  href: 'matches' },
    { id: 'tables',          label: 'Tabuľky', href: 'tables' },
    { id: 'teams',           label: 'Tímy',    href: 'teams' },
    { id: 'catering',        label: 'Stravovanie', href: 'catering' },
    { id: 'transport',       label: 'Doprava', href: 'transport' },
    { id: 'statistics',      label: 'Štatistiky', href: 'statistics' },
    { id: 'map',             label: 'Mapa',    href: 'map' },
];
const getButtonColorByRole = (role) => {
    switch (role) {
        case 'admin':
            return '#47b3ff';
        case 'hall':
            return '#b06835';
        case 'club':
            return '#9333EA';
        case 'referee':
            return '#007800';
        case 'volunteer':
            return '#FFAC1C';
        default:
            return '#1D4ED8';
    }
};

const getButtonHoverColorByRole = (role) => {
    const baseColor = getButtonColorByRole(role);
    let hex = baseColor.replace('#', '');
    if (hex.length === 3) {
        hex = hex.split('').map(c => c + c).join('');
    }
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    const mix = 0.5;
    const nr = Math.round(r + (255 - r) * mix);
    const ng = Math.round(g + (255 - g) * mix);
    const nb = Math.round(b + (255 - b) * mix);
    const toHex = (v) => v.toString(16).padStart(2, '0');
    return `#${toHex(nr)}${toHex(ng)}${toHex(nb)}`;
};
const formatDate = (timestamp) => {
    if (!timestamp) return 'Neurčený dátum';
    const date = timestamp.toDate();
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `dňa&nbsp;${day}.&nbsp;${month}.&nbsp;${year}&nbsp;o&nbsp;${hours}:${minutes}&nbsp;hod.`;
};
const formatTournamentDate = (timestamp) => {
    if (!timestamp) return '—';
    const date = timestamp.toDate();
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}. ${month}. ${year}`;
};
const isReallyLoggedIn = () => {
    if (!window.globalUserProfileData) return false;
    if (window.isAnonymousUser === true) return false;
    if (window.globalUserProfileData.role === 'anonymous') return false;
    return true;
};
const logAllDatesFromData = (data, sourceLabel) => {
    if (!data) {
        return;
    }
    Object.entries(data).forEach(([key, value]) => {
        if (value && typeof value.toDate === 'function') {
            const d = value.toDate();
        }
    });
};
const renderTournamentDates = (dates) => {
    const heading =
        document.getElementById('tournament-title') ||
        document.querySelector('h1.tournament-title') ||
        Array.from(document.querySelectorAll('h1, h2')).find(el =>
            el.textContent.trim().toLowerCase().includes('slovak open handball')
        );
    if (!heading) return;
    let container = document.getElementById('tournament-dates-display');
    if (!container) {
        container = document.createElement('div');
        container.id = 'tournament-dates-display';
        container.className = 'text-gray-700 text-base md:text-lg mt-2 mb-3 font-medium';
        heading.insertAdjacentElement('afterend', container);
    }
    if (!dates || !dates.tournamentStart || !dates.tournamentEnd) {
        container.innerHTML = '';
        return;
    }
    const start = formatTournamentDate(dates.tournamentStart);
    const end = formatTournamentDate(dates.tournamentEnd);
    container.innerHTML = `
        <p>${start} &ndash; ${end}</p>
    `;
};
const ensureTooltipStyles = () => {
    if (document.getElementById('page-preview-tooltip-styles')) return;
    const style = document.createElement('style');
    style.id = 'page-preview-tooltip-styles';
    style.textContent = `
        .page-preview-tooltip {
            position: fixed;
            z-index: 9999;
            width: ${TOOLTIP_WIDTH}px;
            height: ${TOOLTIP_HEIGHT}px;
            background: #ffffff;
            border: 1px solid #cbd5e1;
            border-radius: 10px;
            box-shadow: 0 12px 28px rgba(0,0,0,0.22);
            overflow: hidden;
            opacity: 0;
            transform: translateY(6px);
            transition: opacity .15s ease, transform .15s ease;
            pointer-events: none;
        }
        .page-preview-tooltip.visible {
            opacity: 1;
            transform: translateY(0);
            pointer-events: auto;
        }
        .page-preview-tooltip .tooltip-preview-wrap {
            position: relative;
            width: 100%;
            height: 100%;
            overflow: hidden;
            background: #f8fafc;
        }
        .page-preview-tooltip iframe {
            position: absolute;
            top: 0;
            left: 0;
            width: ${PREVIEW_VIEWPORT_WIDTH}px;
            height: ${PREVIEW_VIEWPORT_HEIGHT}px;
            border: 0;
            display: block;
            background: #f8fafc;
            transform: scale(${PREVIEW_SCALE});
            transform-origin: top left;
            pointer-events: none;
        }
        .page-preview-tooltip .tooltip-loader {
            position: absolute;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #64748b;
            font-size: 13px;
            background: #f8fafc;
            z-index: 2;
        }
    `;
    document.head.appendChild(style);
};
const destroyTooltip = () => {
    if (tooltipShowTimeout) {
        clearTimeout(tooltipShowTimeout);
        tooltipShowTimeout = null;
    }
    if (tooltipHideTimeout) {
        clearTimeout(tooltipHideTimeout);
        tooltipHideTimeout = null;
    }
    if (activeTooltip) {
        activeTooltip.classList.remove('visible');
        const tip = activeTooltip;
        setTimeout(() => {
            if (tip && tip.parentNode && !tip.classList.contains('visible')) {
                tip.remove();
            }
        }, 160);
        activeTooltip = null;
    }
};
const hidePagePreviewTooltip = () => {
    if (tooltipShowTimeout) {
        clearTimeout(tooltipShowTimeout);
        tooltipShowTimeout = null;
    }
    if (tooltipHideTimeout) {
        clearTimeout(tooltipHideTimeout);
    }
    tooltipHideTimeout = setTimeout(() => {
        if (activeTooltip) {
            activeTooltip.classList.remove('visible');
            const tip = activeTooltip;
            setTimeout(() => {
                if (tip && tip.parentNode && !tip.classList.contains('visible')) {
                    tip.remove();
                }
            }, 160);
            activeTooltip = null;
        }
    }, 120);
};
const positionTooltip = (tooltip, anchorRect) => {
    const margin = 10;
    let left = anchorRect.left + anchorRect.width / 2 - TOOLTIP_WIDTH / 2;
    let top = anchorRect.bottom + margin;
    if (left < margin) left = margin;
    if (left + TOOLTIP_WIDTH > window.innerWidth - margin) {
        left = window.innerWidth - TOOLTIP_WIDTH - margin;
    }
    if (top + TOOLTIP_HEIGHT > window.innerHeight - margin) {
        top = anchorRect.top - TOOLTIP_HEIGHT - margin;
        if (top < margin) top = margin;
    }
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
};
const showPagePreviewTooltip = (anchor, href) => {
    ensureTooltipStyles();
    if (tooltipHideTimeout) {
        clearTimeout(tooltipHideTimeout);
        tooltipHideTimeout = null;
    }
    if (tooltipShowTimeout) {
        clearTimeout(tooltipShowTimeout);
        tooltipShowTimeout = null;
    }
    if (activeTooltip && activeTooltip.dataset.href === href) {
        activeTooltip.classList.add('visible');
        return;
    }
    if (activeTooltip) {
        activeTooltip.remove();
        activeTooltip = null;
    }
    tooltipShowTimeout = setTimeout(() => {
        const tooltip = document.createElement('div');
        tooltip.className = 'page-preview-tooltip';
        tooltip.dataset.href = href;
        const wrap = document.createElement('div');
        wrap.className = 'tooltip-preview-wrap';
        tooltip.appendChild(wrap);
        const loader = document.createElement('div');
        loader.className = 'tooltip-loader';
        loader.textContent = 'Načítavam náhľad…';
        wrap.appendChild(loader);
        const iframe = document.createElement('iframe');
        iframe.loading = 'lazy';
        iframe.referrerPolicy = 'no-referrer';
        iframe.title = `Náhľad stránky ${href}`;
        iframe.src = href;
        iframe.style.width = `${PREVIEW_VIEWPORT_WIDTH}px`;
        iframe.style.height = `${PREVIEW_VIEWPORT_HEIGHT}px`;
        iframe.addEventListener('load', () => {
            loader.remove();
            try {
                const doc = iframe.contentDocument || iframe.contentWindow.document;
                if (doc) {
                    const style = doc.createElement('style');
                    style.textContent = PREVIEW_HIDE_CSS;
                    doc.head.appendChild(style);
                }
            } catch (e) {
            }
        });
        wrap.appendChild(iframe);
        document.body.appendChild(tooltip);
        activeTooltip = tooltip;
        const rect = anchor.getBoundingClientRect();
        positionTooltip(tooltip, rect);
        requestAnimationFrame(() => tooltip.classList.add('visible'));
    }, TOOLTIP_DELAY_MS);
};
const renderPublicPageButtons = (pagesSnapshot) => {
    let container = document.getElementById('public-pages-buttons');
    if (!container) {
        container = document.createElement('div');
        container.id = 'public-pages-buttons';
        container.className = 'flex flex-wrap gap-3 my-4 justify-center';
        const messageElement = document.getElementById('registration-status-message');
        const heading =
            document.getElementById('tournament-title') ||
            document.querySelector('h1.tournament-title') ||
            Array.from(document.querySelectorAll('h1, h2')).find(el =>
                el.textContent.trim().toLowerCase().includes('slovak open handball')
            );
        if (messageElement && messageElement.parentNode) {
            messageElement.insertAdjacentElement('afterend', container);
        } else if (heading) {
            const datesContainer = document.getElementById('tournament-dates-display');
            if (datesContainer) {
                datesContainer.insertAdjacentElement('afterend', container);
            } else {
                heading.insertAdjacentElement('afterend', container);
            }
        } else {
            document.body.appendChild(container);
        }
    }
    const visibility = {};
    pagesSnapshot.forEach((pageDoc) => {
        const data = pageDoc.data();
        visibility[pageDoc.id] = data && data.visible === true;
    });
    const isPageVisible = (pageId) => {
        if (pageId === 'tables') {
            return visibility['matches'] === true;
        }
        if (pageId === 'teams') {
            return visibility['teams-in-groups'] === true;
        }
        if (pageId === 'statistics') {
            return visibility['rosters'] === true;
        }
        return visibility[pageId] === true;
    };
    container.innerHTML = '';
    const visiblePages = PAGE_BUTTON_DEFINITIONS.filter(def => isPageVisible(def.id));
    if (visiblePages.length === 0) {
        container.style.display = 'none';
        applyLoginButtonVisibility();
        return;
    }
    container.style.display = 'flex';
    const isLoggedIn = isReallyLoggedIn();
    const role = isLoggedIn && window.globalUserProfileData
        ? window.globalUserProfileData.role
        : null;
    const buttonColor = getButtonColorByRole(role);
    const hoverColor = getButtonHoverColorByRole(role);

    visiblePages.forEach(def => {
        const a = document.createElement('a');
        a.href = def.href;
        a.textContent = def.label;
        // Tailwind triedy pre tvar/typografiu, farba sa nastaví cez inline style
        a.className = 'inline-block px-5 py-2 rounded-lg text-white font-semibold shadow transition-colors duration-200';
        a.style.backgroundColor = buttonColor;
        a.dataset.pageHref = def.href;

        // Hover efekt – zosvetlená farba podľa roly (rovnaká logika ako v header.js)
        a.addEventListener('mouseenter', () => {
            a.style.backgroundColor = hoverColor;
            showPagePreviewTooltip(a, def.href);
        });
        a.addEventListener('mouseleave', () => {
            a.style.backgroundColor = buttonColor;
            hidePagePreviewTooltip();
        });
        a.addEventListener('focus', () => {
            a.style.backgroundColor = hoverColor;
            showPagePreviewTooltip(a, def.href);
        });
        a.addEventListener('blur', () => {
            a.style.backgroundColor = buttonColor;
            hidePagePreviewTooltip();
        });
        a.addEventListener('click', () => {
            destroyTooltip();
        });
        container.appendChild(a);
    });
    applyLoginButtonVisibility();
};
const applyRegistrationVisibility = () => {
    const messageElement = document.getElementById('registration-status-message');
    if (!messageElement) return;
    if (anyPagePublic) {
        messageElement.classList.add('hidden');
        messageElement.innerHTML = '';
        if (countdownIntervalId) {
            clearInterval(countdownIntervalId);
            countdownIntervalId = null;
        }
    } else {
        messageElement.classList.remove('hidden');
    }
};
const updateRegistrationStatusText = (dates) => {
    const messageElement = document.getElementById('registration-status-message');
    if (!messageElement) {
        return;
    }
    if (anyPagePublic) {
        messageElement.classList.add('hidden');
        messageElement.innerHTML = '';
        if (countdownIntervalId) {
            clearInterval(countdownIntervalId);
            countdownIntervalId = null;
        }
        return;
    }
    messageElement.classList.remove('hidden');
    if (!hasCategories) {
        messageElement.innerHTML = `
            <p class="text-red-600 font-semibold">Nie je možné sa zaregistrovať na turnaj Slovak Open Handball, pretože v systéme nie sú definované žiadne kategórie.</p>
        `;
        toggleRegistrationButton(false, 'no-categories');
        if (countdownIntervalId) {
            clearInterval(countdownIntervalId);
        }
        return;
    }
    if (!dates || !dates.registrationStartDate || !dates.registrationEndDate) {
        messageElement.innerHTML = `<p class="text-gray-600">Informácie o registrácii nie sú momentálne dostupné.</p>`;
        toggleRegistrationButton(false);
        if (countdownIntervalId) {
            clearInterval(countdownIntervalId);
        }
        return;
    }
    const now = new Date();
    const registrationStart = dates.registrationStartDate.toDate();
    const registrationEnd = dates.registrationEndDate.toDate();
    if (now < registrationStart) {
        messageElement.innerHTML = `
            <p>Registrácia sa spustí ${formatDate(dates.registrationStartDate)}</p>
            <p id="countdown-timer" class="font-semibold text-gray-700"></p>
        `;
        startCountdown(registrationStart);
        toggleRegistrationButton(false, 'start');
    } else if (now >= registrationStart && now <= registrationEnd) {
        messageElement.innerHTML = `
            <p class="text-green-600 font-semibold">Registrácia je spustená!</p>
            <p>Končí ${formatDate(dates.registrationEndDate)}</p>
            <p id="countdown-timer" class="font-semibold text-gray-700"></p>
        `;
        startCountdown(registrationEnd);
        toggleRegistrationButton(true);
    } else {
        messageElement.innerHTML = `
            <p class="text-red-600 font-semibold">Registrácia na turnaj je už ukončená.</p>
            <p>Registrácia bola ukončená ${formatDate(dates.registrationEndDate)}</p>
        `;
        toggleRegistrationButton(false, 'end');
    }
};
const startCountdown = (targetDate) => {
    if (countdownIntervalId) {
        clearInterval(countdownIntervalId);
    }
    const timerElement = document.getElementById('countdown-timer');
    if (!timerElement) return;
    countdownIntervalId = setInterval(() => {
        const now = new Date().getTime();
        const distance = targetDate.getTime() - now;
        const days = Math.floor(distance / (1000 * 60 * 60 * 24));
        const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((distance % (1000 * 60)) / 1000);
        if (distance < 0) {
            clearInterval(countdownIntervalId);
            timerElement.textContent = "Čas vypršal.";
            updateRegistrationStatusText(window.registrationDates);
        } else {
            timerElement.textContent = `Zostáva: ${days}d ${hours}h ${minutes}m ${seconds}s`;
        }
    }, 1000);
};
const toggleRegistrationButton = (isVisible, reason = '') => {
    const buttonWrapper = document.getElementById('tournament-registration-button-wrapper');
    if (buttonWrapper) {
        buttonWrapper.style.display = isVisible ? 'inline-block' : 'none';
    }
};
const applyLoginButtonVisibility = () => {
    const loginLink = document.getElementById('login-button-wrapper');
    if (!loginLink) return;
    const isLoggedIn = isReallyLoggedIn();
    if (isLoggedIn) {
        if (typeof updateLoginButton === 'function') {
            updateLoginButton(true);
        } else {
            loginLink.style.display = 'inline-block';
        }
        return;
    }
    const container = document.getElementById('public-pages-buttons');
    const hasVisibleButtons = container && container.style.display !== 'none' &&
        container.querySelectorAll('a').length > 0;
    if (hasVisibleButtons) {
        loginLink.style.display = 'none';
    } else {
        if (typeof updateLoginButton === 'function') {
            updateLoginButton(false);
        } else {
            loginLink.style.display = 'inline-block';
        }
    }
};
const updateLoginButton = (isLoggedIn) => {
    const loginLink = document.getElementById('login-button-wrapper');
    const loginButton = document.getElementById('login-button');
    if (!loginLink || !loginButton) return;
    if (isLoggedIn) {
        loginLink.href = 'logged-in-my-data';
        loginButton.textContent = 'Moja zóna';
        const userRole = window.globalUserProfileData ? window.globalUserProfileData.role : null;
        const roleColor = getRoleColor(userRole);
        loginButton.classList.remove('bg-blue-500', 'hover:bg-blue-600');
        loginButton.style.backgroundColor = roleColor;
        loginButton.style.borderColor = roleColor;
        loginLink.style.display = 'inline-block';
    } else {
        loginLink.href = 'login';
        loginButton.textContent = 'Prihlásenie';
        loginButton.classList.add('bg-blue-500', 'hover:bg-blue-600');
        loginButton.style.backgroundColor = '';
        loginButton.style.borderColor = '';
        const pagesContainer = document.getElementById('public-pages-buttons');
        const hasVisiblePages = pagesContainer &&
            pagesContainer.style.display !== 'none' &&
            pagesContainer.querySelectorAll('a').length > 0;
        loginLink.style.display = hasVisiblePages ? 'none' : 'inline-block';
    }
};
const getRoleColor = (role) => {
    const defaultColor = '#4299E1';
    switch (role) {
        case 'admin':
            return '#47b3ff';
        case 'hall':
            return '#b06835';
        case 'club':
            return '#9333EA';
        case 'volunteer':
            return '#FFAC1C';
        default:
            return defaultColor;
    }
};
const toggleLoggedInMessage = (isLoggedIn, userProfileData) => {
    const loggedInMessage = document.getElementById('logged-in-message');
    if (loggedInMessage) {
        if (isLoggedIn && userProfileData && userProfileData.role !== 'anonymous') {
            const userName = `${userProfileData.firstName || ''} ${userProfileData.lastName || ''}`.trim();
            if (userName) {
                loggedInMessage.textContent = `Vitajte, ${userName}!`;
            } else {
                loggedInMessage.textContent = `Vitajte!`;
            }
            loggedInMessage.classList.remove('hidden');
        } else {
            loggedInMessage.classList.add('hidden');
        }
    }
};
const setupRegistrationDataListener = () => {
    try {
        if (!window.db) {
            return;
        }
        const categoriesDocRef = doc(window.db, "settings", "categories");
        onSnapshot(categoriesDocRef, (docSnap) => {
            if (docSnap.exists()) {
                const categories = docSnap.data();
                hasCategories = Object.keys(categories).length > 0;
            } else {
                hasCategories = false;
            }
            updateRegistrationStatusAndButtons();
        }, (error) => {
            hasCategories = false;
            updateRegistrationStatusAndButtons();
        });
        const registrationDocRef = doc(window.db, "settings", "registration");
        onSnapshot(registrationDocRef, (docSnap) => {
            if (docSnap.exists()) {
                window.registrationDates = docSnap.data();
                logAllDatesFromData(window.registrationDates, 'settings/registration');
                renderTournamentDates(window.registrationDates);
            } else {
                window.registrationDates = null;
                renderTournamentDates(null);
            }
            updateRegistrationStatusAndButtons();
        }, (error) => {
            window.registrationDates = null;
            console.error('Chyba pri načítaní settings/registration:', error);
            renderTournamentDates(null);
            updateRegistrationStatusAndButtons();
        });
        const pagesRef = collection(window.db, "pages");
        onSnapshot(pagesRef, (snapshot) => {
            let anyPublic = false;
            snapshot.forEach((pageDoc) => {
                if (EXCLUDED_PAGES_FROM_HIDING.includes(pageDoc.id)) return;
                const data = pageDoc.data();
                if (data && data.visible === true) {
                    anyPublic = true;
                }
            });
            anyPagePublic = anyPublic;
            renderPublicPageButtons(snapshot);
            updateRegistrationStatusAndButtons();
        }, (error) => {
            console.error('Chyba pri načítaní kolekcie pages:', error);
            anyPagePublic = false;
            renderPublicPageButtons({ forEach: () => {} });
            updateRegistrationStatusAndButtons();
        });
    } catch (error) {
        console.error('Chyba v setupRegistrationDataListener:', error);
    }
};
const updateRegistrationStatusAndButtons = () => {
    const mainHeader = document.getElementById('header-placeholder')?.querySelector('header');
    if (mainHeader) {
        mainHeader.classList.remove('invisible');
    }
    const isLoggedIn = isReallyLoggedIn();
    if (isLoggedIn) {
        toggleLoggedInMessage(true, window.globalUserProfileData);
        toggleRegistrationButton(false);
        const messageElement = document.getElementById('registration-status-message');
        if (messageElement) messageElement.classList.add('hidden');
    } else {
        toggleLoggedInMessage(false);
        updateRegistrationStatusText(window.registrationDates);
    }
    updateLoginButton(isLoggedIn);
};
window.addEventListener('globalDataUpdated', () => {
    setupRegistrationDataListener();
});
window.addEventListener('scroll', () => {
    if (activeTooltip) {
        destroyTooltip();
    }
}, { passive: true });
window.addEventListener('resize', () => {
    if (activeTooltip) {
        destroyTooltip();
    }
});
