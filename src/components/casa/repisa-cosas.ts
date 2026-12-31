import * as THREE from "three";
import type { Place } from "@/domain/casa";
import { arrange, quiet, type Thing } from "./cositas";
import { canvas, mat, tex, tint, type Model } from "./furniture";

type Box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, r?: number, to?: THREE.Object3D) => THREE.Mesh;
type Tube = (r: number, len: number, x: number, y: number, z: number, m: THREE.Material, to?: THREE.Object3D, r2?: number) => THREE.Mesh;
export interface Kit { g: THREE.Group; w: number; h: number; d: number; box: Box; tube: Tube; pivot: (x: number, y: number, z: number, to?: THREE.Object3D) => THREE.Group }

/** Lo que va escrito en una cajita de pilas: "Pilas AAA" → "AAA". Sin tamaño conocido, el nombre. */
export const batterySize = (name: string) => (/\b(A{2,4}|CR ?\d{4}|9 ?V|18650|[CD])\b/.exec(name.toUpperCase())?.[1] ?? name.replace(/^(cajita|caja)?\s*(de\s+)?pilas\s*/i, "") ?? name).trim() || "Pilas";

/** Orden de izquierda a derecha dentro de un hueco compartido. */
const rank = (i: Thing) => (/cajitas? /i.test(i.name) ? 0 : /master|verde/i.test(i.name) ? 1 : /roja/i.test(i.name) ? 2 : /lingote|tigre/i.test(i.name) ? 9 : 4);

/** Cosas chicas que viven sobre una repisa o un escritorio. `null` = no es de aquí. */
export function smallThing(p: Place, { g, w, h, d, box, tube, pivot }: Kit, items: Thing[] = []): Model | null {
  const plane = (pw: number, ph: number, x: number, y: number, z: number, map: THREE.Texture, to: THREE.Object3D = g) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
    m.position.set(x, y, z);
    m.userData.plain = true;
    to.add(m);
    return m;
  };

  switch (p.kind) {
    case "pilas": {
      // Rejita impresa: letrero grande al frente y, arriba, una ventana por donde se ven las pilas.
      const shell = mat("#f3f4f6", 0.6), rim = mat("#dfe2e8", 0.6), cell = mat(p.color, 0.35, 0.1), tip = mat("#d5d9e0", 0.3, 0.8);
      const t = 0.004, sign = h * 0.6;
      box(w, t, d, 0, t / 2, 0, shell, 0.001);
      for (const s of [-1, 1]) box(t, h, d, s * (w / 2 - t / 2), h / 2, 0, shell, 0.0015);
      box(w, h, t, 0, h / 2, -d / 2 + t / 2, shell, 0.0015);
      box(w, sign, t, 0, sign / 2, d / 2 - t / 2, shell, 0.0015);
      box(w, h * 0.09, t, 0, h * 0.955, d / 2 - t / 2, shell, 0.0015);
      for (const s of [-1, 1]) box(w * 0.11, h * 0.4, t, s * w * 0.445, h * 0.77, d / 2 - t / 2, shell, 0.0015);
      box(w * 1.03, h * 0.04, d * 1.03, 0, h * 0.02, 0, rim, 0.002);
      const text = batterySize(p.name), slim = text.length > 2, cols = slim ? 5 : 4, r = (w * 0.86) / cols / 2.15;
      for (let c = 0; c < cols; c++) for (let q = 0; q < 2; q++) {
        const x = (c - (cols - 1) / 2) * ((w * 0.86) / cols), z = d * 0.3 - q * r * 2.2;
        tube(r, h * 0.84, x, h * 0.44, z, cell);
        tube(r * 0.4, h * 0.05, x, h * 0.88, z, tip);
      }
      const [c, x] = canvas(512, 320);
      x.fillStyle = "#f3f4f6"; x.fillRect(0, 0, 512, 320);
      x.fillStyle = "#11151f"; x.textAlign = "center"; x.textBaseline = "middle";
      let size = 330;
      do { size -= 6; x.font = `800 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`; } while (size > 40 && x.measureText(text).width > 460);
      x.fillText(text, 256, 172);
      plane(w * 0.92, sign * 0.92, 0, sign * 0.52, d / 2 + 0.0008, tex(c));
      return { group: g };
    }

    case "torre":
    case "papeleria": {
      const body = quiet(mat(p.color, 0.7)), edge = mat("#b9905a", 0.6), brass = mat("#d9b45a", 0.35, 0.8), t = 0.004;
      const dh = h * 0.17, back = -d / 2;
      const floor = (x: number, y: number, fw: number, fd: number) => { box(fw, t, fd, x, y, back + fd / 2, body, 0.001); box(fw, t * 1.02, 0.0015, x, y, back + fd + 0.0005, edge, 0.0004); };
      const wall = (x: number, y0: number, y1: number, fd: number) => { box(t, y1 - y0, fd, x, (y0 + y1) / 2, back + fd / 2, body, 0.001); box(t * 1.02, y1 - y0, 0.0015, x, (y0 + y1) / 2, back + fd + 0.0005, edge, 0.0004); };
      box(w, h, t, 0, h / 2, back + t / 2, body, 0.001);
      // El cajón se abre y enseña lo que tiene.
      const dr = pivot(0, 0, 0), dw = w - 2 * t - 0.002, dd = d - 0.006;
      box(dw, 0.002, dd, 0, 0.005, 0, body, 0.0005, dr);
      for (const s of [-1, 1]) box(0.003, dh * 0.74, dd, s * (dw / 2 - 0.0015), dh * 0.42, 0, body, 0.0008, dr);
      box(dw, dh * 0.74, 0.003, 0, dh * 0.42, -dd / 2, body, 0.0008, dr);
      box(dw, dh * 0.9, 0.004, 0, dh * 0.48, dd / 2, body, 0.001, dr); box(dw, 0.0015, 0.0042, 0, dh * 0.93, dd / 2, edge, 0.0004, dr);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 14, 10), brass); knob.position.set(0, dh * 0.5, dd / 2 + 0.008); dr.add(knob);
      const inside = new THREE.Group(); dr.add(inside);
      arrange(inside, items, [{ test: /cajon/, at: [0, 0.007, 0], w: dw * 0.92, d: dd * 0.92, h: 0.1, rows: p.kind === "torre" ? 5 : 2 }]);
      floor(0, dh, w, d);
      const stuff = new THREE.Group(); g.add(stuff);
      if (p.kind === "torre") {
        const y = [dh, h * 0.295, h * 0.42, h * 0.65, h * 0.8, h * 0.94], cw = w / 3, up = d * 0.6;
        for (const s of [-1, 1]) { wall(s * (w / 2 - t / 2), 0, y[2]!, d); wall(s * (w / 2 - t / 2), y[2]!, h, up); }
        floor(0, y[1]!, w, d); floor(0, y[2]!, w, d); for (const q of [3, 4, 5]) floor(0, y[q]!, w, up);
        for (const s of [-0.5, 0.5]) { wall(s * cw, dh, y[2]!, d); wall(s * cw, y[3]!, h, up); }
        const col = (rx: RegExp, i: number, y0: number, hh: number, fd: number) => (["izquierda", "centro", "derecha"] as const).map((c, k) => ({ test: new RegExp(`${rx.source}.*${c}`), at: [(k - 1) * cw, y0 + t / 2, back + fd * 0.55] as [number, number, number], w: cw * 0.9, d: fd * 0.9, h: hh * i }));
        const low = [...col(/bajo/, 0.94, dh, y[1]! - dh, d), ...col(/hueco alto/, 0.94, y[1]!, y[2]! - y[1]!, d), ...col(/segunda|fila 2/, 1, y[3]!, y[4]! - y[3]!, up), ...col(/arriba/, 1.3, y[4]!, y[5]! - y[4]!, up)];
        arrange(stuff, [...items].sort((a, b) => rank(a) - rank(b)), [{ test: /repisa/, at: [0, y[2]! + t / 2, back + d * 0.55], w: w * 0.92, d: d * 0.85, h: h * 0.2 }, ...low]);
      } else {
        const lw = w * 0.48, lx = -w / 2 + lw / 2, rw = w - lw, rx = w / 2 - rw / 2, mid = -w / 2 + lw, y1 = h * 0.42, y2 = h * 0.62, y3 = h * 0.76, half = d * 0.5;
        wall(-w / 2 + t / 2, 0, y2, d); wall(-w / 2 + t / 2, y2, y3, half); wall(mid, y1, y2, d); wall(w / 2 - t / 2, 0, h * 0.5, d); wall(w / 2 - t / 2, h * 0.5, h, half); wall(mid, y2, h, half);
        floor(lx, y1, lw, d); box(lw, y2 - y1, t, lx, (y1 + y2) / 2, d / 2 - t / 2, body, 0.001); box(lw, 0.0015, t, lx, y2, d / 2 - t / 2, edge, 0.0004);
        box(lw, y3 - y1, t, lx, (y1 + y3) / 2, back + half, body, 0.001); box(lw, 0.0015, t, lx, y3, back + half, edge, 0.0004);
        for (const q of [0.56, 0.78]) floor(rx, h * q, rw, half);
        wall(rx, h * 0.5, h, half);
        const [bx, ty] = [back + half * 0.5, t / 2];
        arrange(stuff, [...items].sort((a, b) => rank(a) - rank(b)), [
          { test: /atras.*derecha/, at: [lx + lw * 0.3, y1 + ty, bx], w: lw * 0.36, d: half * 0.8, h: 0.2 },
          { test: /atras/, at: [lx - lw * 0.18, y1 + ty, bx], w: lw * 0.6, d: half * 0.8, h: 0.2, loose: true },
          { test: /enfrente|frente/, at: [lx, y1 + h * 0.13, back + d * 0.75], w: lw * 0.92, d: half * 0.8, h: 0.06 },
          { test: /base.*izquierda/, at: [lx, dh + ty, -d * 0.02], w: lw * 0.92, d: d * 0.9, h: (y1 - dh) * 0.9 },
          { test: /base/, at: [rx, dh + ty, d * 0.02], w: rw * 0.88, d: d * 0.86, h: h * 0.38 },
          { test: /arriba.*izquierda/, at: [rx - rw / 4, h * 0.78 + ty, bx], w: rw * 0.44, d: half * 0.8, h: h * 0.2 },
          { test: /arriba/, at: [rx + rw / 4, h * 0.78 + ty, bx], w: rw * 0.44, d: half * 0.8, h: h * 0.2 },
          { test: /medio.*izquierda/, at: [rx - rw / 4, h * 0.56 + ty, bx], w: rw * 0.44, d: half * 0.8, h: h * 0.2 },
          { test: /medio/, at: [rx + rw / 4, h * 0.56 + ty, bx], w: rw * 0.44, d: half * 0.8, h: h * 0.2 },
        ]);
      }
      return { group: g, open: (q) => { dr.position.z = q * d * 0.82; inside.visible = q > 0.02; } };
    }

    case "skadis": {
      const black = mat(p.color, 0.55), steel = quiet(mat("#c9ced6", 0.28, 0.85)), has = (rx: RegExp) => items.filter((i) => rx.test(i.name.toLowerCase())).reduce((s, i) => s + i.qty, 0);
      const s = w, y0 = h - 0.045 - s, z = -d / 2 + 0.006;
      // Panel calado: el dibujo recorta los huecos.
      const [c, x] = canvas(512, 512);
      x.fillStyle = "#fff"; x.beginPath(); x.roundRect(4, 4, 504, 504, 26); x.fill();
      x.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
        const cx = 50 + i * 82 + (j % 2) * 14, cy = 48 + j * 83, q = (i * 7 + j * 13) % 5;
        x.beginPath();
        for (let k = 0; k <= 6; k++) { const a = (k / 6) * 6.283 + q * 0.4, r = 31 + ((k % 6) * 5 + q * 3) % 9; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
        x.closePath(); x.lineJoin = "round"; x.lineWidth = 9; x.fill(); x.stroke();
      }
      const hole = tex(c), sheet = new THREE.MeshStandardMaterial({ color: p.color, map: hole, alphaTest: 0.5, roughness: 0.6, side: THREE.DoubleSide });
      quiet(sheet);
      for (const q of [0, 0.004]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(s, s), sheet); f.position.set(0, y0 + s / 2, z + q); g.add(f); }
      for (const a of [-1, 1]) for (const b of [-1, 1]) tube(0.005, 0.003, a * s * 0.46, y0 + s / 2 + b * s * 0.46, z + 0.006, steel).rotation.x = Math.PI / 2;
      // Repisita de la cartera.
      box(s * 0.68, 0.005, d * 0.86, -s * 0.12, y0 + s + 0.012, 0, black, 0.0015);
      for (const a of [-1, 1]) { const q = box(0.004, 0.05, 0.03, -s * 0.12 + a * s * 0.24, y0 + s - 0.012, -d * 0.22, black, 0.001); q.rotation.x = 0.5; }
      if (has(/cartera/)) for (let i = 0; i < 2; i++) box(s * 0.56, 0.009, d * 0.8, -s * 0.1, y0 + s + 0.02 + i * 0.0095, 0, quiet(mat("#101114", 0.75)), 0.004).rotation.z = i ? 0.02 : 0;
      // Portamemorias, a la derecha.
      box(s * 0.36, 0.008, 0.024, s * 0.28, y0 + s * 0.42, z + 0.016, black, 0.002);
      const blacks = has(/usb negra|memoria.*negra$/), reds = has(/usb roja|memorias?.*roja/);
      [...Array(blacks).fill("#1b1d23"), ...Array(reds).fill("#c22a26")].slice(0, 4).forEach((col: string, i) => { const ux = s * 0.17 + i * 0.019; box(0.014, 0.036, 0.007, ux, y0 + s * 0.42 + 0.022, z + 0.016, quiet(mat(col, 0.45)), 0.002); box(0.014, 0.02, 0.0075, ux, y0 + s * 0.42 + 0.047, z + 0.016, mat("#17191f", 0.45), 0.002); });
      // Cuatro ganchos con lo que cuelga.
      const hy = y0 + s * 0.09, hz = z + 0.016, key = (kx: number, ky: number, turn: number, col?: string) => {
        const o = pivot(kx, ky, hz + 0.002); o.rotation.z = turn;
        const head = quiet(mat(col ?? "#c9ced6", col ? 0.5 : 0.28, col ? 0 : 0.85));
        tube(0.0095, 0.0024, 0, -0.012, 0, head, o).rotation.x = Math.PI / 2; box(0.0062, 0.032, 0.002, 0, -0.036, 0, steel, 0.0006, o);
        for (let i = 0; i < 3; i++) box(0.003, 0.0035, 0.002, 0.004, -0.032 - i * 0.007, 0, steel, 0.0004, o);
      };
      const loop = (kx: number, r = 0.015) => { const q = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0012, 8, 26), steel); q.position.set(kx, hy - r * 0.8, hz); g.add(q); return hy - r * 1.8; };
      const hooks = [-0.36, -0.13, 0.1, 0.33].map((f) => f * s);
      box(s * 0.84, 0.02, 0.006, -s * 0.01, hy, z + 0.007, black, 0.002);
      for (const kx of hooks) tube(0.004, 0.016, kx, hy, z + 0.014, black).rotation.x = Math.PI / 2;
      if (has(/^llaves?\b/)) {
        let ky = loop(hooks[0]!); key(hooks[0]! + 0.006, ky, 0.1); key(hooks[0]! + 0.002, ky, -0.12);
        // Bolita con su borla roja.
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 18, 14), mat("#5d5442", 0.4, 0.5)); bead.position.set(hooks[0]! - 0.012, ky - 0.038, hz + 0.008); g.add(bead);
        const red = quiet(mat("#cc1f2b", 0.9)); tube(0.0085, 0.062, hooks[0]! - 0.012, ky - 0.092, hz + 0.008, red, g, 0.005); const top = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 14, 10), red); top.position.set(hooks[0]! - 0.012, ky - 0.059, hz + 0.008); g.add(top);
        ky = loop(hooks[1]!); key(hooks[1]!, ky, 0.05); key(hooks[1]! - 0.003, ky, -0.16); key(hooks[1]! + 0.004, ky, 0.24, "#7fc242");
        ky = loop(hooks[3]!); key(hooks[3]!, ky, -0.06); key(hooks[3]! + 0.002, ky - 0.012, 0.12, "#2f9a44");
      }
      if (has(/bate/)) { const ky = loop(hooks[2]!); tube(0.0058, 0.052, hooks[2]!, ky - 0.052, hz + 0.003, steel); tube(0.0052, 0.03, hooks[2]!, ky - 0.012, hz + 0.003, steel, g, 0.0026); }
      if (has(/pulsera/)) ["#b8e02a", "#f2622e", "#b8e02a", "#2f6f9e", "#f2622e"].forEach((col, i) => { box(0.0095, 0.03, 0.0014, hooks[2]! + 0.012 - i * 0.0024 + (i === 4 ? 0.006 : 0), y0 + s * 0.78 - i * 0.03, z + 0.03, quiet(mat(col, 0.7)), 0.0004).rotation.z = i === 4 ? 0.2 : -0.08; });
      return { group: g };
    }

    case "bajomesa": {
      // Laptop cerrada en su soporte impreso, colgado de la tapa del escritorio.
      const white = mat("#e9ebee", 0.55), shell = mat(p.color, 0.35, 0.6), dark = mat("#15171c", 0.6), bw = 0.09, t = 0.007, ly = h * 0.63;
      box(w, 0.0085, d, 0, ly, 0, shell, 0.004); box(w * 0.99, 0.0065, d * 0.99, 0, ly + 0.0088, 0, shell, 0.003); box(w * 0.98, 0.0012, d * 0.98, 0, ly + 0.0048, 0, dark, 0.0004);
      for (let i = 0; i < 9; i++) box(0.0045, 0.0055, 0.002, -w * 0.28 + i * 0.0068, ly, d / 2, dark, 0.0006);
      for (const x of [-0.44, -0.37]) box(0.0095, 0.0036, 0.002, x * w, ly, d / 2, dark, 0.001);
      for (const z of [-1, 1]) {
        const o = pivot(0, 0, z * (d / 2 - 0.012) + z * 0.02);
        for (const s of [-1, 1]) box(t, h, 0.022, s * (bw / 2 - t / 2), h / 2, 0, white, 0.0015, o);
        for (const y of [t / 2, h * 0.5, h - t / 2]) box(bw, t, 0.022, 0, y, 0, white, 0.0015, o);
      }
      return { group: g };
    }

    case "cables": {
      const side = mat(p.color, 0.6), hole = mat(tint(p.color, 0.07), 0.8), tray = mat("#a7adb8", 0.5), base = mat("#1a1c22", 0.55), disc = mat("#15171c", 0.38), metal = mat("#d3d7de", 0.28, 0.85);
      const top = h * 0.72;
      for (const s of [-1, 1]) {
        box(0.012, top, d, s * (w / 2 - 0.006), top / 2, 0, side, 0.004);
        for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) {
          const q = tube(0.009, 0.013, s * (w / 2 - 0.006), top * (0.13 + i * 0.125), (j - 1.5) * d * 0.21 + (i % 2) * 0.012 - 0.006, hole);
          q.geometry.dispose(); q.geometry = new THREE.CylinderGeometry(0.009, 0.009, 0.0135, 6); q.rotation.z = Math.PI / 2;
        }
      }
      const level = (y: number, tips: [string, string, number, number][]) => {
        box(w - 0.02, 0.005, d * 0.94, 0, y, 0, tray, 0.002);
        for (const s of [-1, 1]) box(w - 0.02, 0.022, 0.005, 0, y + 0.009, s * d * 0.47, tray, 0.002);
        const sw = w * 0.56, sx = -w * 0.14, r = h * 0.125, cy = y + h * 0.055 + r;
        box(sw * 1.05, h * 0.115, d * 0.76, sx, y + h * 0.06, 0, base, 0.004);
        for (let i = 0; i < 10; i++) { const q = tube(r, sw / 10 - 0.0014, sx + (i - 4.5) * (sw / 10), cy, 0, disc); q.rotation.z = Math.PI / 2; }
        for (const [kind, color, ang, slot] of tips) {
          // Cada punta sale del carrete: 0 = hacia arriba, 90 = hacia el frente.
          const o = pivot(sx + (slot - 4.5) * (sw / 10), cy, 0); o.rotation.x = (ang * Math.PI) / 180;
          const plug = mat(color, 0.45);
          if (kind === "disco" || kind === "disquito") {
            const big = kind === "disco", R = big ? 0.028 : 0.017;
            tube(0.0017, 0.03, 0, r + 0.012, 0, mat("#f1f2f4", 0.5), o);
            const pad = tube(R, big ? 0.006 : 0.008, 0, 0, 0, mat(big ? "#c3c7cd" : "#eceae4", big ? 0.3 : 0.6, big ? 0.6 : 0));
            pad.position.set(o.position.x + (big ? 0.012 : -0.022), y + (big ? 0.034 : 0.02), d * 0.47 + (big ? 0.012 : 0.01)); pad.rotation.x = 1.2;
            continue;
          }
          const [pw, tw, tl] = kind === "a" ? [0.0145, 0.0115, 0.013] : kind === "rayo" ? [0.0085, 0.006, 0.007] : kind === "barril" ? [0.009, 0.004, 0.009] : [0.0115, 0.008, 0.007];
          box(pw, 0.019, 0.0075, 0, r + 0.0085, 0, plug, 0.003, o);
          if (kind === "barril") tube(0.0023, tl, 0, r + 0.018 + tl / 2, 0, metal, o);
          else box(tw, tl, kind === "a" ? 0.0046 : 0.0028, 0, r + 0.018 + tl / 2, 0, metal, 0.001, o);
        }
      };
      const W = "#f4f5f7", K = "#23262e";
      level(h * 0.035, [["c", W, 58, 0], ["c", W, 82, 1.2], ["c", W, 8, 3], ["disco", W, 100, 3.6], ["disquito", W, 74, 4.4], ["a", W, 26, 5.6], ["c", W, 88, 7.2], ["rayo", W, -28, 8.6], ["c", W, 92, 9]]);
      level(h * 0.6, [["a", W, 12, 0], ["c", W, 78, 1.2], ["c", K, 70, 2.8], ["barril", K, 40, 4.4], ["a", K, 48, 5.6], ["a", W, -10, 6.6], ["c", W, 84, 7.6], ["a", K, 4, 8.6], ["c", K, 46, 9]]);
      return { group: g };
    }

    case "foto": {
      // Marco con una pata atrás. El dibujo es de relleno.
      const frame = mat(p.color, 0.5), o = pivot(0, 0, d * 0.2), b = Math.min(w, h) * 0.13;
      o.rotation.x = -0.12;
      box(w, h, 0.008, 0, h / 2, -0.004, mat("#3a3530", 0.8), 0.002, o);
      for (const s of [-1, 1]) { box(b, h, 0.016, s * (w / 2 - b / 2), h / 2, 0.002, frame, 0.003, o); box(w, b, 0.016, 0, h / 2 + s * (h / 2 - b / 2), 0.0021, frame, 0.003, o); }
      const [c, x] = canvas(384, 256);
      const sky = x.createLinearGradient(0, 0, 0, 256); sky.addColorStop(0, "#f7b98d"); sky.addColorStop(1, "#fbe6c4");
      x.fillStyle = sky; x.fillRect(0, 0, 384, 256);
      x.fillStyle = "#fff4d6"; x.beginPath(); x.arc(270, 92, 34, 0, 7); x.fill();
      for (const [col, y, a] of [["#a87f9c", 150, 26], ["#6f6390", 182, 18], ["#3f4467", 214, 12]] as const) { x.fillStyle = col; x.beginPath(); x.moveTo(0, 256); for (let i = 0; i <= 384; i += 8) x.lineTo(i, y + Math.sin(i / 46 + y) * a); x.lineTo(384, 256); x.fill(); }
      plane(w - 2 * b, h - 2 * b, 0, h / 2, 0.0008, tex(c), o);
      box(w * 0.14, h * 0.62, 0.004, 0, h * 0.3, -d * 0.42, mat("#3a3530", 0.8), 0.001).rotation.x = 0.28;
      return { group: g };
    }

    case "plumas": {
      const cup = mat(p.color, 0.6), ch = h * 0.5, r = Math.min(w, d) / 2;
      tube(r * 0.86, ch, 0, ch / 2, 0, cup, g, r * 0.92);
      const pens = ["#1f7a4d", "#b5e61d", "#1f3fae", "#6b3fc4", "#ff8a1f", "#23262e", "#17a07a", "#e23b3b"];
      pens.forEach((col, i) => {
        const a = (i / pens.length) * 6.283, o = pivot(Math.cos(a) * r * 0.5, 0.004, Math.sin(a) * r * 0.5), len = h * (0.74 + ((i * 5) % 4) * 0.055);
        o.rotation.set(Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1);
        tube(0.0052, len, 0, len / 2, 0, mat(col, 0.4), o);
        tube(0.0058, len * 0.2, 0, len * 0.9, 0, mat(tint(col, -0.08), 0.35), o);
      });
      // La pluma del gorrito rojo.
      const o = pivot(-r * 0.3, 0, -r * 0.1); o.rotation.z = 0.05;
      tube(0.004, h * 0.8, 0, h * 0.4, 0, mat("#1f7a4d", 0.45), o);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.009, 18, 14), mat("#d9a878", 0.6)); head.position.y = h * 0.84; o.add(head);
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.011, h * 0.12, 20), mat("#d9211c", 0.3)); hat.position.y = h * 0.94; o.add(hat);
      return { group: g };
    }

    case "estuchera": {
      const clear = new THREE.MeshStandardMaterial({ color: "#eef2f4", roughness: 0.12, transparent: true, opacity: 0.34, depthWrite: false });
      const red = mat(p.color, 0.65), dark = mat(tint(p.color, -0.12), 0.5);
      const pens = ["#1f3fae", "#ff8a1f", "#23262e", "#1f7a4d", "#e23b3b", "#f0c02e", "#6b3fc4"];
      pens.forEach((c, i) => { const q = tube(0.0042, h * (0.7 + (i % 3) * 0.07), ((i % 4) - 1.5) * w * 0.2, h * 0.42, (i < 4 ? -0.12 : -0.3) * d, mat(c, 0.45)); q.rotation.z = ((i % 3) - 1) * 0.06; });
      box(w, h * 0.98, d * 0.96, 0, h * 0.49, 0, clear, 0.014).userData.plain = true;
      // Cierre rojo: por todo el frente y dando la vuelta por arriba.
      box(w * 0.5, h * 0.92, 0.003, 0, h * 0.49, d * 0.485, red, 0.001);
      box(w * 0.5, 0.003, d * 0.8, 0, h * 0.985, 0, red, 0.001);
      box(w * 0.13, h * 0.92, 0.004, 0, h * 0.49, d * 0.489, dark, 0.001);
      for (let i = 0; i < 22; i++) box(w * 0.2, h * 0.012, 0.004, 0, h * (0.07 + i * 0.04), d * 0.491, dark, 0.0005);
      box(w * 0.1, h * 0.07, 0.004, 0, h * 0.9, d * 0.5, mat("#cfd3da", 0.3, 0.8), 0.001);
      return { group: g };
    }

    case "rascador": {
      const m = mat(p.color, 0.5), neck = h * 0.62;
      box(w * 0.36, neck, d * 0.7, 0, neck / 2, 0, m, 0.003);
      for (const x of [-1, 1]) box(w * 0.06, neck * 0.7, d * 0.2, x * w * 0.08, neck * 0.5, d * 0.36, mat(tint(p.color, 0.06), 0.5), 0.001);
      const s = new THREE.Shape(); s.moveTo(-w * 0.18, 0); s.lineTo(w * 0.18, 0); s.quadraticCurveTo(w * 0.28, h * 0.12, w / 2, h * 0.26); s.lineTo(w / 2, h * 0.33); s.lineTo(-w / 2, h * 0.33); s.lineTo(-w / 2, h * 0.26); s.quadraticCurveTo(-w * 0.28, h * 0.12, -w * 0.18, 0);
      const fan = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d * 0.6, bevelEnabled: false }), m); fan.position.set(0, neck - 0.002, -d * 0.3); g.add(fan);
      for (let i = 0; i < 5; i++) box(w * 0.13, h * 0.05, d * 1.1, (i - 2) * w * 0.215, h * 0.965, d * 0.2, m, 0.002);
      return { group: g };
    }

    case "atril": {
      const m = mat(p.color, 0.6), o = pivot(0, 0, d * 0.32), lean = 0.42;
      box(w * 0.92, 0.006, d * 0.9, 0, 0.003, 0, m, 0.002);
      o.rotation.x = -lean;
      box(w, h / Math.cos(lean), 0.006, 0, h / Math.cos(lean) / 2, 0, m, 0.002, o);
      box(w, h * 0.16, 0.005, 0, h * 0.1, 0.02, m, 0.002, o);
      box(w, 0.005, 0.022, 0, h * 0.03, 0.01, m, 0.002, o);
      for (const x of [-1, 1]) { const q = box(0.006, h * 0.9, 0.012, x * w * 0.42, h * 0.45, -d * 0.36, m, 0.002); q.rotation.x = 0.12; }
      return { group: g };
    }

    case "temporizador": {
      const r = Math.min(w, d) / 2;
      tube(r, h * 0.78, 0, h * 0.39, 0, mat(p.color, 0.5)); 
      tube(r * 1.01, h * 0.04, 0, h * 0.7, 0, mat("#2f333d", 0.5));
      tube(r * 0.985, h * 0.2, 0, h * 0.89, 0, mat("#0a0b0f", 0.08, 0.2));
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.07, r * 0.1, 28), mat("#dfe3ea", 0.5)); ring.rotation.x = -Math.PI / 2; ring.position.set(0, h * 0.993, r * 0.3); g.add(ring);
      const dot = new THREE.Mesh(new THREE.CircleGeometry(r * 0.03, 16), mat("#dfe3ea", 0.5)); dot.rotation.x = -Math.PI / 2; dot.position.copy(ring.position); g.add(dot);
      return { group: g };
    }

    case "cargador": {
      box(w, h, d, 0, h / 2, 0, mat(p.color, 0.45), Math.min(h / 2.2, 0.008));
      const ring = new THREE.Mesh(new THREE.RingGeometry(Math.min(w, d) * 0.3, Math.min(w, d) * 0.315, 40), mat(tint(p.color, 0.14), 0.6)); ring.rotation.x = -Math.PI / 2; ring.position.y = h + 0.0006; g.add(ring);
      return { group: g };
    }
  }
  return null;
}
