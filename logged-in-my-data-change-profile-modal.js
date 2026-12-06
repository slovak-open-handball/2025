// logged-in-my-data-change-profile-modal.js
import {
    getAuth,
    EmailAuthProvider,
    reauthenticateWithCredential,
    verifyBeforeUpdateEmail,
    updatePassword,
    signOut
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
    doc,
    getFirestore,
    updateDoc,
    setDoc,
    collection,
    addDoc
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import {
    countryDialCodes
} from "./countryDialCodes.js";
const {
    useState,
    useEffect,
    useRef
} = React;
const lightenColor = (hex, percent) => {
    let r = parseInt(hex.slice(1, 3), 16),
        g = parseInt(hex.slice(3, 5), 16),
        b = parseInt(hex.slice(5, 7), 16);
    r = Math.min(255, r + (255 - r) * (percent / 100));
    g = Math.min(255, g + (255 - g) * (percent / 100));
    b = Math.min(255, b + (255 - b) * (percent / 100));
    return `#${(Math.round(r)).toString(16).padStart(2, '0')}${(Math.round(g)).toString(16).padStart(2, '0')}${(Math.round(b)).toString(16).padStart(2, '0')}`;
};
export const PasswordInput = ({
    id,
    label,
    value,
    onChange,
    placeholder,
    showPassword,
    toggleShowPassword,
    disabled,
    roleColor
}) => {
    const EyeIcon = React.createElement(
        'svg', {
            className: 'h-5 w-5 text-gray-500',
            fill: 'none',
            viewBox: '0 0 24 24',
            stroke: 'currentColor'
        },
        React.createElement('path', {
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            strokeWidth: '2',
            d: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z'
        }),
        React.createElement('path', {
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            strokeWidth: '2',
            d: 'M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z'
        })
    );
    const EyeOffIcon = React.createElement(
        'svg', {
            className: 'h-5 w-5 text-gray-500',
            fill: 'none',
            viewBox: '0 0 24 24',
            stroke: 'currentColor'
        },
        React.createElement('path', {
            fill: 'currentColor',
            stroke: 'none',
            d: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z'
        }),
        React.createElement('path', {
            fill: 'none',
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            strokeWidth: '2',
            d: 'M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z'
        }),
        React.createElement('line', {
            x1: '21',
            y1: '3',
            x2: '3',
            y2: '21',
            stroke: 'currentColor',
            strokeWidth: '2'
        })
    );
    return React.createElement(
        'div', {
            className: 'mb-4'
        },
        React.createElement(
            'label', {
                htmlFor: id,
                className: 'block text-gray-700 text-sm font-bold mb-2'
            },
            label
        ),
        React.createElement(
            'div', {
                className: 'relative'
            },
            React.createElement('input', {
                type: showPassword ? 'text' : 'password',
                id: id,
                name: id,
                value: value,
                onChange: onChange,
                placeholder: placeholder,
                disabled: disabled,
                className: `focus:outline-none shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight`,
                style: {
                    borderColor: roleColor,
                    boxShadow: 'none',
                    cursor: disabled ? 'not-allowed' : 'text'
                }
            }),
            React.createElement(
                'button', {
                    type: 'button',
                    onClick: toggleShowPassword,
                    className: 'absolute inset-y-0 right-0 pr-3 flex items-center text-sm leading-5',
                    disabled: disabled,
                    style: {
                        color: roleColor,
                        cursor: disabled ? 'not-allowed' : 'pointer'
                    }
                },
                showPassword ? EyeOffIcon : EyeIcon
            )
        )
    );
};
const DialCodeModal = ({
    show,
    onClose,
    onSelect,
    selectedDialCode,
    roleColor
}) => {
    const [filter, setFilter] = useState('');
    const modalRef = useRef(null);
    const sortedCodes = [...countryDialCodes].sort((a, b) => a.name.localeCompare(b.name, 'sk', {
        sensitivity: 'base'
    }));
    const filteredCodes = sortedCodes.filter(c =>
        (c.name && c.name.toLowerCase().includes(filter.toLowerCase())) ||
        (c.dialCode && c.dialCode.toLowerCase().includes(filter.toLowerCase()))
    );
    useEffect(() => {
        const handleOutsideClick = (event) => {
            if (modalRef.current && !modalRef.current.contains(event.target)) {
                onClose();
            }
        };
        if (show) {
            document.addEventListener('mousedown', handleOutsideClick);
        }
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
        };
    }, [show, onClose]);
    if (!show) return null;
    const lighterRoleColor = lightenColor(roleColor, 80);
    return ReactDOM.createPortal(
        React.createElement(
            'div', {
                className: 'fixed inset-0 bg-gray-900 bg-opacity-50 flex items-center justify-center z-[10001] p-4'
            },
            React.createElement(
                'div', {
                    className: 'bg-white rounded-xl shadow-xl w-full max-w-sm max-h-[80vh] overflow-y-auto flex flex-col',
                    ref: modalRef
                },
                React.createElement(
                    'div', {
                        className: 'p-4 border-b border-gray-200 sticky top-0 bg-white z-10'
                    },
                    React.createElement(
                        'div', {
                            className: 'flex justify-between items-center'
                        },
                        React.createElement('h3', {
                            className: 'text-xl font-bold text-gray-800'
                        }, 'Vybrať predvoľbu'),
                        React.createElement(
                            'button', {
                                onClick: onClose,
                                className: 'text-gray-500 hover:text-gray-700'
                            },
                            React.createElement('svg', {
                                    className: 'h-6 w-6',
                                    fill: 'none',
                                    viewBox: '0 0 24 24',
                                    stroke: 'currentColor'
                                },
                                React.createElement('path', {
                                    strokeLinecap: 'round',
                                    strokeLinejoin: 'round',
                                    strokeWidth: '2',
                                    d: 'M6 18L18 6M6 6l12 12'
                                })
                            )
                        )
                    ),
                    React.createElement('input', {
                        type: 'text',
                        placeholder: 'Hľadať krajinu alebo kód...',
                        value: filter,
                        onChange: (e) => setFilter(e.target.value),
                        className: 'mt-3 w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-transparent',
                        style: {
                            borderColor: roleColor,
                            boxShadow: 'none'
                        }
                    })
                ),
                React.createElement(
                    'div', {
                        className: 'p-4 overflow-y-auto h-full'
                    },
                    React.createElement(
                        'ul', {
                            className: 'divide-y divide-gray-200'
                        },
                        filteredCodes.length > 0 ? (
                            filteredCodes.map((country, index) =>
                                React.createElement(
                                    'li', {
                                        key: index,
                                        onClick: () => {
                                            onSelect(country.dialCode);
                                            onClose();
                                        },
                                        className: `flex items-center justify-between p-2 cursor-pointer hover:bg-gray-100 rounded-lg transition-colors`,
                                        style: selectedDialCode === country.dialCode ? {
                                            backgroundColor: lighterRoleColor,
                                            fontWeight: '600'
                                        } : {}
                                    },
                                    React.createElement(
                                        'span', {
                                            className: 'text-gray-700'
                                        },
                                        `${country.name} (${country.dialCode})`
                                    ),
                                    selectedDialCode === country.dialCode &&
                                    React.createElement('svg', {
                                            className: 'h-5 w-5',
                                            fill: 'currentColor',
                                            viewBox: '0 0 20 20',
                                            style: {
                                                color: roleColor
                                            }
                                        },
                                        React.createElement('path', {
                                            fillRule: 'evenodd',
                                            d: 'M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z',
                                            clipRule: 'evenodd'
                                        })
                                    )
                                )
                            )
                        ) : (
                            React.createElement('li', {
                                className: 'p-2 text-gray-500'
                            }, 'Nenašli sa žiadne výsledky.')
                        )
                    )
                )
            )
        ),
        document.body
    );
};
export const ChangeProfileModal = ({
    show,
    onClose,
    userProfileData,
    roleColor,
    onlyAllowPasswordChange,
    privateData
}) => {
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [email, setEmail] = useState('');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [retypePassword, setRetypePassword] = useState('');
    const [currentPassword, setCurrentPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showRetypePassword, setShowRetypePassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [showDialCodeModal, setShowDialCodeModal] = useState(false);
    const [selectedDialCode, setSelectedDialCode] = useState('');
    const [validationStatus, setValidationStatus] = useState({
        minLength: false,
        hasUpperCase: false,
        hasLowerCase: false,
        hasNumber: false
    });
    const [isEmailValid, setIsEmailValid] = useState(true);
    const [emailChangeError, setEmailChangeError] = useState(false);
    const isInitialLoad = useRef(true);
    const auth = getAuth();
    const user = auth.currentUser;
    const originalData = useRef({
        firstName: userProfileData.firstName || '',
        lastName: userProfileData.lastName || '',
        email: userProfileData.email || '',
        contactPhoneNumber: userProfileData.contactPhoneNumber || '',
    });
    const validateEmail = (email) => {
        if (email === '') {
            return true;
        }
        const emailRegex = /^.+@.+\..{2,}$/;
        return emailRegex.test(email);
    };
    const validatePassword = (password) => {
        const minLength = password.length >= 10;
        const hasUpperCase = /[A-Z]/.test(password);
        const hasLowerCase = /[a-z]/.test(password);
        const hasNumber = /[0-9]/.test(password);
        return {
            minLength,
            hasUpperCase,
            hasLowerCase,
            hasNumber
        };
    }
    const extractDialCodeAndNumber = (contactNumber) => {
        const sortedDialCodes = [...countryDialCodes].sort((a, b) => b.dialCode.length - a.dialCode.length);
        let foundDialCode = '';
        let numberWithoutDialCode = contactNumber || '';
        for (const country of sortedDialCodes) {
            if (contactNumber && contactNumber.startsWith(country.dialCode)) {
                foundDialCode = country.dialCode;
                numberWithoutDialCode = contactNumber.substring(country.dialCode.length);
                break;
            }
        }
        if (!foundDialCode) {
            foundDialCode = countryDialCodes.find(c => c.code === 'SK')?.dialCode || countryDialCodes[0].dialCode;
        }
        return {
            foundDialCode,
            numberWithoutDialCode
        };
    };
    const formatPhoneNumberForInput = (value) => {
        if (!value) return '';
        const cleaned = value.replace(/\s/g, '');
        return cleaned.match(/.{1,3}/g)?.join(' ') || '';
    };
    useEffect(() => {
        if (show && userProfileData) {
            setFirstName('');
            setLastName('');
            setEmail('');
            setPhoneNumber('');
            const effectivePhoneNumber = (privateData && privateData.contactPhoneNumber) || userProfileData.contactPhoneNumber || '';
            const {
                foundDialCode,
                numberWithoutDialCode
            } = extractDialCodeAndNumber(effectivePhoneNumber);
            setSelectedDialCode(foundDialCode);
            setNewPassword('');
            setRetypePassword('');
            setCurrentPassword('');
            setValidationStatus({
                minLength: false,
                hasUpperCase: false,
                hasLowerCase: false,
                hasNumber: false
            });
            setIsEmailValid(true);
            setEmailChangeError(false);
            originalData.current = {
                firstName: userProfileData.firstName || '',
                lastName: userProfileData.lastName || '',
                email: (privateData && privateData.email) || userProfileData.email || '',
                contactPhoneNumber: effectivePhoneNumber,
                phoneNumberWithoutDialCode: numberWithoutDialCode
            };
            isInitialLoad.current = true;
        }
    }, [show, userProfileData, privateData]);
    useEffect(() => {
        const status = validatePassword(newPassword);
        setValidationStatus(status);
    }, [newPassword]);
    useEffect(() => {
        const emailChanged = isEmailChanged();
        const passwordEmpty = currentPassword === '';
        if (emailChanged && passwordEmpty && isEmailValid && !onlyAllowPasswordChange) {
            setEmailChangeError(true);
        } else {
            setEmailChangeError(false);
        }
    }, [email, currentPassword, isEmailValid, onlyAllowPasswordChange]);
    const isFormChanged = () => {
        if (isInitialLoad.current && !onlyAllowPasswordChange) {
            return false;
        }
        if (onlyAllowPasswordChange) {
            return newPassword !== '' || retypePassword !== '' || currentPassword !== '';
        }
        const currentFirstName = firstName === '' ? originalData.current.firstName : firstName;
        const currentLastName = lastName === '' ? originalData.current.lastName : lastName;
        const currentPhoneNumber = phoneNumber === '' ? originalData.current.phoneNumberWithoutDialCode : phoneNumber.replace(/\s/g, '');
        const fullPhoneNumber = selectedDialCode + currentPhoneNumber;
        const currentEmail = email === '' ? originalData.current.email : email;
        const getNormalizedValue = (value) => {
            return String(value || '').replace(/\s/g, '');
        };
        return (
            getNormalizedValue(currentFirstName) !== getNormalizedValue(originalData.current.firstName) ||
            getNormalizedValue(currentLastName) !== getNormalizedValue(originalData.current.lastName) ||
            getNormalizedValue(fullPhoneNumber) !== getNormalizedValue(originalData.current.contactPhoneNumber) ||
            getNormalizedValue(currentEmail) !== getNormalizedValue(originalData.current.email) ||
            newPassword !== '' ||
            retypePassword !== ''
        );
    };
    const handleValueChange = (setter, value) => {
        isInitialLoad.current = false;
        setter(value);
    };
    const handleDialCodeChange = (dialCode) => {
        isInitialLoad.current = false;
        setSelectedDialCode(dialCode);
    };
    const isEmailChanged = () => {
        if (onlyAllowPasswordChange) return false;
        return email !== '';
    };
    const isPasswordChanged = () => {
        return newPassword !== '';
    };
    const isSaveButtonEnabled = () => {
        const emailChanged = isEmailChanged();
        const passwordChanged = isPasswordChanged();
        if (onlyAllowPasswordChange) {
            const newPasswordStatus = validatePassword(newPassword);
            return (
                newPasswordStatus.minLength &&
                newPasswordStatus.hasUpperCase &&
                newPasswordStatus.hasLowerCase &&
                newPasswordStatus.hasNumber &&
                newPassword === retypePassword &&
                validatePassword(currentPassword).minLength &&
                newPassword !== ''
            );
        }
        if (emailChanged) {
            return isFormChanged() && isEmailValid && validatePassword(currentPassword).minLength;
        }
        if (passwordChanged) {
            const newPasswordStatus = validatePassword(newPassword);
            return isFormChanged() &&
                newPasswordStatus.minLength &&
                newPasswordStatus.hasUpperCase &&
                newPasswordStatus.hasLowerCase &&
                newPasswordStatus.hasNumber &&
                newPassword === retypePassword &&
                validatePassword(currentPassword).minLength;
        }
        return isFormChanged() && isEmailValid;
    };
    const handlePasswordChange = async () => {
        const newPasswordStatus = validatePassword(newPassword);
        if (!newPasswordStatus.minLength || !newPasswordStatus.hasUpperCase || !newPasswordStatus.hasLowerCase || !newPasswordStatus.hasNumber || newPassword !== retypePassword) {
            window.showGlobalNotification('Nové heslá sa nezhodujú alebo nespĺňajú požiadavky na komplexnosť.', 'error');
            return false;
        }
        try {
            const credential = EmailAuthProvider.credential(user.email, currentPassword);
            await reauthenticateWithCredential(user, credential);
            await updatePassword(user, newPassword);
            window.showGlobalNotification('Heslo bolo zmenené.', 'success');
            return true;
        } catch (error) {
            console.error("Chyba pri zmene hesla:", error);
            if (error.code === 'auth/wrong-password') {
                window.showGlobalNotification('Zadané aktuálne heslo je nesprávne.', 'error');
            } else if (error.code === 'auth/requires-recent-login') {
                window.showGlobalNotification('Pre zmenu hesla sa musíte znova prihlásiť. Odhláste sa a prihláste znova.', 'error');
            } else {
                window.showGlobalNotification('Nepodarilo sa zmeniť heslo. Skúste to prosím znova.', 'error');
            }
            return false;
        }
    };
    const handleEmailChange = async () => {
        try {
            const credential = EmailAuthProvider.credential(user.email, currentPassword);
            await reauthenticateWithCredential(user, credential);
            await verifyBeforeUpdateEmail(user, email);
            window.showGlobalNotification('Na novú e-mailovú adresu bol odoslaný potvrdzovací e-mail. Na dokončenie zmeny kliknite na odkaz v e-maile (skontrolujte aj spam). Z bezpečnostných dôvodov budete teraz automaticky odhlásený.', 'success');
            setTimeout(async () => {
                await signOut(auth);
                window.location.href = 'login.html';
            }, 10000);
            return true;
        } catch (error) {
            console.error("Chyba pri zmene e-mailu:", error);
            if (error.code === 'auth/wrong-password') {
                window.showGlobalNotification('Zadané aktuálne heslo je nesprávne.', 'error');
            } else if (error.code === 'auth/email-already-in-use') {
                window.showGlobalNotification('Táto e-mailová adresa je už používaná iným účtom.', 'error');
            } else {
                window.showGlobalNotification('Nepodarilo sa zmeniť e-mail. Skúste to prosím znova.', 'error');
            }
            return false;
        }
    };
    const handleSaveChanges = async () => {
        setLoading(true);
        const emailChanged = isEmailChanged();
        const passwordChanged = isPasswordChanged();
        if (!isFormChanged() && !onlyAllowPasswordChange) {
            window.showGlobalNotification('Nič sa nezmenilo.', 'error');
            setLoading(false);
            onClose();
            return;
        }
        if (onlyAllowPasswordChange) {
            if (!passwordChanged) {
                window.showGlobalNotification('Pre zmenu hesla musíte zadať nové heslo.', 'error');
                setLoading(false);
                return;
            }
            const passwordUpdateSuccess = await handlePasswordChange();
            setLoading(false);
            if (passwordUpdateSuccess) {
                onClose();
            }
            return;
        }
        let profileUpdateSuccess = true;
        const updatedDataUsers = {};
        const updatedDataUsersPrivate = {};
        const changes = [];
        if (firstName !== '' && firstName !== originalData.current.firstName) {
            updatedDataUsers.firstName = firstName;
            changes.push(`Zmena mena: z '${originalData.current.firstName}' na '${firstName}'`);
        }
        if (lastName !== '' && lastName !== originalData.current.lastName) {
            updatedDataUsers.lastName = lastName;
            changes.push(`Zmena priezviska: z '${originalData.current.lastName}' na '${lastName}'`);
        }
        if (userProfileData.role !== 'admin' && userProfileData.role !== 'hall') {
            const currentPhoneNumberWithoutDialCode = phoneNumber === '' ?
                originalData.current.phoneNumberWithoutDialCode :
                phoneNumber.replace(/\s/g, '');
            const fullPhoneNumber = selectedDialCode + currentPhoneNumberWithoutDialCode;
            if (fullPhoneNumber !== originalData.current.contactPhoneNumber) {
                updatedDataUsersPrivate.contactPhoneNumber = fullPhoneNumber;
                changes.push(`Zmena telefónneho čísla: z '${originalData.current.contactPhoneNumber}' na '${fullPhoneNumber}'`);
            }
        }
        const hasUsersChanges = Object.keys(updatedDataUsers).length > 0;
        const hasPrivateChanges = Object.keys(updatedDataUsersPrivate).length > 0;
        if (hasUsersChanges || hasPrivateChanges) {
            try {
                const db = getFirestore();
                if (hasUsersChanges) {
                    const userDocRef = doc(db, 'users', user.uid);
                    await updateDoc(userDocRef, updatedDataUsers);
                }
                if (hasPrivateChanges) {
                    const privateDocRef = doc(db, 'usersprivate', user.uid);
                    await setDoc(privateDocRef, updatedDataUsersPrivate, {
                        merge: true
                    });
                }
                if (changes.length > 0) {
                    await addDoc(collection(db, 'notifications'), {
                        userEmail: userProfileData.email,
                        changes: changes,
                        timestamp: new Date(),
                    });
                }
                window.showGlobalNotification('Profilové údaje boli aktualizované.', 'success');
            } catch (error) {
                console.error("Chyba pri aktualizácii profilu:", error);
                window.showGlobalNotification('Chyba pri aktualizácii profilových údajov.', 'error');
                profileUpdateSuccess = false;
            }
        }
        let passwordUpdateSuccess = true;
        if (passwordChanged) {
            passwordUpdateSuccess = await handlePasswordChange();
        }
        let emailUpdateSuccess = true;
        if (emailChanged) {
            emailUpdateSuccess = await handleEmailChange();
        }
        setLoading(false);
        if (profileUpdateSuccess && passwordUpdateSuccess && emailUpdateSuccess) {
            onClose();
        }
    };
    const handleCloseWithCheck = () => {
        if (isFormChanged()) {
            onClose();
            setTimeout(() => {
                window.showGlobalNotification('Údaje neboli aktualizované!', 'error');
            }, 50);
        } else {
            onClose();
        }
    };
    const modalTitle = onlyAllowPasswordChange ? 'Zmeniť heslo' : 'Upraviť údaje';
    const ModalHeader = React.createElement(
        'div', {
            className: 'flex justify-between items-center px-6 py-4 border-b rounded-t-xl sticky top-0 z-10',
            style: {
                backgroundColor: roleColor
            }
        },
        React.createElement('h3', {
            className: 'text-2xl font-bold text-white'
        }, modalTitle),
        React.createElement(
            'button', {
                onClick: handleCloseWithCheck,
                className: 'text-white hover:text-gray-200'
            },
            React.createElement('svg', {
                    className: 'h-6 w-6',
                    fill: 'none',
                    viewBox: '0 0 24 24',
                    stroke: 'currentColor'
                },
                React.createElement('path', {
                    strokeLinecap: 'round',
                    strokeLinejoin: 'round',
                    strokeWidth: '2',
                    d: 'M6 18L18 6M6 6l12 12'
                })
            )
        )
    );
    const isButtonEnabled = isSaveButtonEnabled();
    const buttonStyle = {
        backgroundColor: isButtonEnabled ? roleColor : 'white',
        color: isButtonEnabled ? 'white' : roleColor,
        border: isButtonEnabled ? 'none' : `2px solid ${roleColor}`,
        cursor: isButtonEnabled && !loading ? 'pointer' : 'not-allowed',
        boxShadow: isButtonEnabled ? '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)' : 'none',
    };
    const ModalContent = React.createElement(
        'div', {
            className: 'p-6 h-full overflow-y-auto'
        },
        React.createElement(
            'form', {
                onSubmit: (e) => {
                    e.preventDefault();
                    handleSaveChanges();
                }
            },
            !onlyAllowPasswordChange && React.createElement(React.Fragment, null,
                React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement(
                        'label', {
                            className: 'block text-gray-700 text-sm font-bold mb-2',
                            htmlFor: 'firstName'
                        },
                        'Meno'
                    ),
                    React.createElement('input', {
                        type: 'text',
                        id: 'firstName',
                        value: firstName,
                        onChange: (e) => handleValueChange(setFirstName, e.target.value),
                        placeholder: originalData.current.firstName,
                        className: 'focus:outline-none shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight',
                        style: {
                            borderColor: roleColor,
                            boxShadow: 'none'
                        }
                    })
                ),
                React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement(
                        'label', {
                            className: 'block text-gray-700 text-sm font-bold mb-2',
                            htmlFor: 'lastName'
                        },
                        'Priezvisko'
                    ),
                    React.createElement('input', {
                        type: 'text',
                        id: 'lastName',
                        value: lastName,
                        onChange: (e) => handleValueChange(setLastName, e.target.value),
                        placeholder: originalData.current.lastName,
                        className: 'focus:outline-none shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight',
                        style: {
                            borderColor: roleColor,
                            boxShadow: 'none'
                        }
                    })
                ),
                (userProfileData.role !== 'admin' && userProfileData.role !== 'hall') && React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement(
                        'label', {
                            className: 'block text-gray-700 text-sm font-bold mb-2'
                        },
                        'Telefónne číslo'
                    ),
                    React.createElement(
                        'div', {
                            className: 'flex'
                        },
                        React.createElement(
                            'div', {
                                className: `relative flex-shrink-0 shadow`,
                                style: {
                                    borderColor: roleColor,
                                    boxShadow: 'none'
                                }
                            },
                            React.createElement(
                                'button', {
                                    type: 'button',
                                    onClick: () => setShowDialCodeModal(true),
                                    className: `p-2 flex items-center justify-between focus:outline-none text-gray-700 rounded-l-lg`,
                                    style: {
                                        backgroundColor: 'white',
                                        border: '1px solid',
                                        borderColor: roleColor,
                                        borderRight: 'none',
                                        borderRadius: '0.5rem 0 0 0.5rem',
                                        width: '80px'
                                    }
                                },
                                React.createElement('span', {
                                    className: 'text-sm'
                                }, selectedDialCode),
                                React.createElement('svg', {
                                        className: 'h-4 w-4 ml-1',
                                        fill: 'none',
                                        viewBox: '0 0 24 24',
                                        stroke: 'currentColor'
                                    },
                                    React.createElement('path', {
                                        strokeLinecap: 'round',
                                        strokeLinejoin: 'round',
                                        strokeWidth: '2',
                                        d: 'M19 9l-7 7-7-7'
                                    })
                                )
                            )
                        ),
                        React.createElement(
                            'input', {
                                type: 'text',
                                id: 'phoneNumber',
                                value: phoneNumber,
                                onChange: (e) => {
                                    const cleanedValue = e.target.value.replace(/[^\d]/g, '');
                                    const formattedValue = cleanedValue.match(/.{1,3}/g)?.join(' ') || '';
                                    handleValueChange(setPhoneNumber, formattedValue);
                                },
                                placeholder: formatPhoneNumberForInput(originalData.current.phoneNumberWithoutDialCode),
                                className: 'focus:outline-none shadow appearance-none border rounded-r-lg w-full py-2 px-3 text-gray-700 leading-tight',
                                style: {
                                    borderColor: roleColor,
                                    boxShadow: 'none',
                                    borderLeft: 'none',
                                    borderRadius: '0 0.5rem 0.5rem 0'
                                }
                            }
                        )
                    )
                ),
                React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement(
                        'label', {
                            className: `block text-sm font-bold mb-2 ${emailChangeError ? 'text-red-600' : 'text-gray-700'}`,
                            htmlFor: 'email'
                        },
                        React.createElement(
                            'span',
                            null,
                            'E-mailová adresa'
                        ),
                        !isEmailValid && (
                            React.createElement(
                                'span', {
                                    className: 'text-red-500'
                                },
                                ' (chybný formát)'
                            )
                        )
                    ),
                    React.createElement('input', {
                        type: 'email',
                        id: 'email',
                        value: email,
                        onChange: (e) => {
                            handleValueChange(setEmail, e.target.value);
                            setIsEmailValid(validateEmail(e.target.value));
                        },
                        placeholder: originalData.current.email,
                        className: `focus:outline-none shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight ${!isEmailValid || emailChangeError ? 'border-red-500' : ''}`,
                        style: {
                            borderColor: !isEmailValid || emailChangeError ? 'red' : roleColor,
                            boxShadow: 'none',
                        }
                    }),
                    emailChangeError && React.createElement(
                        'p', {
                            className: 'text-red-500 text-xs italic mt-1'
                        },
                        'Na zmenu e-mailovej adresy zadajte aktuálne heslo.'
                    )
                ),
                React.createElement('hr', {
                    className: 'my-6'
                }),
            ),
            React.createElement(
                'div', {
                    className: 'text-lg font-bold text-gray-800 mb-4'
                },
                'Zmeniť heslo'
            ),
            React.createElement(PasswordInput, {
                id: 'currentPassword',
                label: 'Aktuálne heslo',
                value: currentPassword,
                onChange: (e) => handleValueChange(setCurrentPassword, e.target.value),
                placeholder: 'Zadajte aktuálne heslo',
                showPassword: showPassword,
                toggleShowPassword: () => setShowPassword(!showPassword),
                disabled: loading,
                roleColor: roleColor
            }),
            React.createElement(PasswordInput, {
                id: 'newPassword',
                label: 'Nové heslo',
                value: newPassword,
                onChange: (e) => handleValueChange(setNewPassword, e.target.value),
                placeholder: 'Zadajte nové heslo',
                showPassword: showNewPassword,
                toggleShowPassword: () => setShowNewPassword(!showNewPassword),
                disabled: loading,
                roleColor: roleColor
            }),
            React.createElement(
                'div', {
                    className: `text-xs italic mt-1 text-gray-600`
                },
                'Heslo musí obsahovať:',
                React.createElement(
                    'ul', {
                        className: 'list-none pl-4'
                    },
                    React.createElement(
                        'li', {
                            className: `flex items-center ${validationStatus.minLength ? 'text-green-600' : 'text-gray-600'}`
                        },
                        React.createElement('span', {
                            className: 'mr-2'
                        }, validationStatus.minLength ? '✔' : '•'),
                        'aspoň 10 znakov,'
                    ),
                    React.createElement(
                        'li', {
                            className: `flex items-center ${validationStatus.hasUpperCase ? 'text-green-600' : 'text-gray-600'}`
                        },
                        React.createElement('span', {
                            className: 'mr-2'
                        }, validationStatus.hasUpperCase ? '✔' : '•'),
                        'aspoň jedno veľké písmeno,'
                    ),
                    React.createElement(
                        'li', {
                            className: `flex items-center ${validationStatus.hasLowerCase ? 'text-green-600' : 'text-gray-600'}`
                        },
                        React.createElement('span', {
                            className: 'mr-2'
                        }, validationStatus.hasLowerCase ? '✔' : '•'),
                        'aspoň jedno malé písmeno,'
                    ),
                    React.createElement(
                        'li', {
                            className: `flex items-center ${validationStatus.hasNumber ? 'text-green-600' : 'text-gray-600'}`
                        },
                        React.createElement('span', {
                            className: 'mr-2'
                        }, validationStatus.hasNumber ? '✔' : '•'),
                        'aspoň jednu číslicu.'
                    )
                )
            ),
            React.createElement(PasswordInput, {
                id: 'retypePassword',
                label: 'Potvrdiť nové heslo',
                value: retypePassword,
                onChange: (e) => handleValueChange(setRetypePassword, e.target.value),
                placeholder: 'Zadajte znova nové heslo',
                showPassword: showRetypePassword,
                toggleShowPassword: () => setShowRetypePassword(!showRetypePassword),
                disabled: loading,
                roleColor: roleColor
            }),
            React.createElement(
                'div', {
                    className: 'flex justify-end mt-6'
                },
                React.createElement(
                    'button', {
                        type: 'submit',
                        className: `px-8 py-3 rounded-full font-bold text-lg transition-all duration-300 ${isButtonEnabled ? 'hover:scale-105' : ''} focus:outline-none`,
                        disabled: !isButtonEnabled || loading,
                        style: buttonStyle,
                    },
                    loading ? 'Ukladám...' : 'Uložiť zmeny'
                )
            )
        ),
        (userProfileData.role !== 'admin' && userProfileData.role !== 'hall' && !onlyAllowPasswordChange) && React.createElement(DialCodeModal, {
            show: showDialCodeModal,
            onClose: () => setShowDialCodeModal(false),
            onSelect: (dialCode) => {
                handleDialCodeChange(dialCode);
            },
            selectedDialCode: selectedDialCode,
            roleColor: roleColor
        })
    );
    if (!show) {
        return null;
    }
    return ReactDOM.createPortal(
        React.createElement(
            'div', {
                className: 'fixed inset-0 bg-gray-900 bg-opacity-50 flex items-center justify-center z-[10000] p-4',
                onClick: (e) => {
                    if (e.target === e.currentTarget) {
                        handleCloseWithCheck();
                    }
                }
            },
            React.createElement(
                'div', {
                    className: 'bg-white rounded-xl shadow-xl w-full max-w-lg mx-auto flex flex-col max-h-[90vh]'
                },
                ModalHeader,
                React.createElement('div', {
                        className: 'flex-grow overflow-y-auto'
                    },
                    ModalContent
                )
            )
        ),
        document.body
    );
};
