/**
 * Idumea Rooms – Un solo script, due schede nel tuo Foglio Google (privato):
 *   • "Prezzi"     → tu cambi i prezzi qui; il sito li legge (lo script li controlla prima).
 *   • "Preventivi" → qui arrivano le richieste dei clienti (con le loro note), più una email di notifica.
 * Gratuito: usa solo Google Fogli e Gmail. Segui la GUIDA passo passo.
 */

// ✏️ DA MODIFICARE ─────────────────────────────────────────
var EMAIL_HOST        = "idumearooms@gmail.com"; // dove arriva la notifica
var NOME_ATTIVITA     = "Idumea Rooms";
var CONFERMA_AL_CLIENTE = true;                  // true = manda una mail di conferma se il cliente ha lasciato un'email
var MAX_RICHIESTE_ORA = 6;                       // anti-spam: richieste massime per lo stesso contatto in un'ora
// ───────────────────────────────────────────────────────────

var NOME_FOGLIO = "Preventivi";
var NOME_PREZZI = "Prezzi";
var MAX_RICHIESTE_TOTALI_ORA = 30;               // anti-spam: tetto totale di richieste in un'ora (tutti i contatti insieme)
var MESI_CONSERVAZIONE = 12;                     // le richieste più vecchie di tanti mesi si cancellano con CANCELLA_VECCHIE_RICHIESTE
var MINUTI_CACHE_PREZZI = 5;                     // i prezzi cambiati nel foglio arrivano sul sito entro questi minuti
var INTESTAZIONI = ["Data e ora", "Nome", "Contatto", "Suite", "Arrivo", "Partenza", "Notti", "Adulti", "Bambini", "Totale indicativo (€)", "Note del cliente", "Preventivo", "Consenso privacy (data e ora)", "Stato"];

function doPost(e) {
  try {
    if (e.postData.contents.length > 8000) return risposta("errore");
    var d = JSON.parse(e.postData.contents);

    // 1) Anti-spam: il campo trappola dev'essere vuoto
    if (d.sito_web) return risposta("ok");

    // 1b) Senza consenso privacy la richiesta non viene salvata
    if (d.consenso !== true) return risposta("consenso");

    // 2) Controlli di base
    var contatto = pulisci(d.contatto, 120);
    if (!contatto) return risposta("errore");
    var email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contatto);
    var tel = !email && contatto.replace(/\D/g, "").length >= 7 && /^[+\d\s().\-']+$/.test(contatto);
    if (!email && !tel) return risposta("errore");
    var note = pulisci(d.note, 1000);
    if ((note.match(/https?:\/\//gi) || []).length > 2) return risposta("ok"); // troppi link nelle note: quasi sicuramente spam, lo ignoro

    // 3) Anti-spam: troppe richieste dallo stesso contatto
    var cache = CacheService.getScriptCache();
    var chiave = "n_" + contatto.toLowerCase().replace(/[^a-z0-9+@.]/g, "");
    var n = parseInt(cache.get(chiave) || "0", 10);
    if (n >= MAX_RICHIESTE_ORA) return risposta("limite");
    cache.put(chiave, String(n + 1), 3600);
    var tot = parseInt(cache.get("n_tot") || "0", 10);
    if (tot >= MAX_RICHIESTE_TOTALI_ORA) return risposta("limite");
    cache.put("n_tot", String(tot + 1), 3600);

    // 4) Salva sul foglio (con un "lucchetto" perché due richieste insieme non si pestino i piedi)
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    var foglio = prendiFoglio();
    var riga = [
      new Date(),
      pulisci(d.nome, 80),
      contatto,
      pulisci(d.suite, 40),
      pulisci(d.checkin, 12),
      pulisci(d.checkout, 12),
      Number(d.notti) || "",
      Number(d.adulti) || "",
      Number(d.bambini) || 0,
      Number(d.totale) || "",
      note,
      pulisci(d.preventivo, 2000),
      Utilities.formatDate(new Date(), "Europe/Rome", "dd/MM/yyyy HH:mm") + " – consenso dato",
      "Da gestire"
    ];
    foglio.appendRow(riga);
    lock.releaseLock();

    // 5) Notifica all'host
    var oggetto = "Nuova richiesta di preventivo – " + pulisci(d.suite, 40) + " (" + pulisci(d.checkin, 12) + " → " + pulisci(d.checkout, 12) + ")";
    var corpo = "Hai ricevuto una nuova richiesta dal sito.\n\n" +
      "Contatto: " + contatto + (d.nome ? "  (" + pulisci(d.nome, 80) + ")" : "") + "\n\n" +
      (note ? "NOTE DEL CLIENTE:\n" + note + "\n\n" : "") +
      pulisci(d.preventivo, 2000) + "\n\n" +
      "La richiesta è salvata anche nel tuo Foglio Google, scheda 'Preventivi'.\n\n" + "Prezzi usati: " + (d.fonte === "foglio" ? "dal Foglio Google ✔" : "DI RISERVA (prezzi.csv): controlla il Foglio!");
    MailApp.sendEmail({ to: EMAIL_HOST, subject: oggetto, body: corpo, replyTo: email ? contatto : EMAIL_HOST });

    // 6) Conferma al cliente (solo se ha lasciato un'email)
    if (CONFERMA_AL_CLIENTE && email) {
      MailApp.sendEmail({
        to: contatto,
        subject: "Abbiamo ricevuto la Sua richiesta – " + NOME_ATTIVITA,
        body: "Grazie per averci scritto!\n\nAbbiamo ricevuto la Sua richiesta di preventivo e Le risponderemo il prima possibile.\n" +
              "Ricordi: il preventivo che ha visto sul sito è indicativo e non vincolante, e sarà da noi confermato.\n\n" +
              (note ? "Le Sue note: " + note + "\n\n" : "") + "Ecco il riepilogo:\n\n" + pulisci(d.preventivo, 2000) + "\n\nA presto,\n" + NOME_ATTIVITA,
        name: NOME_ATTIVITA,
        replyTo: EMAIL_HOST
      });
    }
    return risposta("ok");
  } catch (err) {
    try { MailApp.sendEmail(EMAIL_HOST, "Errore sul modulo del sito", String(err)); } catch (x) {}
    return risposta("errore");
  }
}

// Il sito chiama questo indirizzo con ?azione=prezzi per leggere i prezzi dal foglio "Prezzi".
// Aprendolo dal browser senza nulla, vedi solo "Lo script è attivo".
function doGet(e) {
  if (e && e.parameter && e.parameter.azione === "prezzi") {
    var cache = CacheService.getScriptCache();
    var c = cache.get("prezzi_json");
    if (c) return json(c);
    var r = JSON.stringify(leggiPrezzi());
    var ris = JSON.parse(r);
    if (ris.ok) cache.put("prezzi_json", r, MINUTI_CACHE_PREZZI * 60); // salvo in memoria solo se è tutto giusto
    return json(r);
  }
  return risposta("Lo script è attivo ✔");
}

var TIPI_FASCE = ["bambini_non_accettati", "bambini_gratis", "bambini_solo_soggiorno"];
var TIPI = ["base", "stagione", "minimo", "persona_extra", "capienza", "sconto", "tassa", "punteggio", "offerta", "banner"].concat(TIPI_FASCE);
var SUITE_OK = ["suite1", "suite2", "all"];
var LINGUE_BANNER = ["all", "it", "en", "fr", "es", "de"];   // per i banner la colonna 'suite' indica la lingua (all = tutte)

// Legge la scheda "Prezzi", controlla ogni riga e la trasforma nel testo che il sito capisce.
function leggiPrezzi() {
  var errori = [], righe = [];
  var f = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOME_PREZZI);
  if (!f) return { ok: false, errori: ["Manca la scheda 'Prezzi'."], csv: "" };
  var v = f.getDataRange().getValues();
  var tipiTrovati = {}, fasce = [];
  for (var i = 1; i < v.length; i++) {
    var r = v[i], n = i + 1;
    var tipo = String(r[0]).trim().toLowerCase();
    if (!tipo || tipo.charAt(0) === "#") continue;
    var suite = String(r[1]).trim().toLowerCase();
    if (TIPI.indexOf(tipo) < 0) { errori.push("Riga " + n + ": tipo '" + tipo + "' non valido."); continue; }
    if (tipo === "banner") {
      // Banner extra in copertina: il testo è nella colonna 'nota'. Se il testo è vuoto il banner non compare (e non è un errore).
      if (LINGUE_BANNER.indexOf(suite) < 0) { errori.push("Riga " + n + ": per un banner nella colonna suite scrivi all (tutte le lingue) oppure it, en, fr, es, de."); continue; }
      var testoB = String(r[6] == null ? "" : r[6]).replace(/[\r\n]+/g, " ").trim();
      if (!testoB) continue;
      if (testoB.length > 140) { errori.push("Riga " + n + ": il testo del banner è troppo lungo (massimo 140 caratteri)."); continue; }
      righe.push(["banner", suite, "", "", 0, "", encodeURIComponent(testoB)].join(","));
      continue;
    }
    if (SUITE_OK.indexOf(suite) < 0) { errori.push("Riga " + n + ": suite deve essere suite1, suite2 o all."); continue; }
    var eFascia = TIPI_FASCE.indexOf(tipo) >= 0;
    var val = ((eFascia) && String(r[4]).trim() === "") ? 0 : numero(r[4]);   // per le fasce bambini la colonna 'valore' può restare vuota
    if (val === null || val < 0) { errori.push("Riga " + n + ": il valore deve essere un numero (es. 90 oppure 2,5)."); continue; }
    if (tipo === "punteggio" && (val < 1 || val > 10)) { errori.push("Riga " + n + ": il punteggio Booking deve essere un numero tra 1 e 10 (es. 9,6)."); continue; }
    var extra = r[5] === "" ? "" : numero(r[5]);
    if (extra === null) { errori.push("Riga " + n + ": 'extra' deve essere un numero oppure vuoto."); continue; }
    var da, a;
    if (eFascia) {
      if (suite !== "all") { errori.push("Riga " + n + ": le fasce dei bambini valgono per tutte le suite: scrivi 'all' nella colonna suite."); continue; }
      da = numero(r[2]); a = numero(r[3]);
      if (da === null || a === null || da < 0 || a > 18 || da >= a || da !== Math.floor(da) || a !== Math.floor(a)) { errori.push("Riga " + n + ": nelle fasce dei bambini scrivi in 'da' e 'a' due età in anni interi (es. 2 e 7), con 'da' più piccolo di 'a'."); continue; }
      fasce.push({ da: da, a: a, riga: n });
    }
    else if (tipo === "offerta") {
      if (val <= 0 || val > 100) { errori.push("Riga " + n + ": nello sconto promozionale il valore è la percentuale, un numero tra 1 e 100 (es. 25)."); continue; }
      da = dataOfferta(r[2]); a = dataOfferta(r[3]);
      if (!da || !a) { errori.push("Riga " + n + ": nello sconto promozionale scrivi sia 'da' sia 'a', con date nel formato AAAA-MM-GG (es. 2027-03-01) oppure MM-GG per ogni anno (es. 03-01)."); continue; }
      if (da.length !== a.length) { errori.push("Riga " + n + ": 'da' e 'a' devono avere lo stesso formato (entrambe con l'anno oppure entrambe senza)."); continue; }
      if (da.length > 5 && da > a) { errori.push("Riga " + n + ": la data 'a' è prima della data 'da'."); continue; }
    }
    else if (tipo === "sconto") { da = numero(r[2]); a = ""; if (da === null) { errori.push("Riga " + n + ": per lo sconto scrivi in 'da' il numero minimo di notti (es. 7)."); continue; } }
    else {
      da = dataMG(r[2]); a = dataMG(r[3]);
      if (da === null || a === null) { errori.push("Riga " + n + ": le date devono essere nel formato MM-GG (es. 06-15)."); continue; }
      if ((da === "") !== (a === "")) { errori.push("Riga " + n + ": scrivi sia 'da' sia 'a', oppure lasciali entrambi vuoti."); continue; }
    }
    tipiTrovati[tipo + "_" + suite] = 1;
    righe.push([tipo, suite, da, a, val, extra, String(r[6] || "").replace(/[,\n\r]/g, " ")].join(","));
  }
  // Controllo delle fasce bambini: al massimo 3, la prima parte da 0, nessun buco e nessuna sovrapposizione
  if (fasce.length > 3) errori.push("Le fasce dei bambini sono " + fasce.length + ": al massimo 3.");
  fasce.sort(function (x, y) { return x.da - y.da; });
  for (var k = 0; k < fasce.length; k++) {
    if (k === 0 && fasce[0].da !== 0) errori.push("La prima fascia dei bambini deve partire da 0 anni (riga " + fasce[0].riga + ").");
    if (k > 0 && fasce[k].da < fasce[k - 1].a) errori.push("Le fasce dei bambini si sovrappongono (righe " + fasce[k - 1].riga + " e " + fasce[k].riga + ").");
    if (k > 0 && fasce[k].da > fasce[k - 1].a) errori.push("Tra due fasce dei bambini c'è un buco di età (righe " + fasce[k - 1].riga + " e " + fasce[k].riga + "): la 'a' di una deve essere uguale alla 'da' della successiva.");
  }
  ["suite1", "suite2"].forEach(function (s) {
    if (!tipiTrovati["base_" + s]) errori.push("Manca il prezzo 'base' per " + s + ".");
    if (!tipiTrovati["capienza_" + s]) errori.push("Manca la 'capienza' per " + s + ".");
  });
  return { ok: errori.length === 0, errori: errori, csv: "tipo,suite,da,a,valore,extra,nota\n" + righe.join("\n"), aggiornato: Utilities.formatDate(new Date(), "Europe/Rome", "dd/MM/yyyy HH:mm") };
}

// Accetta 90, "90", "2,5" e "2.5"
function numero(x) {
  if (typeof x === "number") return x;
  var t = String(x).trim().replace(",", ".");
  return t !== "" && !isNaN(t) ? parseFloat(t) : null;
}

// Capisce le date anche se Fogli le ha trasformate in vere date. Restituisce "MM-GG", "" (vuota) o null (errore).
function dataMG(x) {
  if (x === "" || x == null) return "";
  if (Object.prototype.toString.call(x) === "[object Date]") return Utilities.formatDate(x, "Europe/Rome", "MM-dd");
  var m = String(x).trim().match(/^(\d{1,2})[-\/](\d{1,2})$/);
  if (!m) return null;
  var mese = parseInt(m[1], 10), g = parseInt(m[2], 10);
  if (mese < 1 || mese > 12 || g < 1 || g > 31) return null;
  return ("0" + mese).slice(-2) + "-" + ("0" + g).slice(-2);
}

// Date dello sconto promozionale: "AAAA-MM-GG" (solo quell'anno) oppure "MM-GG" (ogni anno). Accetta anche GG/MM/AAAA e le vere date di Fogli. Restituisce "" se non valida.
function dataOfferta(x) {
  if (x === "" || x == null) return "";
  if (Object.prototype.toString.call(x) === "[object Date]") return Utilities.formatDate(x, "Europe/Rome", "yyyy-MM-dd");
  var t = String(x).trim(), m;
  if ((m = t.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/))) return ok3(m[1], m[2], m[3]);
  if ((m = t.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/))) return ok3(m[3], m[2], m[1]);
  var mg = dataMG(t);
  return mg ? mg : "";
}
function ok3(y, mo, g) {
  mo = parseInt(mo, 10); g = parseInt(g, 10);
  if (mo < 1 || mo > 12 || g < 1 || g > 31) return "";
  return y + "-" + ("0" + mo).slice(-2) + "-" + ("0" + g).slice(-2);
}

// Menu comodo nel Foglio: "Idumea → Controlla i prezzi"
function onOpen() {
  SpreadsheetApp.getUi().createMenu("Idumea").addItem("Controlla i prezzi", "CONTROLLA_PREZZI").addToUi();
}
function CONTROLLA_PREZZI() {
  var r = leggiPrezzi();
  SpreadsheetApp.getUi().alert(r.ok ? "Tutto a posto ✔ I prezzi sono corretti." : "Ho trovato questi problemi:\n\n" + r.errori.join("\n"));
}

function prendiFoglio() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var f = ss.getSheetByName(NOME_FOGLIO) || ss.insertSheet(NOME_FOGLIO);
  if (f.getLastRow() === 0) {
    f.appendRow(INTESTAZIONI);
    f.setFrozenRows(1);
    f.getRange(1, 1, 1, INTESTAZIONI.length).setFontWeight("bold");
  }
  return f;
}

// Toglie caratteri pericolosi e impedisce che il foglio interpreti il testo come una formula
function pulisci(v, max) {
  var t = String(v == null ? "" : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}

function risposta(t) {
  return ContentService.createTextOutput(t).setMimeType(ContentService.MimeType.TEXT);
}

// Crea la scheda "Prezzi" con i prezzi di esempio (solo se è vuota) e il menu a tendina per evitare errori
function preparaPrezzi() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var f = ss.getSheetByName(NOME_PREZZI) || ss.insertSheet(NOME_PREZZI);
  f.getRange("C:D").setNumberFormat("@"); // colonne date in "testo normale": Fogli non le trasforma più in date
  if (f.getLastRow() === 0) {
    var dati = [
      ["tipo", "suite", "da", "a", "valore", "extra", "nota"],
      ["base", "suite1", "", "", 90, "", "Prezzo base a notte (prova)"],
      ["base", "suite2", "", "", 100, "", "Prezzo base a notte (prova)"],
      ["stagione", "suite1", "06-15", "09-15", 130, "", "Alta stagione estate (prova)"],
      ["stagione", "suite2", "06-15", "09-15", 145, "", "Alta stagione estate (prova)"],
      ["stagione", "suite1", "12-20", "01-06", 115, "", "Natale e Capodanno (prova)"],
      ["stagione", "suite2", "12-20", "01-06", 125, "", "Natale e Capodanno (prova)"],
      ["minimo", "all", "", "", 2, "", "Soggiorno minimo in notti (prova)"],
      ["minimo", "all", "06-15", "09-15", 3, "", "Minimo in alta stagione (prova)"],
      ["minimo", "all", "12-20", "01-06", 3, "", "Minimo a Natale e Capodanno (prova)"],
      ["persona_extra", "suite1", "", "", 20, 2, "Euro a notte per ogni ospite oltre i 2 inclusi (prova)"],
      ["persona_extra", "suite2", "", "", 20, 2, "Euro a notte per ogni ospite oltre i 2 inclusi (prova)"],
      ["capienza", "suite1", "", "", 3, "", "Ospiti massimi (prova)"],
      ["capienza", "suite2", "", "", 3, "", "Ospiti massimi (prova)"],
      ["punteggio", "all", "", "", 9.6, "", "Punteggio Booking (da 1 a 10): cambia qui e si aggiorna in tutto il sito"],
      ["sconto", "all", 7, "", 10, "", "Sconto % per soggiorni di almeno 7 notti (prova)"],
      ["tassa", "all", "", "", 2, 5, "Tassa bassa stagione: euro a persona a notte, max 5 notti. Serve SOLO a togliere la tassa ai bambini esenti (prova)"],
      ["tassa", "all", "06-15", "09-15", 3, 5, "Tassa alta stagione (prova)"],
      ["bambini_non_accettati", "all", 0, 2, "", "", "Da 0 a 2 anni non compiuti: non accettati (prova)"],
      ["bambini_gratis", "all", 2, 7, "", "", "Da 2 a 7 anni non compiuti: non pagano né soggiorno né tasse (prova)"],
      ["bambini_solo_soggiorno", "all", 7, 13, "", "", "Da 7 a 13 anni non compiuti (fino a 12 anni compiuti): pagano il soggiorno ma non le tasse (prova)"]
    ];
    f.getRange(1, 1, dati.length, 7).setValues(dati);
    f.setFrozenRows(1);
    f.getRange(1, 1, 1, 7).setFontWeight("bold").setBackground("#F1E6D2");
    f.setColumnWidth(7, 380);
  }
  // menu a tendina: non puoi scrivere un tipo o una suite sbagliati
  f.getRange("A2:A200").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(TIPI, true).setAllowInvalid(false).setHelpText("Scegli dalla lista").build());
  f.getRange("B2:B200").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(SUITE_OK.concat(["it", "en", "fr", "es", "de"]), true).setAllowInvalid(false).setHelpText("suite1, suite2 oppure all (per i banner: all, it, en, fr, es, de)").build());
  return f;
}

// Esegui UNA volta questa funzione (pulsante ▶ Esegui) per dare i permessi a Google e creare le schede "Prezzi" e "Preventivi"
function PROVA_INIZIALE() {
  preparaPrezzi();
  prendiFoglio();
  MailApp.sendEmail(EMAIL_HOST, "Prova: lo script funziona", "Se leggi questa email, le notifiche funzionano.");
}

// Cancella dalla scheda "Preventivi" le richieste più vecchie di MESI_CONSERVAZIONE mesi (privacy: conservazione limitata).
// Si può lanciare a mano oppure far partire da sola ogni mese (vedi GUIDA: "Cancellazione automatica").
function CANCELLA_VECCHIE_RICHIESTE() {
  var f = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOME_FOGLIO);
  if (!f || f.getLastRow() < 2) return;
  var limite = new Date(); limite.setMonth(limite.getMonth() - MESI_CONSERVAZIONE);
  var v = f.getRange(2, 1, f.getLastRow() - 1, 1).getValues();
  for (var i = v.length - 1; i >= 0; i--) {          // dal basso, così le righe non si spostano
    var d = v[i][0];
    if (Object.prototype.toString.call(d) === "[object Date]" && d < limite) f.deleteRow(i + 2);
  }
}

function json(t) {
  return ContentService.createTextOutput(t).setMimeType(ContentService.MimeType.JSON);
}
