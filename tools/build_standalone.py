#!/usr/bin/env python3
"""Baut mw4-konfigurator.html: eine einzelne HTML-Datei mit eingebettetem
CSS, JavaScript und three.js. Die Daten (JSON, Modelle, Bilder) lädt sie aus
dem öffentlichen GitHub-Repo, festgenagelt auf einen Commit.

Aufruf:  python3 tools/build_standalone.py [--data-ref <commit>] [--esbuild <pfad>]
Benötigt esbuild (z. B. `npm install esbuild`).
"""
import argparse
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
REPO = 'gxdomenik-cell/Mw4-Warzone-'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data-ref', help='Commit, aus dem die Daten geladen werden (Standard: letzter Commit, der data/ geändert hat)')
    ap.add_argument('--esbuild', default='esbuild', help='Pfad zum esbuild-Programm')
    ap.add_argument('--out', default=str(ROOT / 'mw4-konfigurator.html'))
    args = ap.parse_args()

    ref = args.data_ref or subprocess.check_output(
        ['git', 'log', '-1', '--format=%H', '--', 'data'], cwd=ROOT, text=True).strip()
    base = f'https://raw.githubusercontent.com/{REPO}/{ref}/data/'

    js = subprocess.check_output([
        args.esbuild, str(ROOT / 'app/main.js'),
        '--bundle', '--format=esm', '--minify', '--legal-comments=none',
        f'--alias:three={ROOT / "vendor/three/build/three.module.js"}',
        f'--alias:three/addons={ROOT / "vendor/three/examples/jsm"}',
    ], cwd=ROOT, text=True)
    css = (ROOT / 'app/styles.css').read_text(encoding='utf-8')
    html = (ROOT / 'index.html').read_text(encoding='utf-8')

    # Externe Verweise durch eingebettete Inhalte ersetzen
    html = re.sub(r'\s*<link rel="stylesheet" href="app/styles.css">', '\n  <style>\n' + css + '\n  </style>', html)
    html = re.sub(r'\s*<script type="importmap">.*?</script>', '', html, flags=re.S)
    js_safe = js.replace('</script', '<\\/script')
    html = html.replace(
        '<script type="module" src="app/main.js"></script>',
        f'<script>window.MW4_DATA_BASE = {base!r};</script>\n'
        f'  <script type="module">\n{js_safe}\n  </script>')
    assert 'app/main.js' not in html and 'importmap' not in html

    header = ('<!-- MW4 Warzone · Waffen-Konfigurator (Einzeldatei). Erzeugt mit tools/build_standalone.py.\n'
              f'     Daten: {base}\n'
              '     three.js (MIT-Lizenz, Copyright 2010-2026 three.js authors) ist eingebettet. -->\n')
    html = html.replace('<!DOCTYPE html>\n', '<!DOCTYPE html>\n' + header, 1)
    pathlib.Path(args.out).write_text(html, encoding='utf-8')
    print(f'{args.out}: {len(html) / 1024:.0f} KB, Daten aus {base}')


if __name__ == '__main__':
    main()
