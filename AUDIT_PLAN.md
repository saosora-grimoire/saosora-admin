# AUDIT_PLAN.md — Auditoría de solo lectura de `saosora-admin`

> Estado: **auditoría vigente sobre el código actual**. Los formularios del editor de novelas y del panel de donaciones usan `label for`/`id`, `<form novalidate>` y nombres accesibles; este documento recoge los hallazgos pendientes.
> Fuentes de verdad consultadas: `AGENTS.md`, `DESIGN.md`. Skills aplicadas una a una: `html`, `apple-design`, `emil-design-eng`, `modern-web-guidance` (índice leído y guías recuperadas con `search`/`retrieve`: `accessibility`, `forms`, `dark-mode-toggle`, `persistent-toast-notifications`, `sanitize-untrusted-html`, `motion`, `js`).

## 1. Resumen

El repositorio es técnicamente coherente con `AGENTS.md`: endpoints, contratos y flujo R2 → Actions → sharp no se tocan. El frontend respeta la arquitectura documentada (`@layer`, tokens `light-dark()`, paneles modulares, sin build). Las desviaciones pendientes se concentran en **estados de interacción (ARIA y foco)**, **movimiento** y **APIs web modernas**, no en arquitectura. La accesibilidad de formularios está resuelta: los editores viven en `<form novalidate>` y los campos generan sus `id`/`label` con `public/js/components/formField.js`.

Los 5 cambios de mayor impacto pendientes:

1. **HTML-03 / HTML-04** — Exponer la selección de chips/portadas (`aria-pressed`) y completar el patrón de búsqueda de series relacionadas (`aria-expanded`/`aria-controls`/`aria-activedescendant`, o eliminar los roles falsos).
2. **MOTION-01 / MOTION-02 / MOTION-03** — Añadir `prefers-reduced-motion`, eliminar `transition: all` y aislar los `:hover` detrás de `(hover: hover)`; bajo esfuerzo, beneficio inmediato.
3. **MODERN-01 / MODERN-02 / MOTION-06** — Dejar de reconstruir el DOM con `innerHTML`, preservar el foco tras reordenar/editar y no interpolar strings del API en `innerHTML`.
4. **MODERN-04 / MOTION-04** — Dar nombre y regla de live region al contenedor de toasts, manteniendo el cierre automático (5,5 s) con pausa al enfocar/hover y retorno de foco.
5. **MODERN-05 / MODERN-08 / MOTION-05** — Sondeo cancelable con `AbortSignal`, file input fuera del orden de tab y feedback de progreso accesible en la subida de portadas.

Estado general: **base sólida, pulimento pendiente**. Ningún hallazgo exige cambiar dependencias, build, contratos `/api/*` ni el pipeline de portadas.

---

## 2. Hallazgos por skill

Convención: impacto alto/medio/bajo; esfuerzo S/M/L; riesgo = probabilidad de regresión visual/funcional si se aplica el cambio.

### 2.1 Skill `html` — `public/index.html` y HTML generado desde `public/js/`

| ID | Archivo y líneas | Qué está mal | Skill y regla (resumen) | Cambio propuesto | Impacto / esfuerzo | Riesgo de regresión |
| --- | --- | --- | --- | --- | --- | --- |
| **HTML-03** | `public/js/panels/novels.js:576-591`, `655-670`, `906-924` | Selección de géneros, series y portadas comunicada solo por color/clase (`isSelected`). | `html` §5 + `modern-web-guidance/accessibility`: gestionar estados de toggle con `aria-pressed`. | `aria-pressed` en `.chipBtn`, badges de relacionadas y `.coverOption`; agrupar portadas en un grupo con nombre accesible. | Medio / S | Bajo: los selectores CSS actuales siguen funcionando igual. |
| **HTML-04** | `public/js/panels/novels.js:635-651`, `729-793`, `819-838` | `relResults` tiene `role="listbox"` y sus botones `role="option"` sin `aria-expanded`, `aria-controls`, `aria-activedescendant` ni `aria-selected`; el input no declara `role="combobox"`. | `html` §5: ARIA solo cuando el HTML nativo no basta y debe coincidir con el comportamiento real. | Completar el patrón combobox en `relInput` (`role`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, ids por opción y `aria-selected`), o retirar `role=listbox/option` y dejar botones nativos con naming correcto. | Medio-alto / M | Medio: afecta al flujo de teclado (flechas/Enter/Esc); probar con lector de pantalla. |
| **HTML-05** | `public/js/panels/novels.js:140`, `308-309`, `899`, `994-995`; `public/js/panels/donations.js:31,36`; `public/js/app.js:88` | Estilos inline (`style.fontSize`, `style.display`, `style.gap`, `style.margin`) en HTML generado; además `app.js:88` interpola `err.message` dentro de `innerHTML`. | `html` §12: contenido/CSS/JS separados, sin estilos inline. | Mover esos valores a clases existentes o nuevas dentro de `@layer components` usando tokens (`--textLg`, `--textXs`, `--space2`); el mensaje de error pasar por `textContent` (ver MODERN-02). | Bajo / S | Bajo: revisar que las clases no sean sobreescritas por otro `@layer`. |
| **HTML-06** | `public/js/components/markdownField.js:73-95` | Los botones “B”, “I” y “Enlace” se nombran solo con `title`; el texto visible no forma parte del nombre accesible. | `html` §5 + `modern-web-guidance/accessibility`: no usar `title` como nombre; el nombre accesible debe incluir el texto visible. | Añadir `aria-label` “Negrita”, “Cursiva” e “Insertar enlace”; el `title` puede quedarse como ayuda complementaria. | Bajo / S | Bajo: el texto visible se mantiene (WCAG 2.5.3). |

### 2.2 Skill `apple-design` — `public/css/` y composición visual

| ID | Archivo y líneas | Qué está mal | Skill y regla (resumen) | Cambio propuesto | Impacto / esfuerzo | Riesgo de regresión |
| --- | --- | --- | --- | --- | --- | --- |
| **APPLE-01** | `public/css/main.css:224,273,753`; `public/css/novels.css:197,321` | Literales de `z-index` (`100`, `200`, `300`, `20`) en lugar de tokens y encabezados sin `--trackingHeading`/`--leadingSnug`. | `apple-design` §15: tracking/leading y jerarquía dependen del tamaño; usar tokens de elevación. | Reemplazar literales de `z-index` por `--zHeader` / `--zPopover` (y añadir `--zToast` o usar `--zPopover` para toasts) y aplicar `--trackingHeading`/`--leadingSnug` a `.editorTitle`. | Bajo / S | Bajo: verificar orden de apilamiento entre header, skipLink, dropdown y toasts. |
| **APPLE-03** | `public/css/main.css:442-447` vs `375-390`, `449-462`; `public/css/novels.css:92-106`, `255-285`, `338-366`, `406-423`, `511-523` | Solo `.pressable` tiene feedback de pulsación; `.panelNavBtn`, `.novelListItem`, `.chipBtn`, `.relResultItem`, `.coverOption`, `.volumeToggleBtn` e `.iconButton` no reaccionan en `:active`. | `apple-design` §1: feedback en pointer-down, no solo en click (corroborado por `emil-design-eng`: botones deben responder a la pulsación). | Añadir `transform: scale(0.97)` en `:active` con `transition: transform var(--durationPress) var(--easeOut)`; incluir `.pressable` en esos controles o centralizar la regla. | Medio / S | Bajo: `scale` puede recortar bordes en contenedores con `overflow:hidden`; revisar `.coverOption`. |
| **APPLE-04** | `public/css/main.css:768-786`; `public/css/novels.css:316-334` | `.toast` y `.relResults` aparecen/desaparecen sin transición ni origen anclado; el cambio es binario vía `hidden`/inserción. | `apple-design` §7/§12: origen espacial anclado al disparador y “materializar” las superficies, no solo mostrarlas. | Definir entrada/salida con `transition` + `@starting-style` (o `transition-behavior: allow-discrete`), `transform-origin` hacia el control que abre `.relResults`, y duración corta; respetar reduced-motion (MOTION-01). | Bajo-medio / M | Medio: muchos re-renders; las transiciones pueden encadenarse mal si se recalcula el DOM (ver MOTION-06). |

### 2.3 Skill `emil-design-eng` — transiciones, estados y feedback

> Formato de revisión exigido por la skill: tabla `Before | After | Why`. Los IDs de detalle están en la sección siguiente.

| Before | After | Why |
| --- | --- | --- |
| `transition: all var(--durationFast) var(--easeOut)` (`.chipBtn`, `novels.css:251`) | `transition: background var(--durationFast) var(--easeOut), border-color var(--durationFast) var(--easeOut), color var(--durationFast) var(--easeOut)` | Especificar propiedades evita animar cambios de layout no deseados. |
| `.panelNavBtn:hover`, `.btn:hover`, `.novelListItem:hover`, `.chipBtn:hover`, `.relResultItem:hover`, `.coverOption:hover` sin guardia | Envolver en `@media (hover: hover) and (pointer: fine)` | En táctil, `:hover` se dispara al tocar y deja estados “pegados”. |
| Sin `@media (prefers-reduced-motion: reduce)` en ningún CSS | Bloque por componente: quitar `transform`, mantener `opacity`/`color` | Reduced motion no es “sin feedback”, es movimiento atenuado. |
| Botones sin `:active` (lista, chips, portadas, nav) | `transform: scale(0.97)` en `:active`, 100-160ms, curva personalizada | La respuesta debe sentirse en el pointer-down. |
| Toasts insertados/eliminados sin transición | `transition` + `@starting-style`, sin `@keyframes` | UI dinámica interruptible: las transiciones se redirigen; los keyframes reinician. |
| Texto “Guardando…” / “Subiendo…” / “Procesando en Actions…” como único feedback | Texto + indicador de progreso accesible (`aria-busy` / `<progress>`) y estado estable al terminar | La percepción de velocidad mejora con feedback continuo y coherente. |

| ID | Archivo y líneas | Qué está mal | Skill y regla (resumen) | Cambio propuesto | Impacto / esfuerzo | Riesgo de regresión |
| --- | --- | --- | --- | --- | --- | --- |
| **MOTION-01** | `public/css/main.css`, `public/css/novels.css`, `public/css/donations.css` (búsqueda completa: ninguna coincidencia) | No existe ninguna regla `prefers-reduced-motion`, aunque hay transiciones en `main.css:390,443,479` y `novels.css:105,264,350,416`. | `emil-design-eng` §Accesibility + `apple-design` §14 + `modern-web-guidance/motion`: respetar la preferencia sin eliminar feedback comprensivo. | Declarar por componente dentro de `@media (prefers-reduced-motion: reduce)`: `transform: none` y duraciones de opacidad/color cortas; no usar `animation-duration: 0.01ms` global. | Alto / S | Bajo: solo cambia con la preferencia del sistema. |
| **MOTION-02** | `public/css/novels.css:264` | `transition: all` en `.chipBtn`. | `emil-design-eng` §Review Checklist: propiedades explícitas. | Ver tabla: transicionar solo `background`, `border-color` y `color`. | Medio / S | Bajo. |
| **MOTION-03** | `public/css/main.css:406,460,481,494`; `public/css/novels.css:115,275,360,419` | Hover no gating por capacidad de hover. | `emil-design-eng` §Touch device hover states. | Envolver cada regla `:hover` en `@media (hover: hover) and (pointer: fine)`; las reglas `:disabled`/`:not(:disabled)` se conservan. | Medio / S | Bajo: en escritorio no cambia nada. |
| **MOTION-04** | `public/js/app.js:35-56`; `public/css/main.css:748-786`; `public/index.html:66` | Toast se crea y se elimina con `setTimeout` de 5,5s, sin animación, sin pausa si el foco está dentro y sin retorno de foco al cerrar. | `emil-design-eng` §@starting-style / transiciones; `modern-web-guidance/persistent-toast-notifications`: pausar al enfocar, gestionar foco al cerrar. | Añadir entrada/salida con `@starting-style`; pausar el temporizador con `focusin`/`focusout` del toast; al cerrar con foco dentro, devolver foco al control previo. | Medio / M | Medio: interacts con MODERN-04; aplicar en la misma fase. |
| **MOTION-05** | `public/js/panels/novels.js:1278-1282`, `public/js/panels/donations.js:163-165`, `public/js/components/coverUploader.js:72-89`, `107-110` | Feedback de carga solo cambia el texto del botón; no hay `aria-busy` ni indicador visual de progreso, y el botón queda bloqueado hasta 90s en la subida. | `emil-design-eng` §Perceived performance + `apple-design` §1: feedback continuo y consistente. | Añadir `aria-busy="true"` durante la petición y un spinner CSS respetando reduced-motion; en la subida, mostrar progreso del polling (“intento N/30”) en lugar de texto estático; nunca animar el cambio de panel. | Medio / M | Bajo: no toca la API ni el workflow. |
| **MOTION-06** | `public/js/panels/donations.js:47-54`, `108-132`, `163-177`; `public/js/panels/novels.js:576-591`, `655-671`, `852-855`, `918-922`, `962-1266` | Reordenar/borrar/aceptar un chip redibuja secciones completas y destruye el elemento con foco; el foco vuelve al body. | `emil-design-eng` §Interruptibilidad / detalles invisibles + `modern-web-guidance/accessibility`: gestionar foco en contenido actualizado. | Tras cada `render()`, devolver foco al equivalente del control activo (mismo índice de fila o chip); para listas pequeñas, actualizar solo el nodo afectado en vez de redibujar. | Alto / M-L | Medio: hay que mapear índices antes/después de reordenar; probar solo con teclado. |

### 2.4 Skill `modern-web-guidance` — CSS y JS de `public/`

| ID | Archivo y líneas | Qué está mal | Skill y regla (resumen) | Cambio propuesto | Impacto / esfuerzo | Riesgo de regresión |
| --- | --- | --- | --- | --- | --- | --- |
| **MODERN-01** | `public/js/app.js:59,80,88`; `public/js/panels/donations.js:10,13,24`; `public/js/panels/novels.js:104,119,134,189,245,273,577,656,732,739,863,963`; `public/js/components/markdownField.js:130,153` | `innerHTML = ""` para vaciar contenedores (más de 15 usos). | `modern-web-guidance/js` §Element.replaceChildren(): reemplazo atómico, sin parseo HTML. | Sustituir por `replaceChildren()`; para insertar HTML estático de loading, usar `replaceChildren(...)` con nodos creados o plantillas. | Bajo-medio / S | Bajo: comprobar que ningún código dependa de que quede un nodo texto vacío. |
| **MODERN-02** | `public/js/panels/novels.js:909-917`; `public/js/app.js:88` | Se interpolan `item.path`, `item.avifUrl`, `item.jpgUrl` y `err.message` directamente en plantillas `innerHTML`; los datos vienen de `/api/*`. | `modern-web-guidance/sanitize-untrusted-html` + `trusted-types`: sanear o usar APIs DOM antes de insertar HTML. | Construir `.coverOption` con `createElement`/`textContent` y atributos vía `setAttribute`; mostrar el error con `textContent` (sin añadir dependencias como DOMPurify). | Alto / M | Medio: hay que preservar el `<picture>` con `<source>` condicional y el `alt`. |
| **MODERN-04** | `public/index.html:66`; `public/js/app.js:35-56` | `#toastRegion` es `aria-live="polite" aria-atomic="true"` sin nombre de región, y cada toast recibe `role="alert"`/`role="status"` dentro de esa misma región. | `modern-web-guidance/accessibility` §Live regions + `persistent-toast-notifications`: una región con nombre, urgencia coherente y anuncios centralizados. | Dar `role="region" aria-label="Avisos"` al contenedor con una live region interna; o bien quitar `role` de cada toast y dejar que la región anuncie. Coordinar con MOTION-04. | Medio / S | Bajo: verificar con lector de pantalla que no se duplique el anuncio. |
| **MODERN-05** | `public/js/components/coverUploader.js:4-6`, `86-94` | `sleep(3000)` en bucle de 30 intentos sin señal de cancelación ni `AbortSignal`; el botón queda deshabilitado ~90s. | `modern-web-guidance/js` §AbortSignal.timeout()/any(): timeouts declarativos y cancelables. | Sustituir el bucle por sondeo con `AbortSignal.timeout()` para el deadline global y `AbortSignal.any()` si se añade cancelación del usuario; pasar la señal a `api.checkCoverStatus` (añadir `signal` a `apiFetch`, sin cambiar contratos). | Medio / S-M | Medio: no debe alterar el flujo R2 → Actions → `status`; probar un upload real en local. |
| **MODERN-06** | `public/js/api.js:38-41` | Query string construida a mano con `encodeURIComponent`. | `modern-web-guidance/js` §URLSearchParams: construir/serializar query strings con la API nativa. | Crear `new URLSearchParams({ baseKey, tmpKey: tmpKey || "" })` y usar `toString()`. | Bajo / S | Bajo: el backend lee los mismos parámetros. |
| **MODERN-07** | `public/js/panels/novels.js:819-838` | El manejador de `Enter` en el buscador no comprueba `KeyboardEvent.isComposing`; con IME puede confirmar una opción a mitad de composición. | `modern-web-guidance/forms` §JavaScript y AJAX: comprobar `isComposing` antes de tratar Enter como confirmación. | Añadir `if (e.isComposing) return;` al inicio del `keydown`. | Bajo / S | Bajo: no afecta al comportamiento con teclado normal. |
| **MODERN-08** | `public/css/main.css:820-827`; `public/js/components/coverUploader.js:28-31`, `113` | `.visuallyHidden` usa `clip: rect(...)` (obsoleto) y se aplica a un `<input type="file">` que sigue siendo foco de tab invisible. | `modern-web-guidance/forms` §Styling: receta canónica con `clip-path: inset(50%)`, 1px y `margin:-1px`; guía de accesibilidad: contenido enfocable no debe quedar oculto. | Actualizar la utilidad a `clip-path: inset(50%)` y, para el file input, quitarlo del orden de tab (`tabindex="-1"`) porque ya existe el botón `pickBtn` que lo dispara; o exponerlo con etiqueta visible. | Medio / S | Bajo: verificar que `fileInput.click()` siga funcionando en todos los navegadores. |

---

## 3. Plan por fases

Ordenado por impacto/esfuerzo y agrupando cambios que tocan los mismos archivos. Cada fase se aplica y verifica por separado; no se integra la siguiente hasta validar la anterior.

### Fase 1 — Estados, ARIA y foco (HTML-03, HTML-04, HTML-06, MOTION-06, HTML-05)

- Archivos: `public/js/panels/novels.js`, `public/js/panels/donations.js`, `public/js/components/markdownField.js`, `public/js/app.js` (parcial), `public/css/novels.css` (solo clases nuevas si hiciera falta).
- Acción: `aria-pressed` en chips/portadas; mantener `<button>` en `.panelNavBtn` añadiendo `aria-current="page"` en el activo; patrón combobox completo (o retirada de roles) en series relacionadas; `aria-label` en los botones B/I/Enlace de `markdownField.js`; foco restaurado tras reordenar/borrar/aceptar; estilos inline a clases; mensaje de error por `textContent`. Al redibujar secciones, conservar `createFieldId()`/`createFieldGroup()` de `formField.js` y el `<form novalidate>` para no perder las asociaciones `label`/`id`.
- Verificación: navegación solo con teclado por búsqueda de relacionadas (flechas/Enter/Esc), reordenar donaciones y añadir/quitar géneros sin perder el foco; comprobar que los botones de la barra markdown anuncian “Negrita”, “Cursiva” e “Insertar enlace”; inspeccionar el árbol de accesibilidad del navegador.

### Fase 2 — CSS de movimiento y tokens (MOTION-01, MOTION-02, MOTION-03, APPLE-01, APPLE-03, APPLE-04)

- Archivos: `public/css/main.css`, `public/css/novels.css`, `public/css/donations.css`.
- Acción: `prefers-reduced-motion`, hover bajo `(hover: hover)`, `transition: all` → propiedades, `:active` con `scale(0.97)`, sustituir literales de `z-index` por tokens y aplicar `--trackingHeading`/`--leadingSnug` (APPLE-01), transición de toasts/dropdown con `@starting-style` (sin animar el cambio de panel).
- Verificación: comparar capturas claro/oscuro a 375px y 1280px; emular `prefers-reduced-motion` y `prefers-reduced-transparency`; confirmar que no aparece ningún `transition: all` ni `:hover` sin guardia.

### Fase 3 — DOM y saneamiento (MODERN-01, MODERN-02, MODERN-04, MOTION-04)

- Archivos: `public/js/app.js`, `public/js/panels/novels.js`, `public/js/panels/donations.js`, `public/js/components/markdownField.js`, `public/css/main.css` (toasts).
- Acción: `replaceChildren()` en todos los vaciados; construir `.coverOption` con DOM API; región de avisos con nombre y anuncio único; pausa del temporizador al enfocar y retorno de foco; transición de entrada/salida del toast.
- Verificación: provocar un error de API (o simularlo) y comprobar que el mensaje se muestra como texto; subir/seleccionar una portada con `item.path` con caracteres especiales y comprobar que no se interpreta como HTML; comprobar anuncios con lector de pantalla.

### Fase 4 — APIs web modernas (MODERN-05, MODERN-06, MODERN-07, MOTION-05, MODERN-08)

- Archivos: `public/js/api.js`, `public/js/components/coverUploader.js`, `public/js/panels/novels.js`, `public/js/panels/donations.js`, `public/css/main.css`.
- Acción: `URLSearchParams`, `AbortSignal.timeout()/any()` y `signal` en `apiFetch`, `isComposing`, `aria-busy`/progreso, utilidad `.visuallyHidden` con `clip-path` y file input fuera del orden de tab.
- Verificación: flujo completo de subida de portada en `wrangler pages dev` (el workflow sigue siendo el mismo, sin cambios en `/api/*`); cortar la red para confirmar que el sondeo termina y el botón se rehabilita; comprobar que el file input ya no aparece como tab stop fantasma.

---

## 4. Fuera de alcance / por verificar

- **Backend sin auditoría de seguridad ni arquitectura:** se leyeron todos los archivos de `functions/` para entender contratos, pero no se auditan auth, commits ni permisos, según las instrucciones. `modern-web-guidance` solo se aplica ahí a sintaxis/APIs JS modernas; no se encontraron desviaciones que citar.
- **Flujo de portadas intacto:** `upload.js`, `process-cover.yml` y `scripts/process-cover.mjs` se leyeron como contexto; ningún cambio propuesto toca R2, GitHub Actions ni la conversión sharp. MODERN-05 solo cambia el sondeo del cliente.
- **Fuentes externas (por verificar):** `index.html:14-19` carga Google Fonts sin `integrity`/`SRI`. `DESIGN.md` exige Inter y Geist Mono; autocargarlas añadiría assets, así que se descarta por ahora.
- **Assets de imagen:** no se inspeccionaron visualmente; `index.html:32` declara 32×32 para el logo. Verificar dimensiones reales si se decide auditar imágenes.
- **Pruebas pendientes:** ningún hallazgo se ha validado con lector de pantalla real, emulación de `prefers-reduced-motion`/`prefers-contrast` ni upload end-to-end; las verificaciones de cada fase son la aceptación del plan.
- **Springs y gestos:** `apple-design` recomienda springs para interacciones arrastrables; este panel no tiene gestures y no se permite añadir dependencias, por lo que no se propone motion library. No es una desviación.
