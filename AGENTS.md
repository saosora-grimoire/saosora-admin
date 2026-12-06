# AGENTS.md — Guía Técnica de `saosora-admin`

Panel de administración ligero para gestionar el contenido de **Saosora Grimoire** (`saosora-grimoire/saosora-grimoire`) y las portadas en Cloudflare R2 (`img`), alojado en **Cloudflare Pages + Pages Functions** y protegido con **Cloudflare Access**.

> **Regla de mantenimiento:** Este documento es la fuente de verdad técnica y se escribe **siempre en presente**, describiendo únicamente cómo funciona el proyecto hoy. No incluyas historial de cambios, implementaciones pasadas, rutas o tareas futuras, inventarios exhaustivos de clases CSS o símbolos SVG, ni reglas copiadas de `.agents/skills/` (el entorno ya las carga en contexto). Limita este archivo a arquitectura, endpoints, esquemas de datos, JS, procesamiento de imágenes y configuración operativa; la parte visual y de interacción pertenece a [DESIGN.md](DESIGN.md).

---

## 1. Estructura del Repositorio

```text
.
├── .github/workflows/
│   └── process-cover.yml            # Procesa portadas con sharp y las sube al bucket R2 img
├── functions/
│   ├── _middleware.js               # Verifica JWT de Cloudflare Access y resuelve autor de commit
│   ├── lib/
│   │   ├── http.js                  # Respuestas JSON, parseo seguro y clase HttpError
│   │   ├── github.js                # Cliente REST y GraphQL de GitHub + dispatch de Actions
│   │   ├── markdown.js              # Parseo/serialización YAML compatible con Hugo
│   │   └── r2.js                    # Renombrado de prefijos en R2 y reescritura de rutas de portada
│   └── api/
│       ├── me.js                    # Sesión autenticada y configuración pública
│       ├── about.js                 # GET / PUT de content/sobre-mi/_index.md
│       ├── donations.js             # GET / PUT de content/donaciones/_index.md
│       ├── novels/
│       │   ├── index.js             # GET (catálogo + géneros/demografías) y POST (nueva novela)
│       │   └── [slug].js            # GET / PUT de content/novelas/<slug>.md
│       └── covers/
│           ├── [id].js              # GET listado de portadas en R2 bajo <id>/
│           ├── upload.js            # POST sube _tmp/<uuid> a R2 y dispara process-cover.yml
│           └── status.js            # GET verifica disponibilidad de .avif y .jpg en R2
├── public/
│   ├── index.html                   # Shell principal
│   ├── css/                         # main.css (tokens + @layer), novels.css, donations.css, about.css
│   └── js/
│       ├── theme.js                 # Controlador síncrono dark/light
│       ├── api.js                   # Cliente fetch para /api/*
│       ├── app.js                   # Registro modular de paneles (PANEL_REGISTRY)
│       ├── components/              # formField.js, markdownField.js y coverUploader.js
│       └── panels/                  # novels.js, donations.js y about.js
├── scripts/
│   └── process-cover.mjs            # Pipeline sharp (sRGB, width 700, .raw() -> AVIF + MozJPEG)
├── package.json
└── wrangler.toml                    # Binding R2 IMG_BUCKET -> bucket "img"
```

---

## 2. Arquitectura y Flujos de Datos

### A. Autenticación y Commits (`functions/_middleware.js` + `functions/lib/github.js`)

- Todas las rutas `/api/*` exigen el header `Cf-Access-Jwt-Assertion`, validado contra `https://<CF_ACCESS_TEAM_DOMAIN>/cdn-cgi/access/certs` con `jose` (`audience: CF_ACCESS_AUD`).
- Opcionalmente `ALLOWED_EMAILS` restringe los correos permitidos.
- En desarrollo local (`wrangler pages dev`), si no están definidas las variables de Access, `DEV_USER_EMAIL` permite simular la sesión.
- Cada escritura (`POST /api/novels`, `PUT /api/novels/:slug`, `PUT /api/donations`, `PUT /api/about`) realiza un commit directo a la rama `main` de `saosora-grimoire/saosora-grimoire` usando el correo autenticado y el nombre resuelto desde `GITHUB_AUTHORS_MAP`.

### B. Paneles Modulares (`public/js/app.js`)

- `PANEL_REGISTRY` define los paneles activos (`novels`, `donations`, `about`).
- Para añadir un nuevo panel:
  1. Crear el endpoint en `functions/api/<modulo>.js`.
  2. Crear la vista en `public/js/panels/<modulo>.js` exportando `mount<Modulo>Panel(root, context)`.
  3. Registrar la entrada en `PANEL_REGISTRY` dentro de `public/js/app.js`.

### C. Editor Markdown (`public/js/components/markdownField.js`)

- Soporta modo `"basic"` (usado en `novels.js` para `sinopsis` y `nota`) y modo `"rich"` (usado en `about.js` para `content/sobre-mi/_index.md`).
- Incluye barra `role="toolbar"` con `focusgroup="toolbar wrap"` (y respaldo roving `tabindex`), inserción de enlaces (URLs `http(s):`, `mailto:` y rutas internas `/...`) e imágenes mediante `<dialog>` nativo, atajos de teclado (`Ctrl/Cmd + B`, `I`, `K`, `E`, `Shift + X`) e historial unificado de hasta `120` pasos (`Ctrl/Cmd + Z`, `Ctrl/Cmd + Y` / `Ctrl/Cmd + Shift + Z` y `beforeinput` `historyUndo`/`historyRedo`) preservando la selección y la posición de scroll.
- La vista previa renderiza los bloques y elementos en línea mediante creación segura de nodos DOM (sin `innerHTML`).

### D. Procesamiento de Portadas (`upload.js` → `process-cover.yml` → `scripts/process-cover.mjs`)

1. `POST /api/covers/upload` guarda el archivo recibido temporalmente en R2 bajo `_tmp/<uuid>` mediante el binding `IMG_BUCKET` y ejecuta `workflow_dispatch` sobre `process-cover.yml`.
2. GitHub Actions ejecuta `node scripts/process-cover.mjs`, que:
   - Descarga `_tmp/<uuid>` desde R2 vía S3 API (`@aws-sdk/client-s3`).
   - Normaliza EXIF (`.rotate()`), aplana alfa si existe, convierte a `sRGB`, redimensiona (`width: 700`, `withoutEnlargement: true`, `kernel: sharp.kernel.lanczos3`) y extrae un buffer maestro `.raw()` sin metadatos.
   - Codifica en paralelo `.jpg` (MozJPEG `quality: 75`, `progressive: true`, `optimizeScans: true`, `trellisQuantisation: true`, `overshootDeringing: true`, `quantisationTable: 3`, `chromaSubsampling: "4:2:0"`) y `.avif` (`quality: 55`, `effort: 4`, `chromaSubsampling: "4:2:0"`).
   - Sube ambos archivos a la raíz del bucket `img`: `<id>/<scanSlug>/<nombreArchivo>.avif` (`Content-Type: image/avif`) y `.jpg` (`Content-Type: image/jpeg`).
   - Elimina `_tmp/<uuid>` en el bloque `finally`.
3. El frontend consulta `GET /api/covers/status` hasta confirmar que `.avif` y `.jpg` existen en R2.
4. Al guardar una novela (`POST /api/novels` o `PUT /api/novels/:slug`) con `r2Renames`, `functions/lib/r2.js` mueve los objetos en `IMG_BUCKET` de `<id>/<from>/` a `<id>/<to>/` (usando prefijo temporal `_tmp/rename-<uuid>/` si hay solapamiento de slugs) y reescribe las rutas `portada`.

---

## 3. Variables de Entorno y Secretos

### En Cloudflare Pages (`saosora-admin` → Settings → Builds & deployments / Environment variables)

- **Build command:** `npm ci --omit=dev` (instala únicamente `jose` y `js-yaml` para Pages Functions, omitiendo `sharp` y `@aws-sdk/client-s3`).
- **Build output directory:** `public`.

| Nombre                                       | Tipo   | Descripción                                                                                                                          |
| -------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `GITHUB_TOKEN`                               | Secret | Fine-grained PAT con `Contents: Read & Write` en `saosora-grimoire` y `Actions: Read & Write` + `Contents: Read` en `saosora-admin`. |
| `CF_ACCESS_TEAM_DOMAIN`                      | Text   | Dominio de tu equipo en Cloudflare Zero Trust (ej. `tu-equipo.cloudflareaccess.com`).                                                |
| `CF_ACCESS_AUD`                              | Text   | Application Audience (AUD) Tag de la aplicación en Cloudflare Access.                                                                |
| `GITHUB_AUTHORS_MAP`                         | Text   | JSON opcional que mapea correos a nombres de commit (ej. `{"a@mail.com":"Saosora","b@mail.com":"Editor"}`).                          |
| `ALLOWED_EMAILS`                             | Text   | Lista separada por comas de los 2 correos autorizados (defensa en profundidad).                                                      |
| `COVERS_BASE_URL`                            | Text   | URL pública del bucket R2 (`https://img.saosoragrimoire.com`).                                                                       |
| `GITHUB_CONTENT_OWNER` / `_REPO` / `_BRANCH` | Text   | Opcionales (por defecto `saosora-grimoire`, `saosora-grimoire`, `main`).                                                             |
| `GITHUB_ADMIN_OWNER` / `_REPO` / `_BRANCH`   | Text   | Opcionales (por defecto `saosora-grimoire`, `saosora-admin`, `main`).                                                                |

Además, en **Settings → Functions → R2 bucket bindings**, enlazar `IMG_BUCKET` al bucket `img`.

### En GitHub Actions (`saosora-admin` → Settings → Secrets and variables → Actions)

| Nombre                 | Tipo     | Descripción                                                                                 |
| ---------------------- | -------- | ------------------------------------------------------------------------------------------- |
| `R2_ACCOUNT_ID`        | Secret   | Account ID de Cloudflare.                                                                   |
| `R2_ACCESS_KEY_ID`     | Secret   | Access Key ID de un token S3 de R2 con permisos de lectura/escritura sobre el bucket `img`. |
| `R2_SECRET_ACCESS_KEY` | Secret   | Secret Access Key del mismo token S3 de R2.                                                 |
| `R2_BUCKET_NAME`       | Variable | Opcional; por defecto `img`.                                                                |
