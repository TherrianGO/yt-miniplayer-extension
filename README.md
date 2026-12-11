# YT MiniPlayer — Extensión de Chrome (Manifest V3)

Extensión para convertir el video actual de YouTube en un mini-reproductor flotante y redimensionable dentro de la misma pestaña, continuando desde el segundo exacto sin cortes.

## Funcionalidades
- **Mini-Reproductor en Pestaña**: Desacopla el reproductor activo de YouTube en una tarjeta flotante arrastrable y redimensionable libremente, con control de opacidad y opción para minimizar (`—`) o devolver el video a su lugar original (`✕`).
- **Controles propios y limpios**: Barra inferior minimalista con barra de progreso, botón de reproducción/pausa, silencio, deslizador de volumen y tiempo actual, ocultando los controles nativos innecesarios mientras flota.
- **Detección automática**: Detecta el video de YouTube abierto en la pestaña actual y muestra su título y tiempo de reproducción.

## Cómo probarla en Chrome (Modo Desarrollador)
1. Abre `chrome://extensions` en Google Chrome.
2. Activa **Modo de desarrollador** (arriba a la derecha).
3. Haz clic en **Cargar descomprimida** y selecciona la carpeta `yt-miniplayer-extension` (donde está `manifest.json`).

## Cómo subirla a Chrome Web Store
1. Comprime los archivos de la extensión asegurando que `manifest.json` quede en la raíz del `.zip` (sin incluir `.git`).
2. Ve al [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
3. Haz clic en **New Item** y sube el `.zip`.
4. Completa la ficha (capturas, descripción y política de privacidad declarando que no se recopilan datos personales) y envía a revisión.
