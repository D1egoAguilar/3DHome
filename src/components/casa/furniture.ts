import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { shelfCount, type Place } from "@/domain/casa";
import type { Thing } from "./cositas";
import { bedroomThing, bottles, folded } from "./recamara";
import { smallThing } from "./repisa-cosas";

/** Un mueble dibujado con código. `open(t)` lo abre (0 = cerrado, 1 = abierto) para enseñar lo que guarda. */
export interface Model { group: THREE.Group; open?: (t: number) => void }

const M = 0.01;
type Mat = THREE.MeshStandardMaterial;

// ───────── Texturas compartidas, dibujadas una sola vez ─────────

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}
export function tex(c: HTMLCanvasElement, color = true) {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export function random(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

type Skin = "wood" | "cloth" | "plaster";
const skins = new Map<Skin, { map: THREE.Texture; bump: THREE.Texture }>();

/** Texturas en gris claro: el color lo pone cada mueble. 1 repetición = 1 metro. */
function skin(kind: Skin) {
  const found = skins.get(kind);
  if (found) return found;
  const [c, x] = canvas(512, 512);
  const r = random(kind === "wood" ? 11 : kind === "cloth" ? 23 : 31);
  x.fillStyle = kind === "wood" ? "#e6e6e6" : "#efefef";
  x.fillRect(0, 0, 512, 512);
  if (kind === "wood") {
    // Vetas largas sobre el eje horizontal; las ondas cierran en los bordes para que no se note la repetición.
    for (let i = 0; i < 260; i++) {
      const y = r() * 512, amp = 1 + r() * 5, ph = r() * 6.28, dark = r() > 0.35;
      x.strokeStyle = dark ? `rgba(70,45,25,${0.03 + r() * 0.08})` : `rgba(255,255,255,${0.1 + r() * 0.25})`;
      x.lineWidth = 0.4 + r() * 1.3;
      x.beginPath();
      for (let u = 0; u <= 512; u += 16) x.lineTo(u, y + Math.sin((u / 512) * 6.283 + ph) * amp + Math.sin((u / 512) * 12.566 + ph * 2) * amp * 0.4);
      x.stroke();
    }
  } else if (kind === "cloth") {
    for (let i = 0; i < 512; i += 4) {
      x.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.07})`;
      x.fillRect(i, 0, 2, 512);
      x.fillRect(0, i, 512, 2);
    }
  } else {
    for (let i = 0; i < 5200; i++) {
      x.fillStyle = r() > 0.5 ? "rgba(255,255,255,.22)" : "rgba(0,0,0,.035)";
      const s = 1 + r() * 4;
      x.fillRect(r() * 512, r() * 512, s, s);
    }
  }
  const made = { map: tex(c), bump: tex(c, false) };
  for (const t of [made.map, made.bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.userData.shared = true;
    if (kind === "cloth") t.repeat.set(3, 3);
  }
  skins.set(kind, made);
  return made;
}

export function mat(color: string, roughness = 0.7, metalness = 0): Mat { return new THREE.MeshStandardMaterial({ color, roughness, metalness }); }
export function wood(color: string): Mat { const s = skin("wood"); return new THREE.MeshStandardMaterial({ color, map: s.map, bumpMap: s.bump, bumpScale: 0.6, roughness: 0.62 }); }
export function cloth(color: string): Mat { const s = skin("cloth"); return new THREE.MeshStandardMaterial({ color, map: s.map, bumpMap: s.bump, bumpScale: 1.2, roughness: 0.95 }); }
export function plaster(color: string): Mat { const s = skin("plaster"); return new THREE.MeshStandardMaterial({ color, map: s.map, bumpMap: s.bump, bumpScale: 0.4, roughness: 0.96 }); }
export function tint(color: string, l: number) { const c = new THREE.Color(color); c.offsetHSL(0, 0, l); return `#${c.getHexString()}`; }

/** Coordenadas de textura en metros, con la veta a lo largo de la pieza. */
function meters(g: THREE.BufferGeometry, w: number, h: number, d: number, shift: number) {
  const p = g.getAttribute("position"), n = g.getAttribute("normal"), uv = g.getAttribute("uv");
  const long = Math.max(w, h, d);
  for (let i = 0; i < p.count; i++) {
    const a = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const top = a.indexOf(Math.max(...a));
    const axes = [0, 1, 2].filter((k) => k !== top);
    const size = [w, h, d];
    axes.sort((q, r) => size[r]! - size[q]!);
    if (size[axes[0]!]! < long * 0.5) axes.reverse();
    const at = [p.getX(i), p.getY(i), p.getZ(i)];
    uv.setXY(i, at[axes[0]!]! + shift, at[axes[1]!]! + shift * 1.7);
  }
}

// ───────── Muebles ─────────

export function furniture(p: Place, contents: string[], at: { stands?: boolean; bare?: boolean; items?: Thing[] } = {}): Model {
  const g = new THREE.Group();
  const w = p.w * M, h = p.h * M, d = p.d * M;
  const metal = mat("#b9c0cf", 0.32, 0.8);
  const black = mat("#161a24", 0.55);
  let n = 0;
  const box = (bw: number, bh: number, bd: number, x: number, y: number, z: number, m: THREE.Material, r = 0.006, to: THREE.Object3D = g) => {
    const geo = new RoundedBoxGeometry(bw, bh, bd, 2, Math.min(r, bw / 2.1, bh / 2.1, bd / 2.1));
    meters(geo, bw, bh, bd, (n++ * 0.37) % 1);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    to.add(mesh);
    return mesh;
  };
  const tube = (r: number, len: number, x: number, y: number, z: number, m: THREE.Material, to: THREE.Object3D = g, r2 = r) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, 20), m);
    mesh.position.set(x, y, z);
    to.add(mesh);
    return mesh;
  };
  /** Pieza que gira sobre una bisagra o se desliza. */
  const pivot = (x: number, y: number, z: number, to: THREE.Object3D = g) => { const o = new THREE.Group(); o.position.set(x, y, z); to.add(o); return o; };

  const small = smallThing(p, { g, w, h, d, box, tube, pivot }, at.items ?? []) ?? bedroomThing(p, { g, w, h, d, box, tube, pivot }, at.items ?? []);
  if (small) return small;

  switch (p.kind) {
    case "librero": {
      const metalShelf = new THREE.Color(p.color).getHSL({ h: 0, s: 0, l: 0 }).s < 0.12 && p.h < 170;
      const main = metalShelf ? mat(p.color, 0.45, 0.6) : wood(p.color);
      const back = metalShelf ? mat(tint(p.color, -0.08), 0.5, 0.6) : wood(tint(p.color, -0.13));
      const t = 0.022, levels = shelfCount(p.h), step = (h - 0.04) / levels;
      if (metalShelf) for (const x of [-1, 1]) for (const z of [-1, 1]) box(0.03, h, 0.03, x * (w / 2 - 0.015), h / 2, z * (d / 2 - 0.015), main, 0.003);
      else {
        for (const x of [-1, 1]) box(t, h, d, x * (w / 2 - t / 2), h / 2, 0, main);
        box(w - 2 * t, h, 0.008, 0, h / 2, -d / 2 + 0.005, back, 0.002);
        box(w - 2 * t, 0.035, 0.015, 0, 0.018, d / 2 - 0.03, back);
      }
      for (let i = 0; i <= levels; i++) box(w - (metalShelf ? 0.01 : 2 * t), t, d - 0.008, 0, Math.min(h - t / 2, i * step + 0.029), 0.002, main, 0.004);
      folded({ w, d, box }, at.items ?? [], Array.from({ length: levels }, (_, i) => i * step + 0.04), Math.min(0.26, step * 0.75));
      return { group: g };
    }
    case "escritorio":
    case "mesa": {
      const top = wood(p.color), frame = p.kind === "escritorio" ? black : wood(tint(p.color, -0.1));
      box(w, 0.035, d, 0, h - 0.0175, 0, top, 0.01);
      const leg = p.kind === "mesa" ? 0.055 : 0.04, lh = h - 0.035;
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) box(leg, lh, leg, x * (w / 2 - leg), lh / 2, z * (d / 2 - leg), frame);
        box(leg * 0.7, leg * 0.7, d - leg * 3, x * (w / 2 - leg), p.kind === "mesa" ? 0.18 : lh - 0.03, 0, frame);
      }
      box(w - leg * 3, leg, leg * 0.5, 0, lh - 0.05, -d / 2 + leg, frame);
      if (p.kind === "mesa") { box(w - leg * 2.5, 0.02, d * 0.72, 0, 0.21, 0, top); return { group: g }; }
      if (at.bare) return { group: g };
      // Lo de siempre encima de un escritorio.
      const sw = Math.min(0.68, w * 0.46), cx = w * 0.06, sz = -d * 0.3;
      const screen = screenMaterial();
      box(sw, sw * 0.56, 0.022, cx, h + 0.13 + sw * 0.28, sz, black, 0.008);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(sw - 0.018, sw * 0.56 - 0.018), screen);
      glass.position.set(cx, h + 0.13 + sw * 0.28, sz + 0.0116);
      g.add(glass);
      box(0.045, 0.17, 0.025, cx, h + 0.085, sz - 0.02, metal);
      box(0.22, 0.01, 0.15, cx, h + 0.005, sz, metal);
      const mat1 = cloth("#262c3c");
      box(Math.min(0.72, w * 0.5), 0.004, 0.28, cx, h + 0.002, d * 0.16, mat1, 0.002);
      box(0.4, 0.02, 0.13, cx - 0.06, h + 0.014, d * 0.16, black, 0.006);
      const keys = new THREE.InstancedMesh(new RoundedBoxGeometry(0.02, 0.008, 0.02, 1, 0.003), mat("#434b60", 0.6), 75);
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < 75; i++) keys.setMatrixAt(i, m4.makeTranslation(cx - 0.06 + ((i % 15) - 7) * 0.0255, h + 0.027, d * 0.16 + (Math.floor(i / 15) - 2) * 0.0245));
      g.add(keys);
      const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 12), black);
      mouse.scale.set(1, 0.6, 1.7);
      mouse.position.set(cx + 0.22, h + 0.014, d * 0.17);
      g.add(mouse);
      return { group: g };
    }
    case "cajonera": {
      const main = wood(p.color), face = wood(tint(p.color, -0.05));
      const rows = Math.max(2, Math.round(h / 0.24)), body = h - 0.06, t = 0.018;
      for (const x of [-1, 1]) for (const z of [-1, 1]) tube(0.012, 0.06, x * (w / 2 - 0.04), 0.03, z * (d / 2 - 0.04), black);
      for (const x of [-1, 1]) box(t, body, d, x * (w / 2 - t / 2), 0.06 + body / 2, 0, main);
      box(w, t, d, 0, h - t / 2, 0, main);
      box(w, t, d, 0, 0.06 + t / 2, 0, main);
      box(w - 2 * t, body - 2 * t, 0.01, 0, 0.06 + body / 2, -d / 2 + 0.006, main);
      const rh = (body - 2 * t) / rows;
      bottles({ w, d, box, tube }, (at.items ?? []).filter((i) => /encima/i.test(i.spot ?? "")), h);
      let first: THREE.Group | null = null, things: THREE.Group | null = null;
      for (let i = 0; i < rows; i++) {
        const y = 0.06 + t + (i + 0.5) * rh;
        const dr = pivot(0, y, 0);
        box(w - 2 * t - 0.006, rh - 0.008, 0.018, 0, 0, d / 2 - 0.009, face, 0.005, dr);
        box(Math.min(0.14, w * 0.3), 0.012, 0.016, 0, rh * 0.18, d / 2 + 0.012, metal, 0.005, dr);
        if (i === rows - 1) {
          first = dr;
          const inner = mat(tint(p.color, -0.18), 0.9);
          box(w - 0.06, 0.008, d - 0.05, 0, -rh / 2 + 0.02, -0.01, inner, 0.002, dr);
          for (const x of [-1, 1]) box(0.01, rh * 0.62, d - 0.05, x * (w / 2 - 0.034), -rh * 0.14, -0.01, inner, 0.002, dr);
          things = fill(dr, contents, w - 0.09, d - 0.1, -rh / 2 + 0.026, rh * 0.6);
        } else box(w - 0.05, rh - 0.02, 0.01, 0, 0, d / 2 - 0.03, black, 0.002);
      }
      return { group: g, open: (t2) => { first!.position.z = t2 * d * 0.62; things!.visible = t2 > 0.01; } };
    }
    case "closet": {
      const main = wood(p.color), inner = wood(tint(p.color, -0.1)), t = 0.02;
      for (const x of [-1, 1]) box(t, h, d, x * (w / 2 - t / 2), h / 2, 0, main);
      box(w - 2 * t, t, d, 0, h - t / 2, 0, main);
      box(w - 2 * t, 0.06, d - 0.03, 0, 0.03, -0.01, main);
      box(w - 2 * t, h, 0.01, 0, h / 2, -d / 2 + 0.006, inner);
      box(w - 2 * t, t, d - 0.05, 0, h * 0.82, -0.02, inner);
      const rod = tube(0.012, w - 2 * t, 0, h * 0.76, 0, metal);
      rod.rotation.z = Math.PI / 2;
      const hues = ["#2f4a7a", "#d8d3c8", "#7a2f36", "#3c4a3f", "#1d2331", "#a7b4c9", "#c98f4a"];
      const count = Math.max(4, Math.floor((w - 0.2) / 0.085));
      for (let i = 0; i < count; i++) {
        const long = i % 3 === 0 ? 0.92 : 0.7;
        box(0.035, h * 0.76 * long * 0.72, d * 0.68, -w / 2 + 0.12 + i * ((w - 0.24) / (count - 1)), h * 0.735 - (h * 0.76 * long * 0.72) / 2, 0, cloth(hues[i % hues.length]!), 0.016);
      }
      for (let i = 0; i < 3; i++) box(0.24, 0.07, d * 0.5, -w * 0.28 + i * 0.28, 0.1, 0, mat(["#e8e4da", "#33405e", "#b98a5b"][i]!, 0.8), 0.02);
      const doors = Math.max(2, Math.round(w / 0.55) & ~1), dw = w / doors;
      const hinges: { o: THREE.Group; s: number }[] = [];
      for (let i = 0; i < doors; i++) {
        const left = i % 2 === 0;
        const o = pivot(-w / 2 + (left ? i : i + 1) * dw, h / 2, d / 2 + 0.001);
        const s = left ? 1 : -1;
        box(dw - 0.006, h - 0.02, 0.018, (s * dw) / 2, 0, 0, main, 0.004, o);
        box(dw - 0.11, h - 0.16, 0.008, (s * dw) / 2, 0, 0.0085, inner, 0.003, o);
        box(0.012, 0.22, 0.02, s * (dw - 0.045), -0.02, 0.02, metal, 0.005, o);
        hinges.push({ o, s });
      }
      return { group: g, open: (t2) => { for (const x of hinges) x.o.rotation.y = -x.s * t2 * 1.75; } };
    }
    case "cama": {
      const frame = wood("#7b5438"), lift = Math.min(0.24, h * 0.5), mh = h - lift - 0.08;
      for (const x of [-1, 1]) for (const z of [-1, 1]) box(0.06, lift, 0.06, x * (w / 2 - 0.06), lift / 2, z * (d / 2 - 0.06), frame);
      box(w + 0.02, 0.08, d, 0, lift + 0.03, 0, frame);
      box(w * 0.98, mh, d * 0.98, 0, lift + 0.06 + mh / 2, 0, cloth("#f4f5f9"), 0.05);
      const duvet = new THREE.PlaneGeometry(w * 1.05, d * 0.66, 40, 40);
      const v = duvet.getAttribute("position");
      for (let i = 0; i < v.count; i++) {
        const x = v.getX(i), y = v.getY(i);
        const edge = Math.max(0, Math.abs(x) / (w * 0.5) - 0.9) * 10;
        const foot = Math.max(0, -y / (d * 0.33) - 0.88) * 8;
        v.setZ(i, 0.045 + Math.sin(x * 9 + y * 3) * 0.006 + Math.sin(y * 13 - x * 5) * 0.005 - edge * 0.055 - foot * 0.05);
      }
      duvet.computeVertexNormals();
      const cover = new THREE.Mesh(duvet, cloth(p.color));
      (cover.material as Mat).side = THREE.DoubleSide;
      cover.rotation.x = -Math.PI / 2;
      cover.position.set(0, h - 0.015, d * 0.165);
      g.add(cover);
      box(w * 1.03, 0.045, 0.24, 0, h + 0.03, -d * 0.12, cloth(tint(p.color, 0.22)), 0.022);
      // Con cabecera aparte, la cama no dibuja la suya.
      if (!at.bare) box(w + 0.04, 0.6, 0.045, 0, lift + 0.34, -d / 2 - 0.015, frame, 0.015);
      if (!at.bare) for (let i = 1; i < 4; i++) box(0.006, 0.52, 0.004, -w / 2 + (i * w) / 4, lift + 0.36, -d / 2 + 0.009, black, 0.001);
      const two = w > 1.2;
      for (const x of two ? [-1, 1] : [0]) {
        const pw = two ? w * 0.42 : w * 0.7;
        const pillow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 18), cloth("#ffffff"));
        const pv = pillow.geometry.getAttribute("position");
        for (let i = 0; i < pv.count; i++) {
          const f = (q: number) => Math.sign(q) * Math.pow(Math.abs(q) * 2, 0.55) * 0.5;
          pv.setXYZ(i, f(pv.getX(i)), pv.getY(i), f(pv.getZ(i)));
        }
        pillow.geometry.computeVertexNormals();
        pillow.scale.set(pw, 0.17, 0.4);
        pillow.position.set(x * w * 0.24, h + 0.055, -d / 2 + 0.27);
        pillow.rotation.x = 0.16;
        g.add(pillow);
      }
      return { group: g };
    }
    case "caja":
    case "herramientas": {
      const tool = p.kind === "herramientas";
      const side = mat(p.color, 0.42), lidM = mat(tint(p.color, -0.07), 0.38), t = 0.006, bh = h * (tool ? 0.66 : 0.84);
      const inner = mat(tint(p.color, -0.2), 0.8);
      box(w * 0.97, t, d * 0.97, 0, t / 2, 0, inner, 0.002);
      for (const s of [-1, 1]) {
        box(w * 0.97, bh, t, 0, bh / 2, s * (d * 0.485 - t / 2), side, 0.003);
        box(t, bh, d * 0.97, s * (w * 0.485 - t / 2), bh / 2, 0, side, 0.003);
        box(w * 0.99, 0.012, 0.012, 0, bh - 0.012, s * d * 0.485, side, 0.004);
        if (!tool) box(0.01, 0.014, d * 0.34, s * w * 0.492, bh * 0.74, 0, lidM, 0.004);
      }
      const things = fill(g, contents, w * 0.88, d * 0.86, t, bh * 0.85);
      const lid = pivot(0, bh, -d / 2);
      box(w, h * (tool ? 0.16 : 0.15), d, 0, h * 0.075, d / 2, lidM, 0.008, lid);
      if (tool) {
        for (const s of [-1, 1]) {
          box(0.016, h * 0.2, 0.018, s * w * 0.26, h * 0.22, d / 2, black, 0.004, lid);
          box(0.03, 0.05, 0.01, s * w * 0.3, h * 0.03, d + 0.004, metal, 0.003, lid);
        }
        box(w * 0.56, 0.022, 0.028, 0, h * 0.31, d / 2, black, 0.008, lid);
      } else box(w * 0.8, 0.006, d * 0.72, 0, h * 0.152, d / 2, side, 0.003, lid);
      if (!tool || w > 0.3) {
        const lh = Math.min(bh * 0.6, w * 0.36), lw = Math.min(w * 0.82, lh * 3.4);
        const label = new THREE.Mesh(new THREE.PlaneGeometry(lw, lh), new THREE.MeshStandardMaterial({ map: labelTexture(p.name, lw / lh), roughness: 0.85 }));
        label.position.set(0, bh * 0.46, d * 0.485 + 0.002);
        label.userData.plain = true;
        g.add(label);
      }
      return { group: g, open: (t2) => { lid.rotation.x = -t2 * 1.95; things.visible = t2 > 0.01; } };
    }
    case "cockpit": {
      if (p.d < 80) {
        // Plegado: asiento de tela parado sobre su marco de tubo.
        const steel = mat("#14161c", 0.45, 0.4), fabric = cloth("#1b1d24");
        for (const x of [-1, 1]) {
          const a = tube(0.014, h * 0.8, x * w * 0.4, h * 0.39, d * 0.12, steel); a.rotation.x = 0.16;
          const b = tube(0.014, h * 0.6, x * w * 0.44, h * 0.3, -d * 0.1, steel); b.rotation.x = -0.3;
          box(0.03, 0.03, d * 0.9, x * w * 0.44, 0.02, 0, steel, 0.012);
          box(0.03, 0.05, 0.012, x * w * 0.2, h * 0.32, d * 0.3, mat("#d2352b", 0.6));
        }
        for (const z of [-0.42, 0.42]) box(w * 0.88, 0.03, 0.03, 0, 0.02, z * d, steel, 0.012);
        const b = pivot(0, h * 0.42, d * 0.06); b.rotation.x = -0.1;
        box(w * 0.78, h * 0.34, 0.07, 0, h * 0.13, 0, fabric, 0.03, b);
        box(w * 0.6, h * 0.24, 0.06, 0, h * 0.42, 0, fabric, 0.03, b);
        for (const x of [-1, 1]) box(w * 0.14, h * 0.07, 0.066, x * w * 0.14, h * 0.4, 0, mat("#b9a98c", 0.9), 0.02, b);
        box(w * 0.76, h * 0.2, 0.16, 0, h * 0.27, d * 0.16, fabric, 0.05);
        return { group: g };
      }
      const frame = mat(p.color, 0.4, 0.5), seat = cloth("#1d2331"), red = cloth("#d2352b");
      for (const x of [-1, 1]) {
        box(0.04, 0.04, d, x * (w / 2 - 0.03), 0.06, 0, frame);
        const a = box(0.035, h * 0.66, 0.035, x * (w / 2 - 0.03), h * 0.36, -d * 0.16, frame);
        a.rotation.x = 0.18;
        for (const z of [-1, 1]) tube(0.022, 0.04, x * (w / 2 - 0.03), 0.02, z * d * 0.46, black);
      }
      for (const z of [-0.47, 0.1, 0.4]) box(w - 0.04, 0.035, 0.035, 0, 0.06, z * d, frame);
      box(w - 0.03, 0.035, 0.035, 0, h * 0.67, -d * 0.12, frame);
      const s = pivot(0, 0.3, d * 0.2);
      s.rotation.x = 0.14;
      box(w * 0.66, 0.11, 0.48, 0, 0, 0, seat, 0.045, s);
      for (const x of [-1, 1]) box(0.09, 0.15, 0.46, x * w * 0.34, 0.03, 0, red, 0.04, s);
      const b = pivot(0, 0.34, d * 0.36);
      b.rotation.x = 0.32;
      box(w * 0.62, 0.7, 0.1, 0, 0.36, 0, seat, 0.045, b);
      for (const x of [-1, 1]) { box(0.09, 0.44, 0.15, x * w * 0.33, 0.28, -0.03, red, 0.04, b); box(0.07, 0.2, 0.13, x * w * 0.22, 0.6, -0.03, red, 0.03, b); }
      box(w * 0.3, 0.1, 0.07, 0, 0.6, -0.06, red, 0.03, b);
      const head = pivot(0, h * 0.74, -d * 0.04);
      head.rotation.x = -0.32;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.016, 14, 48), cloth("#161a24"));
      head.add(rim);
      box(0.24, 0.05, 0.02, 0, 0, 0, black, 0.01, head);
      box(0.12, 0.09, 0.026, 0, 0, 0.004, black, 0.02, head);
      for (let i = 0; i < 6; i++) { const q = new THREE.Mesh(new THREE.SphereGeometry(0.007, 10, 8), mat(["#d2352b", "#ffc933", "#35c57e"][i % 3]!, 0.4)); q.position.set((i % 2 ? 1 : -1) * 0.038, 0.026 - Math.floor(i / 2) * 0.026, 0.019); head.add(q); }
      tube(0.02, 0.1, 0, h * 0.72, -d * 0.09, metal).rotation.x = Math.PI / 2 - 0.32;
      box(0.13, 0.13, 0.2, 0, h * 0.69, -d * 0.18, black, 0.018);
      box(w * 0.62, 0.02, 0.2, 0, 0.1, -d * 0.4, metal).rotation.x = 0.3;
      for (const x of [-0.12, 0, 0.12]) { box(0.02, 0.2, 0.014, x, 0.2, -d * 0.42, metal).rotation.x = -0.35; box(0.055, 0.085, 0.01, x, 0.28, -d * 0.445, metal, 0.004).rotation.x = -0.35; }
      return { group: g };
    }
    case "silla": {
      const seat = cloth(p.color);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2, r = Math.min(w, d) * 0.22;
        const l = box(0.034, 0.026, r * 2, Math.sin(a) * r, 0.065, Math.cos(a) * r, black);
        l.rotation.y = a;
        const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), black);
        wheel.position.set(Math.sin(a) * r * 2, 0.027, Math.cos(a) * r * 2);
        g.add(wheel);
      }
      tube(0.024, h * 0.36, 0, h * 0.26, 0, metal);
      box(w * 0.84, 0.085, d * 0.8, 0, h * 0.48, 0, seat, 0.04);
      const b = pivot(0, h * 0.52, -d * 0.36);
      b.rotation.x = -0.12;
      box(w * 0.74, h * 0.46, 0.065, 0, h * 0.26, 0, seat, 0.03, b);
      box(0.06, h * 0.2, 0.02, 0, 0, -0.04, black, 0.006, b);
      for (const x of [-1, 1]) { box(0.03, 0.17, 0.03, x * w * 0.42, h * 0.56, 0, black); box(0.055, 0.022, d * 0.42, x * w * 0.42, h * 0.65, 0, black, 0.01); }
      if (p.h >= 115) box(w * 0.5, h * 0.12, 0.06, 0, h * 0.6, 0.02, seat, 0.03, b); // cabecera
      return { group: g };
    }
    case "elevable": {
      const legs = mat("#eceef2", 0.45, 0.2), lh = h - 0.03;
      box(w, 0.025, d, 0, h - 0.0125, 0, mat(p.color, 0.45), 0.003);
      box(w + 0.002, 0.021, 0.003, 0, h - 0.0145, d / 2, wood("#a97c4e"), 0.001);
      for (const x of [-1, 1]) {
        const lx = x * (w / 2 - Math.min(0.36, w * 0.21));
        box(0.075, 0.03, d * 0.88, lx, 0.018, 0, legs, 0.008);
        box(0.085, lh * 0.52, 0.055, lx, lh * 0.26 + 0.02, 0, legs, 0.004);
        box(0.068, lh * 0.55, 0.042, lx, lh * 0.72, 0, legs, 0.004);
        box(0.05, 0.035, d * 0.72, lx, lh - 0.02, 0, legs, 0.006);
      }
      box(w * 0.6, 0.04, 0.05, 0, lh - 0.05, 0, legs, 0.006);
      return { group: g };
    }
    case "vidrio": {
      const steel = mat(p.color, 0.35, 0.7);
      const glass = new THREE.MeshStandardMaterial({ color: "#a9c9c4", transparent: true, opacity: 0.42, roughness: 0.06, metalness: 0.15 });
      box(w, 0.012, d, 0, h - 0.006, 0, glass, 0.004);
      for (const z of [-1, 1]) box(w * 0.96, 0.03, 0.03, 0, h - 0.028, z * (d / 2 - 0.04), steel, 0.004);
      for (const x of [-1, 1]) {
        box(0.03, 0.03, d - 0.08, x * w * 0.48, h - 0.028, 0, steel, 0.004);
        for (const z of [-1, 1]) { const l = box(0.034, h * 1.01, 0.034, x * w * 0.47, h * 0.49, z * d * 0.33, steel, 0.004); l.rotation.x = -z * 0.12; }
        box(0.026, 0.026, d * 0.72, x * w * 0.47, 0.2, 0, steel, 0.004);
      }
      box(w * 0.92, 0.026, 0.026, 0, 0.2, -d * 0.34, steel, 0.004);
      return { group: g };
    }
    case "repisa": {
      box(w, h, d, 0, h / 2, 0, wood(p.color), 0.006);
      for (const x of [-1, 1]) { box(0.022, 0.2, 0.012, x * w * 0.24, -0.1, -d / 2 + 0.008, black); box(0.022, 0.012, d * 0.8, x * w * 0.24, -0.007, -d * 0.08, black); const k = box(0.018, 0.2, 0.012, x * w * 0.24, -0.08, -d * 0.2, black); k.rotation.x = 0.85; }
      bottles({ w, d, box, tube }, at.items ?? [], h);
      return { group: g };
    }
    case "organizador": {
      // Escalonado: cajón abajo y compartimentos que se hacen menos profundos hacia arriba.
      const m1 = mat(p.color, 0.7), edge = mat("#b9905a", 0.6), brass = mat("#d9b45a", 0.35, 0.8), t = 0.006;
      const rows = Math.max(2, Math.round(h / 0.09)), rh = h / rows, cols = Math.max(2, Math.round(w / 0.1));
      const small = ["#e8ebf2", "#d2352b", "#ff9a3c", "#6e8fff", "#cfd6e6", "#35c57e"];
      for (let i = 0; i < rows; i++) {
        const dd = d * (1 - (i / rows) * 0.5), z = -d / 2 + dd / 2;
        if (i === 0) { box(w, rh, dd, 0, rh / 2, z, m1, 0.004); const k = new THREE.Mesh(new THREE.SphereGeometry(0.008, 14, 10), brass); k.position.set(0, rh / 2, d / 2 + 0.006); g.add(k); continue; }
        box(w, t, dd, 0, i * rh, z, edge, 0.001);
        for (let c = 0; c <= cols; c++) box(t, rh * 0.85, dd, -w / 2 + t / 2 + (c * (w - t)) / cols, i * rh + rh * 0.42, z, m1, 0.001);
        for (let c = 0; c < cols; c++) { const s = 0.02 + ((i * 7 + c * 5) % 4) * 0.006; box(w / cols * 0.5, s * 1.7, dd * 0.4, -w / 2 + ((c + 0.5) * w) / cols, i * rh + t + s * 0.85, z + dd * 0.15, mat(small[(i * 2 + c) % 6]!, 0.5), 0.005); }
      }
      box(w, h, t, 0, h / 2, -d / 2 + t / 2, m1, 0.001);
      return { group: g };
    }
    case "monitor": {
      const low = at.stands ? Math.min(0.12, h * 0.2) : 0;
      box(w, h - low, 0.022, 0, low + (h - low) / 2, 0.012, black, 0.006);
      box(w * 0.5, (h - low) * 0.5, 0.03, 0, low + (h - low) / 2, -0.012, black, 0.014);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.014, h - low - 0.016), p.color === "#0a0c12" ? mat("#0a0c12", 0.18, 0.2) : screenMaterial());
      s.position.set(0, low + (h - low) / 2 + 0.002, 0.0236);
      g.add(s);
      if (at.stands) { box(0.05, low + (h - low) * 0.35, 0.03, 0, (low + (h - low) * 0.35) / 2, -0.035, metal); box(Math.min(0.26, w * 0.4), 0.01, 0.17, 0, 0.005, 0, metal); }
      else { box(0.09, 0.09, 0.03, 0, h / 2, -0.04, metal); box(0.034, 0.034, 0.1, 0, h / 2, -0.09, metal); }
      return { group: g };
    }
    case "laptop": {
      const body = mat(p.color, 0.35, 0.6);
      box(w, 0.012, d, 0, 0.006, 0, body, 0.005);
      if (p.h < 10) { box(w * 0.98, 0.01, d * 0.98, 0, 0.018, 0, body, 0.004); return { group: g }; }
      box(w * 0.86, 0.002, d * 0.5, 0, 0.0125, -d * 0.12, black, 0.001);
      const lid = pivot(0, 0.012, -d / 2); lid.rotation.x = -0.25;
      box(w, h - 0.02, 0.008, 0, (h - 0.02) / 2, 0, body, 0.003, lid);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.04), mat("#0a0c12", 0.18, 0.2)); s.position.set(0, (h - 0.02) / 2, 0.0045); lid.add(s);
      return { group: g };
    }
    case "teclado": {
      const kw = w * 0.56;
      box(w * 0.94, 0.003, d * 0.86, 0, 0.0015, 0, cloth("#8b909c"), 0.001);
      box(kw, 0.018, 0.135, -w * 0.18, 0.012, -d * 0.08, mat(p.color, 0.5), 0.005);
      const keys = new THREE.InstancedMesh(new RoundedBoxGeometry(kw / 18, 0.007, 0.019, 1, 0.003), mat("#4a5164", 0.6), 75), m4 = new THREE.Matrix4();
      for (let i = 0; i < 75; i++) keys.setMatrixAt(i, m4.makeTranslation(-w * 0.18 + ((i % 15) - 7) * (kw / 15.6), 0.024, -d * 0.08 + (Math.floor(i / 15) - 2) * 0.024));
      g.add(keys);
      box(kw, 0.018, 0.06, -w * 0.18, 0.011, d * 0.24, cloth("#15171d"), 0.009);
      const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 12), black); mouse.scale.set(1, 0.6, 1.7); mouse.position.set(w * 0.3, 0.014, 0); g.add(mouse);
      return { group: g };
    }
    case "piano": {
      box(w, h * 0.7, d, 0, h * 0.35, 0, mat(p.color, 0.5), 0.006);
      const keys = 15, kw = (w * 0.94) / keys, ivory = mat("#f4f3ee", 0.4);
      for (let i = 0; i < keys; i++) { box(kw * 0.9, 0.008, d * 0.5, -w * 0.47 + (i + 0.5) * kw, h * 0.76, d * 0.2, ivory, 0.002); if (![2, 6].includes(i % 7) && i < keys - 1) box(kw * 0.5, 0.01, d * 0.3, -w * 0.47 + (i + 1) * kw, h * 0.86, d * 0.1, black, 0.002); }
      for (let i = 0; i < 4; i++) tube(0.007, 0.012, -w * 0.1 + i * 0.035, h * 0.8, -d * 0.3, metal);
      return { group: g };
    }
    case "pads": {
      box(w, h * 0.7, d, 0, h * 0.35, 0, mat(p.color, 0.5), 0.006);
      const white = new THREE.MeshStandardMaterial({ color: "#eef0f5", emissive: "#fff", emissiveIntensity: 0.25, roughness: 0.6 });
      const s = Math.min(w * 0.68, d * 0.94) / 4;
      for (let i = 0; i < 16; i++) box((w * 0.68) / 4 * 0.86, 0.008, s * 0.86, w * 0.14 + ((i % 4) - 1.5) * (w * 0.68) / 4, h * 0.76, (Math.floor(i / 4) - 1.5) * s, white, 0.003);
      for (let i = 0; i < 8; i++) tube(0.007, 0.014, -w * 0.41 + (i % 2) * 0.028, h * 0.8, (Math.floor(i / 2) - 1.5) * s, metal);
      return { group: g };
    }
    case "micro": {
      const arm = (y0: number, z0: number, y1: number, z1: number) => { const len = Math.hypot(y1 - y0, z1 - z0); const a = box(0.014, len, 0.014, 0, (y0 + y1) / 2, (z0 + z1) / 2, black, 0.004); a.rotation.x = Math.atan2(z1 - z0, y1 - y0); };
      tube(0.028, 0.03, 0, 0.015, -d * 0.45, black);
      arm(0.02, -d * 0.45, h * 0.95, -d * 0.1); arm(h * 0.95, -d * 0.1, h * 0.62, d * 0.32);
      const body = pivot(0, h * 0.58, d * 0.38); body.rotation.x = 1.2;
      tube(0.036, 0.09, 0, 0, 0, mat(p.color, 0.35), body);
      const top = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.05, 8, 24), mat("#a7abb4", 0.4, 0.7)); top.position.y = 0.075; body.add(top);
      return { group: g };
    }
    case "bocina": {
      box(w, h, d, 0, h / 2, 0, mat(p.color, 0.5), 0.02);
      const cone = (r: number, y: number) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.6, 0.012, 32), mat("#33363f", 0.6)); q.rotation.x = Math.PI / 2; q.position.set(0, y, d / 2 + 0.001); g.add(q); const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.004, 8, 40), metal); ring.position.set(0, y, d / 2 + 0.005); g.add(ring); };
      if (h >= 0.4) {
        // De estéreo: dos conos grandes y la trompeta en medio.
        for (const y of [0.24, 0.77]) cone(w * 0.42, h * y);
        box(w * 0.8, h * 0.14, 0.02, 0, h * 0.505, d / 2, metal, 0.006);
        box(w * 0.62, h * 0.09, 0.02, 0, h * 0.505, d / 2 + 0.004, black, 0.006);
        return { group: g };
      }
      cone(Math.min(w, h) * 0.36, h * 0.42);
      if (h > w * 1.3) cone(w * 0.14, h * 0.82);
      return { group: g };
    }
    case "pizarron": {
      const [c, x] = canvas(768, Math.round((768 * h) / w)), r = random(17);
      x.fillStyle = "#fbfcfe"; x.fillRect(0, 0, c.width, c.height); x.lineCap = "round"; x.lineWidth = 5;
      for (let i = 0; i < 46; i++) {
        const u = 60 + (i % 9) * 74 + r() * 14, v = 60 + Math.floor(i / 9) * (c.height - 110) / 5 + r() * 10;
        x.strokeStyle = i < 3 ? "#3aa76a" : i % 11 === 5 ? "#c8463c" : "#4a6ea8";
        x.beginPath(); x.moveTo(u, v);
        for (let k = 0; k < 4; k++) x.lineTo(u + r() * 42, v + (r() - 0.3) * 38);
        x.stroke();
      }
      box(w, h, d * 0.6, 0, h / 2, 0, metal, 0.004);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.03, h - 0.03), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.25 }));
      face.position.set(0, h / 2, d * 0.3 + 0.002); g.add(face);
      box(0.2, 0.012, 0.04, w * 0.18, 0.004, d * 0.3 + 0.02, metal); box(0.1, 0.022, 0.025, w * 0.16, 0.02, d * 0.3 + 0.02, wood("#c98f4a"));
      return { group: g };
    }
    case "cortina": {
      const leafy = new THREE.Color(p.color).getHSL({ h: 0, s: 0, l: 0 }).s > 0.3;
      const fabric = leafy ? new THREE.MeshStandardMaterial({ map: leafTexture(p.color), roughness: 0.95 }) : cloth(p.color);
      fabric.side = THREE.DoubleSide;
      const folds = Math.max(4, Math.round(w / 0.13));
      const geo = new THREE.PlaneGeometry(w, h, folds * 8, 6), v = geo.getAttribute("position"), uv = geo.getAttribute("uv");
      for (let i = 0; i < v.count; i++) { const u = v.getX(i) / w + 0.5; v.setZ(i, Math.sin(u * Math.PI * 2 * folds) * d * 0.4 + Math.sin(u * 19 + v.getY(i) * 2) * 0.008); if (leafy) uv.setXY(i, u * w * 1.5, ((v.getY(i) + h / 2) * 1.5)); }
      geo.computeVertexNormals();
      const c = new THREE.Mesh(geo, fabric); c.position.y = h / 2; g.add(c);
      tube(0.011, w + 0.06, 0, h - 0.02, 0, metal).rotation.z = Math.PI / 2;
      return { group: g };
    }
    case "caminadora": {
      // Parada si es más alta que honda; acostada si no.
      const up = h > d, long = up ? h : d, thick = up ? d : h;
      const o = pivot(0, up ? 0 : thick / 2, up ? 0 : long / 2);
      if (!up) o.rotation.x = -Math.PI / 2;
      const shell = mat(p.color, 0.45, 0.2), belt = cloth("#2a2c33");
      box(w * 0.9, long * 0.98, thick * 0.5, 0, long / 2, 0, shell, 0.012, o);
      box(w * 0.72, long * 0.8, 0.006, 0, long * 0.46, thick * 0.26, belt, 0.002, o);
      for (const x of [-1, 1]) box(w * 0.08, long * 0.84, thick * 0.6, x * w * 0.43, long * 0.46, 0, mat("#4a4e58", 0.4, 0.4), 0.008, o);
      box(w, long * 0.13, thick, 0, long * 0.93, 0, shell, 0.03, o);
      box(w * 0.3, long * 0.025, 0.004, 0, long * 0.93, thick * 0.5, new THREE.MeshStandardMaterial({ color: "#0c1018", emissive: "#ff5a4d", emissiveIntensity: 0.35 }), 0.002, o);
      for (const x of [-1, 1]) { const q = tube(0.028, 0.03, x * w * 0.4, long * 0.985, -thick * 0.2, black, o); q.rotation.z = Math.PI / 2; }
      return { group: g };
    }
    case "carrete": {
      const r = h / 2, side = mat("#e6e4da", 0.6);
      for (const z of [-1, 1]) { const q = tube(r, 0.005, 0, r, z * d * 0.45, side); q.rotation.x = Math.PI / 2; }
      tube(r * 0.82, d * 0.86, 0, r, 0, mat(p.color, 0.35)).rotation.x = Math.PI / 2;
      return { group: g };
    }
    case "pc": {
      const c = mat(p.color, 0.4, 0.4);
      box(w, h, d, 0, h / 2, 0, c, 0.012);
      const glow = new THREE.MeshStandardMaterial({ color: "#6e8fff", emissive: "#6e8fff", emissiveIntensity: 1.6 });
      for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, h / 3) * 0.36, 0.005, 8, 36), glow); f.position.set(0, h * (0.2 + i * 0.3), d / 2 + 0.002); g.add(f); }
      return { group: g };
    }
    case "tele": {
      box(w, h, d * 0.6, 0, h / 2, 0, black, 0.008);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.02), screenMaterial());
      s.position.set(0, h / 2, d * 0.3 + 0.001);
      g.add(s);
      return { group: g };
    }
    case "impresora": {
      const c = mat(p.color, 0.45), t = w * 0.09;
      box(w, h * 0.14, d, 0, h * 0.07, 0, c, 0.012);
      const mini = p.w < 36; // de un solo poste
      for (const x of mini ? [-1] : [-1, 1]) box(mini ? t * 1.7 : t, h * 0.86, mini ? t * 1.7 : t, x * (w / 2 - t / 2), h * 0.55, -d * 0.2, c, 0.008);
      if (!mini) box(w, t, t, 0, h - t / 2, -d * 0.2, c, 0.008);
      box(w - t * 2, t * (mini ? 0.9 : 0.5), t * 0.6, 0, h * 0.56, -d * 0.2, metal);
      box(t * 1.6, t * 2, t * 1.5, w * 0.08, h * 0.55, -d * 0.12, black, 0.008);
      box(w * 0.7, 0.008, d * 0.66, 0, h * 0.18, 0.01, mat("#c9a24a", 0.6), 0.002);
      const print = new THREE.Mesh(new THREE.TorusKnotGeometry(w * 0.09, w * 0.03, 64, 10), mat("#35c57e", 0.5));
      print.position.set(w * 0.06, h * 0.33, 0.02);
      g.add(print);
      return { group: g };
    }
    case "consola": {
      box(w, h, d, 0, h / 2, 0, black, 0.008);
      const pad = (c: string) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.7 });
      for (const s of [-1, 1]) {
        tube(d * 0.27, 0.012, s * w * 0.29, h + 0.005, -d * 0.06, metal);
        tube(d * 0.23, 0.015, s * w * 0.29, h + 0.007, -d * 0.06, mat("#2b3346", 0.35));
        for (let i = 0; i < 8; i++) box(w * 0.042, 0.005, d * 0.065, s * w * 0.29 + ((i % 4) - 1.5) * w * 0.052, h + 0.002, d * (0.3 + Math.floor(i / 4) * 0.09), pad(["#6e8fff", "#d2352b", "#ffc933", "#35c57e"][i % 4]!), 0.002);
        for (let i = 0; i < 4; i++) tube(0.008, 0.014, s * w * 0.045, h + 0.007, -d * 0.36 + i * d * 0.13, metal);
      }
      box(w * 0.14, 0.004, 0.006, 0, h + 0.002, d * 0.34, metal);
      return { group: g };
    }
    case "planta": {
      const pot = mat("#c8a07a", 0.85), ph = Math.min(0.24, h * 0.32), r = w * 0.36;
      tube(r * 0.75, ph, 0, ph / 2, 0, pot, g, r);
      tube(r * 0.92, 0.01, 0, ph - 0.012, 0, mat("#3a2a1e", 1));
      const leaf = mat(p.color, 0.6);
      leaf.side = THREE.DoubleSide;
      const rnd = random(5);
      for (let i = 0; i < 17; i++) {
        const len = (h - ph) * (0.55 + rnd() * 0.5), wide = 0.035 + rnd() * 0.03;
        const geo = new THREE.PlaneGeometry(wide, len, 2, 8);
        const v = geo.getAttribute("position");
        const bend = 0.25 + rnd() * 0.75;
        for (let k = 0; k < v.count; k++) {
          const u = v.getY(k) / len + 0.5;
          v.setXYZ(k, v.getX(k) * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.08)) * 2 * 0.8, u * len * (1 - bend * 0.35 * u), bend * u * u * len * 0.75 + Math.abs(v.getX(k)) * 0.35);
        }
        geo.computeVertexNormals();
        const l = new THREE.Mesh(geo, leaf);
        l.position.y = ph - 0.015;
        l.rotation.y = i * 2.4;
        g.add(l);
      }
      return { group: g };
    }
    case "tapete": {
      box(w, 0.012, d, 0, 0.006, 0, cloth(p.color), 0.005);
      const light = cloth(tint(p.color, 0.24));
      for (const s of [-1, 1]) { box(w * 0.9, 0.002, 0.03, 0, 0.0125, s * d * 0.38, light, 0.001); box(0.03, 0.002, d * 0.76, s * w * 0.44, 0.0125, 0, light, 0.001); }
      return { group: g };
    }
    case "puerta": {
      if (new THREE.Color(p.color).getHSL({ h: 0, s: 0, l: 0 }).l > 0.7) {
        // Aluminio blanco: vidrios esmerilados arriba, lámina acanalada abajo.
        const alu = mat("#f1f3f6", 0.45, 0.15), pane = mat("#a9645c", 0.3);
        box(w, h, d * 0.4, 0, h / 2, 0, alu, 0.004);
        for (const s of [-1, 1]) {
          for (const y of [0.58, 0.83]) box(w * 0.41, h * 0.22, d * 0.5, s * w * 0.225, h * y, 0, pane, 0.004);
          box(0.05, h + 0.03, d * 1.2, s * (w / 2 + 0.02), h / 2 + 0.015, 0, alu);
        }
        for (let i = 0; i < 6; i++) box(0.008, h * 0.4, d * 0.52, -w * 0.4 + i * w * 0.16, h * 0.23, 0, mat("#cfd4dc", 0.5), 0.002);
        box(w + 0.09, 0.05, d * 1.2, 0, h + 0.02, 0, alu);
        for (const s of [-1, 1]) box(0.02, 0.12, 0.03, w * 0.44, h * 0.47, s * d * 0.35, metal);
        return { group: g };
      }
      const main = wood(p.color), panel = wood(tint(p.color, -0.07)), trim = mat("#f4f5f9", 0.7);
      box(w, h, d * 0.7, 0, h / 2, 0, main, 0.004);
      for (const [y, ph] of [[0.72, 0.4], [0.27, 0.38]] as const) box(w * 0.74, h * ph, d * 0.74, 0, h * y, 0, panel, 0.012);
      for (const s of [-1, 1]) box(0.06, h + 0.05, d * 1.5, s * (w / 2 + 0.03), h / 2 + 0.025, 0, trim);
      box(w + 0.12, 0.06, d * 1.5, 0, h + 0.03, 0, trim);
      for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 14), metal); k.position.set(w * 0.41, h * 0.47, s * (d * 0.35 + 0.04)); g.add(k); }
      return { group: g };
    }
    case "ventana": {
      const frame = mat("#f7f8fb", 0.55);
      const glass = new THREE.MeshStandardMaterial({ color: "#dcecff", transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1 });
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06), glass);
      pane.position.y = h / 2;
      pane.userData.plain = true;
      g.add(pane);
      for (const x of [-1, 0, 1]) box(x ? 0.045 : 0.03, h, d, x * (w / 2 - 0.02), h / 2, 0, frame);
      for (const y of [0.02, h - 0.02]) box(w, 0.045, d, 0, y, 0, frame);
      box(w + 0.1, 0.025, d + 0.1, 0, -0.012, 0.04, frame);
      if (w < 0.6) { for (const y of [0.25, 0.5, 0.75]) box(w - 0.04, 0.018, d * 0.5, 0, h * y, 0, frame); return { group: g }; } // persiana de vidrio, sin cortina
      // Cortinas con pliegues, abiertas a los lados.
      const rod = tube(0.011, w + 0.36, 0, h + 0.1, d / 2 + 0.07, black);
      rod.rotation.z = Math.PI / 2;
      const fabric = cloth("#e9e4d8");
      fabric.side = THREE.DoubleSide;
      for (const s of [-1, 1]) {
        const cw = 0.24, ch = h + 0.3;
        const geo = new THREE.PlaneGeometry(cw, ch, 36, 1);
        const v = geo.getAttribute("position");
        for (let i = 0; i < v.count; i++) v.setZ(i, Math.sin((v.getX(i) / cw) * Math.PI * 9) * 0.02);
        geo.computeVertexNormals();
        const c = new THREE.Mesh(geo, fabric);
        c.position.set(s * (w / 2 + 0.04), h + 0.1 - ch / 2, d / 2 + 0.07);
        g.add(c);
      }
      return { group: g };
    }
    default:
      box(w, h, d, 0, h / 2, 0, wood(p.color), 0.014);
      return { group: g };
  }
}

/** Miniaturas de lo que hay adentro: cables enrollados, pilas, herramientas… según el nombre. */
function fill(parent: THREE.Object3D, names: string[], w: number, d: number, y: number, h: number): THREE.Group {
  const to = new THREE.Group();
  parent.add(to);
  const list = names.slice(0, 9);
  if (!list.length) return to;
  const cols = Math.ceil(Math.sqrt(list.length * (w / d))), rows = Math.ceil(list.length / cols);
  const cw = w / cols, cd = d / rows, s = Math.min(cw, cd, h * 1.7) * 1.18;
  const hues = ["#1d2331", "#e8ebf2", "#6e8fff", "#d2352b", "#ffc933", "#35c57e", "#8790a2"];
  list.forEach((name, i) => {
    const o = new THREE.Group();
    const color = hues[(name.length + i) % hues.length]!;
    const m = mat(color, 0.5);
    const add = (geo: THREE.BufferGeometry, px = 0, py = 0, pz = 0, mm: THREE.Material = m) => { const q = new THREE.Mesh(geo, mm); q.position.set(px, py, pz); o.add(q); return q; };
    if (/cable|extensi|cord/i.test(name)) {
      for (let k = 0; k < 3; k++) add(new THREE.TorusGeometry(s * (0.36 - k * 0.03), s * 0.045, 8, 28), k * s * 0.02, s * (0.06 + k * 0.08), 0).rotation.x = Math.PI / 2 + k * 0.05;
      for (const q of [-1, 1]) add(new THREE.BoxGeometry(s * 0.13, s * 0.09, s * 0.2), q * s * 0.1, s * 0.3, s * 0.05, mat("#8d96a8", 0.4));
    } else if (/pila|bater/i.test(name)) {
      for (let k = 0; k < 4; k++) { add(new THREE.CylinderGeometry(s * 0.09, s * 0.09, s * 0.62, 14), (k - 1.5) * s * 0.2, s * 0.1).rotation.x = Math.PI / 2; add(new THREE.CylinderGeometry(s * 0.092, s * 0.092, s * 0.16, 14), (k - 1.5) * s * 0.2, s * 0.1, s * 0.24, mat("#c98f4a", 0.35, 0.6)).rotation.x = Math.PI / 2; }
    } else if (/cinta|filamento|carrete/i.test(name)) add(new THREE.TorusGeometry(s * 0.25, s * 0.13, 12, 30), 0, s * 0.13).rotation.x = Math.PI / 2;
    else if (/desarmador|broch|broca|marti|pinza|llave|caut/i.test(name)) {
      add(new THREE.CylinderGeometry(s * 0.09, s * 0.075, s * 0.4, 14), 0, s * 0.1, s * 0.22).rotation.x = Math.PI / 2;
      add(new THREE.CylinderGeometry(s * 0.03, s * 0.03, s * 0.5, 10), 0, s * 0.1, -s * 0.2, mat("#b9c0cf", 0.3, 0.8)).rotation.x = Math.PI / 2;
      o.rotation.y = 0.35 * (i % 2 ? 1 : -1);
    } else if (/document|pasaporte|garant|factura|libr|manual/i.test(name)) for (let k = 0; k < 3; k++) add(new RoundedBoxGeometry(s * 0.68, s * 0.05, s * 0.86, 1, 0.002), 0, s * (0.03 + k * 0.06), 0, mat(hues[(i + k * 2) % hues.length]!, 0.8)).rotation.y = (k - 1) * 0.07;
    else if (/tornillo|taquete|boquilla|conector/i.test(name)) { const r = random(i + 3); for (let k = 0; k < 16; k++) { const q = add(new THREE.CylinderGeometry(s * 0.022, s * 0.022, s * 0.16, 6), (r() - 0.5) * s * 0.6, s * (0.03 + r() * 0.07), (r() - 0.5) * s * 0.6, mat("#b9c0cf", 0.35, 0.7)); q.rotation.set(Math.PI / 2, 0, r() * 6); } }
    else if (/cobija|chamarra|bufanda|guante|ropa|colch/i.test(name)) for (let k = 0; k < 2; k++) add(new RoundedBoxGeometry(s * 0.84, s * 0.18, s * 0.8, 3, s * 0.07), 0, s * (0.1 + k * 0.17), 0, cloth(hues[(i + k) % hues.length]!));
    else { add(new RoundedBoxGeometry(s * 0.56, s * 0.24, s * 0.66, 2, s * 0.05), 0, s * 0.12, 0); add(new RoundedBoxGeometry(s * 0.3, s * 0.02, s * 0.3, 1, s * 0.01), 0, s * 0.245, 0, mat("#c5ccda", 0.5)); }
    o.position.set(-w / 2 + ((i % cols) + 0.5) * cw, y, -d / 2 + (Math.floor(i / cols) + 0.5) * cd);
    to.add(o);
  });
  return to;
}

const leaves = new Map<string, THREE.Texture>();
/** Tela clara con hojas grandes del color dado. */
function leafTexture(color: string) {
  const found = leaves.get(color);
  if (found) return found;
  const [c, x] = canvas(512, 512), r = random(41);
  x.fillStyle = "#f1ece0"; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 30; i++) {
    const u = r() * 512, v = r() * 512, s = 34 + r() * 26, a = r() * 6.28, tone = tint(color, (r() - 0.4) * 0.22);
    for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
      x.save(); x.translate(u + dx, v + dy); x.rotate(a); x.globalAlpha = 0.72;
      x.fillStyle = tone; x.beginPath(); x.moveTo(-s, 0); x.quadraticCurveTo(-s * 0.1, -s * 0.85, s, 0); x.quadraticCurveTo(-s * 0.1, s * 0.85, -s, 0); x.fill();
      x.strokeStyle = "rgba(90,62,24,.6)"; x.lineWidth = 2; x.beginPath(); x.moveTo(-s * 1.25, 0); x.lineTo(s * 0.9, 0); x.stroke(); x.restore();
    }
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.userData.shared = true;
  leaves.set(color, t);
  return t;
}

let desktop: THREE.Texture | null = null;
function screenMaterial() {
  if (!desktop) {
    const [c, x] = canvas(256, 144);
    const g = x.createLinearGradient(0, 0, 256, 144);
    g.addColorStop(0, "#1b2f73");
    g.addColorStop(0.6, "#5a4fb0");
    g.addColorStop(1, "#e58a6a");
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 144);
    x.fillStyle = "rgba(10,14,28,.72)";
    x.fillRect(18, 16, 128, 84);
    x.fillRect(158, 30, 80, 58);
    ["#6e8fff", "#ffc933", "#35c57e", "#cfd6e6", "#6e8fff", "#cfd6e6"].forEach((k, i) => { x.fillStyle = k; x.fillRect(28 + (i % 2) * 8, 28 + i * 11, 40 + ((i * 29) % 60), 4); });
    x.fillStyle = "rgba(255,255,255,.75)";
    x.fillRect(78, 130, 100, 7);
    desktop = tex(c);
    desktop.userData.shared = true;
  }
  return new THREE.MeshStandardMaterial({ color: "#000", emissive: "#fff", emissiveMap: desktop, emissiveIntensity: 0.75, roughness: 0.25 });
}

function labelTexture(name: string, ratio: number) {
  const W = 512, H = Math.round(W / ratio);
  const [c, x] = canvas(W, H);
  x.fillStyle = "#fbfaf6";
  x.fillRect(0, 0, W, H);
  x.strokeStyle = "rgba(20,26,43,.18)";
  x.lineWidth = 6;
  x.strokeRect(9, 9, W - 18, H - 18);
  x.fillStyle = "#141a2b";
  x.textAlign = "center";
  x.textBaseline = "middle";
  const short = name.replace(/^caja (de|del) /i, "");
  const words = (short.charAt(0).toUpperCase() + short.slice(1)).split(" ");
  let size = 104, lines: string[] = [];
  for (; size > 26; size -= 6) {
    x.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    lines = [];
    for (const w of words) {
      const cur = lines.at(-1);
      if (cur !== undefined && x.measureText(`${cur} ${w}`).width < W - 60) lines[lines.length - 1] = `${cur} ${w}`;
      else lines.push(w);
    }
    if (lines.length * size < H - 30 && lines.every((l) => x.measureText(l).width < W - 44)) break;
  }
  lines.forEach((l, i) => x.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 0.98));
  return tex(c);
}
