"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import {
  BatteryCharging, BatteryFull, Blinds, Cable, Footprints, Image as ImageIcon, KeyRound, Scissors, PenLine, Tablet, Timer, Grid3x3, Keyboard, Laptop, Mic, Monitor, Piano, Presentation, Speaker, AppWindow, Archive, Armchair, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BedDouble, Box, ChevronRight, Disc3, DoorClosed, DoorOpen, Fan, Gamepad2, Gauge, Hand, Home, LampDesk, Library,
  Clock, Dumbbell, HardHat, LifeBuoy, Luggage, ShoppingBasket, RectangleVertical, Refrigerator, Shirt,
  Lightbulb, Spline, Minus, Moon, Package, Palette, PcCase, Pencil, Plug, Plus, Printer, RectangleHorizontal, RotateCw, ScanLine, Search, Settings2, Sofa, Sprout, Sun, Table2, Trash2, Tv, Wrench, X, type LucideIcon,
} from "lucide-react";
import {
  DEVICE_KINDS, DEVICE_LABEL, inkOn, kelvinRgb, isLight, KIND, levels, LIGHT_COLORS, LIGHT_WHITES, moodOrders, MOODS, PLACE_KINDS, placePath, searchCasa, tokens,
  type CasaData, type Device, type DeviceState, type DeviceStates, type Item, type LightColor, type LightOrder, type Mood, type Place, type PlaceKind, type Room,
} from "@/domain/casa";
import { PhotoInput } from "@/components/photo-input";
import type { OrderResult } from "./orden";
import type { CasaScene } from "./scene";
import "./casa.css";

export type CasaOp =
  | { op: "saveRoom"; id: string | null; input: { name: string; w: number; d: number; h: number; x?: number; z?: number } }
  | { op: "deleteRoom"; id: string }
  | { op: "fitScan"; id: string; input: { rot: number; x: number; y: number; z: number } }
  | { op: "savePlace"; id: string | null; input: { roomId: string; parentId: string | null; name: string; kind: string; w: number; d: number; h: number; rot?: number; color?: string; y?: number } }
  | { op: "movePlace"; id: string; input: { x: number; z: number; rot?: number } }
  | { op: "deletePlace"; id: string }
  | { op: "addItems"; placeId: string | null; spot: string | null; lines: string }
  | { op: "updateItem"; id: string; input: { name: string; qty: number; placeId: string | null; spot: string | null; notes: string | null; photo: string | null } }
  | { op: "deleteItem"; id: string }
  | { op: "saveDevice"; id: string | null; input: { roomId: string; name: string; kind: string; entityId: string | null; x: number; y: number; z: number } }
  | { op: "deleteDevice"; id: string }
  | { op: "importCasa"; text: string; replace?: boolean };

export interface CasaResult { ok: boolean; message: string; data: CasaData | null; id?: string }
export interface CasaApi {
  mutate(op: CasaOp): Promise<CasaResult>;
  states(): Promise<DeviceStates>;
  send(orders: LightOrder[]): Promise<OrderResult>;
  entities(): Promise<{ entityId: string; name: string }[]>;
  photoUrl(i: Item): string;
  scanUrl(r: Room): string;
  /** null = quitar el escaneo. Sin esta función no se ofrece escanear. */
  canImport?: boolean;
  uploadScan?(r: Room, file: File | null, progress: (pct: number) => void): Promise<CasaResult>;
}

type Modo = "buscar" | "luces" | "acomodar";
type Aviso = { ok: boolean; text: string; undo?: () => void };
type Mutate = (op: CasaOp, quiet?: boolean) => Promise<CasaResult>;

const ICON: Record<PlaceKind, LucideIcon> = {
  librero: Library, escritorio: LampDesk, mesa: Table2, cajonera: Archive, closet: DoorClosed, cama: BedDouble, caja: Package, herramientas: Wrench, cockpit: Gauge,
  silla: Armchair, pc: PcCase, tele: Tv, impresora: Printer, consola: Disc3, planta: Sprout, tapete: RectangleHorizontal, puerta: DoorOpen, ventana: AppWindow, otro: Box,
  elevable: LampDesk, vidrio: Table2, repisa: Library, organizador: Archive, monitor: Monitor, laptop: Laptop, teclado: Keyboard, piano: Piano, pads: Grid3x3, micro: Mic, bocina: Speaker, pizarron: Presentation, cortina: Blinds, carrete: Disc3, caminadora: Footprints,
  cables: Cable, pilas: BatteryFull, foto: ImageIcon, plumas: PenLine, estuchera: Pencil, atril: Tablet, temporizador: Timer, cargador: BatteryCharging, rascador: Hand, torre: Archive, papeleria: Scissors, skadis: KeyRound, bajomesa: Laptop,
  cabecera: BedDouble, perchero: Shirt, vestidor: Shirt, zapatera: Footprints, metalica: Library, frigobar: Refrigerator, espejo: RectangleVertical, cuadro: ImageIcon, gorras: HardHat, patineta: Minus, volante: LifeBuoy, estereo: Speaker, maleta: Luggage, vaporera: Shirt, reloj: Clock, cesto: ShoppingBasket, colgado: Shirt, banco: Dumbbell,
};
const DEVICE_ICON = { luz: Lightbulb, tira: Spline, ventilador: Fan, enchufe: Plug } as const;
/** El aparato prendido toma el color real de su luz, con la letra que se lea mejor encima. */
const glow = (d: Device, s: DeviceState | undefined) => {
  if (!s?.on || !s.rgb || !isLight(d.kind)) return undefined;
  const ink = inkOn(s.rgb), k = ink === "#ffffff" ? 0.92 : 1; // un poco más oscuro para que la letra blanca contraste
  return { "--luz": `rgb(${s.rgb.map((v) => Math.round(v * k)).join(",")})`, "--letra": ink } as CSSProperties;
};
const num = (fd: FormData, k: string) => Number(fd.get(k));
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const MAX = 8;
const wide = () => typeof window !== "undefined" && matchMedia("(min-width: 900px)").matches;

/** La ruta con el cuarto solo si hay más de uno; con uno sale sobrando. */
const pathIn = (data: CasaData, placeId: string | null) => placePath(data, placeId).slice(data.rooms.length > 1 ? 0 : 1);

function recents(): string[] {
  try { return JSON.parse(localStorage.getItem("casa-recientes") ?? "[]") as string[]; } catch { return []; }
}
function remember(id: string) {
  try { localStorage.setItem("casa-recientes", JSON.stringify([id, ...recents().filter((x) => x !== id)].slice(0, 5))); } catch { /* sin almacenamiento no hay recientes */ }
}

export function CasaApp({ initial, api, mode, initialQuery = "", initialPlace = null, back, hints = [], note }: {
  initial: CasaData; api: CasaApi; mode: "demo" | "ha" | "off"; initialQuery?: string; initialPlace?: string | null; back?: string; hints?: string[]; note?: string;
}) {
  const [stored, setData] = useState(initial);
  const [gone, setGone] = useState<string | null>(null);
  const data = useMemo(() => (gone ? { ...stored, items: stored.items.filter((i) => i.id !== gone) } : stored), [stored, gone]);
  const [states, setStates] = useState<DeviceStates>({});
  const [query, setQuery] = useState(initialQuery);
  const [focus, setFocus] = useState<string | null>(initialPlace);
  const [itemId, setItem] = useState<string | null>(null);
  const [modo, setModo] = useState<Modo>("buscar");
  const [picking, setPicking] = useState<string | null>(null);
  const [night, setNight] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [showScan, setShowScan] = useState(true);
  const [webgl, setWebgl] = useState(true);
  const [roomId, setRoom] = useState<string | null>(() => initial.places.find((p) => p.id === initialPlace)?.roomId ?? null);
  const room = data.rooms.some((r) => r.id === roomId) ? roomId : null;
  const [detent, setDetent] = useState<0 | 1 | 2>(1);
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const pins = useRef(new Map<string, HTMLElement>());
  const scene = useRef<CasaScene | null>(null);
  const trash = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | null>(null);

  const results = useMemo(() => searchCasa(data, query), [data, query]);
  const place = data.places.find((p) => p.id === focus) ?? null;
  const item = data.items.find((i) => i.id === itemId && i.placeId === focus) ?? null;
  const latest = useRef({ data, states, modo, showScan, night, focus, picking, room });
  latest.current = { data, states, modo, showScan, night, focus, picking, room };

  // De día o de noche según la hora real; el botón lo cambia.
  useEffect(() => { const h = new Date().getHours(); setNight(h < 7 || h >= 19); }, []);

  const say = useCallback((ok: boolean, text: string, undo?: () => void) => setAviso(text ? { ok, text, undo } : null), []);
  useEffect(() => {
    if (!aviso?.ok) return;
    const t = setTimeout(() => setAviso(null), aviso.undo ? 7000 : 3000);
    return () => clearTimeout(t);
  }, [aviso]);

  const mutate: Mutate = useCallback(async (op, quiet) => {
    let r: CasaResult;
    try { r = await api.mutate(op); } catch { r = { ok: false, message: "No se guardó. Revisa tu conexión e intenta otra vez.", data: null }; }
    if (r.data) setData(r.data);
    if (!r.ok || !quiet) say(r.ok, r.message);
    return r;
  }, [api, say]);

  // Lo que ya pediste y el aparato aún no confirma: la consulta de cada 10 s no debe regresarlo.
  const pending = useRef(new Map<string, Partial<DeviceState>>());
  const asked = useRef({ n: 0, shown: 0, misses: 0 });
  const refreshStates = useCallback(async () => {
    const a = asked.current, mine = ++a.n;
    try {
      const now = await api.states();
      if (mine < a.shown) return; // ya se pintó una respuesta más nueva
      a.shown = mine;
      a.misses = 0;
      for (const [id, w] of pending.current) if (now[id]) now[id] = { ...now[id], ...w };
      setStates(now);
    } catch { if (++a.misses >= 3) setStates({}); } // un tropiezo se perdona; sin conexión no se finge un estado
  }, [api]);

  /** Pinta el cambio de inmediato y lo confirma cuando el aparato contesta. */
  const run = useCallback(async (orders: LightOrder[]) => {
    const before = latest.current.states;
    const want = new Map<string, Partial<DeviceState>>(orders.map(({ id, on, brightness, color }) => [id, { on, ...(brightness !== undefined && { brightness }), ...(color && { rgb: "rgb" in color ? color.rgb : kelvinRgb(color.kelvin) }) }]));
    setStates((s) => ({ ...s, ...Object.fromEntries([...want].filter(([id]) => s[id]).map(([id, w]) => [id, { ...s[id]!, ...w }])) }));
    for (const [id, w] of want) pending.current.set(id, w);
    const r = await api.send(orders).catch((): OrderResult => ({ ok: false, message: "No llegó la orden. Revisa tu conexión." }));
    // Si mientras tanto pediste otra cosa para el mismo aparato, manda la más nueva.
    const mine = new Set([...want].filter(([id, w]) => pending.current.get(id) === w).map(([id]) => id));
    for (const id of mine) pending.current.delete(id);
    if (!r.ok) {
      // Solo se regresan los que fallaron; los demás sí cambiaron.
      const back = (r.failed ?? [...want.keys()]).filter((id) => before[id] && mine.has(id));
      setStates((s) => ({ ...s, ...Object.fromEntries(back.map((id) => [id, before[id]!])) }));
      say(false, r.message);
    }
    if (mode === "ha") setTimeout(() => void refreshStates(), 900);
  }, [api, mode, refreshStates, say]);
  const power = useCallback((ids: string[], on: boolean, brightness?: number, color?: LightColor) => run(ids.map((id) => ({ id, on, brightness, color }))), [run]);

  /** Un lugar abierto queda en la dirección: Atrás lo cierra y el enlace se puede guardar. */
  const link = useCallback((id: string | null) => {
    if (!back) return;
    const url = new URL(location.href);
    const had = url.searchParams.has("lugar");
    url.searchParams.delete("q");
    if (id) url.searchParams.set("lugar", id); else url.searchParams.delete("lugar");
    if (url.href === location.href) return;
    if (id && !had) history.pushState(history.state, "", url); else history.replaceState(history.state, "", url);
  }, [back]);

  const select = useCallback((id: string | null, thing: string | null = null, move = true) => {
    setFocus(id);
    setItem(thing);
    if (thing) remember(thing);
    scene.current?.focus(id, move);
    link(id);
    if (id) setDetent(1);
  }, [link]);

  // Abrir algo te lleva a su cuarto: al cerrarlo te quedas ahí.
  const placeRoom = place?.roomId;
  useEffect(() => { if (placeRoom) setRoom(placeRoom); }, [focus, placeRoom]);
  /** Un cuarto recién creado o cargado se abre en cuanto existe en el mapa. */
  const arrive = useRef<string | null>(null);
  const enter = (id?: string) => { if (id) { arrive.current = id; setRoom(id); } };

  const overview = (r: string | null) => { setRoom(r); setQuery(""); select(null); scene.current?.home(true, r ?? undefined); };

  useEffect(() => {
    const pop = () => { const id = new URL(location.href).searchParams.get("lugar"); setFocus(id); setItem(null); setQuery(""); scene.current?.focus(id); if (!id) scene.current?.home(true, latest.current.room ?? undefined); };
    addEventListener("popstate", pop);
    return () => removeEventListener("popstate", pop);
  }, []);

  /** Borrar no pregunta: se puede deshacer, y solo se borra de verdad cuando pasa el aviso. */
  const removeItem = (i: Item) => {
    const flush = () => { const t = trash.current; if (!t) return; clearTimeout(t.timer); trash.current = null; void mutate({ op: "deleteItem", id: t.id }, true).then(() => setGone((g) => (g === t.id ? null : g))); };
    flush();
    setItem(null);
    setGone(i.id);
    trash.current = { id: i.id, timer: setTimeout(flush, 7000) };
    say(true, `Borraste ${i.name}`, () => { if (trash.current?.id === i.id) { clearTimeout(trash.current.timer); trash.current = null; } setGone(null); setAviso(null); });
  };

  const moveItem = useCallback(async (id: string, to: string) => {
    const i = latest.current.data.items.find((x) => x.id === id);
    const p = latest.current.data.places.find((x) => x.id === to);
    if (!i || !p) return;
    if (!KIND[p.kind].storage) return say(false, `En ${p.name} no se guardan cosas. Toca otro mueble.`);
    const send = (placeId: string | null, spot: string | null) => mutate({ op: "updateItem", id, input: { name: i.name, qty: i.qty, placeId, spot, notes: i.notes, photo: null } }, true);
    setPicking(null);
    const r = await send(to, null);
    if (!r.ok) return;
    select(to, id);
    say(true, `Ahora está en ${p.name}`, () => { setAviso(null); void send(i.placeId, i.spot).then(() => select(i.placeId, id)); });
  }, [mutate, say, select]);

  // ── Escena ──
  const layout = useCallback(() => {
    const s = scene.current, box = root.current;
    if (!s || !box) return;
    const h = box.clientHeight, w = box.clientWidth, side = wide();
    const circles: { x: number; y: number }[] = [];
    const taken: { x0: number; x1: number; y0: number; y1: number }[] = [];
    if (!side) taken.push({ x0: w - 70, x1: w, y0: 0, y1: 250 });
    const left = side ? 416 : 0, bottom = side ? h : h - (box.querySelector<HTMLElement>(".panel")?.offsetHeight ?? 0);
    for (const [id, el] of pins.current) {
      const at = s.screen(id);
      const main = el.dataset.foco === "true", round = el.classList.contains("foco");
      let show = !!at && at.x > left && at.x < w && at.y > 40 && at.y < bottom + 10;
      if (at && show) {
        el.hidden = false;
        const ww = Number(el.dataset.w) || (el.dataset.w = String(el.firstElementChild?.clientWidth ?? 60), Number(el.dataset.w));
        let x = main ? Math.min(w - ww / 2 - 8, Math.max(left + ww / 2 + 8, at.x)) : at.x;
        const r = { x0: x - ww / 2 - 3, x1: x + ww / 2 + 3, y0: at.y - (main ? 60 : 44), y1: at.y - 4 };
        // Los botones de luces no se esconden: si se enciman, el segundo se hace a un lado.
        if (round) { const by = at.x > left + (w - left) * 0.6 ? -14 : 14; while (circles.some((c) => Math.hypot(c.x - x, c.y - at.y) < 46)) x += by; circles.push({ x, y: at.y }); }
        // Si dos etiquetas se enciman, gana la primera (la más importante).
        if (!round && !main && taken.some((t) => r.x0 < t.x1 && r.x1 > t.x0 && r.y0 < t.y1 && r.y1 > t.y0)) show = false;
        else { if (!round) taken.push(r); el.style.transform = `translate(${x.toFixed(1)}px, ${at.y.toFixed(1)}px)`; }
      }
      el.hidden = !show;
    }
  }, []);

  const handlers = useRef({ power, mutate, moveItem, layout, select, say });
  handlers.current = { power, mutate, moveItem, layout, select, say };
  const ready = data.rooms.length > 0;
  useEffect(() => {
    if (!ready) return;
    let dead = false;
    void import("./scene").then(async ({ CasaScene }) => {
      await Promise.all(['700 40px "Barlow Condensed"', '600 16px "Barlow Condensed"'].map((f) => document.fonts?.load(f))).catch(() => null);
      if (dead || !host.current) return;
      try {
        const s = new CasaScene(host.current, {
          onPlace: (id) => {
            const now = latest.current;
            if (now.picking) { if (id) void handlers.current.moveItem(now.picking, id); return; }
            // Tocar el vacío no te saca de donde estás mientras acomodas.
            if (!id && now.modo !== "buscar") return;
            setQuery("");
            handlers.current.select(id, null, now.modo !== "acomodar");
            if (now.modo === "luces") setModo("buscar");
          },
          onDevice: (id) => {
            const st = latest.current.states[id];
            if (st?.available) void handlers.current.power([id], !st.on);
            else setModo("luces");
          },
          onMove: (id, x, z) => {
            const p = latest.current.data.places.find((q) => q.id === id);
            void handlers.current.mutate({ op: "movePlace", id, input: { x, z } }, true).then((r) => {
              if (r.ok && p) handlers.current.say(true, `Moviste ${p.name}`, () => { setAviso(null); void handlers.current.mutate({ op: "movePlace", id, input: { x: p.x, z: p.z } }, true); });
            });
          },
          onFrame: () => handlers.current.layout(),
        }, api.scanUrl);
        s.onScanError = () => { setShowScan(false); say(false, "Ese escaneo no se pudo abrir. Expórtalo como GLB sin compresión Draco."); };
        scene.current = s;
        const now = latest.current;
        s.setInset(...inset(root.current, 1));
        s.setData(now.data, scanSet(now.data, now.showScan));
        s.setRoom(now.room);
        s.setLamps(now.modo === "luces");
        s.setStates(now.states);
        s.setNight(now.night);
        if (now.focus) s.focus(now.focus);
      } catch (e) { console.error(e); setWebgl(false); }
    });
    return () => { dead = true; scene.current?.dispose(); scene.current = null; };
  }, [api, say, ready]);
  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    s.setData(data, scanSet(data, showScan));
    const id = latest.current.focus;
    if (id && !data.places.some((p) => p.id === id)) { setFocus(null); link(null); }
    else if (s.focused !== id) s.focus(id); // recién agregado: apenas ahora existe en el mapa
  }, [data, showScan, link]);
  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    s.setRoom(room);
    if (room && arrive.current === room) { arrive.current = null; s.home(true, room); }
  }, [room, data]);
  useEffect(() => scene.current?.setStates(states), [states]);
  useEffect(() => scene.current?.setNight(night), [night]);
  useEffect(() => { scene.current?.setEditing(modo === "acomodar"); scene.current?.setLamps(modo === "luces"); }, [modo]);
  useEffect(() => {
    const fit = () => scene.current?.setInset(...inset(root.current, detent));
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, [detent]);

  useEffect(() => {
    void refreshStates();
    if (mode !== "ha") return;
    const t = setInterval(() => { if (!document.hidden) void refreshStates(); }, 10_000);
    return () => clearInterval(t);
  }, [mode, refreshStates]);

  const changeMode = (m: Modo) => {
    setModo(m);
    setPicking(null);
    if (m !== "buscar") setQuery("");
    if (m === "luces") { select(null); scene.current?.home(true, room ?? undefined); }
    if (detent === 0) setDetent(1);
  };

  // ── Etiquetas sobre el mapa ──
  const total = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of data.items) for (let p = data.places.find((x) => x.id === i.placeId); p; p = data.places.find((x) => x.id === p!.parentId)) m.set(p.id, (m.get(p.id) ?? 0) + 1);
    return m;
  }, [data]);
  const tags = useMemo(() => {
    const plain = (p: Place) => ({ id: p.id, text: p.name.replace(/^Caja (de|del) /, ""), n: total.get(p.id) ?? 0, main: false });
    const top = data.places.filter((p) => !p.parentId && KIND[p.kind].storage && (!room || p.roomId === room));
    if (picking) return top.map((p) => ({ ...plain(p), n: 0 }));
    if (place) return [{ id: place.id, text: item?.name ?? place.name, n: item && item.qty > 1 ? item.qty : 0, main: true }, ...(modo === "buscar" ? data.places.filter((p) => p.parentId === place.id && KIND[p.kind].storage).map(plain) : [])];
    return modo === "buscar" ? top.filter((p) => total.get(p.id)).sort((a, b) => total.get(b.id)! - total.get(a.id)!).map(plain) : [];
  }, [data, place, item, modo, picking, room, total]);
  const pin = (id: string) => (el: HTMLElement | null) => { if (el) { delete el.dataset.w; pins.current.set(id, el); } else pins.current.delete(id); };
  useLayoutEffect(() => layout());

  if (!ready) {
    return (
      <div className="casa" data-noche={night} ref={root}>
        <div className="panel" style={{ "--alto": "100%" } as CSSProperties}>
          <div className="contenido" style={{ paddingTop: 24 }}>
            {back && <a className="boton" href={back}><ArrowLeft size={18} /> Vida</a>}
            <h2 className="titulo" style={{ fontSize: "2.5rem", margin: "24px 0 8px" }}>Empieza por un cuarto</h2>
            <p className="chico" style={{ marginBottom: 20 }}>Mídelo a ojo; luego lo ajustas. Después agregas un mueble y una caja, y ya puedes buscar.</p>
            <RoomForm onSave={(input) => mutate({ op: "saveRoom", id: null, input }).then((r) => { if (r.ok) setModo("acomodar"); })} />
            {api.canImport && <LoadRoom rooms={data.rooms} mutate={mutate} />}
          </div>
        </div>
        <Toast aviso={aviso} close={() => setAviso(null)} />
      </div>
    );
  }

  return (
    <div className="casa" data-noche={night} data-foco={!!place && modo !== "acomodar"} ref={root}>
      <div ref={host} className="mapa" role="img" aria-label={place ? `Mapa de la casa. Iluminado: ${placePath(data, place.id).join(", ")}` : "Mapa 3D de la casa"} />
      {!webgl && <p className="sin3d">Este navegador no puede mostrar el mapa 3D. La búsqueda, las listas y las luces sí funcionan.</p>}
      <div className="pines">
        {modo === "luces" && !picking
          ? data.devices.map((d) => {
              const s = states[d.id], Icon = DEVICE_ICON[d.kind];
              return <button key={d.id} ref={pin(d.id)} type="button" className="pin foco" style={glow(d, s)} role="switch" aria-checked={!!s?.on} aria-label={d.name} disabled={!s?.available} onClick={() => void power([d.id], !s?.on)}><span><Icon size={21} /></span></button>;
            })
          : tags.map((t) => (
              <button key={`${t.id}${t.main}${t.text}`} ref={pin(t.id)} type="button" className="pin" data-foco={t.main} tabIndex={-1} onClick={() => { if (picking) void moveItem(picking, t.id); else if (!t.main) select(t.id); }}>
                <span>{t.text}{t.n > 0 && <em>{t.main ? `×${t.n}` : t.n}</em>}</span>
              </button>
            ))}
      </div>

      <header className="arriba">
        {back && <a className="redondo" href={back} aria-label="Volver a Vida" title="Volver a Vida"><ArrowLeft size={21} /></a>}
        <nav className="cuartos" aria-label="Cuartos">
          <button type="button" aria-pressed={!room || data.rooms.length === 1} onClick={() => overview(null)}>Toda la casa</button>
          {data.rooms.length > 1 && data.rooms.map((r) => <button key={r.id} type="button" aria-pressed={room === r.id} onClick={() => overview(r.id)}>{r.name}</button>)}
        </nav>
      </header>
      <div className="lado">
        <button type="button" className="redondo" onClick={() => setNight(!night)} aria-label={night ? "Ver de día" : "Ver de noche"} title={night ? "Ver de día" : "Ver de noche"}>{night ? <Sun size={21} /> : <Moon size={21} />}</button>
        {data.rooms.some((r) => r.scanAt) && <button type="button" className="redondo" aria-pressed={showScan} onClick={() => setShowScan(!showScan)} aria-label="Ver el escaneo" title="Ver el escaneo"><ScanLine size={21} /></button>}
        <button type="button" className="redondo" onClick={() => scene.current?.zoom(0.72)} aria-label="Acercar" title="Acercar"><Plus size={21} /></button>
        <button type="button" className="redondo" onClick={() => scene.current?.zoom(1.38)} aria-label="Alejar" title="Alejar"><Minus size={21} /></button>
      </div>

      {picking && (
        <div className="guia" role="status">
          <span>Toca dónde lo vas a guardar</span>
          <button type="button" className="boton" onClick={() => setPicking(null)}>Cancelar</button>
        </div>
      )}

      <Sheet detent={detent} setDetent={setDetent} root={root}>
        <div className="modos" role="tablist" aria-label="Qué quieres hacer">
          {([["buscar", "Buscar", Search], ["luces", "Luces", Lightbulb], ["acomodar", "Acomodar", Sofa]] as const).map(([id, label, Icon]) => (
            <button key={id} type="button" role="tab" aria-selected={modo === id} onClick={() => changeMode(id)}><Icon size={18} /> {label}</button>
          ))}
        </div>
        {modo === "buscar" && (
          <Finder
            data={data} query={query} setQuery={setQuery} results={results} place={place} item={item} total={total} hints={hints} note={note}
            select={select} mutate={mutate} photoUrl={api.photoUrl} remove={removeItem} room={room} pick={(id) => { setPicking(id); setRoom(null); setDetent(0); scene.current?.focus(null); scene.current?.home(true); }}
            expand={() => { if (!wide()) setDetent(2); }} home={() => overview(room)}
          />
        )}
        {modo === "luces" && <div className="contenido"><Lights data={data} states={states} mode={mode} power={power} mood={run} mutate={mutate} api={api} /></div>}
        {modo === "acomodar" && <div className="contenido"><Arrange room={room} enter={enter} data={data} place={place} select={select} mutate={mutate} api={api} onUpload={(r) => { if (r.data) setData(r.data); setShowScan(true); say(r.ok, r.message); }} /></div>}
      </Sheet>
      <Toast aviso={aviso} close={() => setAviso(null)} />
    </div>
  );
}

const scanSet = (d: CasaData, on: boolean) => new Set(on ? d.rooms.filter((r) => r.scanAt).map((r) => r.id) : []);
const heights = (h: number) => [156, Math.round(h * 0.46), h - 72] as const;
function inset(el: HTMLElement | null, detent: 0 | 1 | 2): [number, number] {
  if (wide()) return [416, 0];
  const h = heights(el?.clientHeight ?? 800);
  return [0, Math.min(h[detent], h[1])];
}

/** Hoja con tres alturas en el cel (tocar o arrastrar el asa); en la compu es una columna fija. */
function Sheet({ detent, setDetent, root, children }: { detent: 0 | 1 | 2; setDetent: (d: 0 | 1 | 2) => void; root: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  const el = useRef<HTMLElement>(null);
  const from = useRef<{ y: number; h: number; moved: boolean } | null>(null);
  const [h, setH] = useState(800);
  useEffect(() => {
    const read = () => setH(root.current?.clientHeight ?? 800);
    read();
    addEventListener("resize", read);
    return () => removeEventListener("resize", read);
  }, [root]);
  const all = heights(h);
  useEffect(() => { root.current?.style.setProperty("--alto-visible", `${Math.min(all[detent], all[1])}px`); });
  const down = (e: PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { y: e.clientY, h: el.current!.offsetHeight, moved: false }; };
  const move = (e: PointerEvent) => {
    const f = from.current;
    if (!f) return;
    if (Math.abs(e.clientY - f.y) > 5) f.moved = true;
    if (!f.moved) return;
    el.current!.dataset.arrastra = "true";
    el.current!.style.setProperty("--alto", `${Math.max(all[0], Math.min(all[2], f.h + f.y - e.clientY))}px`);
  };
  const up = () => {
    const f = from.current;
    from.current = null;
    if (!f?.moved) return;
    const now = el.current!.offsetHeight;
    delete el.current!.dataset.arrastra;
    const near = ([0, 1, 2] as const).reduce((a, b) => (Math.abs(all[b] - now) < Math.abs(all[a] - now) ? b : a));
    el.current!.style.setProperty("--alto", `${all[near]}px`);
    setDetent(near);
  };
  const tapped = useRef(false);
  return (
    <section ref={el} className="panel" aria-label="Controles" style={{ "--alto": `${all[detent]}px` } as CSSProperties}>
      <button type="button" className="asa" aria-label={detent === 2 ? "Bajar el panel" : "Subir el panel"} onPointerDown={(e) => { tapped.current = false; down(e); }} onPointerMove={(e) => { move(e); if (from.current?.moved) tapped.current = true; }} onPointerUp={up} onPointerCancel={up} onClick={() => { if (!tapped.current) setDetent(detent === 2 ? 0 : ((detent + 1) as 1 | 2)); }} />
      {children}
    </section>
  );
}

function Toast({ aviso, close }: { aviso: Aviso | null; close: () => void }) {
  return (
    <div aria-live="polite">
      {aviso && (
        <div className="aviso" data-mal={!aviso.ok}>
          <span>{aviso.text}</span>
          {aviso.undo && <button type="button" onClick={aviso.undo}>Deshacer</button>}
          <button type="button" onClick={close} aria-label="Cerrar aviso"><X size={18} /></button>
        </div>
      )}
    </div>
  );
}

/** Lo que no se puede deshacer pide un segundo toque en el mismo lugar. */
function Sure({ children, ask, onYes }: { children: ReactNode; ask: string; onYes: () => void }) {
  const [on, setOn] = useState(false);
  useEffect(() => { if (!on) return; const t = setTimeout(() => setOn(false), 4000); return () => clearTimeout(t); }, [on]);
  return <button type="button" className="boton malo" onClick={() => { if (on) onYes(); setOn(!on); }}>{on ? ask : children}</button>;
}

function Field({ label, children, value }: { label: string; children: ReactNode; value?: string }) {
  return <label className="campo"><span>{label}{value && <output>{value}</output>}</span>{children}</label>;
}

function Figure({ p, item, photoUrl }: { p?: Place; item?: Item; photoUrl?: (i: Item) => string }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (item?.photoAt && photoUrl) return <img className="figura" src={photoUrl(item)} alt="" loading="lazy" />;
  const Icon = p ? ICON[p.kind] : Package;
  const c = p?.color ?? "#8790a2";
  const light = parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11 > 165;
  return <span className="figura" aria-hidden style={{ background: c, color: light ? "#141a2b" : "#fff" }}><Icon size={21} /></span>;
}

// ───────────────────────── Buscar ─────────────────────────

/** Resalta lo que coincide con lo que escribiste. */
function Marked({ text, query }: { text: string; query: string }) {
  const qs = tokens(query);
  return text.split(/(\s+)/).map((w, i) => {
    const t = tokens(w)[0];
    return t && qs.some((q) => t.startsWith(q) || q.startsWith(t)) ? <strong key={i}>{w}</strong> : w;
  });
}

function Finder({ room, data, query, setQuery, results, place, item, total, hints, note, select, mutate, photoUrl, remove, pick, expand, home }: {
  room: string | null;
  note?: string;
  data: CasaData; query: string; setQuery: (q: string) => void; results: ReturnType<typeof searchCasa>; place: Place | null; item: Item | null; total: Map<string, number>; hints: string[];
  select: (id: string | null, item?: string | null) => void; mutate: Mutate; photoUrl: (i: Item) => string; remove: (i: Item) => void; pick: (id: string) => void; expand: () => void; home: () => void;
}) {
  const [active, setActive] = useState(0);
  const [all, setAll] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [last, setLast] = useState<string[]>([]);
  useEffect(() => setLast(recents()), [query, item]);
  useEffect(() => { setActive(0); setAll(false); }, [query]);
  const hits = all ? results.hits : results.hits.slice(0, MAX);
  const typing = !!query.trim();

  const go = useCallback((h: (typeof hits)[number] | undefined) => {
    if (!h) return;
    input.current?.blur();
    if (h.type === "place") setQuery("");
    select(h.placeId, h.type === "item" ? h.id : null);
  }, [select, setQuery]);

  // En la compu el mapa está a la vista: la cámara va sola al resultado activo.
  const target = typing ? hits[active] : undefined;
  const key = target ? `${target.type}${target.id}` : "";
  const chosen = useRef(target);
  chosen.current = target;
  useEffect(() => {
    if (!key || !wide()) return;
    const t = setTimeout(() => { const h = chosen.current; if (h) select(h.placeId, h.type === "item" ? h.id : null); }, 320);
    return () => clearTimeout(t);
  }, [key, select]);

  useEffect(() => {
    const slash = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || (e.target as HTMLElement).closest?.("input,textarea,select")) return;
      e.preventDefault();
      input.current?.focus();
    };
    addEventListener("keydown", slash);
    return () => removeEventListener("keydown", slash);
  }, []);

  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") { setQuery(""); select(null); home(); }
    else if (e.key === "Enter") go(hits[active]);
    else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && hits.length) { e.preventDefault(); setActive((active + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length); }
  };
  const chosenItem = item && place;

  return (
    <>
      <div className="busca">
        <Search size={20} />
        <input
          ref={input} type="search" value={query} placeholder="¿Dónde está…?" aria-label="Buscar en la casa" autoComplete="off" enterKeyHint="search"
          role="combobox" aria-expanded={typing} aria-controls="casa-resultados" aria-activedescendant={typing && hits[active] ? `r-${hits[active]!.id}` : undefined}
          onFocus={expand} onChange={(e) => setQuery(e.target.value)} onKeyDown={keys}
        />
        {(typing || place) && <button type="button" onClick={() => { setQuery(""); home(); }} aria-label="Cerrar y volver a toda la casa"><X size={20} /></button>}
      </div>
      <div className="contenido">
        {typing && !(chosenItem && !wide()) ? (
          <>
            {!results.hits.length && (
              <div className="bloque">
                <h2 className="titulo">No lo tienes anotado</h2>
                <p className="chico" style={{ marginTop: 8 }}>Cuando encuentres “{query.trim()}”, toca el mueble en el mapa y anótalo ahí.</p>
              </div>
            )}
            {!!results.hits.length && !results.exact && <p className="chico">No está tal cual. Esto se parece:</p>}
            <div className="lista" role="listbox" id="casa-resultados" aria-label="Resultados">
              {hits.map((h, i) => {
                const it = h.type === "item" ? data.items.find((x) => x.id === h.id) : undefined;
                const p = data.places.find((x) => x.id === h.placeId);
                const where = it ? [...pathIn(data, it.placeId), it.spot].filter(Boolean).join(", ") : [data.rooms.length > 1 && data.rooms.find((r) => r.id === p?.roomId)?.name, `${count(total.get(h.id) ?? 0, "cosa", "cosas")} adentro`].filter(Boolean).join(", ");
                return (
                  <div key={h.id} id={`r-${h.id}`} role="option" aria-selected={i === active} className="fila" onClick={() => { setActive(i); go(h); }}>
                    <Figure p={p} item={it} photoUrl={photoUrl} />
                    <span className="texto"><b><Marked text={it?.name ?? p?.name ?? ""} query={query} /></b><small>{where || "Sin lugar"}</small></span>
                    {it && it.qty > 1 && <span className="cuenta">×{it.qty}</span>}
                  </div>
                );
              })}
            </div>
            {results.hits.length > hits.length && <button type="button" className="boton ancho" style={{ marginTop: 12 }} onClick={() => setAll(true)}>Ver los {results.hits.length}</button>}
            {chosenItem && <div style={{ marginTop: 20 }}><Ficha key={item.id} item={item} data={data} mutate={mutate} photoUrl={photoUrl} remove={remove} pick={pick} /></div>}
          </>
        ) : place ? (
          <Inside data={data} place={place} item={item} total={total} select={select} mutate={mutate} photoUrl={photoUrl} remove={remove} pick={pick} home={home} />
        ) : (
          <Overview room={room} data={data} total={total} last={last} hints={hints} note={note} select={select} setQuery={setQuery} photoUrl={photoUrl} />
        )}
      </div>
    </>
  );
}

function PlaceRow({ p, data, total, onClick }: { p: Place; data: CasaData; total: Map<string, number>; onClick: () => void }) {
  const kids = data.places.filter((q) => q.parentId === p.id && KIND[q.kind].storage).length;
  return (
    <button type="button" className="fila" onClick={onClick}>
      <Figure p={p} />
      <span className="texto"><b>{p.name}</b>{kids > 0 && <small>{count(kids, "caja", "cajas")}</small>}</span>
      <span className="cuenta" aria-label={count(total.get(p.id) ?? 0, "cosa", "cosas")}>{total.get(p.id) ?? 0}</span>
    </button>
  );
}

function Overview({ room, data, total, last, hints, note, select, setQuery, photoUrl }: { room: string | null; note?: string; data: CasaData; total: Map<string, number>; last: string[]; hints: string[]; select: (id: string | null, item?: string | null) => void; setQuery: (q: string) => void; photoUrl: (i: Item) => string }) {
  const lost = data.items.filter((i) => !i.placeId);
  const seen = last.map((id) => data.items.find((i) => i.id === id)).filter((i): i is Item => !!i?.placeId).slice(0, 3);
  return (
    <>
      {note && <p className="chico" style={{ marginBottom: 12 }}>{note}</p>}
      {hints.length > 0 && !seen.length && <div className="bloque grupo">{hints.map((h) => <button key={h} type="button" className="boton" onClick={() => setQuery(h)}>{h}</button>)}</div>}
      {seen.length > 0 && (
        <section className="bloque">
          <h2 className="titulo">Lo último que buscaste</h2>
          <div className="lista">{seen.map((i) => (
            <button key={i.id} type="button" className="fila" onClick={() => select(i.placeId, i.id)}>
              <Figure p={data.places.find((p) => p.id === i.placeId)} item={i} photoUrl={photoUrl} />
              <span className="texto"><b>{i.name}</b><small>{pathIn(data, i.placeId).join(", ")}</small></span>
            </button>
          ))}</div>
        </section>
      )}
      {lost.length > 0 && (
        <section className="bloque">
          <h2 className="titulo">Sin lugar</h2>
          <p className="chico">Se quedaron sin mueble. Búscalas por nombre y elige Mover.</p>
          <div className="lista">{lost.map((i) => <button key={i.id} type="button" className="fila" onClick={() => setQuery(i.name)}><Figure item={i} photoUrl={photoUrl} /><span className="texto"><b>{i.name}</b></span></button>)}</div>
        </section>
      )}
      {data.rooms.filter((r) => !room || r.id === room).map((r) => {
        const list = data.places.filter((p) => p.roomId === r.id && !p.parentId && KIND[p.kind].storage);
        return (
          <section key={r.id} className="bloque">
            <h2 className="titulo">{r.name}</h2>
            {list.length ? <div className="lista">{list.map((p) => <PlaceRow key={p.id} p={p} data={data} total={total} onClick={() => select(p.id)} />)}</div> : <p className="chico" style={{ marginTop: 6 }}>Todavía no tiene muebles. Agrégalos en Acomodar.</p>}
          </section>
        );
      })}
    </>
  );
}

function Inside({ data, place, item, total, select, mutate, photoUrl, remove, pick, home }: {
  data: CasaData; place: Place; item: Item | null; total: Map<string, number>; select: (id: string | null, item?: string | null) => void; mutate: Mutate; photoUrl: (i: Item) => string; remove: (i: Item) => void; pick: (id: string) => void; home: () => void;
}) {
  const mine = data.items.filter((i) => i.placeId === place.id && i.id !== item?.id);
  const boxes = data.places.filter((p) => p.parentId === place.id && KIND[p.kind].storage);
  const parent = data.places.find((p) => p.id === place.parentId);
  const storage = KIND[place.kind].storage;
  return (
    <>
      <nav className="migas" aria-label="Dónde estás">
        <button type="button" onClick={home}>{data.rooms.find((r) => r.id === place.roomId)?.name}</button>
        {parent && <><ChevronRight size={16} /><button type="button" onClick={() => select(parent.id)}>{parent.name}</button></>}
        {item && <><ChevronRight size={16} /><button type="button" onClick={() => select(place.id)}>{place.name}</button></>}
      </nav>
      {item ? <Ficha key={item.id} item={item} data={data} mutate={mutate} photoUrl={photoUrl} remove={remove} pick={pick} /> : <h2 className="titulo" style={{ fontSize: "2.25rem", margin: "2px 0 12px" }}>{place.name}</h2>}
      {boxes.length > 0 && !item && <div className="lista bloque">{boxes.map((p) => <PlaceRow key={p.id} p={p} data={data} total={total} onClick={() => select(p.id)} />)}</div>}
      {storage && (
        <section className="bloque">
          {item ? mine.length > 0 && <h3 className="chico">También hay ahí</h3> : boxes.length > 0 && mine.length > 0 && <h3 className="chico">Suelto, fuera de las cajas</h3>}
          <div className="lista" style={{ marginBottom: 12 }}>
            {mine.map((i) => (
              <button key={i.id} type="button" className="fila" onClick={() => select(place.id, i.id)}>
                {i.photoAt && <Figure item={i} photoUrl={photoUrl} />}
                <span className="texto"><b>{i.name}</b>{i.spot && <small>{i.spot}</small>}</span>
                {i.qty > 1 && <span className="cuenta">×{i.qty}</span>}
              </button>
            ))}
          </div>
          {!mine.length && !item && !boxes.length && <p className="chico" style={{ marginBottom: 12 }}>Aún no anotas nada aquí. Escribe una cosa y da Enter.</p>}
          <Note key={place.id} place={place} mutate={mutate} />
        </section>
      )}
      {!storage && <p className="chico">Aquí no se guardan cosas.</p>}
    </>
  );
}

/** Enter guarda y deja listo el siguiente renglón. También acepta pegar una lista completa. */
function Note({ place, mutate }: { place: Place; mutate: Mutate }) {
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const save = async () => {
    const lines = text.trim();
    if (!lines) return;
    setText("");
    const r = await mutate({ op: "addItems", placeId: place.id, spot: null, lines });
    if (!r.ok) setText((now) => now || lines);
    box.current?.focus();
  };
  return (
    <form className="anotar" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <textarea ref={box} rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void save(); } }} aria-label={`Anotar en ${place.name}`} placeholder="Anotar aquí: pilas AA x12" enterKeyHint="done" />
      <button type="submit" disabled={!text.trim()} aria-label="Anotar"><Plus size={20} /></button>
    </form>
  );
}

function Ficha({ item, data, mutate, photoUrl, remove, pick }: { item: Item; data: CasaData; mutate: Mutate; photoUrl: (i: Item) => string; remove: (i: Item) => void; pick: (id: string) => void }) {
  const [edit, setEdit] = useState(false);
  if (edit) {
    return (
      <form
        className="caja" style={{ marginBottom: 16 }}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          void mutate({ op: "updateItem", id: item.id, input: { name: str(fd, "name"), qty: num(fd, "qty"), placeId: item.placeId, spot: str(fd, "spot") || null, notes: str(fd, "notes") || null, photo: str(fd, "photo") || null } }).then((r) => { if (r.ok) setEdit(false); });
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 84px", gap: 10 }}>
          <Field label="Qué es"><input name="name" required maxLength={120} defaultValue={item.name} /></Field>
          <Field label="Cuántos"><input name="qty" type="number" inputMode="numeric" min={1} max={9999} defaultValue={item.qty} /></Field>
        </div>
        <Field label="Dónde exactamente"><input name="spot" maxLength={80} defaultValue={item.spot ?? ""} placeholder="Cajón de arriba" /></Field>
        <Field label="Notas (también se buscan)"><input name="notes" maxLength={300} defaultValue={item.notes ?? ""} /></Field>
        <PhotoInput id={`foto-${item.id}`} current={item.photoAt ? photoUrl(item) : null} />
        <div className="grupo"><button type="submit" className="boton fuerte">Guardar</button><button type="button" className="boton" onClick={() => setEdit(false)}>Cancelar</button></div>
      </form>
    );
  }
  return (
    <article className="ficha">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {item.photoAt && <img src={photoUrl(item)} alt={item.name} />}
      <h2 className="titulo">{item.name}{item.qty > 1 && ` ×${item.qty}`}</h2>
      <p>{[...pathIn(data, item.placeId).reverse(), item.spot].filter(Boolean).join(", ") || "Sin lugar"}</p>
      {item.notes && <p>{item.notes}</p>}
      <div className="grupo">
        <button type="button" className="boton" onClick={() => pick(item.id)}><Hand size={17} /> Mover</button>
        <button type="button" className="boton" onClick={() => setEdit(true)}><Pencil size={17} /> Editar</button>
        <button type="button" className="boton" onClick={() => remove(item)} aria-label={`Borrar ${item.name}`}><Trash2 size={17} /></button>
      </div>
    </article>
  );
}

// ───────────────────────── Luces ─────────────────────────

function Lights({ data, states, mode, power, mood, mutate, api }: { data: CasaData; states: DeviceStates; mode: "demo" | "ha" | "off"; power: (ids: string[], on: boolean, b?: number, color?: LightColor) => Promise<void>; mood: (orders: LightOrder[]) => Promise<void>; mutate: Mutate; api: CasaApi }) {
  const [edit, setEdit] = useState<string | null>(null);
  const [entities, setEntities] = useState<{ entityId: string; name: string }[] | null>(null);
  const open = async (id: string) => {
    setEdit(edit === id ? null : id);
    if (mode === "ha" && !entities) setEntities(await api.entities().catch(() => []));
  };
  return (
    <>
      {mode === "off" && <p className="caja bloque">Para prender las luces de verdad falta conectar Home Assistant; los pasos están en docs/CASA.md. Mientras, puedes ponerlas en el mapa.</p>}
      {data.rooms.map((r) => {
        const ds = data.devices.filter((d) => d.roomId === r.id);
        const on = ds.filter((d) => states[d.id]?.on);
        if (!ds.length) return null;
        return (
          <section key={r.id} className="bloque">
            <div className="cabeza">
              <div><h2 className="titulo">{r.name}</h2><p className="chico">{on.length ? `${count(on.length, "prendido", "prendidos")} de ${ds.length}` : "Todo apagado"}</p></div>
              <button type="button" className="boton" disabled={!on.length} onClick={() => void power(on.map((d) => d.id), false)}>Apagar todo</button>
            </div>
            {ds.some((d) => isLight(d.kind) && states[d.id]?.available) && (
              <div className="ambientes" role="group" aria-label={`Ambientes de ${r.name}`}>
                {MOODS.map((m) => { const Icon = MOOD_ICON[m.id]; return <button key={m.id} type="button" className="boton" onClick={() => void mood(moodOrders(m.id, ds, states, r.h))}><Icon size={20} />{m.name}</button>; })}
              </div>
            )}
            <div className="luces">
              {ds.map((d) => {
                const s = states[d.id], Icon = DEVICE_ICON[d.kind], tint = !!s?.available && (!!s.color || !!s.white);
                const status = s?.available ? (s.on ? (s.brightness !== null && isLight(d.kind) ? `${s.brightness}%` : "Prendido") : "Apagado") : d.entityId || mode === "demo" ? "No responde" : "Sin conectar";
                return (
                  <Fragment key={d.id}>
                  <div className="luz" data-on={!!s?.on} style={glow(d, s)}>
                    <button type="button" role="switch" aria-checked={!!s?.on} disabled={!s?.available} onClick={() => void power([d.id], !s?.on)}>
                      <Icon size={26} />
                      <span><b>{d.name}</b><small>{status}</small></span>
                    </button>
                    <button type="button" className="mas" aria-expanded={edit === d.id} aria-label={`${tint ? "Color y ajustes" : "Ajustes"} de ${d.name}`} onClick={() => void open(d.id)}>{tint ? <Palette size={20} /> : <Settings2 size={18} />}</button>
                    {s?.on && s.brightness !== null && isLight(d.kind) && <Brightness key={s.brightness} value={s.brightness} name={d.name} set={(b) => void power([d.id], true, b)} />}
                  </div>
                  {edit === d.id && (
                    <DevicePanel d={d} s={tint ? s : undefined} paint={(c) => void power([d.id], true, undefined, c)}>
                      <DeviceForm d={d} data={data} mode={mode} entities={entities} mutate={mutate} done={() => setEdit(null)} />
                    </DevicePanel>
                  )}
                  </Fragment>
                );
              })}
            </div>
          </section>
        );
      })}
      <div className="bloque">
        {edit === "new" ? <DeviceForm data={data} mode={mode} entities={entities} mutate={mutate} done={() => setEdit(null)} /> : <button type="button" className="boton ancho" onClick={() => void open("new")}><Plus size={18} /> Agregar luz, tira LED, ventilador o enchufe</button>}
      </div>
    </>
  );
}

const MOOD_ICON: Record<Mood, LucideIcon> = { gaming: Gamepad2, trabajo: LampDesk, relax: Sofa, dormir: Moon };

/** Se abre pegado a su aparato y se desplaza a la vista: en el cel, abajo de la lista no se veía. */
function DevicePanel({ d, s, paint, children }: { d: Device; s: DeviceState | undefined; paint: (c: LightColor) => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState(false);
  useEffect(() => { box.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, []);
  if (!s) return <div ref={box} className="ajustes">{children}</div>;
  const is = (rgb: readonly number[]) => !!s.on && !!s.rgb && rgb.every((v, i) => Math.abs(v - s.rgb![i]!) < 14);
  const dot = (name: string, rgb: readonly number[], c: LightColor) => (
    <button key={name} type="button" className="color" style={{ "--c": `rgb(${rgb.join(",")})` } as CSSProperties} aria-label={name} title={name} aria-pressed={is(rgb)} onClick={() => paint(c)} />
  );
  return (
    <div ref={box} className="ajustes">
      <div className="caja">
        <p className="label">Color de {d.name}</p>
        <div className="colores">
          {LIGHT_WHITES.map((w) => dot(w.name, w.rgb, s.white ? { kelvin: w.kelvin } : { rgb: w.rgb }))}
          {s.color && LIGHT_COLORS.map((c) => dot(c.name, c.rgb, { rgb: c.rgb }))}
          {s.color && <OtherColor rgb={s.rgb} name={d.name} paint={paint} />}
        </div>
        <button type="button" className="boton ancho" style={{ marginTop: 14 }} aria-expanded={form} onClick={() => setForm(!form)}><Settings2 size={18} /> Nombre y lugar en el mapa</button>
      </div>
      {form && children}
    </div>
  );
}

function OtherColor({ rgb, name, paint }: { rgb: DeviceState["rgb"]; name: string; paint: (c: LightColor) => void }) {
  const hex = rgb ? `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}` : "#ff0000";
  const [v, setV] = useState<string | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Mientras arrastras salen muchos colores; solo se manda el último.
  const pick = (h: string) => {
    setV(h);
    if (wait.current) clearTimeout(wait.current);
    wait.current = setTimeout(() => { paint({ rgb: [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number] }); setV(null); }, 450);
  };
  return <label className="color otro" title="Otro color"><Pencil size={18} /><input type="color" value={v ?? hex} aria-label={`Otro color para ${name}`} onChange={(e) => pick(e.target.value)} /></label>;
}

function Brightness({ value, name, set }: { value: number; name: string; set: (b: number) => void }) {
  const [v, setV] = useState(value);
  const send = () => { if (v !== value) set(v); };
  return <input type="range" min={1} max={100} value={v} aria-label={`Brillo de ${name}`} onChange={(e) => setV(Number(e.target.value))} onPointerUp={send} onKeyUp={send} />;
}

function DeviceForm({ d, data, mode, entities, mutate, done }: { d?: Device; data: CasaData; mode: string; entities: { entityId: string; name: string }[] | null; mutate: Mutate; done: () => void }) {
  const [roomId, setRoomId] = useState(d?.roomId ?? data.rooms[0]!.id);
  const [kind, setKind] = useState(d?.kind ?? "luz");
  const room = data.rooms.find((r) => r.id === roomId)!;
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const r = await mutate({ op: "saveDevice", id: d?.id ?? null, input: { roomId, name: str(fd, "name"), kind, entityId: mode === "ha" ? str(fd, "entityId") || null : (d?.entityId ?? null), x: num(fd, "x"), y: num(fd, "y"), z: num(fd, "z") } });
    if (r.ok) done();
  };
  const linked = d?.entityId && !entities?.some((x) => x.entityId === d.entityId) ? [{ entityId: d.entityId, name: d.entityId }] : [];
  return (
    <form onSubmit={submit} className="caja" style={{ marginTop: 12 }}>
      <Field label="Nombre"><input name="name" required maxLength={80} defaultValue={d?.name} placeholder="Luz del techo" /></Field>
      <div className="campos" style={{ "--n": 2 } as CSSProperties}>
        <Field label="Qué es"><select value={kind} onChange={(e) => setKind(e.target.value as Device["kind"])}>{DEVICE_KINDS.map((k) => <option key={k} value={k}>{DEVICE_LABEL[k]}</option>)}</select></Field>
        <Field label="Cuarto"><select value={roomId} onChange={(e) => setRoomId(e.target.value)}>{data.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
      </div>
      {mode === "ha" && (
        <Field label="Aparato en Home Assistant">
          <select key={entities ? "ok" : "cargando"} name="entityId" defaultValue={d?.entityId ?? ""}>
            <option value="">{entities ? "Elige…" : "Cargando…"}</option>
            {[...linked, ...(entities ?? [])].map((x) => <option key={x.entityId} value={x.entityId}>{x.name}</option>)}
          </select>
        </Field>
      )}
      <Slide key={`x${roomId}`} name="x" label="De izquierda a derecha" min={-room.w / 2 + 10} max={room.w / 2 - 10} value={d?.x ?? 0} />
      <Slide key={`z${roomId}`} name="z" label="Del fondo al frente" min={-room.d / 2 + 10} max={room.d / 2 - 10} value={d?.z ?? 0} />
      <Slide key={`y${roomId}${kind}`} name="y" label="Altura" min={0} max={room.h - 5} value={d?.y ?? (kind === "luz" ? room.h - 20 : kind === "tira" ? room.h - 8 : 0)} />
      {kind === "tira" && <p className="chico">Arriba, cerca del techo, le da la vuelta al cuarto. Más abajo es un tramo de 80 cm, paralelo a la pared más cercana.</p>}
      <div className="grupo">
        <button type="submit" className="boton fuerte">Guardar</button>
        <button type="button" onClick={done} className="boton">Cancelar</button>
        {d && <Sure ask="Sí, quitar" onYes={() => void mutate({ op: "deleteDevice", id: d.id }).then(done)}>Quitar</Sure>}
      </div>
    </form>
  );
}

function Slide({ name, label, min, max, value }: { name: string; label: string; min: number; max: number; value: number }) {
  const [v, setV] = useState(value);
  return <Field label={label} value={`${v} cm`}><input name={name} type="range" min={Math.round(min)} max={Math.round(max)} value={v} onChange={(e) => setV(Number(e.target.value))} /></Field>;
}

// ───────────────────────── Acomodar ─────────────────────────

function Arrange({ room, enter, data, place, select, mutate, api, onUpload }: { room: string | null; enter: (id?: string) => void; data: CasaData; place: Place | null; select: (id: string | null, item?: string | null, move?: boolean) => void; mutate: Mutate; api: CasaApi; onUpload: (r: CasaResult) => void }) {
  const [adding, setAdding] = useState<PlaceKind | "elige" | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  if (place) {
    const step = place.parentId ? 2 : 10;
    const nudge = (x: number, z: number, rot = 0) => void mutate({ op: "movePlace", id: place.id, input: { x: place.x + x * step, z: place.z + z * step, rot: place.rot + rot } }, true);
    return (
      <>
        <div className="migas"><button type="button" onClick={() => select(null, null, false)}><ArrowLeft size={16} style={{ display: "inline", verticalAlign: "-2px" }} /> Todos los muebles</button></div>
        <h2 className="titulo" style={{ fontSize: "2.25rem", margin: "2px 0 12px" }}>{place.name}</h2>
        <div className="caja mover">
          <div className="cruz" role="group" aria-label={`Mover ${step} cm`}>
            <button type="button" onClick={() => nudge(0, -1)} aria-label="Hacia el fondo"><ArrowUp size={20} /></button>
            <button type="button" onClick={() => nudge(-1, 0)} aria-label="A la izquierda"><ArrowLeft size={20} /></button>
            <button type="button" onClick={() => nudge(0, 1)} aria-label="Hacia el frente"><ArrowDown size={20} /></button>
            <button type="button" onClick={() => nudge(1, 0)} aria-label="A la derecha"><ArrowRight size={20} /></button>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            <button type="button" className="boton" onClick={() => nudge(0, 0, 90)}><RotateCw size={17} /> 90°</button>
            <button type="button" className="boton" onClick={() => nudge(0, 0, 15)}><RotateCw size={17} /> 15°</button>
          </div>
        </div>
        <p className="chico" style={{ margin: "8px 0 20px" }}>También puedes arrastrarlo en el mapa.</p>
        <PlaceForm key={`${place.id}${place.parentId}${place.y}`} p={place} kind={place.kind} data={data} mutate={mutate} done={() => {}} />
      </>
    );
  }

  if (adding === "elige") {
    return (
      <>
        <div className="cabeza"><h2 className="titulo">¿Qué agregas?</h2><button type="button" className="boton" onClick={() => setAdding(null)}>Cancelar</button></div>
        <div className="tipos">{[...PLACE_KINDS].sort((a, b) => Number(b === "caja") - Number(a === "caja")).map((k) => { const Icon = ICON[k]; return <button key={k} type="button" onClick={() => setAdding(k)}><Icon size={26} strokeWidth={1.7} />{KIND[k].label}</button>; })}</div>
      </>
    );
  }
  if (adding) {
    return (
      <>
        <div className="cabeza"><h2 className="titulo">{KIND[adding].label}</h2><button type="button" className="boton" onClick={() => setAdding("elige")}>Cambiar</button></div>
        <PlaceForm room={room} kind={adding} data={data} mutate={mutate} done={(id) => { setAdding(null); if (id) select(id); }} />
      </>
    );
  }
  return (
    <>
      <button type="button" className="boton fuerte ancho" onClick={() => setAdding("elige")}><Plus size={18} /> Agregar mueble o caja</button>
      <p className="chico" style={{ margin: "10px 0 0" }}>Para mover algo, tócalo en el mapa y arrástralo.</p>
      {data.rooms.map((r) => (
        <section key={r.id} className="bloque">
          <button type="button" className="fila" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
            <span className="figura" style={{ background: "var(--surface-2)", color: "var(--fg)" }}><Home size={21} /></span>
            <span className="texto"><b>{r.name}</b><small>{r.w / 100} × {r.d / 100} m</small></span>
            <Settings2 size={18} />
          </button>
          {open === r.id && (
            <div className="caja" style={{ display: "grid", gap: 20, marginTop: 8 }}>
              <RoomForm r={r} onSave={(input) => mutate({ op: "saveRoom", id: r.id, input })} />
              {api.uploadScan && <Scan key={r.scanAt} r={r} api={api} mutate={mutate} onUpload={onUpload} />}
              <Sure ask="Sí, borrar cuarto y sus luces" onYes={() => void mutate({ op: "deleteRoom", id: r.id })}>Borrar cuarto</Sure>
            </div>
          )}
        </section>
      ))}
      <div className="bloque">
        {open === "nuevo" ? <div className="caja"><RoomForm onSave={(input) => mutate({ op: "saveRoom", id: null, input }).then((x) => { if (x.ok) { setOpen(null); enter(x.id); } })} /></div> : <button type="button" className="boton ancho" onClick={() => setOpen("nuevo")}><Plus size={18} /> Agregar cuarto</button>}
        {api.canImport && <LoadRoom rooms={data.rooms} mutate={mutate} enter={enter} />}
      </div>
    </>
  );
}

/** Carga un cuarto ya armado desde un archivo .json. */
function LoadRoom({ rooms, mutate, enter }: { rooms: Room[]; mutate: Mutate; enter?: (id?: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [twin, setTwin] = useState<{ name: string; text: string } | null>(null);
  const send = async (text: string, replace: boolean) => { setTwin(null); setBusy(true); const r = await mutate({ op: "importCasa", text, replace }); setBusy(false); if (r.ok) enter?.(r.id); };
  const read = async (f: File) => {
    const text = await f.text();
    let names: string[] = [];
    try { names = (JSON.parse(text) as { casa: { rooms: { name: string }[] } }).casa.rooms.map((r) => r.name.toLowerCase()); } catch { /* Al cargarlo se explica qué tiene el archivo. */ }
    const same = rooms.find((r) => names.includes(r.name.toLowerCase()));
    if (same) setTwin({ name: same.name, text }); else await send(text, false);
  };
  return (
    <div style={{ marginTop: 16 }}>
      <Field label={busy ? "Cargando el cuarto…" : "O carga un cuarto ya armado (.json)"}>
        <input type="file" accept=".json,application/json" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ""; }} />
      </Field>
      {twin && (
        <div className="caja" role="alert" style={{ marginTop: 10 }}>
          <p style={{ margin: "0 0 12px" }}>Ya tienes <b>{twin.name}</b>. Sus muebles se cambian por los del archivo. Tus fotos, notas y luces conectadas se quedan; las cosas que no vengan en el archivo pasan a “Sin lugar”.</p>
          <div className="grupo"><button type="button" className="boton fuerte" onClick={() => void send(twin.text, true)}>Actualizar cuarto</button><button type="button" className="boton" onClick={() => setTwin(null)}>Cancelar</button></div>
        </div>
      )}
    </div>
  );
}

function RoomForm({ r, onSave }: { r?: Room; onSave: (i: { name: string; w: number; d: number; h: number; x?: number; z?: number }) => Promise<unknown> }) {
  const m = (v: number) => Math.round(v * 100);
  const meters = (name: string, label: string, v: number, lo: number, hi: number) => <Field label={label}><input name={name} type="number" inputMode="decimal" step="0.01" min={lo} max={hi} required defaultValue={v / 100} /></Field>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); void onSave({ name: str(fd, "name"), w: m(num(fd, "w")), d: m(num(fd, "d")), h: m(num(fd, "h")), ...(r ? { x: m(num(fd, "x")), z: m(num(fd, "z")) } : {}) }); }}>
      <Field label="Nombre"><input name="name" required maxLength={80} defaultValue={r?.name ?? ""} placeholder="Mi cuarto" /></Field>
      <div className="campos">{meters("w", "Ancho (m)", r?.w ?? 400, 1, 20)}{meters("d", "Fondo (m)", r?.d ?? 350, 1, 20)}{meters("h", "Alto (m)", r?.h ?? 240, 1.8, 6)}</div>
      {r && <div className="campos" style={{ "--n": 2 } as CSSProperties}>{meters("x", "A la derecha (m)", r.x, -50, 50)}{meters("z", "Al frente (m)", r.z, -50, 50)}</div>}
      <button type="submit" className="boton fuerte">{r ? "Guardar cuarto" : "Crear cuarto"}</button>
    </form>
  );
}

function PlaceForm({ room, p, kind, data, mutate, done }: { room?: string | null; p?: Place; kind: PlaceKind; data: CasaData; mutate: Mutate; done: (id?: string) => void }) {
  const small = !p && (kind === "caja" || kind === "herramientas" || kind === "consola" || kind === "impresora");
  // Una caja nueva casi siempre va en un librero o repisa: se propone el primero.
  const guess = small ? data.places.find((x) => !x.parentId && (!room || x.roomId === room) && (kind === "caja" ? x.kind === "librero" : x.kind === "mesa" || x.kind === "escritorio"))?.id : undefined;
  const [where, setWhere] = useState(p ? (p.parentId ?? `room:${p.roomId}`) : (guess ?? `room:${room ?? data.rooms[0]!.id}`));
  const parent = data.places.find((x) => x.id === where);
  const size = p ?? KIND[kind];
  const options = parent ? levels(parent) : [];
  const near = options.find((o) => p && Math.abs(o.y - p.y) < 6)?.y ?? options[0]?.y ?? 0;
  const [color, setColor] = useState(p?.color ?? (kind === "caja" ? ["#6e8fff", "#d2352b", "#35c57e", "#f0c02e", "#a88cff", "#e4e0d8"][data.places.filter((x) => x.kind === "caja").length % 6]! : KIND[kind].color));
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const r = await mutate({ op: "savePlace", id: p?.id ?? null, input: { roomId: parent ? parent.roomId : where.slice(5), parentId: parent?.id ?? null, name: str(fd, "name"), kind, w: num(fd, "w"), d: num(fd, "d"), h: num(fd, "h"), color, y: num(fd, "y") || 0 } });
    if (r.ok) done(r.id);
  };
  const cm = (name: string, label: string, v: number, lo: number, hi: number) => <Field label={label}><input name={name} type="number" inputMode="numeric" min={lo} max={hi} required defaultValue={v} /></Field>;
  return (
    <form onSubmit={submit}>
      <Field label="Nombre"><input name="name" required maxLength={80} defaultValue={p?.name ?? (kind === "caja" ? "" : KIND[kind].label.split(" o ")[0])} placeholder="Caja de cables USB" /></Field>
      <Field label="Dónde va">
        <select value={where} onChange={(e) => setWhere(e.target.value)}>
          {data.rooms.map((r) => (
            <optgroup key={r.id} label={r.name}>
              <option value={`room:${r.id}`}>{r.name}: piso o pared</option>
              {data.places.filter((x) => x.roomId === r.id && !x.parentId && x.id !== p?.id && KIND[x.kind].storage).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </optgroup>
          ))}
        </select>
      </Field>
      {parent ? <Field label="A qué altura"><select key={where} name="y" defaultValue={near}>{options.map((o) => <option key={o.y} value={o.y}>{o.label}</option>)}</select></Field>
        : <div key={where}>{cm("y", "Altura desde el piso (cm)", p && !p.parentId ? p.y : kind === "ventana" ? 100 : 0, 0, 600)}</div>}
      <div className="campos">{cm("w", "Ancho (cm)", size.w, 3, 1000)}{cm("d", "Fondo (cm)", size.d, 1, 1000)}{cm("h", "Alto (cm)", size.h, 1, 500)}</div>
      <Field label="Color"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></Field>
      <div className="grupo">
        <button type="submit" className="boton fuerte">{p ? "Guardar" : "Agregar al mapa"}</button>
        {p && <Sure ask="Sí, borrar" onYes={() => void mutate({ op: "deletePlace", id: p.id })}>Borrar</Sure>}
      </div>
      {p && <p className="chico">Si lo borras, sus cosas quedan en “Sin lugar”.</p>}
    </form>
  );
}

function Scan({ r, api, mutate, onUpload }: { r: Room; api: CasaApi; mutate: Mutate; onUpload: (x: CasaResult) => void }) {
  const [pct, setPct] = useState<number | null>(null);
  const send = async (file: File | null) => {
    setPct(0);
    const x = await api.uploadScan!(r, file, setPct).catch(() => ({ ok: false, message: "No se pudo subir el escaneo.", data: null }));
    setPct(null);
    onUpload(x);
  };
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <Field label={pct === null ? "Escaneo del cuarto (.glb)" : `Subiendo, ${pct}%`}>
        <input type="file" accept=".glb,model/gltf-binary" disabled={pct !== null} onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); e.target.value = ""; }} />
      </Field>
      {r.scanAt && (
        <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); void mutate({ op: "fitScan", id: r.id, input: { rot: num(fd, "rot"), x: num(fd, "sx"), y: num(fd, "sy"), z: num(fd, "sz") } }); }}>
          <p className="chico">Muévelo hasta que coincida con el piso y tus muebles.</p>
          <div className="campos" style={{ "--n": 2 } as CSSProperties}>
            {([["rot", "Giro (°)", r.scanRot], ["sx", "Lado (cm)", r.scanX], ["sz", "Frente (cm)", r.scanZ], ["sy", "Alto (cm)", r.scanY]] as const).map(([n, l, v]) => <Field key={n} label={l}><input name={n} type="number" defaultValue={v} /></Field>)}
          </div>
          <div className="grupo"><button type="submit" className="boton">Ajustar</button><Sure ask="Sí, quitar" onYes={() => void send(null)}>Quitar escaneo</Sure></div>
        </form>
      )}
    </div>
  );
}
