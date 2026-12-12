# AGENTS.md — nodeZero (Autonomous Business Factory)

## Arquitectura Híbrida
nodeZero separa el razonamiento generativo del ensamblaje de entregables para eliminar alucinaciones estructurales:

1. **Capa Agéntica (`@google/genai` · `gemini-2.5-flash` · JSON estricto)**
   - Cada agente invoca `ai.models.generateContent` con `responseMimeType: "application/json"` y `responseSchema` explícito.
   - Los agentes **nunca** emiten HTML, PDF binario ni fórmulas rotas; únicamente extraen, redactan y auditan JSON estructurado.
2. **Capa Compiladora Determinista (Node.js puro)**
   - Transforma el JSON auditado en 6 artefactos listos para producción sin variabilidad de formato.

## Pipeline Multi-Agente (`POST /api/forge` · SSE en tiempo real)

| Paso | Agente / Motor | Ejecución | Responsabilidad |
| --- | --- | --- | --- |
| 1 | **Extractor** | Secuencial | Normaliza nombre, giro, ciudad, WhatsApp E.164, moneda, paleta del arquetipo y catálogo con precios numéricos. |
| 2A | **Web & Cotizador** | Paralelo (`Promise.all`) | Redacta copy comercial sin clichés ni AI slop, propuesta de valor, proceso, FAQ y configuración del cotizador. |
| 2B | **Comercial & PDF** | Paralelo (`Promise.all`) | Genera alcance de propuesta, entregables, plazos, perfil WhatsApp Business, 3 respuestas rápidas y 3 anuncios. |
| 2C | **Financiero & Excel** | Paralelo (`Promise.all`) | Estima costos directos unitarios, costos operativos mensuales, volumen proyectado y metas de margen. |
| 3 | **Auditor** | Secuencial | Verifica que ningún precio sea `0`, `null` o negativo, corrige costos mayores al precio, depura clichés y puntúa calidad. |
| 4 | **Compilador .zip** | Determinista | Ensambla los 6 archivos y los empaqueta con `archiver` (compresión nivel 9). |

## Artefactos Generados (6 archivos en `.zip`)
1. `index.html` — Compilado desde `/templates/landing.html` con cotizador JS en vivo, identidad del cliente (logo propio o monograma automático) y cierre vía `https://wa.me/`.
2. `Propuesta_Comercial.pdf` — Generado con `pdfkit`, encabezado con logotipo del cliente (`assets/logo-negocio.png`, máx. 110×45 px) o monograma automático, y firma discreta al pie ("Forjado con nodeZero").
3. `Presupuesto_y_Margenes.xlsx` — Generado con `xlsx` en 3 hojas con fórmulas dinámicas (`SUM`, márgenes, punto de equilibrio).
4. `Kit_Ventas_WhatsApp.md` — Perfil WhatsApp Business, 3 respuestas rápidas y 3 anuncios listos para pauta.
5. `README_Arranque.md` — Guía paso a paso de despliegue, personalización y operación.
6. `Blueprint_Auditado.json` — Esquema canónico normalizado y validado por el Auditor.

## Protocolo MCP & Embeber en Deska
- **Framing seguro**: Todas las respuestas envían `Content-Security-Policy: frame-ancestors *` y omiten `X-Frame-Options: DENY` para integrarse en Community Panel de Deska.
- **Endpoint MCP**: `POST /mcp` implementa JSON-RPC 2.0 (`initialize`, `tools/list`, `tools/call`) exponiendo la herramienta `forjar_negocio`.
- **Fallback transparente**: Si `GEMINI_API_KEY` está vacía en `.env`, el flujo informa el error real en el nodo 1 y ofrece modo determinista local opcional sin borrar la entrada del usuario.

## Reglas de Calidad de Copy (Cero AI Slop)
- Prohibido usar clichés genéricos ("revoluciona", "lleva tu negocio al siguiente nivel", "soluciones integrales", "innovación disruptiva").
- Todo precio debe ser numérico positivo y formateado con moneda local; todo número de WhatsApp debe limpiar símbolos no numéricos.
