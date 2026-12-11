// register-page2.js
export function Page2Form({
    formData,
    handleChange,
    handlePrev,
    handleSubmit,
    loading,
    notificationMessage,
    closeNotification,
    NotificationModal,
    notificationType
}) {
    const handleBillingChange = (e) => {
        const {
            id,
            value
        } = e.target;
        let newValue = value;
        if (id === 'ico' || id === 'dic') {
            newValue = value.replace(/[^0-9]/g, '');
        } else if (id === 'icDph') {
            const alphaPart = value.substring(0, 2).toUpperCase().replace(/[^A-Z]/g, '');
            const numericPart = value.substring(2).replace(/[^0-9]/g, '');
            newValue = alphaPart + numericPart;
        } else if (id === 'postalCode') {
            const numericValue = value.replace(/[^0-9]/g, '');
            let formattedPostalCode = numericValue;
            if (numericValue.length > 3) {
                formattedPostalCode = numericValue.substring(0, 3) + ' ' + numericValue.substring(3, 5);
            }
            newValue = formattedPostalCode;
        }
        if (['clubName', 'ico', 'dic', 'icDph'].includes(id)) {
            handleChange({
                target: {
                    id: 'billing',
                    value: {
                        ...(formData.billing || {}),
                        [id]: newValue
                    }
                }
            });
        } else {
            handleChange({
                target: {
                    id: id,
                    value: newValue
                }
            });
        }
    };
    const isFormValidPage2 = formData.billing?.clubName.trim() !== '' &&
        formData.billing?.ico.trim() !== '' &&
        formData.street?.trim() !== '' &&
        formData.houseNumber?.trim() !== '' &&
        formData.city?.trim() !== '' &&
        formData.postalCode?.replace(/\s/g, '').length === 5 &&
        formData.country?.trim() !== '';
    const nextButtonClasses = `
    font-bold py-2 px-4 rounded-lg focus:outline-none focus:shadow-outline transition-colors duration-200
    ${!isFormValidPage2 || loading
      ? 'bg-white text-blue-500 border border-blue-500 cursor-not-allowed'
      : 'bg-blue-500 hover:bg-blue-700 text-white'
    }
  `;
    return React.createElement(
        React.Fragment,
        null,
        React.createElement(
            'h2', {
                className: 'text-2xl font-bold mb-6 text-center text-gray-800'
            },
            'Registrácia - strana 2'
        ),
        React.createElement(NotificationModal, {
            message: notificationMessage,
            onClose: closeNotification,
            type: notificationType
        }),
        React.createElement(
            'form', {
                onSubmit: handleSubmit,
                className: 'space-y-4'
            },
            React.createElement(
                'div', {
                    className: 'border-t border-gray-200 pt-4 mt-4'
                },
                React.createElement('h3', {
                    className: 'text-xl font-bold mb-4 text-gray-700'
                }, 'Fakturačné údaje'),
                React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement('label', {
                            className: 'block text-gray-700 text-sm font-bold mb-2',
                            htmlFor: 'clubName'
                        },
                        'Oficiálny názov klubu',
                        React.createElement('sup', {
                            className: 'text-red-500 text-xs ml-1'
                        }, '*')
                    ),
                    React.createElement('input', {
                        type: 'text',
                        id: 'clubName',
                        className: 'shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500',
                        value: formData.billing?.clubName || '',
                        onChange: handleBillingChange,
                        required: true,
                        placeholder: 'Zadajte názov klubu',
                        tabIndex: 9,
                        disabled: loading
                    })
                ),
                React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement('label', {
                            className: 'block text-gray-700 text-sm font-bold mb-2',
                            htmlFor: 'ico'
                        },
                        'IČO',
                        React.createElement('sup', {
                            className: 'text-red-500 text-xs ml-1'
                        }, '*')
                    ),
                    React.createElement('input', {
                        type: 'text',
                        id: 'ico',
                        className: 'shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500',
                        value: formData.billing?.ico || '',
                        onChange: handleBillingChange,
                        required: true,
                        placeholder: 'Zadajte IČO (len čísla)',
                        tabIndex: 10,
                        disabled: loading
                    })
                ),
                React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement('label', {
                            className: 'block text-gray-700 text-sm font-bold mb-2',
                            htmlFor: 'dic'
                        },
                        'DIČ'
                    ),
                    React.createElement('input', {
                        type: 'text',
                        id: 'dic',
                        className: 'shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500',
                        value: formData.billing?.dic || '',
                        onChange: handleBillingChange,
                        required: false,
                        placeholder: 'Zadajte DIČ (len čísla)',
                        tabIndex: 11,
                        disabled: loading
                    })
                ),
                React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement('label', {
                            className: 'block text-gray-700 text-sm font-bold mb-2',
                            htmlFor: 'icDph'
                        },
                        'IČ DPH'
                    ),
                    React.createElement('input', {
                        type: 'text',
                        id: 'icDph',
                        className: 'shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500',
                        value: formData.billing?.icDph || '',
                        onChange: handleBillingChange,
                        required: false,
                        placeholder: 'Zadajte IČ DPH (napr. SK1234567890)',
                        tabIndex: 12,
                        disabled: loading
                    })
                ),
            ),
            React.createElement(
                'div', {
                    className: 'border-t border-gray-200 pt-4 mt-4'
                },
                React.createElement('h3', {
                    className: 'text-xl font-bold mb-4 text-gray-700'
                }, 'Fakturačná adresa'),
                React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement('label', {
                            className: 'block text-gray-700 text-sm font-bold mb-2',
                            htmlFor: 'street'
                        },
                        'Ulica',
                        React.createElement('sup', {
                            className: 'text-red-500 text-xs ml-1'
                        }, '*')
                    ),
                    React.createElement('input', {
                        type: 'text',
                        id: 'street',
                        className: 'shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500',
                        value: formData.street || '',
                        onChange: handleChange,
                        required: true,
                        placeholder: 'Zadajte ulicu',
                        tabIndex: 13,
                        disabled: loading
                    })
                ),
                React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement('label', {
                            className: 'block text-gray-700 text-sm font-bold mb-2',
                            htmlFor: 'houseNumber'
                        },
                        'Popisné číslo',
                        React.createElement('sup', {
                            className: 'text-red-500 text-xs ml-1'
                        }, '*')
                    ),
                    React.createElement('input', {
                        type: 'text',
                        id: 'houseNumber',
                        className: 'shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500',
                        value: formData.houseNumber || '',
                        onChange: handleChange,
                        required: true,
                        placeholder: 'Zadajte popisné číslo',
                        tabIndex: 14,
                        disabled: loading
                    })
                ),
                React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement('label', {
                            className: 'block text-gray-700 text-sm font-bold mb-2',
                            htmlFor: 'city'
                        },
                        'Mesto/obec',
                        React.createElement('sup', {
                            className: 'text-red-500 text-xs ml-1'
                        }, '*')
                    ),
                    React.createElement('input', {
                        type: 'text',
                        id: 'city',
                        className: 'shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500',
                        value: formData.city || '',
                        onChange: handleChange,
                        required: true,
                        placeholder: 'Zadajte mesto/obec',
                        tabIndex: 15,
                        disabled: loading
                    })
                ),
                React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement('label', {
                            className: 'block text-gray-700 text-sm font-bold mb-2',
                            htmlFor: 'postalCode'
                        },
                        'PSČ',
                        React.createElement('sup', {
                            className: 'text-red-500 text-xs ml-1'
                        }, '*')
                    ),
                    React.createElement('input', {
                        type: 'text',
                        id: 'postalCode',
                        className: 'shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500',
                        value: formData.postalCode || '',
                        onChange: handleBillingChange,
                        required: true,
                        placeholder: 'Zadajte PSČ',
                        maxLength: 6,
                        tabIndex: 16,
                        disabled: loading
                    })
                ),
                React.createElement(
                    'div', {
                        className: 'mb-4'
                    },
                    React.createElement('label', {
                            className: 'block text-gray-700 text-sm font-bold mb-2',
                            htmlFor: 'country'
                        },
                        'Štát',
                        React.createElement('sup', {
                            className: 'text-red-500 text-xs ml-1'
                        }, '*')
                    ),
                    React.createElement('input', {
                        type: 'text',
                        id: 'country',
                        className: 'shadow appearance-none border rounded-lg w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline focus:border-blue-500',
                        value: formData.country || '',
                        onChange: handleChange,
                        required: true,
                        placeholder: 'Zadajte štát',
                        tabIndex: 17,
                        disabled: loading
                    })
                ),
            ),
            React.createElement(
                'div', {
                    className: 'text-sm text-gray-600 mt-4 mb-2'
                },
                React.createElement('p', null, React.createElement('sup', {
                    className: 'text-red-500 text-xs'
                }, '*'), ' Povinné pole'),
            ),
            React.createElement(
                'div', {
                    className: 'flex justify-between mt-6'
                },
                React.createElement(
                    'button', {
                        type: 'button',
                        onClick: handlePrev,
                        className: 'bg-gray-500 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded-lg focus:outline-none focus:shadow-outline transition-colors duration-200',
                        disabled: loading,
                        tabIndex: 18
                    },
                    'Späť'
                ),
                React.createElement(
                    'button', {
                        type: 'submit',
                        className: nextButtonClasses,
                        disabled: !isFormValidPage2 || loading,
                        tabIndex: 19
                    },
                    loading ? React.createElement(
                        'div', {
                            className: 'flex items-center justify-center'
                        },
                        React.createElement('svg', {
                                className: 'animate-spin -ml-1 mr-3 h-5 w-5 text-blue-500',
                                xmlns: 'http://www.w3.org/2000/svg',
                                fill: 'none',
                                viewBox: '0 0 24 24'
                            },
                            React.createElement('circle', {
                                className: 'opacity-25',
                                cx: '12',
                                cy: '12',
                                r: '10',
                                stroke: 'currentColor',
                                strokeWidth: '4'
                            }),
                            React.createElement('path', {
                                className: 'opacity-75',
                                fill: 'currentColor',
                                d: 'M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z'
                            })
                        ),
                        'Ďalej...'
                    ) : 'Ďalej'
                )
            )
        )
    );
}
