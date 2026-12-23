#!/usr/bin/env python3
"""Scarica i calendari iCal (Booking e, se presenti, Airbnb) e scrive disponibilita.js.
I link iCal sono segreti: arrivano da variabili d'ambiente (GitHub Secrets), mai scritti nei file.

Se un calendario non risponde: il robot riprova 3 volte; se continua a non rispondere tiene le ULTIME date note
di quella fonte (salvate nel file stesso), aggiorna tutte le altre e alla fine termina con ERRORE, cosi' GitHub ti manda
un'email. In quel caso l'orario "aggiornato" non cambia, cosi' si vede che i dati non sono freschi."""
import os, re, sys, json, time, urllib.request, datetime

def leggi_ics(testo):
    testo = re.sub(r"\r?\n[ \t]", "", testo)  # righe spezzate
    periodi = []
    for ev in re.findall(r"BEGIN:VEVENT(.*?)END:VEVENT", testo, re.S):
        a = re.search(r"DTSTART[^:]*:(\d{8})", ev)
        b = re.search(r"DTEND[^:]*:(\d{8})", ev)
        if a and b:
            f = lambda s: "%s-%s-%s" % (s[:4], s[4:6], s[6:8])
            periodi.append([f(a.group(1)), f(b.group(1))])
    return sorted(periodi)

def scarica(url, tentativi=3):
    """Restituisce i periodi, oppure solleva l'ultimo errore dopo i tentativi."""
    ultimo = None
    for t in range(tentativi):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "calendario-sito"})
            testo = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
            if "BEGIN:VCALENDAR" not in testo:
                raise ValueError("la risposta non e' un calendario")
            return leggi_ics(testo)
        except Exception as e:  # noqa
            ultimo = e
            if t < tentativi - 1:
                time.sleep(5 * (t + 1))
    raise ultimo

def leggi_precedente(out):
    try:
        t = open(out, encoding="utf-8").read()
        return json.loads(t[t.index("{"):t.rindex("}") + 1])
    except Exception:
        return {}

def unisci(periodi):
    return sorted([list(p) for p in {tuple(p) for p in periodi}])

def main(out="disponibilita.js"):
    prec = leggi_precedente(out)
    fonti_prec = prec.get("fonti", {})
    dati = {"attivo": True, "aggiornato": prec.get("aggiornato", ""), "fonti": {}}
    problemi = []
    for chiave, var_b, var_a in (("suite1", "IDUMEA_ICAL_SUITE1", "IDUMEA_ICAL_AIRBNB_SUITE1"),
                                 ("suite2", "IDUMEA_ICAL_SUITE2", "IDUMEA_ICAL_AIRBNB_SUITE2")):
        if not os.environ.get(var_b):
            sys.exit("Manca il segreto " + var_b)
        tutte = []
        dati["fonti"][chiave] = {}
        for nome, var in (("booking", var_b), ("airbnb", var_a)):
            url = os.environ.get(var, "")
            if not url:
                continue  # Airbnb e' facoltativo
            try:
                periodi = scarica(url)
            except Exception as e:  # noqa
                vecchi = fonti_prec.get(chiave, {}).get(nome)
                problemi.append("%s %s: %s (%s)" % (chiave, nome, e, "tengo le ultime date note" if vecchi is not None else "nessuna data precedente!"))
                if vecchi is None:
                    continue
                periodi = vecchi
            dati["fonti"][chiave][nome] = periodi
            tutte += periodi
        dati[chiave] = unisci(tutte)
    if not problemi:
        dati["aggiornato"] = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    elif not dati["aggiornato"]:
        dati["aggiornato"] = ""
    ordine = {k: dati[k] for k in ("attivo", "aggiornato", "suite1", "suite2", "fonti")}
    with open(out, "w", encoding="utf-8") as f:
        f.write("/* File generato automaticamente. Non modificare. */\nwindow.DISPONIBILITA = "
                + json.dumps(ordine, indent=1) + ";\n")
    if problemi:
        print("ATTENZIONE, calendari non raggiungibili:\n - " + "\n - ".join(problemi), file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main(*sys.argv[1:])
