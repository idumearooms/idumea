#!/usr/bin/env python3
"""Trasforma prezzi.csv in prezzi.js (serve per aprire la pagina anche con doppio clic sul computer)."""
import sys
src = sys.argv[1] if len(sys.argv) > 1 else "prezzi.csv"
out = sys.argv[2] if len(sys.argv) > 2 else "prezzi.js"
t = open(src, encoding="utf-8").read().replace("\\", "\\\\").replace("`", "'")
open(out, "w", encoding="utf-8").write("/* Generato da prezzi.csv: non modificare a mano */\nwindow.PREZZI_CSV = `" + t + "`;\n")
print("Scritto", out)
