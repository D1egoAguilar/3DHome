import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Item } from "@/domain/casa";
import { mat, random } from "./furniture";

/** Lo que se dibuja de una cosa: su nombre decide la forma, "dónde exactamente" decide el hueco. */
export type Thing = Pick<Item, "name" | "qty" | "spot">;
/** Un hueco donde caben cosas. `at` = centro del piso del hueco, en metros. */
export interface Slot { test: RegExp; at: [number, number, number]; w: number; d: number; h: number; rows?: number; /** Pueden encimarse, como tijeras en un bote. */ loose?: boolean }

export const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const COLORS: [RegExp, string][] = [[/roj/, "#d2302a"], [/azul/, "#2f55b8"], [/verde/, "#3f9a57"], [/naranja/, "#f47a1c"], [/amarill/, "#f0c02e"], [/morad|lila/, "#8b5cd6"], [/rosa/, "#ef7fae"], [/blanc/, "#f1f2f4"], [/negr/, "#1b1d23"], [/gris|plata|metal/, "#aab0ba"], [/transparente|crista/, "#dfe6ea"], [/madera/, "#b98a5b"]];
export const colorOf = (n: string, other: string) => COLORS.find(([r]) => r.test(n))?.[1] ?? other;

/** Un material que no se pinta de amarillo al resaltar el mueble: lo que guarda conserva su color. */
export function quiet<T extends THREE.Material>(m: T): T { m.userData.quiet = true; return m; }

/** Dibuja cada cosa dentro de su hueco. Las piezas del mismo material se juntan después, así que cuesta poco. */
export function arrange(to: THREE.Object3D, items: Thing[], slots: Slot[]) {
  const mats = new Map<string, THREE.Material>();
  const m = (c: string, r = 0.5, k = 0) => { const id = `${c}${r}${k}`; let q = mats.get(id); if (!q) mats.set(id, (q = quiet(mat(c, r, k)))); return q; };
  const steel = m("#c3c8d0", 0.3, 0.8);
  const groups = slots.map((s) => ({ s, list: [] as Thing[] }));
  for (const i of items) {
    const where = plain(i.spot ?? "");
    const g = groups.find((q) => q.s.test.test(where));
    if (g) g.list.push(i);
  }
  for (const { s, list } of groups) {
    const parts = list.flatMap((i) => draw(plain(i.name), Math.min(i.qty, 4)));
    if (!parts.length) continue;
    // Dos baterías planas se enciman, como en la vida real.
    const flat = parts.filter((p) => p.stack), rest = parts.filter((p) => !p.stack);
    const cells = [...(flat.length ? [flat] : []), ...rest.map((p) => [p])];
    const rows = Math.min(s.rows ?? 1, cells.length), cols = Math.ceil(cells.length / rows);
    cells.forEach((cell, n) => {
      const row = Math.floor(n / cols), inRow = Math.min(cols, cells.length - row * cols), cw = s.w / inRow;
      let y = s.at[1];
      for (const p of cell) {
        const k = Math.min(1, s.loose ? 1 : (cw * 0.96) / p.w, s.h / p.h, s.loose ? 1 : ((s.d / rows) * (rows > 1 ? 1.15 : 1)) / p.d);
        p.o.scale.setScalar(k);
        p.o.position.set(s.at[0] - s.w / 2 + (n - row * cols + 0.5) * cw, y, s.at[2] + (rows === 1 ? (s.loose ? ((n % 3) - 1) * 0.013 : 0) : (row - (rows - 1) / 2) * (s.d / rows)));
        y += p.h * k;
        bake(p.o, to);
      }
    });
  }

  interface Part { o: THREE.Group; w: number; h: number; d: number; stack?: boolean }
  function draw(n: string, qty: number): Part[] {
    const o = new THREE.Group();
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, mm: THREE.Material, r = 0.002) => { const q = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mm); q.position.set(x, y, z); o.add(q); return q; };
    const rod = (r: number, len: number, x: number, y: number, z: number, mm: THREE.Material, r2 = r) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, 14), mm); q.position.set(x, y, z); o.add(q); return q; };
    const lying = (r: number, len: number, x: number, y: number, z: number, mm: THREE.Material, r2 = r) => { const q = rod(r, len, x, y, z, mm, r2); q.rotation.z = Math.PI / 2; return q; };
    const ring = (R: number, r: number, x: number, y: number, z: number, mm: THREE.Material) => { const q = new THREE.Mesh(new THREE.TorusGeometry(R, r, 8, 22), mm); q.position.set(x, y, z); o.add(q); return q; };
    const ball = (r: number, x: number, y: number, z: number, mm: THREE.Material, sx = 1, sy = 1, sz = 1) => { const q = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mm); q.scale.set(sx, sy, sz); q.position.set(x, y, z); o.add(q); return q; };
    const one = (w: number, h: number, d: number, stack = false): Part[] => [{ o, w, h, d, stack }];
    const each = (name: (i: number) => string): Part[] => Array.from({ length: qty }, (_, i) => draw(name(i), 1)).flat();

    if (/tijera/.test(n)) {
      const c = m(colorOf(n, "#1b1d23"), 0.35);
      for (const s of [-1, 1]) { const q = ring(0.0125, 0.0036, s * 0.013, 0.148, 0, c); q.scale.y = 1.35; box(0.007, 0.03, 0.004, s * 0.007, 0.12, 0, c); const b = box(0.008, 0.1, 0.0018, s * 0.002, 0.055, s * 0.001, steel, 0.0008); b.rotation.z = s * 0.05; }
      return one(0.054, 0.17, 0.012);
    }
    if (/vernier|calibrador/.test(n)) {
      const c = m("#e2d9b8", 0.5);
      box(0.013, 0.17, 0.004, 0, 0.085, 0, c); box(0.05, 0.012, 0.004, -0.014, 0.166, 0, c); box(0.018, 0.026, 0.006, 0, 0.142, 0.001, c); box(0.034, 0.008, 0.004, -0.014, 0.15, 0, c);
      rod(0.0045, 0.004, -0.012, 0.128, 0.003, steel).rotation.x = Math.PI / 2;
      for (let i = 0; i < 12; i++) box(0.006, 0.0008, 0.0006, 0.002, 0.02 + i * 0.008, 0.0023, m("#3a3a34"), 0.0002);
      return one(0.056, 0.172, 0.012);
    }
    if (/quitagrapa/.test(n)) {
      if (qty > 1) return each((i) => `quitagrapa ${i ? "negro" : "azul"}`);
      const c = m(colorOf(n, "#4d76c9"), 0.4);
      for (const s of [-1, 1]) { const a = box(0.012, 0.034, 0.02, s * 0.017, 0.02, 0, c, 0.005); a.rotation.z = -s * 0.25; const b = box(0.004, 0.036, 0.014, s * 0.009, 0.026, 0, steel, 0.0015); b.rotation.z = s * 0.35; }
      return one(0.054, 0.045, 0.022);
    }
    if (/nota|post.?it/.test(n)) { box(0.05, 0.05, 0.007, 0, 0.026, 0, m(/verde/.test(n) ? "#bfe3b4" : colorOf(n, "#f7e36b"), 0.9), 0.001).rotation.x = -0.12; return one(0.052, 0.052, 0.014); }
    if (/power ?bank/.test(n)) {
      const w = /blanc/.test(n), c = m(colorOf(n, "#1b1d23"), 0.45);
      box(0.068, 0.015, 0.115, 0, 0.0078, 0, c, 0.006);
      for (const x of [-0.02, 0, 0.02]) box(x ? 0.013 : 0.008, 0.005, 0.002, x, 0.0078, 0.0575, m(w ? "#c2452e" : "#5a606c", 0.4), 0.0005);
      return one(0.07, 0.0158, 0.118, true);
    }
    if (/engrapadora/.test(n)) {
      const c = m(colorOf(n, "#f47a1c"), 0.35);
      box(0.03, 0.007, 0.11, 0, 0.004, 0, steel, 0.003); box(0.02, 0.014, 0.1, 0, 0.026, -0.004, m("#3a3f4a", 0.4, 0.5), 0.003).rotation.x = -0.1; box(0.034, 0.026, 0.104, 0, 0.046, -0.004, c, 0.012).rotation.x = -0.12; box(0.02, 0.024, 0.02, 0, 0.018, -0.042, m("#3a3f4a", 0.4, 0.5));
      return one(0.038, 0.064, 0.114);
    }
    if (/grapa/.test(n)) { box(0.012, 0.006, 0.08, 0, 0.003, 0, steel, 0.0008); return one(0.016, 0.007, 0.082); }
    if (/tigre|jirafa|muneco|juguete/.test(n)) {
      const a = m("#a8662f", 0.6), b = m("#2c1b12", 0.6), c = m("#c89558", 0.6);
      rod(0.02, 0.034, 0, 0.017, 0, m("#bd8350", 0.6));
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) { ball(0.0048, x * 0.007, 0.038, z * 0.009, c); rod(0.0026, 0.016, x * 0.006, 0.049, z * 0.007, a); }
      ball(0.009, 0, 0.06, 0, a, 0.85, 0.9, 1.3); ring(0.0078, 0.0014, 0, 0.06, 0.003, b); ring(0.0078, 0.0014, 0, 0.06, -0.003, b);
      rod(0.003, 0.012, 0, 0.07, 0.006, a); ball(0.0088, 0, 0.081, 0.008, a); for (const s of [-1, 1]) { ball(0.0024, s * 0.004, 0.084, 0.0155, m("#fbf7ea")); ball(0.003, s * 0.006, 0.089, 0.006, b); }
      return one(0.042, 0.093, 0.042);
    }
    if (/figura|halo|spartan/.test(n)) {
      // Muñequito genérico sentado, sin copiar a nadie.
      const c = m(/roja/.test(n) ? "#c7302a" : "#5f7340", 0.55), k = m("#2a2d33", 0.6);
      rod(0.0085, 0.02, 0, 0.018, -0.004, c, 0.0105); ball(0.0085, 0, 0.037, -0.003, c); box(0.011, 0.005, 0.004, 0, 0.037, 0.0045, m("#d8a93a", 0.25, 0.5), 0.0018);
      for (const s of [-1, 1]) { const l = rod(0.0042, 0.02, s * 0.008, 0.006, 0.01, c); l.rotation.x = 1.45; box(0.008, 0.009, 0.005, s * 0.009, 0.006, 0.021, k); const a = rod(0.0034, 0.018, s * 0.0135, 0.019, 0.001, c); a.rotation.z = s * 0.35; }
      return one(0.042, 0.047, 0.036);
    }
    if (/lingote/.test(n)) { const c = m("#b9ab84", 0.35, 0.7); ball(0.02, 0, 0.011, 0, c, 1.05, 0.5, 0.62); ball(0.011, 0, 0.017, 0, c, 1, 0.8, 0.9); return one(0.044, 0.026, 0.028); }
    if (/terminal|mercado pago/.test(n)) {
      box(0.07, 0.018, 0.1, 0, 0.009, 0, m("#1f95d2", 0.45), 0.006); box(0.05, 0.002, 0.03, 0, 0.0185, -0.028, m("#15242c", 0.2), 0.001);
      for (let i = 0; i < 12; i++) { const q = rod(0.0052, 0.003, ((i % 3) - 1) * 0.017, 0.019, -0.001 + Math.floor(i / 3) * 0.013, m(i < 9 ? "#1b1d23" : ["#d8423a", "#f0c02e", "#35a35c"][i - 9]!)); q.updateMatrix(); }
      return one(0.074, 0.021, 0.104);
    }
    if (/lector de tarjetas kiwi|kiwi/.test(n)) { box(0.062, 0.016, 0.062, 0, 0.008, 0, m("#1b1d23"), 0.004); box(0.06, 0.007, 0.06, 0, 0.0165, 0, m("#7cc22a", 0.4), 0.003); return one(0.066, 0.021, 0.066); }
    if (/tarjetas? de/.test(n)) { for (let i = 0; i < 3; i++) box(0.08, 0.0012, 0.048, i * 0.002, 0.001 + i * 0.0015, 0, m(i === 1 ? "#c9302c" : "#f4f1ea", 0.8), 0.0004).rotation.y = (i - 1) * 0.12; return one(0.09, 0.006, 0.056); }
    if (/shokz|estuche/.test(n)) { box(0.045, 0.02, 0.028, 0, 0.011, 0, m("#1b1d23", 0.6), 0.008); const q = ring(0.016, 0.0018, -0.026, 0.003, 0, m("#1b1d23", 0.6)); q.rotation.x = Math.PI / 2; return one(0.07, 0.023, 0.04); }
    if (/bolsit/.test(n)) { box(0.045, 0.004, 0.034, 0, 0.0025, 0, m("#ccd2d8", 0.25), 0.0015); const r = random(n.length + 5); for (let i = 0; i < 7; i++) ball(0.0024, (r() - 0.5) * 0.034, 0.0055, (r() - 0.5) * 0.024, m(["#7fb7b0", "#8a8f99", "#d9a5b0"][i % 3]!)); return one(0.048, 0.009, 0.036); }
    if (/grasa|pasta termica/.test(n)) {
      return Array.from({ length: qty }, (_, i) => { const g = new THREE.Group(), white = m("#eff1f3", 0.5);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.011, 0.052, 16), white); body.scale.x = 1.15; body.position.y = 0.032; g.add(body);
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.008, 0.003), white); top.position.y = 0.06; g.add(top);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 12), m("#1b1d23")); cap.position.y = 0.005; g.add(cap);
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.0034), m("#1b1d23")); band.position.y = 0.058; g.add(band);
        const w = new THREE.Group(); g.rotation.z = i % 2 ? 0.22 : -0.22; w.add(g); return { o: w, w: 0.036, h: 0.066, d: 0.024 }; });
    }
    if (/jeringa/.test(n)) { const c = m("#eef1f3", 0.3); const q = new THREE.Group(); q.add(rod(0.0075, 0.05, 0, 0.028, 0, c), rod(0.0024, 0.03, 0, 0.066, 0, c), rod(0.0095, 0.003, 0, 0.081, 0, c), box(0.03, 0.003, 0.012, 0, 0.053, 0, m("#cfdbe4", 0.3))); q.rotation.z = 0.12; o.add(q); return one(0.036, 0.084, 0.02); }
    if (/cajitas? .*(sd|memoria)/.test(n)) { if (qty > 1) return each((i) => `cajita sd ${i ? "negra" : "blanca"}`); const c = colorOf(n, "#f1f2f4"); box(0.036, 0.028, 0.034, 0, 0.0142, 0, m(c, 0.55), 0.002); box(0.037, 0.014, 0.035, 0, 0.036, 0, m(c, 0.45), 0.002); return one(0.039, 0.043, 0.036); }
    if (/candado/.test(n)) { box(0.034, 0.022, 0.018, 0, 0.0115, 0, steel, 0.004); const a = ring(0.0085, 0.0022, 0, 0.024, 0, steel); a.scale.y = 1.2; rod(0.0045, 0.002, -0.008, 0.012, 0.0095, m("#d2302a")).rotation.x = Math.PI / 2; for (let i = 0; i < 3; i++) box(0.0035, 0.012, 0.0026, 0.002 + i * 0.005, 0.0125, 0.009, m("#1b1d23"), 0.0008); return one(0.037, 0.037, 0.022); }
    if (/\bpin\b/.test(n)) { const q = ring(0.0055, 0.0009, 0, 0.0014, 0, steel); q.rotation.x = Math.PI / 2; q.scale.y = 1.5; const r = rod(0.0008, 0.016, 0, 0.0014, 0.016, steel); r.rotation.x = Math.PI / 2; return one(0.014, 0.004, 0.034); }
    if (/control/.test(n)) { const c = m(colorOf(n, "#1b1d23"), 0.35); ball(0.02, 0, 0.0065, 0, c, 1.05, 0.33, 0.72); for (const s of [-1, 1]) rod(0.0052, 0.002, s * 0.008, 0.0125, 0, m("#8f96a3", 0.4)); return one(0.044, 0.015, 0.03); }
    if (/destapador/.test(n)) { const q = ring(0.018, 0.005, 0, 0.0055, 0.004, m("#1b1d23")); q.rotation.x = Math.PI / 2; const r = rod(0.0125, 0.003, 0, 0.02, -0.016, m("#c9252b", 0.45)); r.rotation.x = 1.25; return one(0.05, 0.033, 0.05); }
    if (/audifono/.test(n)) { box(0.024, 0.013, 0.036, 0, 0.0068, 0, m("#1b1d23"), 0.003); for (const s of [-1, 1]) { const q = ring(0.0034, 0.0011, s * 0.006, 0.007, 0.0185, steel); q.updateMatrix(); } return one(0.026, 0.015, 0.04); }
    if (/tornillo/.test(n)) return Array.from({ length: Math.max(2, qty) }, () => { const w = new THREE.Group(), k = m("#1b1d23", 0.4, 0.3); const a = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.075, 10), k); a.rotation.x = Math.PI / 2; a.position.y = 0.0055; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0045, 0.004, 14), k); b.rotation.x = Math.PI / 2; b.position.set(0, 0.0055, 0.039); w.add(a, b); return { o: w, w: 0.015, h: 0.012, d: 0.08 }; });
    if (/vape|bateria/.test(n)) {
      if (qty > 1) return each((i) => `${n} ${i}`);
      if (/verde/.test(n)) { box(0.075, 0.017, 0.024, -0.006, 0.0088, 0, m("#4d8a63", 0.35, 0.3), 0.005); box(0.018, 0.012, 0.016, 0.04, 0.0088, 0, m("#1b1d23"), 0.004); return one(0.102, 0.019, 0.026); }
      if (/cargador/.test(n)) { box(0.022, 0.009, 0.013, 0, 0.005, 0, m("#1b1d23"), 0.002); box(0.01, 0.0045, 0.011, 0.015, 0.005, 0, steel, 0.001); return one(0.042, 0.011, 0.016); }
      const pen = /pluma/.test(n); lying(pen ? 0.0058 : 0.0098, 0.072, -0.008, pen ? 0.006 : 0.01, 0, m(pen && /0$/.test(n) ? "#8d939d" : "#1b1d23", 0.3, 0.4)); lying(pen ? 0.004 : 0.0075, 0.018, 0.037, pen ? 0.006 : 0.01, 0, steel);
      return one(0.098, pen ? 0.013 : 0.021, 0.022);
    }
    if (/cepill/.test(n)) { lying(0.001, 0.05, 0, 0.0035, 0, steel); lying(0.0032, 0.02, 0.022, 0.0035, 0, m("#e9ebee", 0.9)); return one(0.066, 0.008, 0.01); }
    if (/tubo/.test(n)) { lying(0.0062, 0.058, -0.004, 0.0065, 0, m("#dfe6ea", 0.2)); lying(0.0072, 0.01, 0.028, 0.0072, 0, m("#e2412c")); return one(0.072, 0.015, 0.018); }
    if (/usb|lector|adaptador/.test(n) && !/caja/.test(n)) { const c = colorOf(n, "#1b1d23"); box(0.019, 0.008, 0.04, 0, 0.0045, 0, m(c, 0.45), 0.0025); box(0.0115, 0.0045, 0.012, 0, 0.0045, 0.0255, steel, 0.0008); return one(0.022, 0.01, 0.054); }
    if (/caj/.test(n)) { const small = /transparente/.test(n), c = /xvape|ceramica/.test(n) ? "#17181c" : colorOf(n, "#f1f2f4"), w = small ? 0.032 : /tapa/.test(n) ? 0.07 : 0.045; box(w, small ? 0.009 : 0.021, w * 0.66, 0, small ? 0.005 : 0.011, 0, m(c, small ? 0.15 : 0.6), 0.003); if (/tapa/.test(n)) box(w * 0.8, 0.001, w * 0.46, 0, 0.022, 0, m("#4aa3c7", 0.6), 0.0004); return one(w + 0.003, 0.023, w * 0.7); }
    box(0.03, 0.018, 0.026, 0, 0.009, 0, m(colorOf(n, ["#8790a2", "#cfd6e6", "#6e8fff", "#c9a26a"][n.length % 4]!), 0.5), 0.004);
    return one(0.034, 0.02, 0.03);
  }
}

/** Pasa las piezas de un grupo directo a su contenedor, ya colocadas, para que se puedan juntar por material. */
function bake(o: THREE.Object3D, to: THREE.Object3D) {
  o.updateMatrixWorld(true);
  const list: THREE.Mesh[] = [];
  o.traverse((q) => { if (q instanceof THREE.Mesh) list.push(q); });
  for (const q of list) {
    q.geometry.applyMatrix4(q.matrixWorld);
    q.removeFromParent();
    q.position.set(0, 0, 0); q.rotation.set(0, 0, 0); q.scale.set(1, 1, 1);
    to.add(q);
  }
}
