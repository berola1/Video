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
- **Export**: als **MP4** (H.264/AAC via WebCodecs, Chrome/Edge) oder WebM (MediaRecorder-Fallback), inkl. Ton
- **Musik**: eingebaute generierte Soundtracks (Lo-Fi, Upbeat, Cinematic, Ambient) mit einem Klick, plus eigener Musik-Import; Waveform-Anzeige auf der Timeline
- **Sticker**: Emoji-Sticker per Klick auf die Timeline
- **Transform**: Skalieren, Drehen, horizontal/vertikal spiegeln pro Clip
- **Text-Vorlagen**: Titel, Untertitel (mit Hintergrund), Neon
- **Undo/Redo** (`Strg+Z` / `Strg+Y`), Duplizieren (`Strg+D`) und Tastenkürzel (`Leertaste` = Play/Pause, `←/→` = Frame, `Shift+←/→` = 1s, `Home/End` = Anfang/Ende)

## Entwicklung

```bash
npm install
npm run dev      # Dev-Server
npm run build    # Typecheck + Produktions-Build
npm run preview  # Build lokal testen
```

## Technik

- Vite + React 18 + TypeScript; `mp4-muxer` nur für den MP4-Export
- Rendering über Canvas 2D (`ctx.filter` für Farbfilter), Projekt-Auflösung 1280×720
- Playback: `requestAnimationFrame`-Loop mit Synchronisation der HTML-Media-Elemente
- Export MP4: `VideoEncoder`/`AudioEncoder` (WebCodecs) + mp4-muxer; Export WebM: `canvas.captureStream()` + `AudioContext`-Mixing → `MediaRecorder`
- Eingebaute Musik wird per OfflineAudioContext prozedural synthetisiert (keine Asset-Dateien, lizenzfrei)

## Grenzen

- Export ist Echtzeit (die Timeline wird in Normalgeschwindigkeit aufgenommen)
- MP4-Export benötigt WebCodecs (Chrome/Edge); in Firefox/Safari WebM verwenden
- Projekte werden nicht persistiert (Medien liegen als lokale Object-URLs vor)
