/* Generato da prezzi.csv: non modificare a mano */
window.PREZZI_CSV = `# PREZZI DI PROVA (inventati). Modifica con Excel o Fogli Google, salva come CSV, poi esegui scripts/aggiorna_prezzi.py (o chiedimi di farlo).
# Colonne: tipo,suite,da,a,valore,extra,nota        suite = suite1, suite2 oppure all (vale per tutte)
# I prezzi (base, stagione, persona_extra) sono GIA' COMPRENSIVI di tasse di soggiorno. Le righe "tassa" (per stagione) servono solo a togliere la tassa ai bambini esenti.
# Fasce bambini (max 3, suite=all): da/a = eta' in anni interi, "da" compresa e "a" esclusa (2,7 = da 2 a 6 anni).
# Le date "da"/"a" sono nel formato MESE-GIORNO (es. 06-15 = 15 giugno). Se "da" e' dopo "a" il periodo scavalca il Capodanno.
# BANNER EXTRA IN COPERTINA: riga "banner". Nella colonna suite scrivi all (tutte le lingue) oppure it/en/fr/es/de; il testo va nella colonna nota ("Titolo | dettaglio" facoltativo). Senza testo il banner non compare. Se per una lingua c'e' una riga dedicata, vince su "all". Massimo 2.
# SCONTO PROMOZIONALE: riga "offerta". suite = suite1, suite2 o all; da/a = periodo in cui deve ARRIVARE l'ospite (AAAA-MM-GG, oppure MM-GG per ogni anno); valore = percentuale (es. 25). Si applica al totale, dopo lo sconto soggiorni lunghi.
tipo,suite,da,a,valore,extra,nota
base,suite1,,,90,,Prezzo base a notte (prova)
base,suite2,,,100,,Prezzo base a notte (prova)
stagione,suite1,06-15,09-15,130,,Alta stagione estate (prova)
stagione,suite2,06-15,09-15,145,,Alta stagione estate (prova)
stagione,suite1,12-20,01-06,115,,Natale e Capodanno (prova)
stagione,suite2,12-20,01-06,125,,Natale e Capodanno (prova)
minimo,all,,,2,,Soggiorno minimo in notti (prova)
minimo,all,06-15,09-15,3,,Minimo in alta stagione (prova)
minimo,all,12-20,01-06,3,,Minimo a Natale e Capodanno (prova)
persona_extra,suite1,,,20,2,Euro a notte per ogni ospite oltre i 2 inclusi (prova)
persona_extra,suite2,,,20,2,Euro a notte per ogni ospite oltre i 2 inclusi (prova)
capienza,suite1,,,3,,Ospiti massimi (prova)
capienza,suite2,,,3,,Ospiti massimi (prova)
punteggio,all,,,9.6,,Punteggio Booking da 1 a 10 (copertina e recensioni)
sconto,all,7,,10,,Sconto % per soggiorni di almeno 7 notti (prova)
tassa,all,,,2,5,Tassa bassa stagione: euro a persona a notte max 5 notti. Serve SOLO a togliere la tassa ai bambini esenti (prova)
tassa,all,06-15,09-15,3,5,Tassa alta stagione (prova)
bambini_non_accettati,all,0,2,,,Da 0 a 2 anni non compiuti: non accettati (prova)
bambini_gratis,all,2,7,,,Da 2 a 7 anni non compiuti: non pagano ne soggiorno ne tasse (prova)
bambini_solo_soggiorno,all,7,13,,,Da 7 a 13 anni non compiuti (fino a 12 anni compiuti): pagano il soggiorno ma non le tasse (prova)
`;
