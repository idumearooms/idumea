#!/usr/bin/env python3
"""Scarica i calendari iCal di Booking e scrive disponibilita.js.
I link iCal sono segreti: arrivano da variabili d'ambiente (GitHub Secrets), mai scritti nei file."""
import os, re, sys, json, urllib.request, datetime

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

def main(out="disponibilita.js"):
    dati = {"attivo": True,
            "aggiornato": datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC")}
    for chiave, var, var_airbnb in (("suite1", "IDUMEA_ICAL_SUITE1", "IDUMEA_ICAL_AIRBNB_SUITE1"),
                                    ("suite2", "IDUMEA_ICAL_SUITE2", "IDUMEA_ICAL_AIRBNB_SUITE2")):
        url = os.environ.get(var, "")
        if not url:
            sys.exit("Manca il segreto " + var)
        periodi = []
        for u in (url, os.environ.get(var_airbnb, "")):
            if not u:
                continue
            req = urllib.request.Request(u, headers={"User-Agent": "calendario-sito"})
            periodi += leggi_ics(urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace"))
        dati[chiave] = sorted(periodi)
    with open(out, "w", encoding="utf-8") as f:
        f.write("/* File generato automaticamente. Non modificare. */\nwindow.DISPONIBILITA = "
                + json.dumps(dati, indent=1) + ";\n")

if __name__ == "__main__":
    main(*sys.argv[1:])
