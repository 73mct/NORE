# 73

An obsidian-glass native desktop whiteboard for visual trading notes, explanation videos, chart examples, and **always-on-top floating desktop notes**.

## How to Build the Windows `.exe` Using GitHub (Easiest Method)

1. Unzip `73-pc-app.zip`.
2. Create a new repository on [GitHub](https://github.com/new) (e.g. `73-app`).
3. Upload all files & folders inside (make sure the hidden `.github/workflows/build-windows.yml` folder is included — or push with `git push`).
4. Open your repo on GitHub → click the **Actions** tab.
5. Wait ~2–3 minutes for **Build 73 Windows EXE** to finish (green checkmark).
6. Click the completed workflow run → scroll to **Artifacts** → download **`73-Windows-EXE`**.
7. Inside you'll get both:
   - `73-1.0.0-x64-nsis.exe` (Windows installer with desktop shortcut & custom **73** logo)
   - `73-1.0.0-x64-portable.exe` (Run immediately without installing)

## Run Locally (Dev / Desktop)

```bash
npm install
npm run dev              # Browser preview
npm run electron:start   # Launch as native desktop app
```

## Features

- **Custom 73 Brand & Icon**: Deep matte black with ambient sheen and white `73` logo (`build/icon.ico` & `build/icon.png`).
- **Floating Desktop Note (Always On Top)**: Click **Float Note** in the top bar inside `73` to customize:
  - **Style 1 · Obsidian Agenda**: Ultra-clean pure-black rounded floating card with subtle vertical guide lines, bold white header, circular checkboxes, and zero toolbars.
  - **Style 2 · Frosted Card**: Clean matte charcoal frosted note card with context bar, headline, and body text.
  - Customize text, sections, opacity, size, and always-on-top inside `73`, then float cleanly over **TradingView, MT5, Chrome, Discord, or any app**.
- **Video Explanation Cards**: Drag & drop `.mp4`/`.mov`/`.webm` with custom monochrome player, scrubber, speed (`0.5x`–`2x`), loop, fullscreen preview, and collapsible key takeaways.
- **Photo Example Cards**: Side-by-side chart screenshots with click-to-zoom lightbox.
- **Glassy Black Sticky Notes**: Five muted dark glass tints + monospace/sans toggle.
- **Miro-Style Infinite Canvas**: Smooth zoom/pan, curved white bezier connectors with draggable anchor dots, snapshots history, and customizable drawing tools (pen, highlighter, line, arrow, fillable OB/FVG zone box, circle, text, eraser).
