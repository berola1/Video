# ClipStudio – Browser-basierter Video-Editor (CapCut-Style)

Ein CapCut-ähnlicher Video-Editor als React-Web-App. Läuft komplett im Browser, keine Server-Instanz nötig — Medien bleiben lokal auf deinem Gerät.

## Features

- **Medien-Import**: Videos, Bilder und Audio per Datei-Dialog oder Drag & Drop in die Medienbibliothek
- **Timeline**: mehrere Spuren (Text / Video / Audio), Zoom, Abspielkopf-Scrubbing, Clips verschieben per Drag & Drop
- **Schneiden & Trimmen**: Clips an den Rändern trimmen, am Abspielkopf splitten (`S`), löschen (`Entf`)
- **Text-Overlays**: Inhalt, Größe, Farbe, Position (per Slider oder direkt in der Vorschau ziehen), Animationen (Fade, Slide-up)
- **Filter & Effekte**: Presets (Warm, Kühl, S/W, Vintage, Vivid) plus Regler für Helligkeit, Kontrast, Sättigung, Farbton, Blur
- **Übergänge**: Fade-in/Fade-out pro Clip
- **Geschwindigkeit & Ton**: Playback-Speed 0,25×–4×, Lautstärke pro Clip
- **Export**: als WebM (VP9/Opus) über MediaRecorder, inkl. Ton
- **Undo/Redo** (`Strg+Z` / `Strg+Y`) und Tastenkürzel (`Leertaste` = Play/Pause)

## Entwicklung

```bash
npm install
npm run dev      # Dev-Server
npm run build    # Typecheck + Produktions-Build
npm run preview  # Build lokal testen
```

## Technik

- Vite + React 18 + TypeScript, ohne weitere Runtime-Abhängigkeiten
- Rendering über Canvas 2D (`ctx.filter` für Farbfilter), Projekt-Auflösung 1280×720
- Playback: `requestAnimationFrame`-Loop mit Synchronisation der HTML-Media-Elemente
- Export: `canvas.captureStream()` + `AudioContext`-Mixing → `MediaRecorder` → `.webm`-Download

## Grenzen

- Export ist Echtzeit (die Timeline wird in Normalgeschwindigkeit aufgenommen)
- WebM statt MP4 (Browser-Limitation von MediaRecorder; Chrome/Edge empfohlen)
- Projekte werden nicht persistiert (Medien liegen als lokale Object-URLs vor)
