# DESIGN.md — Sistema de Diseño de `saosora-admin`

Lineamientos visuales, tokens CSS y patrones de interfaz del panel administrativo de **Saosora Grimoire**.

> **Regla de mantenimiento:** Este documento describe en presente el sistema visual actual del panel. Toda arquitectura técnica o de código pertenece a [AGENTS.md](AGENTS.md).

---

## 1. Principios Visuales

- **Continuidad con el sitio principal:** reutiliza la paleta accesible de azul (`#0066cc` en claro, `#4da3ff` en oscuro), superficies neutras y materiales **Liquid Glass** definidos en `maquetaciones-saosora`.
- **Claridad operativa:** formularios estructurados, jerarquía tipográfica nítida (`Inter` para UI y `Geist Mono` para IDs, rutas R2, fechas y nombres de archivo) y retroalimentación inmediata mediante toasts y estados de carga explícitos.
- **Temas claro y oscuro:** soporte completo mediante `light-dark(...)` y `data-theme="light|dark"` persistido en `localStorage` (`themePreference`).
- **Accesibilidad:** contraste WCAG AA, anillos de foco visibles (`:focus-visible`), `skipLink` al contenido principal y adaptación a `prefers-reduced-transparency`.

---

## 2. Arquitectura CSS (`@layer`)

Orden de cascada declarado en `public/css/main.css`:

```css
@layer reset, tokens, base, layout, components, utilities;
```

Las hojas específicas de cada panel (`public/css/novels.css` y `public/css/donations.css`) consumen los tokens de `:root` y ubican sus estilos dentro de `@layer components`.

---

## 3. Tokens Principales en `:root`

- **Acento:** `--colorAccent`, `--colorAccentHover`, `--colorAccentActive`, `--colorAccentSoft`, `--colorAccentBorder`, `--colorOnAccent`.
- **Semánticos:** `--colorSuccess*`, `--colorWarning*`, `--colorDanger*`, `--colorPatreon*`.
- **Superficies y bordes:** `--bgCanvas`, `--bgSurface`, `--bgElevated`, `--bgSubtle`, `--bgHover`, `--borderSubtle`, `--borderDefault`, `--borderStrong`.
- **Cristal líquido:** `--glassBlur` (`18px`), `--glassSaturate` (`180%`), `--glassBg`, `--glassBgStrong`, `--glassOuterBorder`, `--glassHighlight`.
- **Tipografía:** `--fontSans` (`Inter`), `--fontMono` (`Geist Mono`), escala `--textXs` a `--text2xl`.
- **Radios y espaciado:** `--radiusXs` a `--radiusFull` y `--space1` a `--space6`.

---

## 4. Patrones de Componentes

- **Barra superior flotante (`.headerBar.glassPill`):** agrupa identidad del proyecto, selector segmentado de paneles (`.panelNav`), insignia del usuario autenticado (`.userBadge`) y conmutador de tema.
- **Panel de Novelas (`.novelsLayout`):** diseño maestro-detalle de `2` columnas desde `60rem` (barra lateral fija con buscador + listado de novelas y área principal de edición).
- **Chips interactivos (`.chipsWrap` / `.chipBtn`):** selección múltiple de géneros y etiquetas de series relacionadas.
- **Selector visual de portadas (`.coverGallery` / `.coverOption`):** cuadrícula de miniaturas `1 / 1.43` cargadas desde R2 con ruta monoespaciada debajo.
- **Editor Markdown (`.mdEditor`):** barra de herramientas compacta (**Negrita**, *Cursiva*, y **Enlace** cuando está habilitado) con alternancia a vista previa renderizada.
- **Cargador de portada por volumen (`.coverUploader`):** campo editable para renombrar el archivo base, ruta destino en tiempo real (`<id>/<scanSlug>/<archivo>.{avif,jpg}`) y botón de subida con estado de procesamiento.
- **Panel de Donaciones (`.donationsList` / `.donationRow`):** tarjetas apiladas con controles de monto, fecha, mensaje opcional y ordenamiento manual (`↑` / `↓`).
