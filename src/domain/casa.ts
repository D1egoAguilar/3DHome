/**
 * Casa: cuartos, muebles, cajas, cosas y aparatos. Todo en centímetros.
 * Un lugar vive en el piso de un cuarto o dentro/encima de otro lugar (p. ej. caja → librero).
 * x/z = centro del lugar respecto al centro de su contenedor; y = altura de su base; rot en grados.
 */
export const PLACE_KINDS = ["librero", "escritorio", "mesa", "cajonera", "closet", "cama", "caja", "herramientas", "cockpit", "silla", "pc", "tele", "impresora", "consola", "planta", "tapete", "puerta", "ventana", "elevable", "vidrio", "repisa", "organizador", "monitor", "laptop", "teclado", "piano", "pads", "micro", "bocina", "pizarron", "cortina", "carrete", "caminadora", "cables", "pilas", "foto", "plumas", "estuchera", "atril", "temporizador", "cargador", "rascador", "torre", "papeleria", "skadis", "bajomesa", "cabecera", "perchero", "vestidor", "zapatera", "metalica", "frigobar", "espejo", "cuadro", "gorras", "patineta", "volante", "estereo", "maleta", "vaporera", "reloj", "cesto", "colgado", "banco", "otro"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

export const KIND: Record<PlaceKind, { label: string; w: number; d: number; h: number; color: string; storage: boolean }> = {
  librero: { label: "Librero o repisa", w: 90, d: 32, h: 180, color: "#b98a5b", storage: true },
  escritorio: { label: "Escritorio", w: 140, d: 65, h: 75, color: "#3a4256", storage: true },
  mesa: { label: "Mesa", w: 100, d: 50, h: 75, color: "#b98a5b", storage: true },
  cajonera: { label: "Cajonera o buró", w: 60, d: 42, h: 80, color: "#e4e0d8", storage: true },
  closet: { label: "Clóset", w: 160, d: 58, h: 210, color: "#d9d2c5", storage: true },
  cama: { label: "Cama", w: 140, d: 195, h: 50, color: "#4a63b8", storage: true },
  caja: { label: "Caja", w: 34, d: 26, h: 20, color: "#6e8fff", storage: true },
  herramientas: { label: "Caja de herramientas", w: 48, d: 24, h: 24, color: "#d2352b", storage: true },
  cockpit: { label: "Cockpit de simulador", w: 65, d: 140, h: 100, color: "#2b303c", storage: true },
  silla: { label: "Silla", w: 55, d: 55, h: 95, color: "#2b303c", storage: false },
  pc: { label: "Compu", w: 22, d: 46, h: 46, color: "#1d2331", storage: false },
  tele: { label: "Tele", w: 110, d: 8, h: 64, color: "#11151f", storage: false },
  impresora: { label: "Impresora 3D", w: 36, d: 36, h: 38, color: "#e4e8f0", storage: false },
  consola: { label: "Controlador DJ", w: 48, d: 27, h: 6, color: "#1d2331", storage: false },
  planta: { label: "Planta", w: 34, d: 34, h: 80, color: "#4f9a5b", storage: false },
  tapete: { label: "Tapete", w: 160, d: 110, h: 1, color: "#c8553d", storage: false },
  puerta: { label: "Puerta", w: 85, d: 6, h: 210, color: "#c9b79c", storage: false },
  ventana: { label: "Ventana", w: 120, d: 6, h: 110, color: "#9fc3e8", storage: false },
  elevable: { label: "Escritorio elevable", w: 160, d: 70, h: 75, color: "#f1f2f5", storage: true },
  vidrio: { label: "Mesa de vidrio", w: 120, d: 60, h: 75, color: "#8fa3a8", storage: true },
  repisa: { label: "Repisa de pared", w: 100, d: 25, h: 4, color: "#6b4a34", storage: true },
  organizador: { label: "Organizador", w: 30, d: 16, h: 28, color: "#1d2028", storage: true },
  monitor: { label: "Monitor", w: 62, d: 6, h: 36, color: "#11151f", storage: false },
  laptop: { label: "Laptop", w: 36, d: 25, h: 24, color: "#b9bec8", storage: false },
  teclado: { label: "Teclado y mouse", w: 70, d: 32, h: 4, color: "#1d2028", storage: false },
  piano: { label: "Teclado MIDI", w: 35, d: 18, h: 5, color: "#1d2028", storage: false },
  pads: { label: "Pads MIDI", w: 25, d: 17, h: 4, color: "#1d2028", storage: false },
  micro: { label: "Micrófono", w: 12, d: 40, h: 24, color: "#dcdcd6", storage: false },
  bocina: { label: "Bocina", w: 12, d: 13, h: 20, color: "#1d2028", storage: false },
  pizarron: { label: "Pizarrón", w: 90, d: 3, h: 60, color: "#ffffff", storage: false },
  cortina: { label: "Cortina", w: 120, d: 8, h: 210, color: "#8c8794", storage: false },
  carrete: { label: "Carrete de filamento", w: 20, d: 7, h: 20, color: "#1d2028", storage: false },
  caminadora: { label: "Cinta para caminar", w: 50, d: 13, h: 120, color: "#1b1d24", storage: false },
  cables: { label: "Porta cables", w: 24, d: 14, h: 34, color: "#17191f", storage: true },
  pilas: { label: "Cajita de pilas", w: 10, d: 10, h: 7, color: "#6cc31d", storage: true },
  foto: { label: "Portarretratos", w: 20, d: 7, h: 15, color: "#b8ad8c", storage: false },
  plumas: { label: "Bote de plumas", w: 8, d: 8, h: 21, color: "#23262e", storage: true },
  estuchera: { label: "Estuchera", w: 7, d: 7, h: 21, color: "#e0321f", storage: true },
  atril: { label: "Soporte para tablet o monitor", w: 14, d: 11, h: 11, color: "#1a1c22", storage: false },
  temporizador: { label: "Temporizador", w: 10, d: 10, h: 4, color: "#15171c", storage: false },
  cargador: { label: "Cargador inalámbrico", w: 11, d: 11, h: 2, color: "#1f2636", storage: false },
  rascador: { label: "Manita rascadora", w: 5, d: 2, h: 25, color: "#1d2028", storage: false },
  torre: { label: "Organizador de 3 columnas", w: 26, d: 16, h: 36, color: "#1d2028", storage: true },
  papeleria: { label: "Organizador de papelería", w: 28, d: 16, h: 28, color: "#1d2028", storage: true },
  skadis: { label: "Panel con ganchos (Skadis)", w: 22, d: 7, h: 50, color: "#17191f", storage: true },
  bajomesa: { label: "Laptop bajo el escritorio", w: 24, d: 35, h: 9, color: "#8d929c", storage: true },
  cabecera: { label: "Cabecera con repisa", w: 195, d: 14, h: 130, color: "#17191f", storage: true },
  perchero: { label: "Perchero con ropa", w: 100, d: 45, h: 180, color: "#c9ced6", storage: true },
  vestidor: { label: "Clóset abierto", w: 70, d: 60, h: 190, color: "#4a2f20", storage: true },
  zapatera: { label: "Zapatera", w: 60, d: 30, h: 65, color: "#6d737d", storage: true },
  metalica: { label: "Repisa de alambre", w: 45, d: 35, h: 115, color: "#c9ced6", storage: true },
  frigobar: { label: "Frigobar", w: 48, d: 50, h: 85, color: "#f0f0ec", storage: true },
  espejo: { label: "Espejo", w: 35, d: 3, h: 120, color: "#17191f", storage: false },
  cuadro: { label: "Cuadro", w: 30, d: 3, h: 40, color: "#6b3a4c", storage: false },
  gorras: { label: "Gorras en la pared", w: 60, d: 18, h: 48, color: "#b3202a", storage: true },
  patineta: { label: "Patineta en la pared", w: 78, d: 5, h: 20, color: "#a32432", storage: false },
  volante: { label: "Volante en la pared", w: 30, d: 10, h: 30, color: "#17191f", storage: false },
  estereo: { label: "Estéreo", w: 24, d: 32, h: 33, color: "#b9bec6", storage: false },
  maleta: { label: "Maleta", w: 42, d: 26, h: 62, color: "#1b1d22", storage: true },
  vaporera: { label: "Vaporera para ropa", w: 32, d: 34, h: 150, color: "#b3202a", storage: false },
  reloj: { label: "Reloj de pared", w: 28, d: 4, h: 28, color: "#e3bd57", storage: false },
  cesto: { label: "Canasto de ropa", w: 42, d: 42, h: 55, color: "#1f6fb5", storage: true },
  colgado: { label: "Ropa en gancho de pared", w: 30, d: 12, h: 110, color: "#a3202e", storage: true },
  banco: { label: "Banco de ejercicio", w: 45, d: 50, h: 115, color: "#17191f", storage: true },
  otro: { label: "Otro mueble", w: 60, d: 40, h: 60, color: "#8790a2", storage: true },
};

export const DEVICE_KINDS = ["luz", "tira", "ventilador", "enchufe"] as const;
export type DeviceKind = (typeof DEVICE_KINDS)[number];
export const DEVICE_LABEL: Record<DeviceKind, string> = { luz: "Luz", tira: "Tira LED", ventilador: "Ventilador", enchufe: "Enchufe" };

/** Cuarto que no es rectángulo: esquinas en orden (cm, respecto al centro) y, si se quiere, color de cada pared y piso. */
export interface Plan { corners: [number, number][]; walls?: string[]; floor?: "madera" | "loseta" }
export interface Room { plan?: Plan | null; id: string; name: string; w: number; d: number; h: number; x: number; z: number; scanAt: string | null; scanRot: number; scanX: number; scanY: number; scanZ: number }
export interface Place { id: string; roomId: string; parentId: string | null; name: string; kind: PlaceKind; x: number; y: number; z: number; w: number; d: number; h: number; rot: number; color: string }
export interface Item { id: string; placeId: string | null; name: string; qty: number; spot: string | null; notes: string | null; photoAt: string | null }
/** Lo que alumbra (y puede tener brillo). */
export const isLight = (k: DeviceKind) => k === "luz" || k === "tira";
/** Una tira puesta casi en el techo le da la vuelta al cuarto; más abajo es un tramo recto. */
export const goesAround = (d: { kind: DeviceKind; y: number }, roomH: number) => d.kind === "tira" && d.y > roomH * 0.75;
export interface Device { id: string; roomId: string; name: string; kind: DeviceKind; entityId: string | null; x: number; y: number; z: number }
export type Rgb = [number, number, number];
/** `color` y `white`: si el foco acepta colores y si acepta blancos por temperatura. */
export interface DeviceState { on: boolean; available: boolean; brightness: number | null; rgb: Rgb | null; color?: boolean; white?: boolean }
export type LightColor = { rgb: Rgb } | { kelvin: number };
export const LIGHT_WHITES: { name: string; kelvin: number; rgb: Rgb }[] = [
  { name: "Blanco cálido", kelvin: 2700, rgb: [255, 169, 87] },
  { name: "Blanco neutro", kelvin: 4000, rgb: [255, 206, 166] },
  { name: "Blanco frío", kelvin: 6000, rgb: [255, 246, 237] },
];
export const LIGHT_COLORS: { name: string; rgb: Rgb }[] = [
  { name: "Rojo", rgb: [255, 0, 0] }, { name: "Naranja", rgb: [255, 90, 0] }, { name: "Amarillo", rgb: [255, 200, 0] }, { name: "Verde", rgb: [0, 220, 60] },
  { name: "Turquesa", rgb: [0, 210, 200] }, { name: "Azul", rgb: [0, 70, 255] }, { name: "Morado", rgb: [140, 0, 255] }, { name: "Rosa", rgb: [255, 30, 140] },
];
export type DeviceStates = Record<string, DeviceState>;

/** Lo último que se le pidió a un aparato y todavía no aparece en Home Assistant. */
export interface Wanted { on?: boolean; brightness?: number; rgb?: Rgb }
/**
 * Hay focos que cambian al instante pero avisan hasta un minuto después. Mientras tanto vale lo que se pidió;
 * cada dato deja de forzarse en cuanto el aparato lo confirma. `rest` = lo que sigue sin confirmar.
 */
export function settle(now: DeviceState, want: Wanted): { state: DeviceState; rest: Wanted | null } {
  if (!now.available) return { state: now, rest: want };
  const rest: Wanted = {};
  if (want.on !== undefined && want.on !== now.on) rest.on = want.on;
  if (want.brightness !== undefined && (rest.on !== undefined || now.brightness === null || Math.abs(now.brightness - want.brightness) > 2)) rest.brightness = want.brightness;
  if (want.rgb && (rest.on !== undefined || !now.rgb || want.rgb.some((v, i) => Math.abs(v - now.rgb![i]!) > 24))) rest.rgb = want.rgb;
  return { state: { ...now, ...rest }, rest: Object.keys(rest).length ? rest : null };
}
/** El color que se ve de un blanco por temperatura. */
export const kelvinRgb = (kelvin: number): Rgb | null => LIGHT_WHITES.find((w) => w.kelvin === kelvin)?.rgb ?? null;
/** Tinta para escribir sobre el color de una luz: blanca en los colores intensos (rojo, azul, morado), oscura en los claros. */
export function inkOn(rgb: Rgb): "#141a2b" | "#ffffff" {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as Rgb;
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return l > 0.24 ? "#141a2b" : "#ffffff";
}
export interface LightOrder { id: string; on: boolean; brightness?: number; color?: LightColor }
export type Mood = "gaming" | "trabajo" | "relax" | "dormir";
export const MOODS: { id: Mood; name: string }[] = [{ id: "gaming", name: "Gaming" }, { id: "trabajo", name: "Trabajo" }, { id: "relax", name: "Relax" }, { id: "dormir", name: "Dormir" }];

/** Qué le toca a cada luz. Solo luces conectadas: ventiladores y enchufes nunca se tocan. */
export function moodOrders(mood: Mood, devices: Device[], states: DeviceStates, roomH: number): LightOrder[] {
  const all = devices.filter((d) => isLight(d.kind) && states[d.id]?.available);
  const strips = all.filter((d) => d.kind === "tira"), ceiling = all.filter((d) => d.kind === "luz" && d.y > roomH * 0.65);
  const pick = mood === "gaming" ? (strips.length ? strips : all) : mood === "trabajo" ? (ceiling.length ? ceiling : all) : mood === "relax" ? all : [];
  const white = (d: Device, i: number): LightColor | undefined => { const w = LIGHT_WHITES[i]!, s = states[d.id]!; return s.white ? { kelvin: w.kelvin } : s.color ? { rgb: w.rgb } : undefined; };
  return all.map((d) => {
    if (!pick.includes(d)) return { id: d.id, on: false };
    const color = mood === "gaming" ? (states[d.id]!.color ? { rgb: LIGHT_COLORS[0]!.rgb } : undefined) : white(d, mood === "trabajo" ? 1 : 0);
    return { id: d.id, on: true, brightness: mood === "relax" ? 35 : 100, ...(color && { color }) };
  });
}
export interface CasaData { rooms: Room[]; places: Place[]; items: Item[]; devices: Device[] }

// ───────── Acomodo ─────────

/** Alturas donde se puede poner algo dentro o encima de un mueble. */
export function levels(p: Pick<Place, "kind" | "h">): { label: string; y: number }[] {
  if (p.kind === "librero" || p.kind === "metalica") {
    const n = shelfCount(p.h);
    const step = (p.h - 4) / n;
    const out = Array.from({ length: n }, (_, i) => ({ label: `Repisa ${i + 1} (desde abajo)`, y: Math.round(i * step + 4) }));
    return [...out, { label: "Hasta arriba", y: p.h }];
  }
  if (p.kind === "perchero") return perchShelves(p.h).map((y, i) => ({ label: `Repisa ${i + 1} (desde abajo)`, y }));
  if (p.kind === "vestidor") return [{ label: "Adentro, abajo", y: 2 }, { label: "Encima", y: p.h }];
  if (p.kind === "cama" || ["escritorio", "mesa", "elevable", "vidrio"].includes(p.kind)) return [{ label: "Encima", y: p.h }, { label: "Abajo, en el piso", y: 0 }];
  if (p.kind === "cockpit") return [{ label: "Abajo, en el piso", y: 0 }];
  return [{ label: "Encima", y: p.h }];
}
/** Las tres repisas de alambre que lleva abajo un perchero (cm). */
export const perchShelves = (h: number) => [0.07, 0.26, 0.39].map((k) => Math.round(h * k));
export const shelfCount = (h: number) => Math.max(1, Math.round(h / 36));

/** Primer hueco de izquierda a derecha a esa altura; si no hay, al centro. */
export function freeSlot(parent: Pick<Place, "w">, siblings: Pick<Place, "x" | "y" | "w">[], w: number, y: number): number {
  const half = parent.w / 2 - 3;
  const taken = siblings.filter((s) => Math.abs(s.y - y) < 8).map((s) => [s.x - s.w / 2, s.x + s.w / 2] as const).sort((a, b) => a[0] - b[0]);
  let left = -half;
  for (const [a, b] of taken) {
    if (a - left >= w) break;
    left = Math.max(left, b + 2);
  }
  return left + w <= half + 0.5 ? Math.round(left + w / 2) : 0;
}

/** Paredes de una planta: centro, largo y hacia dónde ven (grados). */
export function planSides(plan: Plan) {
  const c = plan.corners;
  const mx = c.reduce((s, q) => s + q[0], 0) / c.length, mz = c.reduce((s, q) => s + q[1], 0) / c.length;
  return c.map((a, i) => {
    const b = c[(i + 1) % c.length]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    let nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
    if (nx * (mx - x) + nz * (mz - z) < 0) { nx = -nx; nz = -nz; }
    return { x, z, len, nx, nz, rot: (Math.atan2(nx, nz) * 180) / Math.PI };
  });
}

/** Empuja un mueble hacia adentro hasta que ninguna esquina atraviese una pared. */
function insidePlan(p: Pick<Place, "x" | "z" | "w" | "d" | "rot">, plan: Plan): { x: number; z: number } {
  const a = (p.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const sides = planSides(plan);
  let { x, z } = p;
  for (let turn = 0; turn < 8; turn++)
    for (const q of sides) {
      const reach = (Math.abs(q.nx * c - q.nz * s) * p.w + Math.abs(q.nx * s + q.nz * c) * p.d) / 2;
      const gap = (x - q.x) * q.nx + (z - q.z) * q.nz - reach;
      if (gap < 0) { x -= q.nx * gap; z -= q.nz * gap; }
    }
  return { x: Math.round(x), z: Math.round(z) };
}

/** Mantiene un lugar dentro de su contenedor, considerando el giro. */
export function clampInside(p: Pick<Place, "x" | "z" | "w" | "d" | "rot">, box: { w: number; d: number; plan?: Plan | null }): { x: number; z: number } {
  if (box.plan) return insidePlan(p, box.plan);
  const a = (p.rot * Math.PI) / 180;
  const c = Math.abs(Math.cos(a));
  const s = Math.abs(Math.sin(a));
  const mx = Math.max(0, (box.w - (p.w * c + p.d * s)) / 2);
  const mz = Math.max(0, (box.d - (p.w * s + p.d * c)) / 2);
  return { x: Math.round(Math.min(mx, Math.max(-mx, p.x))), z: Math.round(Math.min(mz, Math.max(-mz, p.z))) };
}

export function placePath(data: Pick<CasaData, "places" | "rooms">, placeId: string | null): string[] {
  const p = data.places.find((x) => x.id === placeId);
  if (!p) return [];
  const parent = p.parentId ? data.places.find((x) => x.id === p.parentId) : undefined;
  const room = data.rooms.find((r) => r.id === p.roomId);
  return [room?.name, parent?.name, p.name].filter((x): x is string => !!x);
}

// ───────── Buscador ─────────

const STOP = new Set(["de", "del", "la", "el", "los", "las", "un", "una", "mi", "mis", "para", "con", "y", "donde", "esta", "estan", "quiero", "busco"]);

/** Sin acentos ni plurales; "2 metros", "2 mts" y "2m" son lo mismo, igual que "USB-C" y "usb c". */
export function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/(\d+(?:\.\d+)?)\s*(metros?|mts?|m)\b/g, "$1m")
    .replace(/(\d+(?:\.\d+)?)\s*(centimetros?|cms?)\b/g, "$1cm")
    .replace(/(\d+(?:\.\d+)?)\s*(milimetros?|mm)\b/g, "$1mm")
    .replace(/usb[\s-]*(a|c)\b/g, "usb$1")
    .replace(/[^a-z0-9.]+/g, " ")
    .split(" ")
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
    .map((t) => (/^[a-z]{4,}s$/.test(t) ? t.slice(0, -1) : t))
    .filter((t) => t && !STOP.has(t));
}

/** ¿A lo mucho un dedazo de distancia? (letra de más, de menos, cambiada o volteada) */
export function almost(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: string, n: number) => x.slice(i + n);
  return rest(a, 1) === rest(b, 1) || rest(a, 1) === rest(b, 0) || rest(a, 0) === rest(b, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, 2) === rest(b, 2));
}

/** 2 = empieza igual, 1 = con un dedazo, 0 = no está. Los números deben coincidir exactos. */
function hit(words: string[], q: string): 0 | 1 | 2 {
  if (/^\d/.test(q)) return words.includes(q) ? 2 : 0;
  if (words.some((w) => w.startsWith(q))) return 2;
  return q.length >= 4 && words.some((w) => /^[a-z]/.test(w) && (almost(q, w) || (w.length > q.length && almost(q, w.slice(0, q.length))))) ? 1 : 0;
}

export interface Hit { type: "item" | "place"; id: string; placeId: string | null; score: number }

/** Primero lo que cumple todas las palabras; si nada las cumple, lo más parecido (`exact` = false). */
export function searchCasa(data: CasaData, query: string): { exact: boolean; hits: Hit[] } {
  const qs = tokens(query);
  if (!qs.length) return { exact: true, hits: [] };
  const rows: (Hit & { matched: number })[] = [];
  const add = (type: Hit["type"], id: string, placeId: string | null, name: string, extra: string) => {
    const main = tokens(name);
    const rest = tokens(extra);
    let score = 0;
    let matched = 0;
    for (const q of qs) {
      const inName = hit(main, q);
      const nearby = inName === 2 ? 0 : hit(rest, q);
      if (inName === 2) score += main.includes(q) ? 4 : 3;
      else if (nearby === 2) score += 1;
      else if (inName) score += 2;
      else if (nearby) score += 0.5;
      if (inName || nearby) matched++;
    }
    if (matched) rows.push({ type, id, placeId, score: score - main.length * 0.01, matched });
  };
  for (const i of data.items) add("item", i.id, i.placeId, i.name, [i.spot, i.notes, ...placePath(data, i.placeId)].filter(Boolean).join(" "));
  for (const p of data.places) if (KIND[p.kind].storage) add("place", p.id, p.id, p.name, "");
  const all = rows.filter((r) => r.matched === qs.length);
  const pick = all.length ? all : rows.filter((r) => r.score >= 2);
  pick.sort((a, b) => b.matched - a.matched || b.score - a.score);
  return { exact: all.length > 0, hits: pick.slice(0, 40).map(({ matched: _m, ...h }) => h) };
}

/** Una cosa por renglón. "Cable HDMI 2 m x3" o "3x Cable HDMI" = cantidad 3. */
export function parseBulk(text: string): { name: string; qty: number }[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-*•]\s*/, "").trim())
    .filter(Boolean)
    .map((l) => {
      const end = /^(.*\S)\s+[x×]\s?(\d{1,3})$/i.exec(l);
      const start = /^(\d{1,3})\s?[x×]\s+(\S.*)$/i.exec(l);
      const name = end?.[1] ?? start?.[2] ?? l;
      const q = end?.[2] ?? start?.[1] ?? "1";
      return { name: name.slice(0, 120), qty: Math.max(1, Number(q)) };
    });
}
