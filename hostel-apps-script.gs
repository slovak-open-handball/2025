/**
 * Táto funkcia slúži hlavne na obsluhu preflight OPTIONS požiadaviek pre CORS.
 * Je nevyhnutná, aj keď ju priamo nepoužívate pre GET.
 */
function doGet(e) {
  return ContentService.createTextOutput("OK")
    .setMimeType(ContentService.MimeType.TEXT)
    .addHeader('Access-Control-Allow-Origin', '*')
    .addHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
    .addHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

/**
 * Pomocná funkcia na získanie slovenských skratiek dní v týždni.
 * @param {Date} date - Objekt dátumu.
 * @returns {string} Skrátená skratka dňa v týždni.
 */
function getSlovakShortDayName(date) {
  var dayNames = [
    "ne",
    "po",
    "ut",
    "st",
    "št",
    "pi",
    "so"
  ];
  return dayNames[date.getDay()];
}

/**
 * Pomocná funkcia na formátovanie dátumu.
 * @param {string|Date} dateString - Reťazec alebo objekt dátumu.
 * @returns {string} Formátovaný reťazec dátumu v tvare "dd. MM. yyyy".
 */
function formatDateAppScript(dateString) {
  if (!dateString) return '';
  try {
    var date = new Date(dateString);
    if (isNaN(date.getTime())) {
      date = new Date(dateString + 'Z');
      if (isNaN(date.getTime())) {
        return '';
      }
    }
    return Utilities.formatDate(date, Session.getScriptTimeZone(), 'dd. MM. yyyy');
  } catch (e) {
    Logger.log("Chyba pri formátovaní dátumu v Apps Script: " + dateString + " - " + e.message);
    return '';
  }
}

/**
 * Pomocná funkcia na formátovanie adresy.
 * @param {Object} address - Objekt adresy s ulicou, číslom domu, mestom, PSČ a krajinou.
 * @returns {string} Formátovaná adresa v jednom riadku.
 */
function formatAddressAppScript(address) {
  if (!address || (Object.keys(address).length === 0 && address.constructor === Object)) {
    return '';
  }

  var parts = [];
  if (address.street) parts.push(address.street);
  if (address.houseNumber) parts.push(address.houseNumber);

  var firstLine = parts.join(' ');

  var secondParts = [];
  if (address.postalCode) secondParts.push(address.postalCode);
  if (address.city) secondParts.push(address.city);

  var secondLine = secondParts.join(' ');

  var fullAddress = '';
  if (firstLine && secondLine) {
    fullAddress = firstLine + ', ' + secondLine;
  } else if (firstLine) {
    fullAddress = firstLine;
  } else if (secondLine) {
    fullAddress = secondLine;
  }

  if (address.country) {
    if (fullAddress) {
      fullAddress += ', ' + address.country;
    } else {
      fullAddress = address.country;
    }
  }

  return fullAddress;
}

/**
 * Hlavná funkcia na spracovanie POST požiadaviek.
 * Rozpoznáva akciu na základe vstupných dát a odosiela príslušný e-mail.
 *
 * @param {Object} e - Objekt udalosti obsahujúci dáta POST požiadavky.
 * @returns {Object} JSON objekt s výsledkom operácie.
 */
function doPost(e) {
  var data = {};
  var rawData = "";

  Logger.log("Received POST request. e.postData: " + JSON.stringify(e && e.postData ? e.postData : null));
  if (e && e.postData) {
    rawData = e.postData.getDataAsString();
    Logger.log("Raw POST data string: " + rawData);
    Logger.log("Content-Type from request: " + e.postData.type);
  }

  try {
    if (e && e.postData && e.postData.type === "application/json") {
      data = JSON.parse(e.postData.contents);
    } else if (rawData) {
      data = JSON.parse(rawData);
    } else {
      Logger.log("Chyba: Chýbajú alebo sú neplatné dáta v požiadavke.");
      return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Chýbajú alebo sú neplatné dáta v požiadavke." }))
        .setMimeType(ContentService.MimeType.JSON)
        .addHeader('Access-Control-Allow-Origin', '*');
    }
  } catch (error) {
    Logger.log("Chyba pri parsovaní JSON dát: " + error.message + ". Pokúšal sa parsovať: " + rawData);
    return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Chyba pri parsovaní dát: " + error.message }))
      .setMimeType(ContentService.MimeType.JSON)
      .addHeader('Access-Control-Allow-Origin', '*');
  }

  var action = data.action;
  var recipientEmail = data.email;
  var firstName = data.firstName;
  var lastName = data.lastName;
  var contactPhoneNumber = data.contactPhoneNumber;
  var isAdminRegistration = data.isAdmin;

  var subject = "";
  var htmlBody = "";
  var shouldSendEmail = false;

  // Akcia pre registráciu dobrovoľníka
  if (action === 'sendVolunteerRegistrationEmail') {
    shouldSendEmail = true;
    subject = "Potvrdenie registrácie dobrovoľníka pre Slovak Open Handball";

    htmlBody += "Dobrý deň, " + firstName + " " + lastName + ",<br><br>";
    htmlBody += "ďakujeme za Vašu registráciu ako dobrovoľníka pre turnaj Slovak Open Handball. <br>";
    htmlBody += "Nižšie nájdete prehľad Vami zadaných údajov.<br><br>";
    htmlBody += "<b>Vaše údaje</b><br>";
    htmlBody += "Meno: " + (firstName || '-') + "<br>";
    htmlBody += "Priezvisko: " + (lastName || '-') + "<br>";
    htmlBody += "E-mail: " + (recipientEmail || '-') + "<br>";
    htmlBody += "Telefónne číslo: " + (contactPhoneNumber || '-') + "<br>";
    htmlBody += "Dátum narodenia: " + (data.dateOfBirth ? formatDateAppScript(data.dateOfBirth) : '-') + "<br>";
    htmlBody += "Adresa trvalého bydliska: " + formatAddressAppScript(data.address) + "<br><br>";

    if (data.skills && data.skills.length > 0) {
      htmlBody += "<b>Možnosti spolupráce:</b><br>";
      htmlBody += "<ul>";
      data.skills.forEach(function(skill) {
        htmlBody += "<li>" + skill.toLowerCase() + "</li>";
      });
      htmlBody += "</ul><br>";
    } else {
      htmlBody += "<b>Možnosti spolupráce:</b> Nie sú uvedené.<br><br>";
    }

    if (data.selectedDates && data.selectedDates.length > 0) {
      htmlBody += "<b>Vaša dostupnosť počas turnaja:</b><br>";
      htmlBody += "<ul>";
      data.selectedDates.sort().forEach(function(dateString) {
        try {
          var dateObj = new Date(dateString + 'T00:00:00');
          var slovakDay = getSlovakShortDayName(dateObj);
          var day = dateObj.getDate();
          var month = String(dateObj.getMonth() + 1).padStart(2, '0');
          var year = dateObj.getFullYear();
          var displayDate = slovakDay + ' ' + day + '. ' + month + '. ' + year;
          htmlBody += "<li>" + displayDate + "</li>";
        } catch (e) {
          Logger.log("Chyba pri formátovaní dátumu dostupnosti: " + dateString + " - " + e.message);
          htmlBody += "<li>" + dateString + "</li>";
        }
      });
      htmlBody += "</ul><br>";
    } else {
      htmlBody += "<b>Dostupnosť:</b> Nie sú vybrané žiadne dátumy.<br><br>";
    }

    htmlBody += "<b>Poznámka:</b><br>";
    htmlBody += (data.note ? data.note.replace(/\n/g, '<br>') : "-") + "<br><br>";

  } else if (action === 'sendRegistrationEmail') {
    shouldSendEmail = true;
    var billing = data.billing;
    var teams = data.teams;
    var globalNote = data.globalNote;

    var street = billing && billing.address ? billing.address.street : null;
    var houseNumber = billing && billing.address ? billing.address.houseNumber : null;
    var city = billing && billing.address ? billing.address.city : null;
    var postalCode = billing && billing.address ? billing.address.zipCode : null;
    var country = billing && billing.address ? billing.address.country : null;

    if (isAdminRegistration) {
      subject = "Potvrdenie registrácie administrátora na turnaj Slovak Open Handball";
      htmlBody += "Dobrý deň, " + firstName + " " + lastName + ",<br><br>";
      htmlBody += "Váš účet bol zaregistrovaný ako administrátorský. Pre úplnú aktiváciu počkajte, prosím, na schválenie účtu iným administrátorom.<br><br>";
    } else {
      subject = "Potvrdenie registrácie na turnaj Slovak Open Handball";

      htmlBody += "Dobrý deň, " + firstName + " " + lastName + ",<br><br>";
      htmlBody += "ďakujeme za registráciu na Slovak Open Handball.<br><br>";
      htmlBody += "<b>Vaše registračné údaje</b><br>";
      htmlBody += "Meno: " + firstName + "<br>";
      htmlBody += "Priezvisko: " + lastName + "<br>";
      htmlBody += "E-mail: " + recipientEmail + "<br>";
      htmlBody += "Heslo: <i>(ktoré ste zadali v registračnom formulári)</i><br>";
      htmlBody += "Telefónne číslo: " + (contactPhoneNumber || '-') + "<br>";
      htmlBody += "<br><i>E-mailová adresa a heslo budú potrebné na prípadnú neskoršiu úpravu údajov poskytnutých v registračnom formulári na webovej stránke turnaja.</i><br><br>";

      if (billing) {
        htmlBody += "<br><b>Fakturačné údaje</b><br>";
        htmlBody += "Oficiálny názov klubu: " + (billing.clubName || '-') + "<br>";
        htmlBody += "IČO: " + (billing.ico || '-') + "<br>";
        htmlBody += "DIČ: " + (billing.dic || '-') + "<br>";
        htmlBody += "IČ DPH: " + (billing.icDph || '-') + "<br>";
      }

      htmlBody += "<b>Fakturačná adresa</b><br>";
      htmlBody += "Ulica: " + (street || '-') + " " + (houseNumber || '-') + "<br>";

      var rawZipCode = postalCode ? postalCode.replace(/\D/g, '') : '';
      var formattedZipCode = rawZipCode.length === 5 ?
        rawZipCode.substring(0, 3) + ' ' + rawZipCode.substring(3, 5) :
        (rawZipCode || '-');
      htmlBody += "PSČ: " + formattedZipCode + "<br>";
      htmlBody += "Mesto: " + (city || '-') + "<br>";
      htmlBody += "Krajina: " + (country || '-') + "<br>";

      if (teams && Object.keys(teams).length > 0) {
        htmlBody += "<br><b>Registrované tímy a detaily</b><br>";
        for (var categoryName in teams) {
          if (teams.hasOwnProperty(categoryName)) {
            var teamsInCategory = teams[categoryName];
            htmlBody += "<b>Kategória: " + categoryName + "</b><br>";
            if (teamsInCategory && teamsInCategory.length > 0) {
              teamsInCategory.forEach(function(team, index) {
                htmlBody += "&nbsp;&nbsp;&nbsp;Tím " + (index + 1) + ": " + (team.teamName || '-') + "<br>";
                htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Počet hráčov: " + (team.players || 0) + "<br>";
                htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Členovia realizačného tímu (ženy): " + (team.womenTeamMembers || 0) + "<br>";
                htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Členovia realizačného tímu (muži): " + (team.menTeamMembers || 0) + "<br>";
                htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Šoféri (muži): " + (team.arrival && team.arrival.drivers ? (team.arrival.drivers.male || 0) : 0) + "<br>";
                htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Šoféri (ženy): " + (team.arrival && team.arrival.drivers ? (team.arrival.drivers.female || 0) : 0) + "<br>";

                var teamAccommodationType = team.accommodation ? team.accommodation.type : null;
                htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Ubytovanie: " + (teamAccommodationType || 'Bez ubytovania') + "<br>";

                var teamArrivalType = team.arrival ? team.arrival.type : null;
                var teamArrivalTime = team.arrival ? team.arrival.time : null;
                var maleDriversCount = team.arrival && team.arrival.drivers ? team.arrival.drivers.male : null;
                var femaleDriversCount = team.arrival && team.arrival.drivers ? team.arrival.drivers.female : null;

                htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Doprava: " + (teamArrivalType || 'Nezadaný') + "<br>";
                if ((teamArrivalType === 'verejná doprava - vlak' || teamArrivalType === 'verejná doprava - autobus') && teamArrivalTime) {
                  htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Čas príchodu: " + teamArrivalTime + "<br>";
                } else if (teamArrivalType === 'vlastná doprava') {
                  if (maleDriversCount !== null && maleDriversCount > 0) {
                    htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Počet šoférov (muži): " + maleDriversCount + "<br>";
                  }
                  if (femaleDriversCount !== null && femaleDriversCount > 0) {
                    htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Počet šoférok (ženy): " + femaleDriversCount + "<br>";
                  }
                }

                var jerseyColors = team.jerseyColors || {};
                var homeColor = (jerseyColors.color1 || '').trim();
                var awayColor = (jerseyColors.color2 || '').trim();

                htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<b>Farby dresov:</b> ";
                if (homeColor || awayColor) {
                  var home = homeColor ? homeColor + "" : "";
                  var away = awayColor ? awayColor + "" : "";
                  var separator = (home && away) ? " / " : "";
                  htmlBody += home + separator + away;
                } else {
                  htmlBody += "nezadané";
                }
                htmlBody += "<br>";

                var teamPackageDetails = team.packageDetails;
                if (teamPackageDetails) {
                  htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<b>Balíček:</b> " + (teamPackageDetails.name || '-') + " (" + (teamPackageDetails.price || 0) + " € / osoba)<br>";

                  if (teamPackageDetails.meals) {
                    htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Stravovanie - bez stravy<br>";
                    var mealDates = Object.keys(teamPackageDetails.meals).filter(function(key) {
                      return key !== 'participantCard';
                    }).sort();

                    mealDates.forEach(function(date) {
                      var mealsForDay = teamPackageDetails.meals[date];
                      var includedItems = [];
                      if (mealsForDay.breakfast === 1) includedItems.push('raňajky');
                      if (mealsForDay.lunch === 1) includedItems.push('obed');
                      if (mealsForDay.dinner === 1) includedItems.push('večera');
                      if (mealsForDay.refreshment === 1) includedItems.push('občerstvenie');

                      if (includedItems.length > 0) {
                        htmlBody = htmlBody.replace(/ - bez stravy/g, "");
                        try {
                          var dateObj = new Date(date + 'T00:00:00');
                          var slovakDay = getSlovakShortDayName(dateObj);
                          var displayDate = slovakDay + ' ' + Utilities.formatDate(dateObj, Session.getScriptTimeZone(), 'd.M.');
                          htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;" + displayDate + ": " + includedItems.join(', ') + "<br>";
                        } catch (e) {
                          Logger.log("Chyba pri formátovaní dátumu v balíčku: " + date + " - " + e.message);
                          htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;" + date + ": " + includedItems.join(', ') + "<br>";
                        }
                      }
                    });

                    if (teamPackageDetails.meals.participantCard === 1) {
                      htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Zahŕňa účastnícku kartu.<br>";
                    }
                  }
                } else {
                  htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<b>Balíček:</b> Nezadaný<br>";
                }

                if (team.tshirts && team.tshirts.length > 0) {
                  var tshirtsDetails = team.tshirts.filter(function(t) {
                    return t.size && t.quantity > 0;
                  }).map(function(t) {
                    return t.quantity + "× " + t.size;
                  }).join(', ');

                  var totalTshirtQuantity = team.tshirts.reduce(function(sum, t) {
                    return sum + (parseInt(t.quantity, 10) || 0);
                  }, 0);

                  if (tshirtsDetails) {
                    htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<b>Tričká: </b>" + tshirtsDetails + ", <b>celkom: " + totalTshirtQuantity + " ks</b><br>";
                  } else {
                    htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Žiadne tričká objednané.<br>";
                  }
                } else {
                  htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Žiadne tričká objednané.<br>";
                }

                var allParticipants = [];
                (team.playerDetails || []).forEach(function(player) {
                  allParticipants.push({
                    type: 'Hráč',
                    jerseyNumber: player.jerseyNumber || '-',
                    jerseyNumber2: player.jerseyNumber2 || '-',
                    firstName: player.firstName || '-',
                    lastName: player.lastName || '-',
                    dateOfBirth: formatDateAppScript(player.dateOfBirth),
                    registrationNumber: (player.isRegistered && player.registrationNumber) ? player.registrationNumber : '-',
                    address: formatAddressAppScript(player.address)
                  });
                });
                (team.womenTeamMemberDetails || []).forEach(function(member) {
                  allParticipants.push({
                    type: 'Realizačný tím (žena)',
                    jerseyNumber: '-',
                    jerseyNumber2: '-',
                    firstName: member.firstName || '-',
                    lastName: member.lastName || '-',
                    dateOfBirth: formatDateAppScript(member.dateOfBirth),
                    registrationNumber: '-',
                    address: formatAddressAppScript(member.address)
                  });
                });
                (team.menTeamMemberDetails || []).forEach(function(member) {
                  allParticipants.push({
                    type: 'Realizačný tím (muž)',
                    jerseyNumber: '-',
                    jerseyNumber2: '-',
                    firstName: member.firstName || '-',
                    lastName: member.lastName || '-',
                    dateOfBirth: formatDateAppScript(member.dateOfBirth),
                    registrationNumber: '-',
                    address: formatAddressAppScript(member.address)
                  });
                });
                (team.driverDetailsMale || []).forEach(function(driver) {
                  allParticipants.push({
                    type: 'Šofér (muž)',
                    jerseyNumber: '-',
                    jerseyNumber2: '-',
                    firstName: driver.firstName || '-',
                    lastName: driver.lastName || '-',
                    dateOfBirth: formatDateAppScript(driver.dateOfBirth),
                    registrationNumber: '-',
                    address: formatAddressAppScript(driver.address)
                  });
                });
                (team.driverDetailsFemale || []).forEach(function(driver) {
                  allParticipants.push({
                    type: 'Šofér (žena)',
                    jerseyNumber: '-',
                    jerseyNumber2: '-',
                    firstName: driver.firstName || '-',
                    lastName: driver.lastName || '-',
                    dateOfBirth: formatDateAppScript(driver.dateOfBirth),
                    registrationNumber: '-',
                    address: formatAddressAppScript(driver.address)
                  });
                });

                if (allParticipants.length > 0) {
                  htmlBody += "<b>Detaily osôb v tíme</b><br>";
                  htmlBody += "<table style='width:100%; border-collapse: collapse; margin-top: 10px;'>";
                  htmlBody += "<thead style='background-color:#f2f2f2;'><tr>";
                  htmlBody += "<th style='padding: 8px; border: 1px solid #ddd; text-align: left;'>Osoba</th>";
                  htmlBody += "<th style='padding: 8px; border: 1px solid #ddd; text-align: left;'>Číslo dresu (" + ((team.jerseyColors && team.jerseyColors.color1) || 'farba 1') + ")</th>";
                  htmlBody += "<th style='padding: 8px; border: 1px solid #ddd; text-align: left;'>Číslo dresu (" + ((team.jerseyColors && team.jerseyColors.color2) || 'farba 2') + ")</th>";
                  htmlBody += "<th style='padding: 8px; border: 1px solid #ddd; text-align: left;'>Meno</th>";
                  htmlBody += "<th style='padding: 8px; border: 1px solid #ddd; text-align: left;'>Priezvisko</th>";
                  htmlBody += "<th style='padding: 8px; border: 1px solid #ddd; text-align: left;'>Dátum narodenia</th>";
                  htmlBody += "<th style='padding: 8px; border: 1px solid #ddd; text-align: left;'>Číslo registrácie</th>";
                  htmlBody += "<th style='padding: 8px; border: 1px solid #ddd; text-align: left;'>Adresa bydliska</th>";
                  htmlBody += "</tr></thead><tbody>";

                  allParticipants.forEach(function(person) {
                    htmlBody += "<tr>";
                    htmlBody += "<td style='padding: 8px; border: 1px solid #ddd;'>" + person.type + "</td>";
                    htmlBody += "<td style='padding: 8px; border: 1px solid #ddd;'>" + person.jerseyNumber + "</td>";
                    htmlBody += "<td style='padding: 8px; border: 1px solid #ddd;'>" + person.jerseyNumber2 + "</td>";
                    htmlBody += "<td style='padding: 8px; border: 1px solid #ddd;'>" + person.firstName + "</td>";
                    htmlBody += "<td style='padding: 8px; border: 1px solid #ddd;'>" + person.lastName + "</td>";
                    htmlBody += "<td style='padding: 8px; border: 1px solid #ddd;'>" + person.dateOfBirth + "</td>";
                    htmlBody += "<td style='padding: 8px; border: 1px solid #ddd;'>" + person.registrationNumber + "</td>";
                    htmlBody += "<td style='padding: 8px; border: 1px solid #ddd;'>" + person.address + "</td>";
                    htmlBody += "</tr>";
                  });

                  htmlBody += "</tbody></table><br>";
                } else {
                  htmlBody += "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Žiadne osoby zadané pre tento tím.<br>";
                }
                htmlBody += "<br>";
              });
            } else {
              htmlBody += "&nbsp;&nbsp;&nbsp;Žiadne tímy v tejto kategórii.<br>";
            }
          }
        }
      } else {
        htmlBody += "<br>Žiadne tímy neboli registrované.<br>";
      }

      if (globalNote) {
        htmlBody += "<br><b>Poznámka:</b><br>";
        htmlBody += globalNote.replace(/\n/g, '<br>') + "<br>";
      }
    }
  } else if (action === 'sendHostelRegistrationEmail') {
    shouldSendEmail = true;
    subject = "Potvrdenie registrácie ubytovne pre Slovak Open Handball";
    htmlBody += "Dobrý deň, " + firstName + " " + lastName + ",<br><br>";
    htmlBody += "ďakujeme za Vašu registráciu ako ubytovne pre turnaj Slovak Open Handball.<br><br>";
    htmlBody += "Váš účet bol zaregistrovaný ako <b>Ubytovňa</b>. Pre úplnú aktiváciu počkajte, prosím, na schválenie účtu administrátorom.<br><br>";
    htmlBody += "<b>Vaše registračné údaje</b><br>";
    htmlBody += "Meno: " + (firstName || '-') + "<br>";
    htmlBody += "Priezvisko: " + (lastName || '-') + "<br>";
    htmlBody += "E-mail: " + (recipientEmail || '-') + "<br>";
    htmlBody += "Ubytovňa: " + (data.accommodationName || '-') + "<br>";
    if (data.accommodationType) {
      htmlBody += "Typ ubytovania: " + data.accommodationType + "<br>";
    }
    htmlBody += "<br><i>Po pokuse o prihlásenie uvidíte informáciu, že váš účet čaká na schválenie.</i><br><br>";
  } else if (action === 'sendAdminApprovalReminder') {
    shouldSendEmail = true;
    subject = "Upozornenie: Čaká sa na schválenie vášho administrátorského účtu";
    htmlBody += "Dobrý deň, " + firstName + " " + lastName + ",<br><br>";
    htmlBody += "Pripomíname, že váš administrátorský účet pre Slovak Open Handball (" + recipientEmail + ") stále čaká na schválenie.<br>";
    htmlBody += "Prosím, počkajte na schválenie. O stave vášho účtu vás budeme informovať.<br><br>";
  } else if (action === 'sendAdminApprovalEmail') {
    shouldSendEmail = true;
    subject = "Váš administrátorský účet bol schválený";
    htmlBody += "Dobrý deň, " + firstName + " " + lastName + ",<br><br>";
    htmlBody += "váš administrátorský účet pre Slovak Open Handball bol schválený.<br>";
    htmlBody += "Teraz sa môžete prihlásiť a získať prístup ku všetkým administrátorským funkciám.<br><br>";
    htmlBody += "<br><br>S pozdravom<br><br>Tím organizátorov turnaja Slovak Open Handball";
  } else if (action === 'sendHostelApprovalEmail') {
    shouldSendEmail = true;
    subject = "Váš účet ubytovne bol schválený";
    htmlBody += "Dobrý deň, " + firstName + " " + lastName + ",<br><br>";
    htmlBody += "váš účet pre ubytovňu <b>" + (data.accommodationName || '-') + "</b> pre Slovak Open Handball bol schválený.<br>";
    htmlBody += "Teraz sa môžete prihlásiť.<br><br>";
  } else {
    Logger.log("Neznáma akcia: " + action);
    return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Neznáma akcia." }))
      .setMimeType(ContentService.MimeType.JSON)
      .addHeader('Access-Control-Allow-Origin', '*');
  }

  if (shouldSendEmail) {
    if (action !== 'sendAdminApprovalEmail') {
      htmlBody += "<br><br>S pozdravom<br><br>";
      htmlBody += "Tím organizátorov turnaja Slovak Open Handball";
    }

    try {
      MailApp.sendEmail({
        to: recipientEmail,
        subject: subject,
        htmlBody: htmlBody
      });
      Logger.log("E-mail úspešne odoslaný na: " + recipientEmail + " s predmetom: " + subject);
      return ContentService.createTextOutput(JSON.stringify({ success: true, message: "E-mail úspešne odoslaný." }))
        .setMimeType(ContentService.MimeType.JSON)
        .addHeader('Access-Control-Allow-Origin', '*');
    } catch (error) {
      Logger.log("Chyba pri odosielaní e-mailu: " + error.message);
      return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Chyba pri odosielaní e-mailu: " + error.message }))
        .setMimeType(ContentService.MimeType.JSON)
        .addHeader('Access-Control-Allow-Origin', '*');
    }
  }

  return ContentService.createTextOutput(JSON.stringify({ success: true, message: "Žiadny e-mail nebol odoslaný (akcia nebola 'sendVolunteerRegistrationEmail', 'sendRegistrationEmail', 'sendHostelRegistrationEmail', 'sendAdminApprovalReminder', 'sendAdminApprovalEmail' ani 'sendHostelApprovalEmail')." }))
    .setMimeType(ContentService.MimeType.JSON)
    .addHeader('Access-Control-Allow-Origin', '*');
}
