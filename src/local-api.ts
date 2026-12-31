/** Guarda la casa en este navegador y simula las luces. Para usar un servidor propio basta con otra `CasaApi`. */
import type { CasaApi, CasaOp } from "@/components/casa/casa-app";
import {
  clampInside, DEVICE_KINDS, freeSlot, isLight, KIND, kelvinRgb, parseBulk, PLACE_KINDS,
  type CasaData, type Device, type DeviceKind, type DeviceStates, type Item, type Place, type PlaceKind, type Plan, type Room,
} from "@/domain/casa";
import { exampleCasa } from "@/domain/casa-ejemplo";

const KEY = "3dhome";
interface Saved { casa: CasaData; photos: Record<string, string> }
/** Un aviso que se le puede enseñar a la persona. */
class Notice extends Error {}

let db: Saved = { casa: { rooms: [], places: [], items: [], devices: [] }, photos: {} };

export function load(): CasaData {
  let saved: Saved | null = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null; } catch { /* sin almacenamiento se usa el ejemplo */ }
  db = saved?.casa && saved.photos ? saved : { casa: exampleCasa(), photos: {} };
  return db.casa;
}

const newId = () => (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const text = (s: unknown, label: string, max = 80): string => {
  const v = typeof s === "string" ? s.trim() : "";
  if (!v) throw new Notice(`Falta ${label}.`);
  if (v.length > max) throw new Notice(`Máximo ${max} letras en ${label}.`);
  return v;
};
const optional = (s: unknown, max = 300) => (typeof s === "string" && s.trim() ? s.trim().slice(0, max) : null);
const cm = (n: unknown, label: string, min: number, max: number): number => {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v) || v < min || v > max) throw new Notice(`${label}: entre ${min} y ${max} cm.`);
  return v;
};
const angle = (n: unknown) => (((Math.round(Number(n) || 0) % 360) + 360) % 360);
const hex = (s: unknown, other: string) => (typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s) ? s : other);
const find = <T extends { id: string }>(list: T[], id: string | null | undefined): T => {
  const x = list.find((y) => y.id === id);
  if (!x) throw new Notice("Eso ya no existe.");
  return x;
};
const right = (rooms: Room[]) => (rooms.length ? Math.max(...rooms.map((r) => r.x + r.w / 2)) + 20 : null);
const size = (r: { w: unknown; d: unknown; h: unknown }) => ({ w: cm(r.w, "Ancho", 100, 2000), d: cm(r.d, "Fondo", 100, 2000), h: cm(r.h, "Alto", 180, 600) });
const placeKind = (k: unknown): PlaceKind => { if (!(PLACE_KINDS as readonly unknown[]).includes(k)) throw new Notice("No conozco ese tipo de mueble."); return k as PlaceKind; };
const deviceKind = (k: unknown): DeviceKind => { if (!(DEVICE_KINDS as readonly unknown[]).includes(k)) throw new Notice("No conozco ese tipo de aparato."); return k as DeviceKind; };

function cleanPlan(p: Plan | null | undefined): Plan | null {
  if (!p) return null;
  if (!Array.isArray(p.corners) || p.corners.length < 3 || p.corners.length > 24) throw new Notice("Las esquinas del cuarto no son válidas.");
  return {
    corners: p.corners.map((c) => [cm(c?.[0], "Esquina", -1000, 1000), cm(c?.[1], "Esquina", -1000, 1000)]),
    walls: Array.isArray(p.walls) ? p.walls.slice(0, 24).map((w) => hex(w, "#eceaf0")) : undefined,
    floor: p.floor === "loseta" ? "loseta" : "madera",
  };
}

/** Carga un cuarto desde un archivo. Al actualizar, las cosas con el mismo nombre conservan foto y notas. */
function importCasa(s: Saved, raw: string, replace: boolean): string {
  let c: CasaData;
  try { c = (JSON.parse(raw) as { casa: CasaData }).casa; } catch { throw new Notice("Ese archivo no es un cuarto."); }
  if (!c || ![c.rooms, c.places, c.items, c.devices].every(Array.isArray) || !c.rooms.length) throw new Notice("Ese archivo no es un cuarto.");
  if (c.rooms.length > 30 || c.places.length > 1000 || c.items.length > 5000 || c.devices.length > 200) throw new Notice("Ese archivo trae demasiadas cosas.");
  const { casa } = s;
  const rooms = new Map<string, string>(), places = new Map<string, string>();
  const need = (m: Map<string, string>, id: unknown) => { const v = m.get(String(id)); if (!v) throw new Notice("El archivo está incompleto."); return v; };
  const swapped = new Set<string>(), taken = [...casa.rooms];
  for (const r of c.rooms) {
    const name = text(r.name, "el nombre"), box = size(r);
    const same = taken.find((o) => o.name.toLowerCase() === name.toLowerCase());
    if (same && (!replace || swapped.has(same.id))) throw new Notice(`Ya tienes un cuarto llamado “${name}”.`);
    if (same) {
      Object.assign(same, box, { plan: cleanPlan(r.plan) });
      swapped.add(same.id);
      rooms.set(r.id, same.id);
      continue;
    }
    const edge = right(casa.rooms), id = newId();
    casa.rooms.push({ id, name, ...box, plan: cleanPlan(r.plan), x: edge === null ? 0 : Math.round(edge + box.w / 2), z: 0, scanAt: null, scanRot: 0, scanX: 0, scanY: 0, scanZ: 0 });
    rooms.set(r.id, id);
  }
  const before = casa.places.filter((p) => swapped.has(p.roomId));
  const old = casa.items.filter((i) => before.some((p) => p.id === i.placeId));
  casa.places = casa.places.filter((p) => !swapped.has(p.roomId));
  for (const p of [...c.places].sort((a, b) => Number(!!a.parentId) - Number(!!b.parentId))) {
    const kind = placeKind(p.kind), id = newId();
    casa.places.push({
      id, roomId: need(rooms, p.roomId), parentId: p.parentId ? need(places, p.parentId) : null, name: text(p.name, "el nombre"), kind,
      x: cm(p.x, "Posición", -2000, 2000), y: cm(p.y, "Altura", -200, 600), z: cm(p.z, "Posición", -2000, 2000),
      w: cm(p.w, "Ancho", 3, 1000), d: cm(p.d, "Fondo", 1, 1000), h: cm(p.h, "Alto", 1, 500), rot: angle(p.rot), color: hex(p.color, KIND[kind].color),
    });
    places.set(p.id, id);
  }
  for (const i of c.items) {
    const name = text(i.name, "el nombre", 120), placeId = i.placeId ? need(places, i.placeId) : null, spot = optional(i.spot, 80);
    const at = old.findIndex((o) => o.name.toLowerCase() === name.toLowerCase());
    if (at >= 0) Object.assign(old.splice(at, 1)[0]!, { name, placeId, spot });
    else casa.items.push({ id: newId(), name, qty: cm(i.qty, "Cantidad", 1, 9999), placeId, spot, notes: optional(i.notes), photoAt: null });
  }
  for (const i of old) {
    const was = before.find((p) => p.id === i.placeId)!.name;
    i.spot = `Antes en ${was}${i.spot ? `, ${i.spot}` : ""}`.slice(0, 80);
    i.placeId = null;
  }
  for (const d of c.devices) {
    const kind = deviceKind(d.kind), roomId = need(rooms, d.roomId), name = text(d.name, "el nombre");
    const pos = { x: cm(d.x, "Posición", -2000, 2000), y: cm(d.y, "Altura", 0, 600), z: cm(d.z, "Posición", -2000, 2000) };
    const mine = casa.devices.find((x) => x.roomId === roomId && x.kind === kind && x.name.toLowerCase() === name.toLowerCase());
    if (mine) Object.assign(mine, pos);
    else casa.devices.push({ id: newId(), roomId, name, kind, entityId: null, ...pos });
  }
  return [...rooms.values()][0]!;
}

function apply(s: Saved, o: CasaOp): { message: string; id?: string } {
  const { casa } = s;
  switch (o.op) {
    case "saveRoom": {
      const base = { name: text(o.input.name, "el nombre"), ...size(o.input) };
      if (!o.id) {
        const edge = right(casa.rooms), id = newId();
        casa.rooms.push({ id, ...base, plan: null, x: edge === null ? 0 : Math.round(edge + base.w / 2), z: 0, scanAt: null, scanRot: 0, scanX: 0, scanY: 0, scanZ: 0 });
        return { id, message: "Cuarto creado." };
      }
      const r = find(casa.rooms, o.id);
      const plan = r.plan && { ...r.plan, corners: r.plan.corners.map(([a, b]): [number, number] => [Math.round((a * base.w) / r.w), Math.round((b * base.d) / r.d)]) };
      Object.assign(r, base, { plan, x: cm(o.input.x ?? r.x, "Posición", -5000, 5000), z: cm(o.input.z ?? r.z, "Posición", -5000, 5000) });
      for (const p of casa.places) if (p.roomId === r.id && !p.parentId) Object.assign(p, clampInside(p, r));
      return { id: r.id, message: "Cuarto guardado." };
    }
    case "deleteRoom":
      if (casa.places.some((p) => p.roomId === o.id)) throw new Notice("El cuarto todavía tiene muebles. Bórralos primero.");
      casa.rooms = casa.rooms.filter((r) => r.id !== o.id);
      casa.devices = casa.devices.filter((d) => d.roomId !== o.id);
      return { message: "Cuarto borrado." };
    case "fitScan": throw new Notice("Aquí no se guardan escaneos.");
    case "savePlace": {
      const p = o.input, kind = placeKind(p.kind);
      const before = o.id ? find(casa.places, o.id) : null, parent = p.parentId ? find(casa.places, p.parentId) : null;
      if (parent && parent.id === o.id) throw new Notice("Algo no puede estar dentro de sí mismo.");
      if (parent?.parentId) throw new Notice("Ponla en un mueble, no dentro de otra caja.");
      if (parent && o.id && casa.places.some((x) => x.parentId === o.id)) throw new Notice("Tiene cajas adentro, así que debe quedarse en el piso.");
      const room = find(casa.rooms, parent ? parent.roomId : p.roomId);
      const box = { w: cm(p.w, "Ancho", 3, 1000), d: cm(p.d, "Fondo", 1, 1000), h: cm(p.h, "Alto", 1, 500) };
      const y = cm(p.y ?? before?.y ?? 0, "Altura", parent ? -200 : 0, 600), rot = angle(p.rot ?? before?.rot);
      let x = before?.x ?? 0, z = before?.z ?? 0;
      if (parent && (!before || before.parentId !== parent.id || before.y !== y)) {
        x = freeSlot(parent, casa.places.filter((s2) => s2.parentId === parent.id && s2.id !== o.id), box.w, y);
        z = 0;
      }
      const values = { roomId: room.id, parentId: parent?.id ?? null, name: text(p.name, "el nombre"), kind, ...box, rot, color: hex(p.color, KIND[kind].color), y, ...clampInside({ x, z, ...box, rot }, parent ?? room) };
      if (before) {
        Object.assign(before, values);
        for (const child of casa.places) if (child.parentId === before.id) child.roomId = room.id;
        return { id: before.id, message: "Guardado." };
      }
      const row: Place = { id: newId(), ...values };
      casa.places.push(row);
      return { id: row.id, message: "Agregado al mapa." };
    }
    case "movePlace": {
      const p = find(casa.places, o.id);
      if (!Number.isFinite(o.input.x) || !Number.isFinite(o.input.z)) throw new Notice("Posición inválida.");
      p.rot = o.input.rot === undefined ? p.rot : angle(o.input.rot);
      Object.assign(p, clampInside({ ...p, x: o.input.x, z: o.input.z }, p.parentId ? find(casa.places, p.parentId) : find(casa.rooms, p.roomId)));
      return { message: "" };
    }
    case "deletePlace":
      if (casa.places.some((p) => p.parentId === o.id)) throw new Notice("Todavía tiene cajas. Muévelas o bórralas primero.");
      casa.places = casa.places.filter((p) => p.id !== o.id);
      for (const i of casa.items) if (i.placeId === o.id) i.placeId = null;
      return { message: "Borrado. Sus cosas quedaron en “Sin lugar”." };
    case "addItems": {
      const rows = parseBulk(o.lines);
      if (!rows.length) throw new Notice("Escribe al menos una cosa.");
      if (rows.length > 200) throw new Notice("Máximo 200 cosas a la vez.");
      if (o.placeId) find(casa.places, o.placeId);
      for (const r of rows) casa.items.push({ id: newId(), ...r, placeId: o.placeId, spot: optional(o.spot, 80), notes: null, photoAt: null });
      return { message: rows.length === 1 ? "1 cosa agregada." : `${rows.length} cosas agregadas.` };
    }
    case "updateItem": {
      const i: Item = find(casa.items, o.id), { photo, placeId } = o.input;
      if (placeId) find(casa.places, placeId);
      Object.assign(i, { name: text(o.input.name, "el nombre", 120), qty: cm(o.input.qty, "Cantidad", 1, 9999), placeId: placeId || null, spot: optional(o.input.spot, 80), notes: optional(o.input.notes) });
      if (photo === "quitar") { delete s.photos[i.id]; i.photoAt = null; }
      else if (photo?.startsWith("data:image/jpeg;base64,")) { s.photos[i.id] = photo; i.photoAt = new Date().toISOString(); }
      return { message: "Guardado." };
    }
    case "deleteItem":
      casa.items = casa.items.filter((i) => i.id !== o.id);
      delete s.photos[o.id];
      return { message: "Borrado." };
    case "saveDevice": {
      const d = o.input, kind = deviceKind(d.kind), room = find(casa.rooms, d.roomId);
      const values = { roomId: room.id, name: text(d.name, "el nombre"), kind, entityId: null, y: cm(d.y, "Altura", 0, room.h), ...clampInside({ x: d.x, z: d.z, w: 20, d: 20, rot: 0 }, room) };
      if (o.id) { Object.assign(find(casa.devices, o.id), values); return { id: o.id, message: "Guardado." }; }
      const row: Device = { id: newId(), ...values };
      casa.devices.push(row);
      return { id: row.id, message: "Guardado." };
    }
    case "deleteDevice":
      casa.devices = casa.devices.filter((d) => d.id !== o.id);
      return { message: "Quitado del mapa." };
    case "importCasa": return { id: importCasa(s, o.text, o.replace === true), message: o.replace ? "Cuarto actualizado." : "Cuarto cargado." };
  }
}

// Las luces son de mentira y empiezan apagadas cada vez que se abre.
const lights: DeviceStates = {};

export const api: CasaApi = {
  canImport: true,
  async mutate(op) {
    // Se trabaja en una copia: si algo falla, lo guardado no cambia.
    const next = structuredClone(db);
    try {
      const r = apply(next, op);
      localStorage.setItem(KEY, JSON.stringify(next));
      db = next;
      return { ok: true, ...r, data: db.casa };
    } catch (e) {
      if (e instanceof Notice) return { ok: false, message: e.message, data: db.casa };
      console.error(e);
      return { ok: false, message: "No se pudo guardar en este navegador. Puede que ya no haya espacio.", data: db.casa };
    }
  },
  async states() {
    for (const d of db.casa.devices) lights[d.id] ??= { on: false, available: true, brightness: isLight(d.kind) ? 80 : null, rgb: isLight(d.kind) ? [255, 214, 170] : null, color: isLight(d.kind), white: isLight(d.kind) };
    return Object.fromEntries(db.casa.devices.map((d) => [d.id, { ...lights[d.id]! }]));
  },
  async send(orders) {
    for (const o of orders) {
      const s = lights[o.id];
      if (!s) continue;
      s.on = o.on;
      if (o.brightness !== undefined) s.brightness = o.brightness;
      if (o.color) s.rgb = "rgb" in o.color ? o.color.rgb : kelvinRgb(o.color.kelvin) ?? s.rgb;
    }
    return { ok: true, message: "" };
  },
  entities: async () => [],
  photoUrl: (i) => db.photos[i.id] ?? "",
  scanUrl: () => "",
};
