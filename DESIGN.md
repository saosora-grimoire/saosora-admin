# DESIGN.md — Sistema de Diseño de `saosora-admin`

Lineamientos visuales, tokens CSS y patrones de interfaz del panel administrativo de **Saosora Grimoire**.

> **Regla de mantenimiento:** Este documento es la fuente de verdad visual y se escribe **siempre en presente**, describiendo únicamente el sistema de diseño actual. No incluyas historial de cambios, implementaciones antiguas, lógica JS/DOM ni reglas copiadas de `.agents/skills/` (el entorno ya las carga en contexto). Toda arquitectura técnica o de código pertenece a [AGENTS.md](AGENTS.md).

---

## 1. Principios Visuales

- **Paleta y materiales:** utiliza la paleta accesible de azul (`#0066cc` en claro, `#4da3ff` en oscuro), superficies neutras y materiales **Liquid Glass** (desenfoque controlado `18px`, saturación `180%`, borde exterior sutil y reflejo especular superior).
- **Claridad operativa:** formularios estructurados, jerarquía tipográfica nítida (`Inter` para UI y `Geist Mono` para IDs, rutas R2, fechas y nombres de archivo) y retroalimentación inmediata mediante toasts y estados de carga explícitos.
- **Temas claro y oscuro:** soporte completo mediante `light-dark(...)` y `data-theme="light|dark"` persistido en `localStorage` (`themePreference`).
- **Accesibilidad y adaptación por entrada:** contraste WCAG AA, anillos de foco visibles (`:focus-visible`), `skipLink` al contenido principal, adaptación a `prefers-reduced-motion: reduce` y `prefers-reduced-transparency: reduce`, `touch-action: manipulation` en controles, tamaño base `1rem` en inputs móviles (pasando a `0.875rem` desde `44rem`) y áreas táctiles ampliadas en `@media (pointer: coarse)` (`2.75rem` en botones estándar, `.iconButton`, `.panelNavBtn`, `.input`, `.select` y `.relResultItem`; `2.375rem` en `.btnSm`; `2.5rem` en `.mdToolsLeft .btnSm`, `.mdPreviewBtn` y `.toggleRow`; `2.25rem` en `.chipBtn`).

---

## 2. Arquitectura CSS (`@layer`)

Orden de cascada declarado en `public/css/main.css`:

```css
@layer reset, tokens, base, layout, components, utilities;
```

Las hojas específicas de cada panel (`public/css/novels.css`, `public/css/donations.css` y `public/css/about.css`) consumen los tokens de `:root` y ubican sus estilos dentro de `@layer components`.

---

## 3. Tokens Públicos en `:root`

Todas las variables siguen `camelCase`. Los tokens adaptativos emplean `light-dark(...)` sobre primitivas internas `*Light` / `*Dark`; las tablas siguientes documentan únicamente los **tokens públicos** consumidos por las vistas.

### A. Colores de acento

| Variable              | Claro (`light`)         | Oscuro (`dark`)          | Uso                                              |
| --------------------- | ----------------------- | ------------------------ | ------------------------------------------------ |
| `--colorAccent`       | `#0066cc`               | `#4da3ff`                | Acento principal, enlaces, estado activo         |
| `--colorAccentHover`  | `#0052a3`               | `#70b7ff`                | Hover de botones y enlaces de acento             |
| `--colorAccentActive` | `#004080`               | `#2e8ef5`                | Estado pulsado de botones/enlaces de acento      |
| `--colorAccentSoft`   | `rgb(0 102 204 / 0.1)`  | `rgb(77 163 255 / 0.15)` | Pills activas, selección de texto, badges        |
| `--colorAccentBorder` | `rgb(0 102 204 / 0.25)` | `rgb(77 163 255 / 0.32)` | Borde sutil en elementos seleccionados o de foco |
| `--colorOnAccent`     | `#ffffff`               | `#061324`                | Texto/iconos sobre fondo `--colorAccent`         |

### B. Colores semánticos de estado y Patreon

| Variable                | Claro                   | Oscuro                    | Uso                                                 |
| ----------------------- | ----------------------- | ------------------------- | --------------------------------------------------- |
| `--colorSuccess`        | `#15803d`               | `#4ade80`                 | Estados completados o disponibles                   |
| `--colorSuccessSoft`    | `rgb(21 128 61 / 0.11)` | `rgb(74 222 128 / 0.16)`  | Fondo de badges de estado completado                |
| `--colorSuccessBorder`  | `rgb(21 128 61 / 0.32)` | `rgb(74 222 128 / 0.38)`  | Borde de badges de estado completado                |
| `--colorWarning`        | `#b45309`               | `#fbbf24`                 | Avisos, notas editoriales y elementos no publicados |
| `--colorDanger`         | `#b91c1c`               | `#f87171`                 | Errores, advertencias críticas y texto `+18`        |
| `--colorDangerSoft`     | `rgb(185 28 28 / 0.11)` | `rgb(248 113 113 / 0.16)` | Fondo de badges `+18` y estados de error            |
| `--colorDangerBorder`   | `rgb(185 28 28 / 0.32)` | `rgb(248 113 113 / 0.38)` | Borde de badges `+18` y estados de error            |
| `--colorPatreon`        | `#c6202f`               | `#ff7a85`                 | Texto e icono en badges y notas de Patreon          |
| `--colorPatreonSoft`    | `rgb(255 66 77 / 0.11)` | `rgb(255 92 102 / 0.16)`  | Fondo de badge, nota y botón de Patreon             |
| `--colorPatreonHoverBg` | `rgb(255 66 77 / 0.17)` | `rgb(255 92 102 / 0.24)`  | Hover del botón de Patreon                          |
| `--colorPatreonBorder`  | `rgb(198 32 47 / 0.32)` | `rgb(255 122 133 / 0.38)` | Borde de elementos de Patreon                       |

### C. Superficies, fondos y bordes

| Variable          | Claro                   | Oscuro                    | Uso                                                       |
| ----------------- | ----------------------- | ------------------------- | --------------------------------------------------------- |
| `--bgCanvas`      | `#f5f5f7`               | `#0b0d11`                 | Fondo principal de página                                 |
| `--bgSurface`     | `#ffffff`               | `#14171f`                 | Tarjetas estándar, secciones, paneles                     |
| `--bgElevated`    | `#ffffff`               | `#1c202b`                 | Superficies elevadas, modales, respaldo sin transparencia |
| `--bgSubtle`      | `#e9e9ee`               | `#222734`                 | Contenedores secundarios, tags, chips neutros             |
| `--bgHover`       | `rgb(15 23 42 / 0.055)` | `rgb(255 255 255 / 0.08)` | Hover sobre enlaces y botones fantasma                    |
| `--bgActive`      | `rgb(15 23 42 / 0.095)` | `rgb(255 255 255 / 0.13)` | Fondo en estado pulsado                                   |
| `--bgScrim`       | `rgb(15 23 42 / 0.22)`  | `rgb(0 0 0 / 0.54)`       | Telón de fondo para modales y diálogos                    |
| `--borderSubtle`  | `rgb(15 23 42 / 0.08)`  | `rgb(255 255 255 / 0.09)` | Divisores suaves y bordes de tarjetas                     |
| `--borderDefault` | `rgb(15 23 42 / 0.14)`  | `rgb(255 255 255 / 0.15)` | Inputs, botones secundarios, controles                    |
| `--borderStrong`  | `rgb(15 23 42 / 0.24)`  | `rgb(255 255 255 / 0.24)` | Bordes enfatizados y alto contraste                       |

### D. Efecto Cristal Líquido (Liquid Glass)

| Variable             | Claro                                  | Oscuro                                  | Uso                                                                               |
| -------------------- | -------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------- |
| `--glassBlur`        | `18px`                                 | `18px`                                  | Desenfoque de `backdrop-filter` (`0px` si `prefers-reduced-transparency: reduce`) |
| `--glassSaturate`    | `180%`                                 | `180%`                                  | Saturación de cristal (`100%` si `prefers-reduced-transparency: reduce`)          |
| `--glassBg`          | `rgb(255 255 255 / 0.72)`              | `rgb(22 25 34 / 0.72)`                  | Cristal estándar (barra superior, `.glassSurface`, `.glassPill`)                  |
| `--glassBgStrong`    | `rgb(255 255 255 / 0.86)`              | `rgb(24 28 38 / 0.86)`                  | Cristal reforzado (barra con scroll, hover flotante)                              |
| `--glassBorder`      | `rgb(255 255 255 / 0.72)`              | `rgb(255 255 255 / 0.14)`               | Borde interior luminoso opcional                                                  |
| `--glassOuterBorder` | `rgb(15 23 42 / 0.09)`                 | `rgb(255 255 255 / 0.1)`                | Borde exterior fino de separación                                                 |
| `--glassHighlight`   | `inset 0 1px 0 rgb(255 255 255 / 0.9)` | `inset 0 1px 0 rgb(255 255 255 / 0.14)` | Reflejo especular superior del cristal                                            |

> En `prefers-reduced-transparency: reduce` y `prefers-contrast: more`, `--glassBg` y `--glassBgStrong` pasan automáticamente a `--bgElevated` y en alto contraste los bordes se refuerzan a `--borderStrong`.

### E. Jerarquía de texto

| Variable          | Claro                | Oscuro               | Uso                                          |
| ----------------- | -------------------- | -------------------- | -------------------------------------------- |
| `--textPrimary`   | `#111318`            | `#f3f5f8`            | Títulos, cuerpo principal, controles activos |
| `--textSecondary` | `#4b5262`            | `#a8b0c0`            | Subtítulos, descripciones, enlaces en reposo |
| `--textTertiary`  | `#677084`            | `#7e8799`            | Metadatos, etiquetas secundarias             |
| `--textInverse`   | `#ffffff`            | `#111318`            | Texto invertido                              |
| `--textLink`      | `var(--colorAccent)` | `var(--colorAccent)` | Enlaces dentro de texto corrido              |

### F. Sombras y elevación

| Variable           | Claro                              | Oscuro                          | Uso                                  |
| ------------------ | ---------------------------------- | ------------------------------- | ------------------------------------ |
| `--shadowXs`       | `0 1px 2px rgb(15 23 42 / 0.05)`   | `0 1px 2px rgb(0 0 0 / 0.35)`   | Iconos de marca, botones pequeños    |
| `--shadowSm`       | `0 2px 8px rgb(15 23 42 / 0.06)`   | `0 2px 10px rgb(0 0 0 / 0.4)`   | Tarjetas estándar en reposo          |
| `--shadowMd`       | `0 8px 24px rgb(15 23 42 / 0.08)`  | `0 10px 28px rgb(0 0 0 / 0.48)` | Tarjetas destacadas, elevación media |
| `--shadowLg`       | `0 18px 42px rgb(15 23 42 / 0.12)` | `0 20px 48px rgb(0 0 0 / 0.58)` | Modales, paneles flotantes           |
| `--shadowGlass`    | `0 6px 24px rgb(15 23 42 / 0.07)`  | `0 10px 28px rgb(0 0 0 / 0.44)` | Controles Liquid Glass en reposo     |
| `--shadowFloating` | `0 12px 32px rgb(15 23 42 / 0.12)` | `0 14px 36px rgb(0 0 0 / 0.56)` | Barra flotante al hacer scroll       |

### G. Tipografía y escala óptica

Familias tipográficas: **Inter Variable** (UI y display, con soporte `latin-ext` para tildes y macrones) y **Geist Mono Variable** (IDs, rutas R2, fechas, nombres de archivo y contadores).

| Variable            | Valor                                     | Uso                                    |
| ------------------- | ----------------------------------------- | -------------------------------------- |
| `--fontSans`        | `"Inter", system-ui, sans-serif`          | Cuerpo de texto e interfaz             |
| `--fontDisplay`     | `"Inter", system-ui, sans-serif`          | Encabezados (`h1`–`h4`)                |
| `--fontMono`        | `"Geist Mono", ui-monospace, monospace`   | Código, IDs, rutas, fechas y metadatos |
| `--textXs`          | `0.75rem`                                 | Etiquetas uppercase, badges pequeños   |
| `--textSm`          | `0.875rem`                                | Navegación, descripciones compactas    |
| `--textBase`        | `1rem`                                    | Texto base de lectura                  |
| `--textLg`          | `1.125rem`                                | Entradillas o destacados               |
| `--textXl`          | `clamp(1.25rem, 1.15rem + 0.5vw, 1.5rem)` | Títulos de tarjeta / `h3`              |
| `--text2xl`         | `clamp(1.5rem, 1.3rem + 1vw, 2.125rem)`   | Títulos de sección / `h2`              |
| `--text3xl`         | `clamp(2rem, 1.6rem + 1.8vw, 3rem)`       | Título principal / `h1`                |
| `--leadingTight`    | `1.12`                                    | Encabezados grandes                    |
| `--leadingSnug`     | `1.3`                                     | Subtítulos y tarjetas                  |
| `--leadingNormal`   | `1.55`                                    | Cuerpo general                         |
| `--leadingRelaxed`  | `1.7`                                     | Lectura prolongada                     |
| `--trackingDisplay` | `-0.025em`                                | Títulos display (`--text3xl`)          |
| `--trackingHeading` | `-0.015em`                                | Encabezados generales                  |
| `--trackingBody`    | `0em`                                     | Texto corrido                          |
| `--trackingUi`      | `0.005em`                                 | Botones y enlaces UI                   |
| `--trackingLabel`   | `0.04em`                                  | Etiquetas pequeñas en mayúsculas       |

### H. Radios

| Variable       | Valor      | Uso                                          |
| -------------- | ---------- | -------------------------------------------- |
| `--radiusXs`   | `0.375rem` | Enlaces de texto, badges pequeños            |
| `--radiusSm`   | `0.625rem` | Elementos compactos                          |
| `--radiusMd`   | `0.875rem` | Botones de lista, miniaturas y portadas      |
| `--radiusLg`   | `1.25rem`  | Tarjetas y bloques principales               |
| `--radiusXl`   | `1.75rem`  | Paneles flotantes amplios                    |
| `--radiusFull` | `9999px`   | Cápsulas, barra superior, botones circulares |

### I. Espaciados

| Variable   | Valor     | Equivalencia aproximada |
| ---------- | --------- | ----------------------- |
| `--space1` | `0.25rem` | `4px`                   |
| `--space2` | `0.5rem`  | `8px`                   |
| `--space3` | `0.75rem` | `12px`                  |
| `--space4` | `1rem`    | `16px`                  |
| `--space5` | `1.5rem`  | `24px`                  |
| `--space6` | `2rem`    | `32px`                  |
| `--space7` | `3rem`    | `48px`                  |
| `--space8` | `4rem`    | `64px`                  |
| `--space9` | `6rem`    | `96px`                  |

### J. Estructura y layout

| Variable            | Valor                                                           | Uso                                              |
| ------------------- | --------------------------------------------------------------- | ------------------------------------------------ |
| `--containerMax`    | `75rem`                                                         | Ancho máximo del contenedor principal (`1200px`) |
| `--containerNarrow` | `52rem`                                                         | Contenedor estrecho (`832px`)                    |
| `--proseMax`        | `65ch`                                                          | Medida óptima de lectura para párrafos           |
| `--gutter`          | `clamp(1rem, 3vw, 2rem)`                                        | Margen lateral fluido de página                  |
| `--navHeight`       | `3.5rem`                                                        | Altura mínima de la barra superior flotante      |
| `--navOffset`       | `clamp(0.625rem, 1.5vw, 1rem)`                                  | Separación superior de la barra                  |
| `--navClearance`    | `calc(var(--navHeight) + var(--navOffset) * 2 + var(--space4))` | Compensación superior y `scroll-padding-top`     |
| `--zFloating`       | `90`                                                            | Elementos flotantes                              |
| `--zHeader`         | `100`                                                           | Barra superior flotante fija                     |
| `--zPopover`        | `200`                                                           | Capas emergentes y skip link                     |
| `--zToast`          | `300`                                                           | Región fija de avisos (`.toastRegion`)           |

### K. Movimiento y curvas

| Variable           | Valor                             | Uso                                                  |
| ------------------ | --------------------------------- | ---------------------------------------------------- |
| `--easeOut`        | `cubic-bezier(0.23, 1, 0.32, 1)`  | Entradas, salidas, hover, popover y View Transitions |
| `--easeInOut`      | `cubic-bezier(0.77, 0, 0.175, 1)` | Desplazamientos continuos en pantalla                |
| `--easeDrawer`     | `cubic-bezier(0.32, 0.72, 0, 1)`  | Paneles o cajones laterales                          |
| `--durationPress`  | `120ms`                           | Respuesta al pulsar (`:active`)                      |
| `--durationFast`   | `180ms`                           | Hover, enlaces, botones de icono                     |
| `--durationNormal` | `240ms`                           | Transiciones de tarjetas o paneles                   |
| `--durationSlow`   | `350ms`                           | Paneles grandes                                      |

### L. Controles nativos

| Variable           | Claro     | Oscuro    | Uso                         |
| ------------------ | --------- | --------- | --------------------------- |
| `--scrollbarTrack` | `#e5e5ea` | `#171a22` | Pista de `scrollbar-color`  |
| `--scrollbarThumb` | `#8e8e93` | `#636978` | Pulgar de `scrollbar-color` |

---

## 4. Patrones de Componentes y Responsive

### Estructura general y barra superior

- **Contenedor y tarjetas (`.containerLayout`, `.card`):** contenedor centrado `min(100% - var(--gutter) * 2, var(--containerMax))`; las tarjetas usan `0.875rem` de padding en móvil y `var(--space5)` desde `44rem`.
- **Barra superior (`.siteHeader` / `.headerBar.glassPill`):** en móvil (`< 44rem`) es relativa, con `border-radius: var(--radiusLg)` y rejilla de `2` columnas (`minmax(0, 1fr) auto`) donde `.panelNav` ocupa la fila inferior completa con botones repartidos equitativamente y `.userBadge` permanece oculto; desde `44rem` pasa a `position: sticky` (`top: var(--navOffset)`), cápsula (`--radiusFull`), disposición horizontal en `flex` con `.panelNav` compacto y `.userBadge` visible.
- **Barra de guardado, botón volver arriba y toasts (`.stickySaveBar`, `.backToTopBtn`, `.toastRegion`):** en móvil, el botón primario de guardado ocupa el `100%` de ancho (`min-height: 2.875rem`) y los toasts se extienden al ancho inferior respetando `env(safe-area-inset-bottom)`; desde `44rem`, el botón recupera ancho automático y `.toastRegion` se ancla a la esquina inferior derecha (`max-width: 24rem`). El botón flotante `.backToTopBtn` (`.glassPill`, `2.75rem × 2.75rem`, `z-index: var(--zFloating)`) se fija en la esquina inferior derecha respetando `env(safe-area-inset-right)` y `env(safe-area-inset-bottom)`, visible únicamente al desplazarse hacia abajo y compensado con espacio inferior en `.adminMain` para no cubrir `.stickySaveBar`.

### Panel de Novelas

- **Navegación maestro-detalle (`.novelsLayout`):**
  - En móvil (`< 48rem`), alterna entre la lista y el editor mediante `data-mobile-view="list|editor"` (con `.mobileContinueBtn` y controles `.mobileOnly` para volver al listado o retomar la edición).
  - Desde `48rem`, muestra lista y editor apilados (`.novelsList` con `max-height: 18rem` y scroll interno).
  - Desde `60rem`, adopta `2` columnas (`21.5rem minmax(0, 1fr)`) con `.novelsSidebar` fija (`position: sticky`, `top: var(--navClearance)`, `max-height: calc(100dvh - var(--navClearance) - var(--space4))`).
- **Grillas de formulario y secciones:** `.formGrid2` y `.formGrid3` pasan de `1` columna en móvil a `repeat(auto-fit, minmax(14rem, 1fr))` y `minmax(10rem, 1fr)` desde `36rem`; `.togglesBar` cambia de columna a fila flexible desde `44rem`; `.scanGroupCard` y `.volumeCard` usan padding `--space3` en móvil y `--space4` desde `44rem`, con cabeceras de volumen colapsables (`.volumeHeader` / `.volumeToggleBtn`).
- **Chips interactivos (`.chipsWrap` / `.chipBtn`):** selección múltiple de géneros y etiquetas de series relacionadas.
- **Buscador de series relacionadas (`.relSearchBox` / `.relResults`):** campo con lista desplegable flotante (`max-height: 15rem`), estados activo/hover e indicador de elemento ya añadido (`.relResultTag` / `.isAdded`).
- **Selector visual de portadas (`.coverGallery` / `.coverOption`):** cuadrícula adaptable (`minmax(5.75rem, 1fr)` en móvil y `minmax(7.25rem, 1fr)` desde `44rem`) de miniaturas `1 / 1.43` cargadas desde R2 con ruta monoespaciada debajo.
- **Editor Markdown (`.mdEditor` / `.mdEditorRich`):** barra de herramientas (`role="toolbar"`) con ajuste en múltiples líneas y grupos separados para formato en línea (**Negrita**, _Cursiva_, ~~Tachado~~, `Código`), encabezados y bloques (`H2`–`H4`, listas, cita), inserción mediante diálogo modal nativo (`.mdDialog`, telón `--bgScrim` y entrada con `@starting-style`) para enlaces e imágenes, bloques de código, tablas, separador y alternancia `aria-pressed` hacia vista previa renderizada (`.mdPreview` / `.mdPreviewRich`), manteniendo los controles de formato navegables en `aria-disabled="true"` durante la vista previa.
- **Cargador de portada por volumen (`.coverUploader`):** campo editable para renombrar el archivo base (fluido en móvil, `flex: 0 1 12rem` desde `44rem`), ruta destino en tiempo real (`<id>/<scanSlug>/<archivo>.{avif,jpg}`), barra `<progress>`, botón de cancelación y estado de carga (`aria-busy`) en el botón de subida.

### Panel de Donaciones

- **Cabecera y tarjetas (`.donationsHeader`, `.donationsList`, `.donationRow`):** `.donationsHeaderActions` ocupa el ancho completo en móvil y se vuelve compacto desde `44rem`. Cada `.donationRow` adapta su fila superior (`.donationRowTop`) de `1` columna en móvil a `2` columnas con barra de acciones debajo desde `36rem` (`.btnDanger` alineado a la derecha) y a `3` columnas (`minmax(9rem, 1fr) minmax(9rem, 1fr) auto`) desde `44rem`.

### Panel de Sobre mí

- **Cabecera, metadatos y editor (`.aboutHeader`, `.aboutMetaGrid`, `.aboutForm`):** cabecera con divisor sutil; la fila de metadatos (`Título` y `Descripción`) pasa de `1` columna en móvil a `minmax(12rem, 1fr) minmax(0, 2fr)` desde `44rem`, seguida del editor Markdown enriquecido (`.mdEditorRich`), ayuda de atajos de teclado y barra inferior `.stickySaveBar`.
