// logged-in-add-categories.js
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
    arrayUnion
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import {
    getAuth
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
function showLocalNotification(message, type = 'success') {
    let notificationElement = document.getElementById('local-notification');
    if (!notificationElement) {
        notificationElement = document.createElement('div');
        notificationElement.id = 'local-notification';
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
}
const getModalButtonClasses = (originalBgColorClass, disabledState) => {
    const baseClasses = 'py-2 px-4 rounded-lg transition-colors duration-200';
    const colorMatch = originalBgColorClass.match(/bg-(.+)-(\d+)/);
    if (disabledState && colorMatch) {
        const colorName = colorMatch[1];
        const colorShade = colorMatch[2];
        return `${baseClasses} bg-white border border-${colorName}-${colorShade} text-${colorName}-${colorShade} opacity-50 cursor-not-allowed hover:cursor-not-allowed`;
    } else {
        if (originalBgColorClass.includes('bg-gray-')) {
            return `${baseClasses} ${originalBgColorClass} ${originalBgColorClass.replace('bg-', 'hover:bg-')} text-gray-800`;
        } else {
            return `${baseClasses} ${originalBgColorClass} ${originalBgColorClass.replace('bg-', 'hover:bg-')} text-white`;
        }
    }
};
const getTableButtonClasses = (originalBgColorClass, disabledState) => {
    const baseClasses = 'py-1 px-3 rounded-lg text-sm transition-colors duration-200';
    const colorMatch = originalBgColorClass.match(/bg-(.+)-(\d+)/);
    if (disabledState && colorMatch) {
        const colorName = colorMatch[1];
        const colorShade = colorMatch[2];
        return `${baseClasses} bg-white border border-${colorName}-${colorShade} text-${colorName}-${colorShade} opacity-50 cursor-not-allowed hover:cursor-not-allowed`;
    } else {
        const hoverBgClass = originalBgColorClass.replace('bg-', 'hover:bg-');
        return `${baseClasses} ${originalBgColorClass} ${hoverBgClass} text-white`;
    }
};
function AddCategoryModal({
    show,
    onClose,
    onAddCategory,
    loading
}) {
    const [newCategoryName, setNewCategoryName] = React.useState('');
    React.useEffect(() => {
        if (show) {
            setNewCategoryName('');
        }
    }, [show]);
    if (!show) return null;
    const handleSubmit = async () => {
        if (newCategoryName.trim() === '') {
            showLocalNotification("Prosím vyplňte názov kategórie.", 'error');
            return;
        }
        const success = await onAddCategory(newCategoryName);
        if (success) {
            onClose();
        }
    };
    const isDisabled = loading || newCategoryName.trim() === '';
    return React.createElement(
        'div', {
            className: 'fixed inset-0 bg-gray-600 bg-opacity-50 flex justify-center items-center z-50'
        },
        React.createElement(
            'div', {
                className: 'bg-white p-6 rounded-lg shadow-xl max-w-sm w-full'
            },
            React.createElement('h2', {
                className: 'text-xl font-bold mb-4'
            }, 'Pridať novú kategóriu'),
            React.createElement(
                'div', {
                    className: 'mb-4'
                },
                React.createElement('label', {
                    className: 'block text-gray-700 text-sm font-bold mb-2',
                    htmlFor: 'new-category-name'
                }, 'Názov kategórie'),
                React.createElement('input', {
                    type: 'text',
                    id: 'new-category-name',
                    className: 'shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500',
                    value: newCategoryName,
                    onChange: (e) => setNewCategoryName(e.target.value),
                    required: true,
                    disabled: loading,
                })
            ),
            React.createElement(
                'div', {
                    className: 'flex justify-end space-x-4'
                },
                React.createElement(
                    'button', {
                        onClick: onClose,
                        className: getModalButtonClasses('bg-gray-300', loading),
                        disabled: loading,
                    },
                    'Zrušiť'
                ),
                React.createElement(
                    'button', {
                        onClick: handleSubmit,
                        className: getModalButtonClasses('bg-blue-500', isDisabled),
                        disabled: isDisabled,
                    },
                    loading ? 'Ukladám...' : 'Pridať'
                )
            )
        )
    );
}
function EditCategoryModal({
    show,
    onClose,
    onSaveCategory,
    loading,
    category,
    existingCategories
}) {
    const [editedCategoryName, setEditedCategoryName] = React.useState(category ? category.name : '');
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
        return existingCategories.some(cat =>
            cat.id !== currentCategoryId &&
            cat.name.toLowerCase() === trimmedName
        );
    }, [editedCategoryName, existingCategories, category]);
    if (!show || !category) return null;
    const handleSubmit = () => {
        if (editedCategoryName.trim() === '') {
            showLocalNotification("Prosím vyplňte názov kategórie.", 'error');
            return;
        }
        onSaveCategory(category.id, editedCategoryName);
    };
    const isDisabled = loading || editedCategoryName.trim() === '' || categoryExists;
    return React.createElement(
        'div', {
            className: 'fixed inset-0 bg-gray-600 bg-opacity-50 flex justify-center items-center z-50'
        },
        React.createElement(
            'div', {
                className: 'bg-white p-6 rounded-lg shadow-xl max-w-sm w-full'
            },
            React.createElement('h2', {
                className: 'text-xl font-bold mb-4'
            }, `Upraviť kategóriu: ${category.name}`),
            React.createElement(
                'div', {
                    className: 'mb-4'
                },
                React.createElement('label', {
                    className: 'block text-gray-700 text-sm font-bold mb-2',
                    htmlFor: 'edit-category-name'
                }, 'Nový názov kategórie'),
                React.createElement('input', {
                    type: 'text',
                    id: 'edit-category-name',
                    className: 'shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500',
                    value: editedCategoryName,
                    onChange: (e) => setEditedCategoryName(e.target.value),
                    required: true,
                    disabled: loading,
                }),
                categoryExists && React.createElement(
                    'p', {
                        className: 'text-red-500 text-xs italic mt-2'
                    },
                    `Kategória s názvom ${editedCategoryName.trim()} už existuje. Zvoľte iný názov.`
                )
            ),
            React.createElement(
                'div', {
                    className: 'flex justify-end space-x-4'
                },
                React.createElement(
                    'button', {
                        onClick: onClose,
                        className: getModalButtonClasses('bg-gray-300', loading),
                        disabled: loading,
                    },
                    'Zrušiť'
                ),
                React.createElement(
                    'button', {
                        onClick: handleSubmit,
                        className: getModalButtonClasses('bg-blue-500', isDisabled),
                        disabled: isDisabled,
                    },
                    loading ? 'Ukladám...' : 'Uložiť zmeny'
                )
            )
        )
    );
}
function ConfirmationModal({
    show,
    message,
    onConfirm,
    onCancel,
    loading
}) {
    if (!show) return null;
    return React.createElement(
        'div', {
            className: 'fixed inset-0 bg-gray-600 bg-opacity-50 flex justify-center items-center z-50'
        },
        React.createElement(
            'div', {
                className: 'bg-white p-6 rounded-lg shadow-xl max-w-sm w-full'
            },
            React.createElement('h2', {
                className: 'text-xl font-bold mb-4 text-center'
            }, 'Potvrdenie'),
            React.createElement('p', {
                className: 'mb-6 text-center'
            }, message),
            React.createElement(
                'div', {
                    className: 'flex justify-center space-x-4'
                },
                React.createElement(
                    'button', {
                        onClick: onCancel,
                        className: getModalButtonClasses('bg-gray-300', loading),
                        disabled: loading,
                    },
                    'Zrušiť'
                ),
                React.createElement(
                    'button', {
                        onClick: onConfirm,
                        className: getModalButtonClasses('bg-red-500', loading),
                        disabled: loading,
                    },
                    loading ? 'Potvrdzujem...' : 'Potvrdiť'
                )
            )
        )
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
    const [showEditCategoryModal, setShowEditCategoryModal] = React.useState(false);
    const [categoryToEdit, setCategoryToEdit] = React.useState(null);
    const [showConfirmDeleteModal, setShowConfirmDeleteModal] = React.useState(false);
    const [categoryToDelete, setCategoryToDelete] = React.useState(null);
    const [registrationStartDate, setRegistrationStartDate] = React.useState(null);
    const [privateData, setPrivateData] = React.useState({});
    const [currentTime, setCurrentTime] = React.useState(new Date());
    const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
    React.useEffect(() => {
        const unsubscribeAuth = auth.onAuthStateChanged(currentUser => {
            setUser(currentUser);
            setIsAuthReady(true);
            if (!currentUser) {
                window.location.href = 'login';
            }
        });
        const handleGlobalDataUpdated = (event) => {
            setUserProfileData(event.detail);
            if (window.hideGlobalLoader) {
                window.hideGlobalLoader();
            }
        };
        window.addEventListener('globalDataUpdated', handleGlobalDataUpdated);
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
            window.removeEventListener('globalDataUpdated', handleGlobalDataUpdated);
        };
    }, []);
    React.useEffect(() => {
        let unsubscribeUserDoc;
        if (user && db && isAuthReady) {
            setLoading(true);
            try {
                const userDocRef = doc(db, 'users', user.uid);
                unsubscribeUserDoc = onSnapshot(userDocRef, docSnapshot => {
                    if (docSnapshot.exists()) {
                        const userData = docSnapshot.data();
                        setUserProfileData(userData);
                        setLoading(false);
                        if (userData.role !== 'admin') {
                            window.location.href = 'logged-in-my-data';
                        }
                    } else {
                        if (typeof showLocalNotification === 'function') {
                            showLocalNotification("Chyba: Používateľský profil sa nenašiel. Skúste sa prosím znova prihlásiť.", 'error');
                        }
                        setLoading(false);
                        auth.signOut();
                        setUser(null);
                        setUserProfileData(null);
                    }
                }, error => {
                    if (typeof showLocalNotification === 'function') {
                        showLocalNotification(`Chyba pri načítaní používateľských dát: ${error.message}`, 'error');
                    }
                    setLoading(false);
                    auth.signOut();
                    setUser(null);
                    setUserProfileData(null);
                });
            } catch (e) {
                if (typeof showLocalNotification === 'function') {
                    showLocalNotification(`Chyba pri nastavovaní poslucháča pre používateľské dáta: ${e.message}`, 'error');
                }
                setLoading(false);
                auth.signOut();
                setUser(null);
                setUserProfileData(null);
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
            const privateDocRef = doc(db, 'usersprivate', user.uid);
            unsubscribePrivate = onSnapshot(privateDocRef, (docSnap) => {
                if (docSnap.exists()) {
                    setPrivateData(docSnap.data());
                } else {
                    setPrivateData({});
                }
            }, (error) => {
                setPrivateData({});
            });
        }
        return () => {
            if (unsubscribePrivate) unsubscribePrivate();
        };
    }, [user, db, isAuthReady]);
    React.useEffect(() => {
        let unsubscribeRegistration;
        if (db) {
            const registrationDocRef = doc(db, 'settings', 'registration');
            unsubscribeRegistration = onSnapshot(registrationDocRef, (docSnapshot) => {
                if (docSnapshot.exists()) {
                    const data = docSnapshot.data();
                    if (data.registrationStartDate) {
                        setRegistrationStartDate(data.registrationStartDate);
                    } else {
                        setRegistrationStartDate(null);
                    }
                } else {
                    setRegistrationStartDate(null);
                }
            }, (error) => {
                showLocalNotification(`Chyba pri načítaní dátumu registrácie: ${error.message}`, 'error');
                setRegistrationStartDate(null);
            });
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
        if (!registrationStartDate || typeof registrationStartDate.seconds === 'undefined') {
            return false;
        }
        const startDate = new Date(registrationStartDate.seconds * 1000);
        const isDisabled = currentTime >= startDate;
        return isDisabled;
    }, [registrationStartDate, currentTime]);
    const getCategoriesDocRef = React.useCallback(() => {
        if (!db) return null;
        return doc(db, 'settings', 'categories');
    }, [db]);
    React.useEffect(() => {
        let unsubscribeCategories;
        const categoriesDocRef = getCategoriesDocRef();
        if (db && userProfileData && userProfileData.role === 'admin' && categoriesDocRef) {
            setLoading(true);
            try {
                unsubscribeCategories = onSnapshot(categoriesDocRef, docSnapshot => {
                    if (docSnapshot.exists()) {
                        const data = docSnapshot.data();
                        let fetchedCategories = Object.entries(data).map(([id, categoryValue]) => {
                            let name = '';
                            if (typeof categoryValue === 'object' && categoryValue !== null && categoryValue.name) {
                                name = categoryValue.name;
                            } else if (typeof categoryValue === 'string') {
                                name = categoryValue;
                            } else {
                                name = `Neznáma kategória (${id})`;
                            }
                            return {
                                id,
                                name
                            };
                        });
                        fetchedCategories.sort((a, b) => {
                            const nameA = a.name.toLowerCase();
                            const nameB = b.name.toLowerCase();
                            const numA = parseFloat(nameA);
                            const numB = parseFloat(nameB);
                            if (!isNaN(numA) && !isNaN(numB)) {
                                return numA - numB;
                            }
                            if (nameA < nameB) return -1;
                            if (nameA > nameB) return 1;
                            return 0;
                        });
                        setCategories(fetchedCategories);
                    } else {
                        setCategories([]);
                    }
                    setLoading(false);
                }, error => {
                    if (typeof showLocalNotification === 'function') {
                        showLocalNotification(`Chyba pri načítaní kategórií: ${error.message}`, 'error');
                    }
                    setLoading(false);
                });
            } catch (e) {
                if (typeof showLocalNotification === 'function') {
                    showLocalNotification(`Chyba pri nastavovaní poslucháča pre kategórie: ${e.message}`, 'error');
                }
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
        if (!db) {
            return;
        }
        try {
            const notificationsCollectionRef = collection(db, 'notifications');
            const userEmail = privateData?.email || '';
            const currentTimestamp = new Date().toISOString();
            const changesToAdd = [];
            if (notificationData.type === 'create') {
                const {
                    newCategoryName
                } = notificationData.data;
                changesToAdd.push(`Vytvorenie kategórie: '''${newCategoryName}'`);
            } else if (notificationData.type === 'edit') {
                const {
                    originalCategoryName,
                    newCategoryName
                } = notificationData.data;
                if (originalCategoryName !== newCategoryName) {
                    changesToAdd.push(`Zmena názvu kategórie: z '${originalCategoryName}' na '${newCategoryName}'`);
                }
            } else if (notificationData.type === 'delete') {
                changesToAdd.push(
                    `Zmazanie kategórie: '''${notificationData.data.categoryName}'`
                );
            }
            if (changesToAdd.length > 0) {
                await addDoc(notificationsCollectionRef, {
                    userEmail: userEmail,
                    timestamp: currentTimestamp,
                    changes: arrayUnion(...changesToAdd)
                });
            }
        } catch (e) {
            if (typeof showLocalNotification === 'function') {
                showLocalNotification(`Chyba pri ukladaní notifikácie pre administrátorov: ${e.message}`, 'error');
            }
        }
    };
    const handleAddCategorySubmit = async (categoryName) => {
        if (!db || !user || !userProfileData || userProfileData.role !== 'admin') {
            if (typeof showLocalNotification === 'function') {
                showLocalNotification("Nemáte oprávnenie na pridanie kategórie.", 'error');
            }
            return false;
        }
        const trimmedCategoryName = categoryName.trim();
        if (trimmedCategoryName === '') {
            if (typeof showLocalNotification === 'function') {
                showLocalNotification("Názov kategórie nemôže byť prázdny.", 'error');
            }
            return false;
        }
        setLoading(true);
        try {
            const categoriesDocRef = getCategoriesDocRef();
            if (!categoriesDocRef) {
                throw new Error("Referencia na dokument kategórií nie je k dispozícii.");
            }
            const docSnapshot = await getDoc(categoriesDocRef);
            const currentCategoriesData = docSnapshot.exists() ? docSnapshot.data() : {};
            if (Object.values(currentCategoriesData).some(cat =>
                    (typeof cat === 'object' && cat !== null && cat.name || '').toLowerCase() === trimmedCategoryName.toLowerCase()
                )) {
                if (typeof showLocalNotification === 'function') {
                    showLocalNotification(`Kategória s názvom ${trimmedCategoryName} už existuje. Zvoľte iný názov.`, 'error');
                }
                setLoading(false);
                return false;
            }
            const newFieldId = doc(collection(db, 'settings')).id;
            await setDoc(categoriesDocRef, {
                [newFieldId]: {
                    name: trimmedCategoryName
                }
            }, {
                merge: true
            });
            if (typeof showLocalNotification === 'function') {
                showLocalNotification(`Kategória s názvom ${trimmedCategoryName} pridaná.`, 'success');
            }
            const userEmail = privateData?.email || user.email || '';
            await sendAdminNotification({
                type: 'create',
                data: {
                    newCategoryName: trimmedCategoryName,
                    userEmail: userEmail
                }
            });
            return true;
        } catch (e) {
            if (typeof showLocalNotification === 'function') {
                showLocalNotification(`Chyba pri pridávaní kategórie: ${e.message}`, 'error');
            }
            return false;
        } finally {
            setLoading(false);
        }
    };
    const handleEditCategorySubmit = async (categoryId, newName) => {
        if (!db || !user || !userProfileData || userProfileData.role !== 'admin') {
            if (typeof showLocalNotification === 'function') {
                showLocalNotification("Nemáte oprávnenie na úpravu kategórie.", 'error');
            }
            return;
        }
        const trimmedNewName = newName.trim();
        if (trimmedNewName === '') {
            if (typeof showLocalNotification === 'function') {
                showLocalNotification("Názov kategórie nemôže byť prázdny.", 'error');
            }
            return;
        }
        setLoading(true);
        try {
            const categoriesDocRef = getCategoriesDocRef();
            if (!categoriesDocRef) {
                throw new Error("Referencia na dokument kategórií nie je k dispozícii.");
            }
            const docSnapshot = await getDoc(categoriesDocRef);
            const currentCategoriesData = docSnapshot.exists() ? docSnapshot.data() : {};
            if (Object.entries(currentCategoriesData).some(([id, catData]) =>
                    (typeof catData === 'object' && catData !== null && catData.name || '').toLowerCase() === trimmedNewName.toLowerCase() &&
                    id !== categoryId
                )) {
                if (typeof showLocalNotification === 'function') {
                    showLocalNotification(`Kategória s názvom ${trimmedNewName} už existuje. Zvoľte iný názov.`, 'error');
                }
                setLoading(false);
                return;
            }
            const originalCategoryData = currentCategoriesData[categoryId];
            const originalCategoryName = originalCategoryData.name;
            await setDoc(categoriesDocRef, {
                [categoryId]: {
                    name: trimmedNewName
                }
            }, {
                merge: true
            });
            if (typeof showLocalNotification === 'function') {
                showLocalNotification("Kategória aktualizovaná!", 'success');
            }
            setShowEditCategoryModal(false);
            setCategoryToEdit(null);
            const userEmail = privateData?.email || user.email || '';
            await sendAdminNotification({
                type: 'edit',
                data: {
                    originalCategoryName: originalCategoryName,
                    newCategoryName: trimmedNewName,
                    userEmail: userEmail
                }
            });
        } catch (e) {
            if (typeof showLocalNotification === 'function') {
                showLocalNotification(`Chyba pri aktualizácii kategórie: ${e.message}`, 'error');
            }
        } finally {
            setLoading(false);
        }
    };
    const confirmDeleteCategory = (category) => {
        setCategoryToDelete(category);
        setShowConfirmDeleteModal(true);
    };
    const handleDeleteCategory = async () => {
        if (!db || !user || !userProfileData || userProfileData.role !== 'admin' || !categoryToDelete) {
            if (typeof showLocalNotification === 'function') {
                showLocalNotification("Nemáte oprávnenie na zmazanie kategórie alebo kategória nie je vybraná.", 'error');
            }
            return;
        }
        setLoading(true);
        setShowConfirmDeleteModal(false);
        try {
            const categoriesDocRef = getCategoriesDocRef();
            if (!categoriesDocRef) {
                throw new Error("Referencia na dokument kategórií nie je k dispozícii.");
            }
            await setDoc(categoriesDocRef, {
                [categoryToDelete.id]: deleteField()
            }, {
                merge: true
            });
            if (typeof showLocalNotification === 'function') {
                showLocalNotification(`Kategória ${categoryToDelete.name} bola zmazaná.`, 'success');
            }
            setCategoryToDelete(null);
            const userEmail = privateData?.email || user.email || '';
            await sendAdminNotification({
                type: 'delete',
                data: {
                    categoryName: categoryToDelete.name,
                    userEmail: userEmail
                }
            });
        } catch (e) {
            if (typeof showLocalNotification === 'function') {
                showLocalNotification(`Chyba pri mazaní kategórie: ${e.message}`, 'error');
            }
        } finally {
            setLoading(false);
        }
    };
    if (!isAuthReady || !userProfileData) {
        return null;
    }
    return React.createElement(
        'div', {
            className: 'min-h-screen bg-gray-100 flex flex-col items-center font-inter overflow-y-auto'
        },
        React.createElement(AddCategoryModal, {
            show: showAddCategoryModal,
            onClose: () => {
                setShowAddCategoryModal(false);
            },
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
            message: categoryToDelete ? `Naozaj chcete zmazať kategóriu ${categoryToDelete.name}? Táto akcia je nevratná.` : '',
            onConfirm: handleDeleteCategory,
            onCancel: () => {
                setShowConfirmDeleteModal(false);
                setCategoryToDelete(null);
            },
            loading: loading,
        }),
        React.createElement(
            'div', {
                className: 'w-full max-w-3xl p-4'
            },
            React.createElement(
                'div', {
                    className: 'bg-white p-8 rounded-lg shadow-xl w-full'
                },
                React.createElement('h1', {
                        className: 'text-3xl font-bold text-center text-gray-800 mb-6'
                    },
                    'Vytvorenie kategórií'
                ),
                categories.length === 0 && !loading ? (
                    React.createElement('p', {
                        className: 'text-center text-gray-600'
                    }, 'Zatiaľ neboli vytvorené žiadne kategórie.')
                ) : (
                    React.createElement(
                        'div', {
                            className: 'overflow-x-auto'
                        },
                        React.createElement(
                            'table', {
                                className: 'min-w-full bg-white rounded-lg shadow-md'
                            },
                            React.createElement(
                                'thead',
                                null,
                                React.createElement(
                                    'tr', {
                                        className: 'w-full bg-gray-200 text-gray-600 uppercase text-sm leading-normal'
                                    },
                                    React.createElement('th', {
                                        scope: 'col',
                                        className: 'py-3 px-6 text-left'
                                    }, 'Názov kategórie'),
                                    React.createElement('th', {
                                        scope: 'col',
                                        className: 'py-3 px-6 text-center'
                                    }, 'Akcie')
                                )
                            ),
                            React.createElement(
                                'tbody', {
                                    className: 'text-gray-600 text-sm font-light'
                                },
                                categories.map((cat) => (
                                    React.createElement(
                                        'tr', {
                                            key: cat.id,
                                            className: 'border-b border-gray-200 hover:bg-gray-100'
                                        },
                                        React.createElement('td', {
                                            className: 'py-3 px-6 text-left whitespace-nowrap'
                                        }, cat.name),
                                        React.createElement(
                                            'td', {
                                                className: 'py-3 px-6 text-center'
                                            },
                                            React.createElement(
                                                'div', {
                                                    className: 'flex item-center justify-center space-x-2'
                                                },
                                                React.createElement(
                                                    'button', {
                                                        onClick: () => {
                                                            setCategoryToEdit(cat);
                                                            setShowEditCategoryModal(true);
                                                        },
                                                        className: getTableButtonClasses('bg-yellow-500', loading || areAllButtonsDisabledByDate),
                                                        disabled: loading || areAllButtonsDisabledByDate,
                                                    },
                                                    'Upraviť'
                                                ),
                                                React.createElement(
                                                    'button', {
                                                        onClick: () => confirmDeleteCategory(cat),
                                                        className: getTableButtonClasses('bg-red-500', loading || areAllButtonsDisabledByDate),
                                                        disabled: loading || areAllButtonsDisabledByDate,
                                                    },
                                                    'Zmazať'
                                                )
                                            )
                                        )
                                    )
                                ))
                            )
                        )
                    )
                )
            )
        ),
        React.createElement(
            'button', {
                className: `fixed bottom-4 right-4 h-14 w-14 flex items-center justify-center rounded-full text-2xl shadow-lg transition-colors duration-200 z-50 ${
            (loading || areAllButtonsDisabledByDate)
              ? 'bg-white border border-green-500 text-green-500 opacity-50 cursor-not-allowed hover:cursor-not-allowed'
              : 'bg-green-500 hover:bg-green-600 text-white'
        }`,
                onClick: () => setShowAddCategoryModal(true),
                disabled: loading || areAllButtonsDisabledByDate,
            },
            '+'
        )
    );
}
window.AddCategoriesApp = AddCategoriesApp;
