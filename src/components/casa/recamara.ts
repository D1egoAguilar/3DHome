import * as THREE from "three";
import { perchShelves, shelfCount, type Place } from "@/domain/casa";
import { colorOf, plain, type Thing } from "./cositas";
import { canvas, cloth, mat, random, tex, tint, wood, type Model } from "./furniture";
import type { Kit } from "./repisa-cosas";

const hue = (n: string, other: string) => (/cafe|camel|mostaza/.test(n) ? "#a9743f" : /cobija/.test(n) ? "#9db7c9" : /colcha/.test(n) ? "#cdbfa8" : /beige|crema/.test(n) ? "#d3c6a6" : /gris/.test(n) ? "#7d828b" : /mezclilla|jeans/.test(n) && !/negr|blanc|beige|claro/.test(n) ? "#2f4a6b" : /claro/.test(n) ? "#7fa0c4" : colorOf(n, other));
/** Lo que se dibuja doblado o en bolsa; lo demás solo queda en la lista. */
const FOLDS = /ropa|pantal|jean|mezclilla|short|playera|camis|sudadera|sueter|chamarra|toalla|cobija|colcha|sabana|tela|bolsa|mochila/;
/** 0 izquierda, 1 en medio, 2 derecha. */
const side = (i: Thing) => { const s = plain(i.spot ?? ""); return /izquierda/.test(s) ? 0 : /derecha/.test(s) ? 2 : 1; };

/** Frascos de aseo parados sobre una repisa o un buró. Lo demás no se dibuja: solo queda en la lista. */
export function bottles({ w, d, box, tube }: Pick<Kit, "w" | "d" | "box" | "tube">, items: Thing[], y: number) {
  const list = items.map((i) => plain(i.name)).filter((n) => /perfume|locion|shampoo|crema|desodorante|talco|bloqueador|enjuague/.test(n)).slice(0, 8);
  list.forEach((n, i) => {
    const x = -w * 0.42 + ((i + 0.5) * w * 0.84) / list.length, z = d * (i % 2 ? 0.08 : -0.06);
    const m = (c: string, r = 0.35) => { const q = mat(c, r); q.userData.quiet = true; return q; };
    if (/perfume|locion/.test(n)) { box(0.045, 0.075, 0.028, x, y + 0.038, z, m(hue(n, "#cfd6da"), 0.15), 0.006); tube(0.009, 0.022, x, y + 0.087, z, m("#b59a5a")); }
    else if (/crema/.test(n)) { tube(0.03, 0.035, x, y + 0.018, z, m(hue(n, "#e9e6df"))); tube(0.031, 0.014, x, y + 0.042, z, m("#5f7f9c")); }
    else { const h = /shampoo|enjuague/.test(n) ? 0.15 : 0.11; tube(0.022, h, x, y + h / 2, z, m(hue(n, /talco/.test(n) ? "#f0f1f2" : /shampoo/.test(n) ? "#e8eaee" : "#25406e"))); tube(0.016, 0.02, x, y + h + 0.01, z, m(/shampoo/.test(n) ? "#23407f" : "#d9dce1")); }
  });
}

/** Pilas de ropa doblada, bolsas y mochilas en su repisa: "Repisa 2, izquierda". `y` = altura de cada repisa, de abajo hacia arriba. */
export function folded({ w, d, box }: Pick<Kit, "w" | "d" | "box">, items: Thing[], y: number[], room: number) {
  const quiet = (m: THREE.MeshStandardMaterial) => { m.userData.quiet = true; return m; };
  const at = y.map(() => [] as Thing[]);
  for (const i of items) {
    const s = plain(i.spot ?? ""), n = /repisa (\d)/.exec(s);
    if (!s || /colgad|piso|encima/.test(s) || !FOLDS.test(plain(i.name))) continue;
    const k = n ? Number(n[1]) - 1 : /arriba/.test(s) ? y.length - 1 : /medio/.test(s) ? Math.floor(y.length / 2) : 0;
    at[k]?.push(i);
  }
  at.forEach((list, k) => {
    list.sort((a, b) => side(a) - side(b));
    // Con su lado escrito, cada una va en su tercio y deja libre el hueco de las demás.
    const sides = list.map(side), thirds = new Set(sides).size === list.length && (list.length === 1 ? sides[0] !== 1 : list.length === 2 && sides.includes(1));
    const cw = (w - 0.05) / (thirds ? 3 : Math.max(list.length, 1));
    list.forEach((i, j) => {
      const n = plain(i.name), c = hue(n, "#4a4f5a"), x = -(w - 0.05) / 2 + ((thirds ? sides[j]! : j) + 0.5) * cw, bw = Math.min(cw * 0.92, 0.36), r = random(n.length * 13 + j);
      if (/bolsa|mochila|maleta/.test(n)) { box(bw, room * 0.8, d * 0.72, x, y[k]! + room * 0.4 + 0.006, 0, quiet(cloth(c)), 0.07); return; }
      const layers = Math.max(3, Math.min(6, Math.floor((room * 0.75) / 0.035)));
      for (let q = 0; q < layers; q++) box(bw * (0.9 + r() * 0.1), 0.034, d * (0.68 + r() * 0.12), x + (r() - 0.5) * 0.012, y[k]! + 0.024 + q * 0.034, (r() - 0.5) * 0.02, quiet(cloth(tint(c, (r() - 0.5) * 0.07))), 0.015);
    });
  });
}

/** Muebles de recámara: cabecera, perchero, zapatera, repisa de alambre, clóset abierto y lo que cuelga de la pared. */
export function bedroomThing(p: Place, { g, w, h, d, box, tube, pivot }: Kit, items: Thing[] = []): Model | null {
  const chrome = mat("#c9ced6", 0.25, 0.85), dark = mat("#17191f", 0.55);
  const bar = (r: number, len: number, x: number, y: number, z: number, m: THREE.Material, axis: "x" | "z" = "x") => { const b = tube(r, len, x, y, z, m); b.rotation[axis === "x" ? "z" : "x"] = Math.PI / 2; return b; };
  /** Conserva su color aunque se resalte el mueble. */
  const quiet = (m: THREE.MeshStandardMaterial) => { m.userData.quiet = true; return m; };
  /** Ropa colgada de un tubo que va de lado a lado. */
  const clothes = (width: number, rod: number, long: number, deep: number) => {
    const hues = ["#1d2026", "#3a4152", "#b87a2c", "#5d7444", "#22344c", "#8a8f97", "#15161a", "#c8462c", "#4a4d55", "#d9d6cf", "#26282e"];
    const n = Math.max(4, Math.floor(width / 0.065)), r = random(p.w * 7 + p.h);
    for (let i = 0; i < n; i++) {
      const l = long * (0.8 + r() * 0.2), x = -width / 2 + ((i + 0.5) * width) / n;
      box(0.045, l, deep * (0.8 + r() * 0.2), x, rod - 0.05 - l / 2, 0, quiet(cloth(hues[Math.floor(r() * hues.length)]!)), 0.02);
      tube(0.003, 0.06, x, rod - 0.03, 0, chrome);
    }
  };

  switch (p.kind) {
    case "cabecera": {
      const main = quiet(mat(p.color, 0.45)), red = quiet(mat("#b3202a", 0.45));
      box(w * 0.95, h - 0.03, d * 0.6, 0, (h - 0.03) / 2, -d * 0.2, main);
      box(w, 0.03, d, 0, h - 0.015, 0, red);
      box(w * 0.86, 0.008, 0.006, 0, h * 0.85, d * 0.1 + 0.001, mat(tint(p.color, 0.08), 0.5), 0.002);
      for (const s of [-1, 1]) for (const i of [-1, 0, 1]) box(w * 0.062, h * 0.18, 0.012, s * w * 0.21 + i * w * 0.085, h * 0.68, d * 0.1, red, 0.003);
      return { group: g };
    }
    case "perchero": {
      for (const s of [-1, 1]) for (const z of [-1, 1]) tube(0.0125, h, s * (w / 2 - 0.015), h / 2, z * (d / 2 - 0.015), chrome);
      const shelves = perchShelves(p.h).map((y) => y / 100);
      for (const y of [...shelves, h - 0.04]) for (const z of [-1, 1]) bar(0.006, w - 0.03, 0, y, z * (d / 2 - 0.015), chrome);
      for (const s of [-1, 1]) for (const y of [...shelves, h - 0.04]) bar(0.006, d - 0.03, s * (w / 2 - 0.015), y, 0, chrome, "z");
      for (const y of shelves) for (let i = 0; i < 14; i++) bar(0.002, d - 0.04, -w / 2 + 0.05 + (i * (w - 0.1)) / 13, y, 0, chrome, "z");
      bar(0.011, w - 0.03, 0, h - 0.07, 0, chrome);
      clothes(w - 0.1, h - 0.07, h * 0.44, d * 0.9);
      folded({ w, d, box }, items, shelves, h * 0.13);
      return { group: g };
    }
    case "vestidor": {
      const main = wood(p.color), inner = wood(tint(p.color, -0.05)), t = 0.022;
      for (const s of [-1, 1]) box(t, h, d, s * (w / 2 - t / 2), h / 2, 0, main);
      for (const y of [t / 2, h - t / 2]) box(w - 2 * t, t, d, 0, y, 0, main);
      box(w - 2 * t, h - 2 * t, 0.01, 0, h / 2, -d / 2 + 0.006, inner, 0.002);
      if (h > 1.1) { bar(0.012, w - 2 * t, 0, h - 0.12, 0, chrome); clothes(w - 0.1, h - 0.12, h * 0.5, d * 0.72); }
      folded({ w, d, box }, items, [t], Math.min(0.28, h * 0.6));
      if (/con puerta/.test(plain(p.name))) {
        const o = pivot(-w / 2, h / 2, d / 2 + 0.001);
        box(w - 0.006, h - 0.02, 0.018, w / 2, 0, 0, main, 0.004, o);
        tube(0.01, 0.02, w - 0.05, 0, 0.018, chrome, o).rotation.x = Math.PI / 2;
        return { group: g, open: (v) => { o.rotation.y = -v * 1.35; } };
      }
      return { group: g };
    }
    case "zapatera": {
      const pipe = mat(p.color, 0.4, 0.5), rows = Math.max(2, Math.round(h / 0.15)), r = random(9);
      for (const s of [-1, 1]) for (const z of [-1, 1]) tube(0.009, h, s * (w / 2 - 0.01), h / 2, z * (d / 2 - 0.02), pipe);
      for (let i = 0; i < rows; i++) {
        const y = 0.08 + (i * (h - 0.1)) / (rows - 1);
        for (let k = 0; k < 5; k++) bar(0.004, w - 0.02, 0, y, -d / 2 + 0.03 + (k * (d - 0.06)) / 4, pipe);
        const pairs = Math.floor((w - 0.04) / 0.2);
        for (let k = 0; k < pairs * 2; k++) {
          const tone = ["#17191f", "#e9e8e4", "#3b3f49", "#24324a"][Math.floor(r() * 4)]!, x = -w / 2 + 0.06 + (k * (w - 0.12)) / Math.max(1, pairs * 2 - 1);
          const len = Math.min(0.27, d * 0.92);
          box(0.08, 0.025, len, x, y + 0.018, 0, mat("#e4e4e0", 0.7), 0.012);
          box(0.076, 0.05, len * 0.94, x, y + 0.05, 0, quiet(cloth(tone)), 0.022);
          box(0.072, 0.05, len * 0.45, x, y + 0.085, -len * 0.23, quiet(cloth(tone)), 0.022);
        }
      }
      return { group: g };
    }
    case "metalica": {
      const n = shelfCount(p.h), step = (h - 0.04) / n;
      for (const s of [-1, 1]) for (const z of [-1, 1]) tube(0.0125, h, s * (w / 2 - 0.0125), h / 2, z * (d / 2 - 0.0125), chrome);
      for (let i = 0; i <= n; i++) {
        const y = Math.min(h - 0.006, i * step + 0.034);
        for (const z of [-1, 1]) for (const q of [0, 0.028]) bar(0.0035, w - 0.02, 0, y - q, z * (d / 2 - 0.0125), chrome);
        for (const s of [-1, 1]) bar(0.0035, d - 0.02, s * (w / 2 - 0.0125), y, 0, chrome, "z");
        for (let k = 1; k < w / 0.03; k++) bar(0.0018, d - 0.02, -w / 2 + k * 0.03, y, 0, chrome, "z");
      }
      folded({ w, d, box }, items, Array.from({ length: n + 1 }, (_, i) => Math.min(h - 0.006, i * step + 0.034)), Math.min(0.26, step * 0.75));
      return { group: g };
    }
    case "frigobar": {
      const shell = mat(p.color, 0.4), edge = mat(tint(p.color, -0.12), 0.5);
      box(w, h, d - 0.05, 0, h / 2, -0.025, shell, 0.015);
      box(w, h - 0.07, 0.045, 0, (h - 0.07) / 2 + 0.03, d / 2 - 0.022, shell, 0.015);
      box(w * 0.94, 0.012, 0.01, 0, h - 0.055, d / 2 - 0.002, edge, 0.004);
      box(0.03, 0.08, 0.004, w * 0.4, h * 0.78, d / 2 + 0.002, edge, 0.003);
      return { group: g };
    }
    case "espejo": {
      if (Math.abs(p.w - p.h) < 3) {
        const o = tube(w / 2, d * 0.6, 0, h / 2, 0, mat("#dfe8f0", 0.06, 0.95)); o.rotation.x = Math.PI / 2;
        return { group: g };
      }
      box(w, h, d * 0.8, 0, h / 2, 0, mat(p.color, 0.5), 0.004);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.05, h - 0.05), mat("#dfe8f0", 0.06, 0.95));
      face.position.set(0, h / 2, d * 0.4 + 0.002);
      g.add(face);
      return { group: g };
    }
    case "cuadro": {
      // Pintura abstracta en el color del mueble: el cuadro de verdad no se copia.
      const [c, x] = canvas(384, Math.max(64, Math.round((384 * h) / w))), r = random(p.w * 31 + p.h);
      x.fillStyle = tint(p.color, -0.08); x.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < 26; i++) {
        x.strokeStyle = tint(p.color, (r() - 0.3) * 0.6); x.globalAlpha = 0.35; x.lineWidth = 8 + r() * 46; x.lineCap = "round";
        x.beginPath(); x.moveTo(r() * c.width, r() * c.height);
        x.quadraticCurveTo(r() * c.width, r() * c.height, r() * c.width, r() * c.height); x.stroke();
      }
      box(w, h, d * 0.9, 0, h / 2, 0, dark, 0.003);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.012, h - 0.012), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.7 }));
      face.position.set(0, h / 2, d * 0.45 + 0.002);
      g.add(face);
      return { group: g };
    }
    case "gorras": {
      const tones = ["#b3202a", "#c9b48c", "#f0efec", "#e7e2d6", "#1b1d22", "#d6b9ae"];
      // Los audífonos ocupan el gancho de la derecha.
      const phones = items.some((i) => /audifono/.test(plain(i.name))) && w > 0.36, cw = phones ? w - 0.22 : w;
      if (phones) {
        const x = w / 2 - 0.1, y = h - 0.14;
        const arc = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.009, 10, 32, Math.PI), dark); arc.position.set(x, y, -d / 2 + 0.03); g.add(arc);
        for (const s of [-1, 1]) { const c = tube(0.036, 0.03, x + s * 0.066, y - 0.035, -d / 2 + 0.035, dark); c.rotation.x = Math.PI / 2; box(0.012, 0.05, 0.012, x + s * 0.076, y - 0.015, -d / 2 + 0.03, dark, 0.004); }
      }
      const cols = Math.max(1, Math.round(cw / 0.2)), rows = Math.max(1, Math.round(h / 0.24));
      for (let i = 0; i < cols * rows; i++) {
        const x = -w / 2 + ((i % cols) + 0.5) * (cw / cols), y = h - (Math.floor(i / cols) + 0.5) * (h / rows), m = quiet(cloth(tones[i % tones.length]!));
        box(0.02, 0.04, 0.02, x, y + 0.09, -d / 2 + 0.012, dark, 0.003);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), m);
        dome.scale.set(1, 1.15, 1.05); dome.rotation.x = Math.PI / 2; dome.position.set(x, y + 0.015, -d / 2 + 0.012);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.008, 24), m);
        brim.scale.z = 1.05; brim.rotation.x = 1.25; brim.position.set(x, y - 0.075, -d / 2 + 0.055);
        g.add(dome, brim);
      }
      return { group: g };
    }
    case "patineta": {
      const s = new THREE.Shape(), r = h / 2, e = w / 2 - r;
      s.moveTo(-e, -r).lineTo(e, -r).absarc(e, 0, r, -Math.PI / 2, Math.PI / 2, false).lineTo(-e, r).absarc(-e, 0, r, Math.PI / 2, Math.PI * 1.5, false);
      const deck = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }), mat(p.color, 0.5));
      deck.position.set(0, r, -0.006); g.add(deck);
      const disc = tube(r * 0.88, 0.004, 0, r, 0.008, mat("#c79a78", 0.6)); disc.rotation.x = Math.PI / 2;
      for (let i = 0; i < 3; i++) box(0.018, h * 0.96, 0.003, -w * 0.2 - i * 0.045, r, 0.0075, dark, 0.001);
      box(w * 0.26, h * 0.9, 0.003, w * 0.27, r, 0.0075, dark, 0.001);
      return { group: g };
    }
    case "volante": {
      const r = Math.min(w, h) / 2 - 0.015;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.015, 14, 48), dark); ring.position.y = h / 2; g.add(ring);
      const hub = tube(r * 0.32, d * 0.8, 0, h / 2, 0, dark); hub.rotation.x = Math.PI / 2;
      for (const a of [0, Math.PI, -Math.PI / 2]) { const b = box(r * 0.75, 0.035, 0.012, Math.cos(a) * r * 0.6, h / 2 + Math.sin(a) * r * 0.6, 0, dark, 0.004); b.rotation.z = a; }
      box(0.02, 0.034, 0.034, 0, h / 2 + r, 0, mat("#e0b23a", 0.5), 0.004);
      return { group: g };
    }
    case "estereo": {
      const silver = mat(p.color, 0.35, 0.5), z = d / 2;
      box(w, h, d, 0, h / 2, 0, silver, 0.012);
      box(w * 0.66, h * 0.94, 0.012, 0, h * 0.5, z, dark, 0.006);
      box(w * 0.5, h * 0.13, 0.006, 0, h * 0.74, z + 0.006, mat("#0d2b45", 0.2), 0.003);
      const knob = tube(w * 0.17, 0.024, 0, h * 0.45, z + 0.014, mat("#d8dce2", 0.25, 0.7)); knob.rotation.x = Math.PI / 2;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(w * 0.18, 0.004, 8, 40), quiet(new THREE.MeshStandardMaterial({ color: "#d2302a", roughness: 0.4 }))); halo.position.set(0, h * 0.45, z + 0.01); g.add(halo);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) box(w * 0.09, 0.008, 0.008, s * w * 0.41, h * (0.38 + i * 0.09), z + 0.002, mat("#e5e8ec", 0.4), 0.003);
      for (const s of [-1, 1]) box(w * 0.31, h * 0.13, 0.006, s * w * 0.165, h * 0.16, z + 0.006, mat("#2a2d35", 0.35), 0.003);
      return { group: g };
    }
    case "maleta": {
      const shell = cloth(p.color), trim = mat(tint(p.color, 0.1), 0.6), body = h - 0.04;
      box(w, body, d, 0, 0.04 + body / 2, 0, shell, 0.04);
      box(w * 0.8, body * 0.42, 0.02, 0, 0.04 + body * 0.3, d / 2 + 0.004, shell, 0.015);
      box(w * 0.8, body * 0.3, 0.02, 0, 0.04 + body * 0.72, d / 2 + 0.004, shell, 0.015);
      box(w * 0.3, 0.02, 0.03, 0, h + 0.012, 0, trim, 0.008);
      for (const s of [-1, 1]) for (const q of [-1, 1]) { const r = tube(0.02, 0.02, s * w * 0.4, 0.02, q * d * 0.35, dark); r.rotation.z = Math.PI / 2; }
      return { group: g };
    }
    case "vaporera": {
      const white = mat("#eceeef", 0.35), red = quiet(mat(p.color, 0.35));
      const base = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2), white); base.scale.set(w, 0.52, d); g.add(base);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 10, 0, Math.PI * 2, 0, Math.PI / 5), red); lid.scale.set(w * 1.01, 0.53, d * 1.01); g.add(lid);
      tube(0.011, h - 0.3, 0, 0.24 + (h - 0.3) / 2, 0, chrome);
      for (const y of [0.55, 0.95]) tube(0.017, 0.04, 0, h * y * 0.85, 0, white);
      const arm = box(0.34, 0.022, 0.03, 0, h - 0.1, 0, white, 0.01); arm.rotation.z = 0.08;
      const head = box(0.075, 0.2, 0.05, 0.06, h - 0.06, 0.05, white, 0.022); head.rotation.z = -0.3;
      const face = box(0.05, 0.11, 0.02, 0.045, h - 0.005, 0.078, red, 0.012); face.rotation.z = -0.3;
      const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0.09, h - 0.16, 0.05), v(0.13, h * 0.62, 0.06), v(0.15, h * 0.35, 0.05), v(w * 0.42, 0.13, 0.03)]), 40, 0.013, 10), red));
      return { group: g };
    }
    case "reloj": {
      const r = Math.min(w, h) / 2, z = d / 2;
      const disc = (q: number, deep: number, at: number, m: THREE.Material) => { const o = tube(q, deep, 0, h / 2, at, m); o.rotation.x = Math.PI / 2; };
      disc(r, d * 0.9, 0, mat("#f3f2ee", 0.4)); disc(r * 0.84, 0.004, z, quiet(mat(p.color, 0.6)));
      for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, o = box(0.004, i % 3 ? 0.008 : 0.018, 0.002, Math.sin(a) * r * 0.72, h / 2 + Math.cos(a) * r * 0.72, z + 0.003, dark, 0.001); o.rotation.z = -a; }
      for (const [a, l, t] of [[-0.95, 0.42, 0.007], [0.35, 0.62, 0.005]] as const) { const o = box(t, r * l, 0.002, (Math.sin(a) * r * l) / 2, h / 2 + (Math.cos(a) * r * l) / 2, z + 0.005, dark, 0.001); o.rotation.z = -a; }
      return { group: g };
    }
    case "cesto": {
      const net = mat(p.color, 0.45), r = Math.min(w, d) / 2;
      net.side = THREE.DoubleSide;
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.97, r * 0.74, h - 0.02, 40, 1, true), net); wall.position.y = (h - 0.02) / 2; g.add(wall);
      tube(r * 0.74, 0.01, 0, 0.005, 0, net);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.97, 0.012, 10, 44), net); rim.rotation.x = Math.PI / 2; rim.position.y = h - 0.02; g.add(rim);
      const slot = mat(tint(p.color, -0.14), 0.7);
      for (let y = 0; y < 4; y++) for (let i = 0; i < 18; i++) { const a = (i * Math.PI) / 9, q = r * (0.79 + y * 0.045) + 0.002, o = box(0.016, h * 0.12, 0.003, Math.sin(a) * q, h * (0.2 + y * 0.18), Math.cos(a) * q, slot, 0.001); o.rotation.y = a; }
      const pile = random(5);
      for (let i = 0; i < 7; i++) { const a = i * 0.9, o = box(r * 0.95, 0.07, r * 0.8, Math.sin(a) * r * 0.32, h - 0.045 + pile() * 0.03, Math.cos(a) * r * 0.32, quiet(cloth(["#1d2026", "#2b303a", "#3a4152"][i % 3]!)), 0.03); o.rotation.set((pile() - 0.5) * 0.5, a, (pile() - 0.5) * 0.5); }
      return { group: g };
    }
    case "colgado": {
      const m = quiet(cloth(p.color)), n = Math.max(2, Math.round(w / 0.06)), r = random(p.w + p.h);
      box(0.03, 0.05, 0.03, 0, h - 0.025, -d / 2 + 0.015, chrome, 0.006);
      // Pliegues que se juntan arriba, en el gancho.
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n - 0.5, l = (h - 0.05) * (0.86 + r() * 0.14);
        const o = box((w / n) * 1.25, l, d * (0.45 + r() * 0.3), k * w * 0.72, h - 0.04 - l / 2, -d * 0.12, m, 0.02);
        o.rotation.z = k * 0.22;
      }
      return { group: g };
    }
    case "banco": {
      // Plegado y parado: riel inclinado, dos cojines y rodillos de espuma.
      const frame = mat(p.color, 0.5, 0.3), pad = mat(tint(p.color, 0.02), 0.6), edge = mat("#9aa0a8", 0.5), foam = mat("#101114", 0.95);
      const lean = (o: THREE.Object3D) => { o.rotation.x = -0.24; return o; };
      lean(box(0.06, h * 0.98, 0.06, 0, h * 0.5, -d * 0.08, frame, 0.005));
      for (const z of [-1, 1]) box(w, 0.045, 0.05, 0, 0.024, z * (d / 2 - 0.03), frame, 0.01);
      box(0.05, 0.045, d * 0.9, 0, 0.05, 0, frame, 0.005);
      for (const [y, z, l] of [[0.52, 0.02, 0.36], [0.2, 0.13, 0.28]] as const) { lean(box(w * 0.7, h * l, 0.05, 0, h * y, d * z + 0.05, pad, 0.03)); lean(box(w * 0.72, h * l + 0.01, 0.012, 0, h * y, d * z + 0.026, edge, 0.006)); }
      for (const [y, z] of [[0.86, -0.12], [0.3, -0.02]] as const) { bar(0.012, w * 0.95, 0, h * y, d * z, frame); for (const s of [-1, 1]) bar(0.045, w * 0.36, s * w * 0.25, h * y, d * z, foam); }
      const knob = tube(0.024, 0.03, 0, h * 0.94, -d * 0.12, dark); knob.rotation.x = Math.PI / 2;
      return { group: g };
    }
    default: return null;
  }
}
