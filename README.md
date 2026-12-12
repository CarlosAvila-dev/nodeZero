# nodeZero

Convierte notas sueltas, mensajes de WhatsApp o una lista de precios informal en la infraestructura comercial completa de un negocio —sitio web responsivo, cotizador interactivo conectado a WhatsApp, propuesta ejecutiva en PDF, modelo financiero en Excel, identidad visual y guiones de venta— en menos de un minuto.

- **Aplicación en vivo:** https://nodezero-production.up.railway.app/
- **Video Demo (≤ 2 min):** `[PEGA AQUÍ EL LINK DE YOUTUBE O LOOM]`
- **Instalación y ejecución local:** [INSTALL.md](./INSTALL.md)
- **Evento:** Deskathon 2026 — Categoría: *Agentes para todos*

---

## El problema

Quien arranca un negocio de servicios o comercio local suele tener su catálogo y precios en notas informales o mensajes de chat. Convertir eso en una presencia comercial operativa —con una web clara, un cotizador que sume bien y envíe pedidos a WhatsApp, documentos formales y control básico de márgenes— exige contratar diseño y desarrollo o perder días armando plantillas a mano.

**nodeZero** elimina la interfaz de chat abierta. El usuario pega sus notas tal como las tiene (o prueba uno de los negocios precargados en un clic) y obtiene una vista previa interactiva junto con un paquete `.zip` listo para publicar y cobrar.

---

## Stack y tecnologías usadas

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript_Vanilla-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Gemini_3.5_Flash_Lite-8E75B2?style=flat-square&logo=googlegemini&logoColor=white)
![Railway](https://img.shields.io/badge/Railway-0B0D0E?style=flat-square&logo=railway&logoColor=white)

- **Frontend (`/public`):** HTML5, CSS3 y JavaScript Vanilla puro (sin frameworks pesados ni tiempo de compilación en cliente), con estética *Deep Monochromatic Slate* en grafito y oro satinado.
- **Backend (`server.js`):** Node.js + Express con arquitectura híbrida (orquestación de agentes en paralelo con `Promise.all` y compilación determinista de archivos).
- **Inteligencia Artificial:** SDK oficial `@google/genai` utilizando `gemini-3.5-flash-lite` con salidas JSON estructuradas.
- **Generación de Artefactos:** `pdfkit` (propuestas ejecutivas en PDF), `xlsx` (libros financieros con fórmulas activas) y `archiver` (empaquetado binario `.zip`).
- **Infraestructura:** Desplegado en Railway con contenedores activos sin *cold starts*.

---

## Entregables por ejecución (`.zip`)

Cada corrida del pipeline genera y empaqueta artefactos reales listos para operar sin edición manual previa:

| Archivo | Descripción |
| :--- | :--- |
| `index.html` | Landing page responsiva con la identidad del negocio, catálogo de servicios y **cotizador interactivo** que calcula totales en vivo y arma el mensaje directo a `wa.me`. |
| `Propuesta_Comercial.pdf` | Documento formal compilado con `pdfkit` con portada, alcance del servicio, tiempos y condiciones comerciales. |
| `Presupuesto_y_Margenes.xlsx` | Hoja de cálculo real (`xlsx`) con costos operativos estimados y fórmulas activas para calcular margen por servicio y punto de equilibrio. |
| `Kit_Ventas_WhatsApp.md` | Descripción de perfil comercial, respuestas rápidas para objeciones frecuentes y textos cortos para difusión. |
| `README_Arranque.md` | Guía práctica en lenguaje cotidiano para publicar la web y empezar a recibir cotizaciones. |
| `Blueprint_Auditado.json` | Esquema normalizado con todos los datos verificados del negocio. |
| `assets/logo-negocio.png` | Identidad visual generada para la marca. |

---

## Arquitectura híbrida (Agentes + Código determinista)

Para evitar tiempos muertos, alucinaciones en el código HTML/CSS y desperdicio de tokens, el servidor separa la interpretación y redacción del ensamblado de archivos:

```text
[Notas en bruto del negocio]
             │
             ▼
┌──────────────────────────────────────┐
│ 1. Agente Extractor                  │  Normaliza servicios, precios, teléfono,
│    (gemini-3.5-flash-lite · JSON)    │  ubicación y define arquetipo visual.
└──────────────────┬───────────────────┘
                   │
     ┌─────────────┼─────────────┐
     ▼             ▼             ▼
┌─────────┐   ┌─────────┐   ┌─────────┐
│ 2A Web  │   │ 2B Com. │   │ 2C Fin. │  Ejecución en paralelo (Promise.all):
│ Copy &  │   │ Alcance │   │ Costos  │  copy directo, términos y márgenes.
│ Cotiz.  │   │ & WA    │   │ & Excel │
└────┬────┘   └────┬────┘   └────┬────┘
     └─────────────┼─────────────┘
                   │
                   ▼
┌──────────────────────────────────────┐
│ 3. Agente Auditor                    │  Valida precios > 0, formatos de teléfono
│                                      │  y consistencia entre web, PDF y Excel.
└──────────────────┬───────────────────┘
                   │
                   ▼
┌──────────────────────────────────────┐
│ 4. Compilador Determinista (Node.js) │  Inyecta JSON en plantillas maestras,
│    pdfkit · xlsx · archiver          │  compila binarios y empaqueta el .zip.
└──────────────────────────────────────┘
```

---

## Integración con Deska (Community Panel + MCP)

### 1. Instalar el Community Panel (`deska-panel/`)

El repositorio incluye la carpeta [`deska-panel/`](./deska-panel) con el manifiesto [`panel.json`](./deska-panel/panel.json) y el punto de entrada [`index.html`](./deska-panel/index.html) conectado a `https://nodezero-production.up.railway.app/` (el servidor envía `Content-Security-Policy: frame-ancestors *` para embeberse de forma segura).

1. Clona o descarga este repositorio en tu computadora.
2. Abre la aplicación de escritorio **Deska**.
3. Ve a **Marketplace** → **Yours** → **My panels** → **Create a panel**.
4. Selecciona **Load a folder** y elige la carpeta `deska-panel/` en la raíz del proyecto.
5. Agrega el panel **nodeZero** a cualquier lienzo de tu espacio de trabajo.

### 2. Conectar el servidor MCP para agentes (`POST /mcp`)

nodeZero expone la herramienta `forjar_negocio` mediante JSON-RPC 2.0 en:

```text
https://nodezero-production.up.railway.app/mcp
```

1. En **Deska**, abre **Ajustes** → **Agentes** → **MCP** (o agrega un servidor MCP en tu cliente compatible).
2. Registra la URL `https://nodezero-production.up.railway.app/mcp` con transporte HTTP/JSON-RPC.
3. Verifica que la herramienta `forjar_negocio` quede disponible para que otros agentes puedan generar y descargar paquetes comerciales directamente desde el lienzo.