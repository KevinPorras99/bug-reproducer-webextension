# 🐛 Bug Reproducer — Chrome Extension

Graba lo que pasa en cualquier web y genera un issue de GitHub con un solo clic. Captura clics, peticiones de red, errores de consola y vídeo de pantalla automáticamente.

---

## Qué hace

- **Graba interacciones** — cada clic del usuario con el elemento exacto pulsado
- **Intercepta red** — todas las peticiones HTTP/S con método, URL, status y duración
- **Captura consola** — errores, warnings y logs en tiempo real
- **Graba vídeo** — screen recording de la pestaña activa en `.webm`
- **Genera el issue** — Markdown formateado listo para pegar en GitHub, copiado al portapapeles automáticamente

---

## Instalación

1. Descarga o clona esta carpeta
2. Abre Chrome y ve a `chrome://extensions/`
3. Activa **Modo desarrollador** (esquina superior derecha)
4. Haz clic en **Cargar extensión sin empaquetar**
5. Selecciona la carpeta `bug-reproducer`
6. El icono 🐛 aparecerá en la barra de herramientas

---

## Cómo usarla

### 1. Iniciar grabación
Haz clic en el icono de la extensión y pulsa **Start Recording**.  
Un indicador rojo parpadeante confirma que la grabación está activa.

### 2. Reproduce el bug
Navega y realiza las acciones que reproducen el problema. Los contadores se actualizan en tiempo real:

| Contador | Qué mide |
|----------|----------|
| 🖱 Clicks | Clics del usuario |
| 🌐 Network | Peticiones HTTP/S |
| ⚠ Console | Errores y warnings |

### 3. Detener y exportar
Pulsa **Stop Recording**. Luego tienes tres opciones:

| Botón | Acción |
|-------|--------|
| 🐙 **Generate GitHub Issue** | Genera el informe en Markdown, lo copia al portapapeles y abre `github.com/issues/new` |
| 🎬 **Download Video** | El vídeo `.webm` se guarda automáticamente al parar |
| 🗑 **Clear Recording** | Borra la sesión actual |

---

## Estructura del issue generado

```markdown
## 🐛 Bug Report

URL / Título de la página
Fecha y hora de la grabación
Duración total

## Steps to Reproduce
1. (+0.0s) Click on "Botón de envío"
2. (+1.3s) Click on #formulario
...

## Console Errors
[ERROR] Cannot read property 'x' of undefined

## Failed Network Requests
| Method | URL | Status |
|--------|-----|--------|
| POST   | /api/checkout | 500 |

## All Network Requests (desplegable)
...

## Environment
Clics · Peticiones · Eventos de consola
```

---

## Permisos que usa

| Permiso | Por qué |
|---------|---------|
| `activeTab` | Leer el título y URL de la pestaña activa |
| `scripting` | Inyectar el content script para capturar clics |
| `storage` | Guardar la sesión mientras el service worker está activo |
| `webRequest` | Interceptar todas las peticiones de red |
| `tabs` | Identificar la pestaña que se está grabando |
| `tabCapture` | Capturar el vídeo de pantalla |
| `windows` | Abrir la ventana oculta del grabador de vídeo |
| `clipboardWrite` | Copiar el issue al portapapeles |
| `alarms` | Mantener el service worker vivo durante la grabación |

---

## Estructura de archivos

```
bug-reproducer/
├── manifest.json       # Configuración de la extensión (Manifest V3)
├── background.js       # Service worker: intercepta red, gestiona estado
├── content.js          # Captura clics y errores de consola en la página
├── popup.html          # Interfaz del popup
├── popup.js            # Lógica del popup: grabación, timeline, exportación
├── recorder.html       # Ventana oculta para la grabación de vídeo
├── recorder.js         # Lógica de MediaRecorder para el vídeo
├── generate-icons.ps1  # Script para regenerar los iconos
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## Notas técnicas

- Usa **Manifest V3** con service worker
- El vídeo es opcional — si `tabCapture` falla, la grabación continúa sin vídeo
- El service worker se mantiene vivo durante la grabación mediante `chrome.alarms`
- La sesión se persiste en `chrome.storage.local` para sobrevivir reinicios del service worker
- El timeline muestra los últimos 60 eventos ordenados por timestamp

---

## Compatibilidad

Chrome 116+ (Manifest V3 con `tabCapture` en service workers)
