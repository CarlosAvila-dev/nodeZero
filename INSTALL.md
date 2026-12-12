# Guía de Instalación y Ejecución Local — nodeZero

Esta guía permite levantar **nodeZero** en un entorno local para auditar el pipeline multi-agente, probar la compilación de artefactos (`.zip`) o desarrollar extensiones.

---

## Requisitos previos

* **Node.js** v18.0 o superior (`node -v`)
* **npm** (`npm -v`)
* Una clave de API válida de **Google AI Studio** (`GEMINI_API_KEY`)

---

## 1. Clonar el repositorio e instalar dependencias

```bash
git clone [https://github.com/CarlosAvila-dev/nodeZero.git](https://github.com/CarlosAvila-dev/nodeZero.git)
cd nodeZero
npm install