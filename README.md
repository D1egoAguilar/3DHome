# 3DHome

Tu casa en 3D dentro del navegador, con inventario para saber dónde está cada cosa.

![Dos cuartos de ejemplo en 3D, con sus muebles y el buscador a un lado](portada.jpg)

## Qué hace

- **Buscador:** escribe "taladro" y la cámara te lleva al mueble donde está. Entiende acentos, plurales y medidas.
- **Cuartos y muebles:** agrega cuartos con sus medidas, elige entre decenas de muebles y arrástralos en el mapa.
- **Inventario:** cada mueble o caja lleva su lista de cosas, con cantidad, notas y foto.
- **Luces:** prende, apaga y cambia de color las luces, o elige un ambiente. En esta versión son simuladas.
- **Cargar un cuarto:** en Acomodar puedes abrir un archivo `.json` con un cuarto ya armado.
- **Día y noche:** la vista cambia con la hora.

## Cómo abrirlo

Necesitas [Node.js](https://nodejs.org) 22.12 o más nuevo.

```bash
npm install
npm run dev
```

Abre la dirección que aparece, normalmente `http://localhost:5173`. Empieza con una casa de ejemplo.

Lo que cambies se guarda solo en ese navegador: si borras sus datos, se pierde.

## Con qué está hecho

React, TypeScript, Three.js, Tailwind y Vite.

| Archivo | Qué hace |
|---|---|
| `src/components/casa/scene.ts` | La escena: cámara, luces y toques |
| `src/components/casa/furniture.ts`, `recamara.ts`, `repisa-cosas.ts` | Dibujan los muebles |
| `src/components/casa/cositas.ts` | Dibuja cada cosa según su nombre |
| `src/components/casa/casa-app.tsx` | La interfaz |
| `src/domain/casa.ts` | Tipos de mueble, buscador y ambientes |
| `src/domain/casa-ejemplo.ts` | La casa de ejemplo |
| `src/local-api.ts` | Guarda en el navegador y simula las luces |

Las medidas están en centímetros.
