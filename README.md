# Floating Video MiniPlayer — Extensión de Chrome (Manifest V3)

Extensión universal para convertir cualquier video web HTML5 (YouTube, Twitch, Kick, Vimeo, plataformas de cursos, redes sociales y más) en un mini-reproductor flotante y redimensionable con controles minimalistas que **persiste siempre encima al cambiar de pestaña o aplicación**, continuando desde el segundo exacto sin recargas.

## Funcionalidades
- **Universal en cualquier sitio con video**: Detecta automáticamente el video activo (incluso dentro de Shadow DOM o iframes desde el popup) y muestra el botón **MiniPlayer flotante** solo en páginas donde existe un video real.
- **Ventana flotante persistente entre pestañas**: Abre una ventana **Document Picture-in-Picture** siempre encima que permanece visible al cambiar de pestaña o aplicación. En plataformas de streaming con DRM estricto (Netflix, Prime Video, Disney+, Max, etc.), utiliza Picture-in-Picture nativo automáticamente para preservar subtítulos y reproducción.
- **Controles minimalistas propios**:
  - Barra superior con título del video y control de transparencia persistente (en blanco).
  - Barra inferior con barra de progreso, reproducción/pausa, silencio, deslizador de volumen y tiempo actual (o indicador `EN VIVO` para directos; atajo `Espacio`).
- **Continuidad instantánea**: Mueve el reproductor en vivo sin recargar ni perder el segundo exacto; al cerrar la ventana devuelve el video a su posición original.

## Privacidad
- Esta extensión **no recopila, almacena ni transmite datos personales** ni historial de navegación. Todo se ejecuta localmente en tu navegador (el nivel de transparencia se guarda únicamente en el `localStorage` local del sitio).

## Cómo probarla en Chrome (Modo Desarrollador)
1. Abre `chrome://extensions` en Google Chrome.
2. Activa **Modo de desarrollador** (arriba a la derecha).
3. Haz clic en **Cargar descomprimida** y selecciona la carpeta `yt-miniplayer-extension` (donde está `manifest.json`).

## Cómo subirla a Chrome Web Store
1. Comprime los archivos de la extensión asegurando que `manifest.json` quede en la raíz del `.zip` (sin incluir `.git`).
2. Ve al [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
3. Haz clic en **New Item** y sube el `.zip`.
4. Completa la ficha (capturas, descripción y declaración de privacidad indicando que no se recopilan datos) y envía a revisión.
