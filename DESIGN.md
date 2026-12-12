# DESIGN.md — Deep Monochromatic Slate

## Identidad Visual y Filosofía
Estética editorial de precisión industrial: **obsidiana, pizarra profunda y oro satinado**. Cero neones, cero gradientes arcoíris, cero decoración sin propósito.

## Paleta Semántica (Tokens CSS)

| Rol | Token | Valor | Uso |
| --- | --- | --- | --- |
| Lienzo base | `--bg-canvas` | `#12141A` | Fondo principal y cabecera |
| Superficie tarjeta | `--bg-surface` | `#181B22` | Paneles, nodos y visor |
| Superficie elevada | `--bg-elevated` | `#1F232C` | Inputs, pestañas, modales |
| Borde estructural | `--border-subtle` | `rgba(255, 255, 255, 0.08)` | Contornos y divisores |
| Acento oro satinado | `--accent-gold` | `#C5A880` | Borde activo, indicador, iconos clave |
| Oro metálico CTA | `--accent-gold-bright` | `#D4AF37` | Shimmer y foco de acción primaria |
| Texto primario | `--text-primary` | `#F3F2EE` | Títulos y cuerpo principal (≥13:1) |
| Texto secundario | `--text-secondary` | `#A4A9B5` | Subtítulos y metadatos (≥6.5:1) |
| Estado éxito | `--status-ok` | `#7DA88A` | Nodos completados y auditoría aprobada |
| Estado error | `--status-error` | `#D4826A` | Tarjeta terracota/ámbar sobria (sin rojo neón) |

- **Una sola acción primaria llena por vista**: `FORJAR NEGOCIO COMPLETO` usa fondo oro satinado con texto `#12141A` (contraste ≥7.5:1).
- **Identidad separada**: `/public/assets/logo-main.jpeg` (cabecera `height: 36px`) y `/public/assets/logo-icon.jpeg` (favicon) pertenecen exclusivamente a la plataforma nodeZero; los artefactos del cliente usan su logotipo opcional (`assets/logo-negocio.png`) o un monograma generado con su color de acento, conservando únicamente una firma discreta al pie ("Forjado con nodeZero").

## Tipografía y Medidas
- **UI**: `Inter` (400, 500, 600, 700), `-webkit-font-smoothing: antialiased` en `:root`.
- **Telemetría, código y precios**: `JetBrains Mono` (400, 500, 600) con `font-variant-numeric: tabular-nums`.
- **Escala y ritmo**: interlineado sin unidades (`1.2` títulos, `1.5` cuerpo), tracking `-0.02em` en títulos ≥24px, `0.06em` en overlines.
- **Inputs móviles**: `font-size: 16px` en `<textarea>` e `<input>` para evitar auto-zoom en iOS.

## Arquetipos de Landing Generada
1. **Editorial Marfil**: papel cálido `#F6F3EC`, tinta carbón `#17191E`, acento latón `#9C7A47`.
2. **Grafito & Latón**: obsidiana `#12141A`, tarjetas `#1A1E26`, acento oro satinado `#C5A880`.
3. **Industrial Bold**: concreto claro `#EAECEF`, bloques grafito `#14171D`, acento bronce cobrizo `#B5652E`.

## Sistema de Movimiento y 4 Estados de UI
- **Curvas**: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` (entradas/salidas <300ms), `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)` (indicador de pestañas). Prohibido `ease-in`, `scale(0)` y `transition: all`.
- **Propiedades GPU**: animar exclusivamente `transform`, `opacity`, `clip-path` y `stroke-dashoffset`.
- **Tactilidad**: `:active { transform: scale(0.97) }` en botones; `:hover` restringido a `@media (hover: hover) and (pointer: fine)`.
- **Estados explícitos**:
  1. *Vacío*: borde discontinuo, fade-in suave e ícono con respiración lenta.
  2. *Cargando por pasos*: nodos con borde dorado + anillo SVG + conectores `stroke-dashoffset`, skeleton shimmer diagonal y aparición escalonada no uniforme (`0/50/90/120/145/165ms`).
  3. *Error*: micro-sacudida `3px` en el nodo detenido + tarjeta terracota con slide-down y botón *Reintentar* preservando el texto.
  4. *Textos largos y responsividad (390px / 1440px)*: `min-width: 0`, `minmax(0, 1fr)`, `overflow-wrap: break-word`, truncado con `ellipsis` reversible, acordeón animado y `overscroll-behavior: contain`.
- **Accesibilidad**: `@media (prefers-reduced-motion: reduce)` elimina desplazamientos, shake, shimmer y delays conservando transiciones suaves de opacidad.
