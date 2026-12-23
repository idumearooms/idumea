#!/usr/bin/env python3
"""Legge i prezzi dal Foglio Google (lo stesso indirizzo /exec che usa il sito) e riscrive prezzi.csv e prezzi.js,
cosi' la copia di riserva e' sempre l'ULTIMA versione letta dal Foglio.

Regole di sicurezza:
 - si riscrive SOLO se la risposta e' completa e valida (ok = true, 72 tariffe: 2 suite x 12 mesi x 3 ospiti, nessun errore);
   altrimenti resta l'ultima copia buona e lo script termina con errore (GitHub ti scrive);
 - si riscrive SOLO se i prezzi sono davvero cambiati (nessun salvataggio inutile);
 - l'indirizzo /exec e' quello scritto in index.html (urlScript): non c'e' niente di segreto da aggiungere."""
import re, sys, json, urllib.request

def indirizzo(index="index.html"):
    t = open(index, encoding="utf-8").read()
    m = re.search(r'urlScript:\s*"(https?://[^"]+)"', t)
    if not m:
        sys.exit("urlScript non trovato in index.html")
    return m.group(1)

def scarica(url, tentativi=3):
    import time
    ultimo = None
    for t in range(tentativi):
        try:
            req = urllib.request.Request(url + ("&" if "?" in url else "?") + "azione=prezzi", headers={"User-Agent": "prezzi-sito"})
            return json.loads(urllib.request.urlopen(req, timeout=40).read().decode("utf-8"))  # segue da solo i reindirizzamenti di Google
        except Exception as e:  # noqa
            ultimo = e
            if t < tentativi - 1:
                time.sleep(5 * (t + 1))
    sys.exit("Impossibile leggere il Foglio: %s" % ultimo)

def valida(j):
    if not isinstance(j, dict) or j.get("ok") is not True or not isinstance(j.get("csv"), str):
        sys.exit("Il Foglio ha risposto con un problema (copia di riserva NON toccata): %s" % (j.get("errori") if isinstance(j, dict) else j))
    righe = [r for r in j["csv"].split("\n") if r.strip()]
    tar = [r for r in righe if r.startswith("tariffa,")]
    if not righe[0].startswith("tipo,") or len(tar) != 72:
        sys.exit("Risposta incompleta (tariffe trovate: %d, attese 72): copia di riserva NON toccata" % len(tar))
    return j["csv"].strip()

def main(csv_path="prezzi.csv", js_path="prezzi.js", index="index.html"):
    nuovo = valida(scarica(indirizzo(index)))
    try:
        vecchio = open(csv_path, encoding="utf-8").read()
    except FileNotFoundError:
        vecchio = ""
    intest = "".join(l + "\n" for l in vecchio.split("\n") if l.startswith("#"))
    corpo_vecchio = "\n".join(l for l in vecchio.split("\n") if not l.startswith("#")).strip()
    if corpo_vecchio == nuovo:
        print("Prezzi invariati: niente da salvare")
        return
    if not intest:
        intest = "# PREZZI DI RISERVA: copia dell'ultima lettura del Foglio Google (aggiornata dal robot). Non modificare a mano.\n"
    testo = intest + nuovo + "\n"
    open(csv_path, "w", encoding="utf-8").write(testo)
    t = testo.replace("\\", "\\\\").replace("`", "'")
    open(js_path, "w", encoding="utf-8").write("/* Generato da prezzi.csv: non modificare a mano */\nwindow.PREZZI_CSV = `" + t + "`;\n")
    print("Prezzi aggiornati dal Foglio")

if __name__ == "__main__":
    main(*sys.argv[1:])
