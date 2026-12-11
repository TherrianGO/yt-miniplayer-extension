# YT MiniPlayer — Extensión de Chrome (Manifest V3)

Extensión para embeber cualquier enlace de YouTube (`watch?v=`, `youtu.be/`, `shorts/`, `live/`, o ID de 11 caracteres) en un mini-reproductor flotante y redimensionable.

## Funcionalidades
- **Ventana Flotante Independiente**: Abre una ventana compacta que puedes redimensionar libremente desde cualquier borde, mover fuera o dentro del navegador, ajustar a proporción `16:9` con un clic, o usar tamaños rápidos (`S`, `M`, `L`). Recuerda su última posición y tamaño.
- **Mini-Reproductor en Pestaña**: Inyecta un reproductor flotante dentro de la página actual con barra de arrastre, esquina de redimensionamiento, bloqueo opcional `16:9`, control de opacidad y botón para reducir a barra mínima.
- **Detección automática**: Si estás viendo un video en YouTube, detecta el enlace automáticamente al abrir la extensión.
- **Historial reciente**: Guarda los últimos 5 videos reproducidos localmente.

## Cómo probarla en Chrome (Modo Desarrollador)
1. Abre `chrome://extensions` en Google Chrome.
2. Activa **Modo de desarrollador** (arriba a la derecha).
3. Haz clic en **Cargar descomprimida** y selecciona la carpeta `youtube-miniplayer-extension`.

## Cómo subirla a Chrome Web Store
1. Usa el archivo empaquetado `youtube-miniplayer-extension.zip` (o comprime el contenido de `youtube-miniplayer-extension/` asegurando que `manifest.json` quede en la raíz del `.zip`).
2. Ve al [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
3. Haz clic en **New Item** y sube el `.zip`.
4. Completa la ficha (capturas, descripción, política de privacidad declarando que no se recopilan datos personales) y envía a revisión.
