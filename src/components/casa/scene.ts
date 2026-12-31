import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { goesAround, isLight, planSides, clampInside, type CasaData, type Device, type DeviceStates, type Place, type Room } from "@/domain/casa";
import type { Plan, PlaceKind } from "@/domain/casa";
import { canvas, furniture, mat, plaster, random, tex } from "./furniture";

/**
 * Mapa 3D de la casa. No sabe de React ni del servidor: recibe datos y avisa con callbacks.
 * Unidades: metros en la escena, centímetros en los datos.
 */
export interface SceneEvents {
  onPlace(id: string | null): void;
  onDevice(id: string): void;
  onMove(id: string, x: number, z: number): void;
  /** Después de cada cuadro dibujado, para colocar las etiquetas. */
  onFrame(): void;
}

const M = 0.01;
const FOUND = 0xffc933;
const WALL = 0.08;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

interface PlaceNode { place: Place; group: THREE.Group; base: THREE.Vector3; slide: THREE.Vector3; mats: THREE.MeshStandardMaterial[]; box: THREE.Mesh; open?: (t: number) => void; t: number; wall?: THREE.Object3D }
interface DeviceNode { device: Device; group: THREE.Group; light?: THREE.PointLight; wash?: THREE.PointLight[]; paint?: THREE.MeshBasicMaterial; bulb?: THREE.MeshStandardMaterial; blades?: THREE.Object3D; halo?: THREE.Sprite; hang: THREE.Object3D[]; spin: number }
interface WallNode { len: number; mesh: THREE.Mesh; at: THREE.Vector3; inward: THREE.Vector3 }

export class CasaScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.05, 80);
  private controls: OrbitControls;
  private root = new THREE.Group();
  private hemi = new THREE.HemisphereLight(0xe8eeff, 0x6b5a4a, 1);
  private sun = new THREE.DirectionalLight(0xfff0d8, 2);
  private spot = new THREE.PointLight(FOUND, 0, 1.8, 1.7);
  private places = new Map<string, PlaceNode>();
  private devices = new Map<string, DeviceNode>();
  private walls: WallNode[] = [];
  private scans = new Map<string, { at: string; obj: THREE.Object3D }>();
  private wantedScans = new Set<string>();
  private data: CasaData = { rooms: [], places: [], items: [], devices: [] };
  private states: DeviceStates = {};
  private focusId: string | null = null;
  private focusAt = 0;
  private outline: THREE.LineSegments;
  private fly: { t: number; dur: number; p0: THREE.Vector3; p1: THREE.Vector3; q0: THREE.Vector3; q1: THREE.Vector3 } | null = null;
  private dim = 0;
  private night = false;
  private nightMix = 0;
  private editing = false;
  private inset = { left: 0, bottom: 0 };
  private drag: { id: string; plane: THREE.Plane; off: THREE.Vector3; moved: boolean } | null = null;
  private down: { x: number; y: number } | null = null;
  private ro: ResizeObserver;
  private io: IntersectionObserver;
  private visible = true;
  private raf = 0;
  private last = 0;
  private clock = 0;
  private dirty = 3;
  private calm: boolean;
  private glow = glowTexture();
  private shade = shadeTexture();
  private wallShade = wallShadeTexture();
  private shadowLamps = 0;
  private disposed = false;
  /** Celular o tableta: sin sombras de lámpara (lo más caro) y con el mapa de sombra más chico. */
  private lite = matchMedia("(pointer: coarse)").matches;
  private sharp = Math.min(devicePixelRatio, 2);
  /** Nitidez mientras algo se mueve; baja sola si el aparato no alcanza a dibujar fluido. */
  private brisk = this.lite ? Math.min(this.sharp, 1.5) : this.sharp;
  private ratio = this.sharp;
  private busy = 0;
  private slow = 0;

  constructor(private host: HTMLElement, private ev: SceneEvents, private scanUrl: (r: Room) => string, private embed = false) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(this.sharp);
    this.renderer.setClearAlpha(0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.lite ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    const el = this.renderer.domElement;
    el.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline:none";
    host.appendChild(el);
    this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Luz ambiental con reflejos suaves: es lo que hace que metal, madera y plástico se distingan.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const studio = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(studio, 0.04).texture;
    studio.dispose();
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, el);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.09, maxPolarAngle: Math.PI * 0.48, minDistance: 0.7, maxDistance: 26 });
    if (embed) {
      // Dentro de una página: arrastrar de lado gira el cuarto; la rueda y el dedo hacia abajo siguen moviendo la página.
      this.controls.enableZoom = this.controls.enablePan = false;
      el.style.touchAction = "pan-y";
    }
    this.controls.addEventListener("change", () => this.touch());
    this.controls.addEventListener("start", () => { this.fly = null; });
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(this.lite ? 1024 : 2048);
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.018;
    this.sun.shadow.radius = 5;
    this.sun.shadow.autoUpdate = false;
    this.scene.add(this.root, this.hemi, this.sun, this.sun.target, this.spot);
    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: FOUND, transparent: true, depthTest: false }));
    this.outline.renderOrder = 5;
    this.outline.visible = false;
    this.outline.matrixAutoUpdate = false;
    this.scene.add(this.outline);

    el.addEventListener("pointerdown", this.onDown);
    el.addEventListener("pointermove", this.onMove);
    el.addEventListener("pointerup", this.onUp);
    el.addEventListener("pointercancel", this.onCancel);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.io = new IntersectionObserver((e) => { this.visible = e[0]?.isIntersecting ?? true; this.touch(); });
    this.io.observe(host);
    this.resize();
    this.raf = requestAnimationFrame(this.tick);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    this.controls.dispose();
    this.clear(this.root);
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ───────── Datos ─────────

  setData(data: CasaData, scans: Set<string>) {
    const first = this.data.rooms.length === 0 && data.rooms.length > 0;
    const was = new Map([...this.places].map(([id, n]) => [id, n.t]));
    this.data = data;
    this.wantedScans = scans;
    for (const s of this.scans.values()) s.obj.removeFromParent();
    this.clear(this.root);
    this.places.clear();
    this.devices.clear();
    this.walls = [];
    this.rooms.clear();
    this.shadowLamps = 0;
    for (const r of data.rooms) this.buildRoom(r);
    for (const [id, n] of this.places) this.setOpen(n, was.get(id) ?? 0);
    const b = this.bounds();
    for (const r of data.rooms) {
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(r.w * M * 1.62, r.d * M * 1.62), new THREE.MeshBasicMaterial({ map: this.shade, transparent: true, depthWrite: false, opacity: this.embed ? 0.2 : 0.34 }));
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(r.x * M + 0.12, -0.13, r.z * M + 0.12);
      this.root.add(ground);
      this.rooms.get(r.id)?.push(ground);
    }
    this.showRoom();
    const reach = Math.max(b.w, b.d) * 0.72 + 1.2;
    const cam = this.sun.shadow.camera;
    Object.assign(cam, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 34 });
    cam.updateProjectionMatrix();
    this.sun.position.set(b.x - 4.2, 9, b.z + 5.2);
    this.sun.target.position.set(b.x, 0, b.z);
    this.setStates(this.states);
    if (this.focusId && !this.places.has(this.focusId)) this.focusId = null;
    if (first) this.home(false);
    this.shadows();
    this.touch(4);
  }

  private rooms = new Map<string, THREE.Object3D[]>();
  private only: string | null = null;
  /** Dentro de un cuarto solo se dibuja ese; con null, toda la casa. */
  setRoom(id: string | null) {
    if (id === this.only) return;
    this.only = id;
    this.showRoom();
    this.shadows();
    this.touch(4);
  }
  private showRoom() {
    const only = this.only && this.rooms.has(this.only) ? this.only : null;
    for (const [id, parts] of this.rooms) for (const o of parts) o.visible = !only || id === only;
  }
  private inView(roomId: string) { return this.rooms.get(roomId)?.[0]?.visible ?? true; }

  /** Las sombras son caras: solo se recalculan cuando algo se mueve. */
  private shadows(lamps = true) {
    this.sun.shadow.needsUpdate = true;
    if (lamps) for (const n of this.devices.values()) if (n.light?.castShadow) n.light.shadow.needsUpdate = true;
  }

  setStates(states: DeviceStates) {
    this.states = states;
    for (const [id, n] of this.devices) {
      const s = states[id];
      const on = !!s?.on;
      // Una luz sin conectar nunca alumbra: fuera de la escena no cuesta nada.
      const color = new THREE.Color(s?.rgb ? `rgb(${s.rgb.join(",")})` : 0xffd9a0);
      const level = on ? 0.35 + ((s?.brightness ?? 100) / 100) * 0.65 : 0;
      if (n.light) { n.light.color.copy(color); n.light.intensity = level * (n.light.castShadow ? 11 : n.device.y > 150 ? 8 : 3); n.light.visible = !!s?.available; }
      for (const q of n.wash ?? []) { q.color.copy(color); q.intensity = level * (n.paint ? 5 : 2.6); q.visible = !!s?.available; }
      if (n.paint) { n.paint.color.copy(color); n.paint.opacity = level * 0.75; }
      if (n.bulb) { n.bulb.emissive.copy(color); n.bulb.emissiveIntensity = !on ? 0 : n.wash ? 1.5 : 1 + level * 1.4; if (n.wash) n.bulb.color.set(on ? "#2a2a2a" : "#efe9dc"); }
      if (n.halo) { (n.halo.material as THREE.SpriteMaterial).color.copy(color); (n.halo.material as THREE.SpriteMaterial).opacity = level * 0.5; }
    }
    this.touch();
  }

  setNight(night: boolean, now = false) { this.night = night; if (now) this.nightMix = night ? 1 : 0; this.touch(); }
  /** Entrada: la cámara llega girando a la vista general. */
  intro() {
    if (this.calm) return;
    const q = this.controls.target.clone(), p = this.camera.position.clone();
    const v = p.clone().sub(q).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.62).multiplyScalar(1.22);
    this.camera.position.copy(q).add(v);
    this.goTo(p, q, 1.7);
  }
  /** Dibuja ya mismo y regresa la imagen con fondo transparente. */
  snapshot(): string {
    this.resize();
    this.dirty = 1;
    this.step(0);
    return this.renderer.domElement.toDataURL("image/webp", 0.9);
  }
  /** ¿Tocar una luz del mapa la prende o la apaga? */
  setLamps(on: boolean) { this.lamps = on; }
  setEditing(on: boolean) { this.editing = on; this.touch(4); }
  /** Pixeles que tapa el panel: la casa se centra en lo que queda a la vista. */
  setInset(left: number, bottom: number) {
    if (this.inset.left === left && this.inset.bottom === bottom) return;
    this.inset = { left, bottom };
    this.resize();
  }
  get focused() { return this.focusId; }

  /** Ilumina y abre un lugar; con `move` la cámara vuela hasta él. */
  /** Muebles que quedan entre la cámara y lo que buscaste: se quitan de en medio mientras lo ves. */
  private aside = new Set<string>();
  private clearWay(n: PlaceNode, from: THREE.Vector3, box: THREE.Box3) {
    const own = n.place.parentId ?? n.place.id, c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).multiplyScalar(0.35);
    const goals = [c];
    for (let i = 0; i < 8; i++) goals.push(new THREE.Vector3(c.x + (i & 1 ? s.x : -s.x), c.y + (i & 2 ? s.y : -s.y), c.z + (i & 4 ? s.z : -s.z)));
    const hit = new THREE.Vector3();
    for (const q of this.places.values()) {
      if (q.place.parentId || q.place.id === own || q.place.roomId !== n.place.roomId) continue;
      const b = this.worldBox(q);
      for (const kid of this.places.values()) if (kid.place.parentId === q.place.id) b.union(this.worldBox(kid));
      const blocks = goals.filter((g) => {
        const to = g.clone().sub(from), far = to.length();
        return !!new THREE.Ray(from, to.normalize()).intersectBox(b, hit) && hit.distanceTo(from) < far - 0.05;
      }).length;
      if (blocks >= 4) this.aside.add(q.place.id);
    }
  }
  private hidden(p: Place) { return this.aside.size > 0 && !this.editing && this.aside.has(p.parentId ?? p.id); }

  focus(id: string | null, move = true) {
    const next = id && this.places.has(id) ? id : null;
    if (next !== this.focusId) this.focusAt = this.clock;
    if ((next !== this.focusId || move) && this.aside.size) { this.aside.clear(); this.shadows(); }
    this.focusId = next;
    const n = next ? this.places.get(next)! : null;
    if (n && move) {
      const t = n.t;
      this.setOpen(n, this.editing ? 0 : 1);
      const b = this.worldBox(n);
      this.setOpen(n, t);
      const c = b.getCenter(new THREE.Vector3());
      const room = this.data.rooms.find((r) => r.id === n.place.roomId)!;
      const holder = n.place.parentId ? this.places.get(n.place.parentId)!.place : n.place;
      // De frente al mueble, un poco hacia el centro del cuarto y desde arriba para ver adentro.
      const a = (holder.rot * Math.PI) / 180;
      const center = new THREE.Vector3(room.x * M - c.x, 0, room.z * M - c.z);
      const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(1.1).add(center.multiplyScalar(0.28));
      if (holder.kind === "cama" || dir.length() < 0.3) dir.copy(n.slide.lengthSq() ? n.slide.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a).normalize() : new THREE.Vector3(0.35, 0, 1));
      dir.normalize();
      dir.y = n.place.kind === "caja" || n.place.kind === "herramientas" ? 1.05 : 0.5;
      if (n.place.kind === "bajomesa") dir.set(-0.62, 0.05, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), a); // por debajo de la tapa y esquivando la silla
      dir.normalize();
      const s = b.getSize(new THREE.Vector3());
      // Deja aire alrededor: una caja se ve con su repisa, un mueble casi llena la vista.
      // Las cosas chicas de la repisa se ven de cerca, para alcanzar a leer sus letreros.
      const near = ["pilas", "plumas", "estuchera", "cables", "torre", "papeleria", "skadis", "bajomesa"].includes(n.place.kind);
      b.expandByScalar(near ? 0.1 : Math.max(0.14, 0.42 - Math.max(s.x, s.y, s.z) * 0.18));
      const from = c.clone().addScaledVector(dir, this.fit(b, c, dir));
      this.clearWay(n, from, this.worldBox(n));
      if (this.aside.size) this.shadows();
      this.goTo(from, c);
    }
    this.touch(4);
  }

  /** Vista general de toda la casa o de un cuarto. */
  home(animate = true, roomId?: string) {
    const r = this.data.rooms.find((x) => x.id === roomId);
    const b = r ? { x: r.x * M, z: r.z * M, w: r.w * M, d: r.d * M } : this.bounds();
    const c = new THREE.Vector3(b.x, 0.9, b.z);
    const dir = new THREE.Vector3(0.4, 0.92, 1).normalize();
    const box = new THREE.Box3(new THREE.Vector3(b.x - b.w / 2, 0, b.z - b.d / 2), new THREE.Vector3(b.x + b.w / 2, 2.3, b.z + b.d / 2));
    const p = c.clone().addScaledVector(dir, this.fit(box, c, dir) * (this.embed ? 1.03 : 1.05));
    if (animate) this.goTo(p, c);
    else { this.camera.position.copy(p); this.controls.target.copy(c); this.controls.update(); }
    this.touch();
  }

  /** Alternativa a pellizcar o usar la rueda. */
  zoom(factor: number) {
    const q = this.controls.target.clone();
    const v = this.camera.position.clone().sub(q);
    this.goTo(q.clone().add(v.setLength(THREE.MathUtils.clamp(v.length() * factor, 0.8, 19))), q, 0.35);
  }

  /** Distancia justa para que la caja quepa en la parte del mapa que no tapa el panel. */
  private fit(box: THREE.Box3, target: THREE.Vector3, dir: THREE.Vector3) {
    const h = Math.max(1, this.host.clientHeight), half = Math.tan((this.camera.fov * Math.PI) / 360);
    const th = (half * Math.max(120, this.host.clientWidth - this.inset.left - (this.embed ? 8 : 24))) / h;
    const tv = (half * Math.max(120, h - this.inset.bottom - (this.embed ? 8 : 76))) / h;
    const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right);
    let dist = 0.8;
    for (let i = 0; i < 8; i++) {
      const v = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(target);
      dist = Math.max(dist, v.dot(dir) + Math.max(Math.abs(v.dot(right)) / th, Math.abs(v.dot(up)) / tv));
    }
    return Math.min(25, dist);
  }

  private goTo(p: THREE.Vector3, q: THREE.Vector3, dur = 1.15) {
    if (this.calm) { this.camera.position.copy(p); this.controls.target.copy(q); this.controls.update(); this.touch(); return; }
    this.fly = { t: 0, dur, p0: this.camera.position.clone(), p1: p, q0: this.controls.target.clone(), q1: q };
    this.touch();
  }

  /** Dónde va en pantalla la etiqueta de un lugar o aparato (pixeles del mapa). */
  screen(id: string): { x: number; y: number } | null {
    const n = this.places.get(id), dv = this.devices.get(id);
    const v = new THREE.Vector3();
    if (n ? !this.inView(n.place.roomId) : dv && !this.inView(dv.device.roomId)) return null;
    if (n) { if ((n.wall && !n.wall.visible) || this.hidden(n.place)) return null; const b = this.worldBox(n); b.getCenter(v); v.y = b.max.y + (n.t > 0.5 && n.place.h < 40 ? 0.12 : 0.02); }
    else if (dv) { dv.group.getWorldPosition(v); v.y += dv.device.kind === "ventilador" ? (dv.device.y > 40 ? 0.45 : 0.95) : dv.device.y > 150 || dv.device.kind === "tira" ? 0 : 0.28; }
    else return null;
    v.project(this.camera);
    if (v.z > 1) return null;
    return { x: ((v.x + 1) / 2) * this.host.clientWidth, y: ((1 - v.y) / 2) * this.host.clientHeight };
  }

  private bounds() {
    const rs = this.data.rooms;
    if (!rs.length) return { x: 0, z: 0, w: 4, d: 4 };
    const x0 = Math.min(...rs.map((r) => r.x - r.w / 2)), x1 = Math.max(...rs.map((r) => r.x + r.w / 2));
    const z0 = Math.min(...rs.map((r) => r.z - r.d / 2)), z1 = Math.max(...rs.map((r) => r.z + r.d / 2));
    return { x: ((x0 + x1) / 2) * M, z: ((z0 + z1) / 2) * M, w: (x1 - x0) * M, d: (z1 - z0) * M };
  }

  // ───────── Construcción ─────────

  private buildRoom(r: Room) {
    const g = new THREE.Group();
    g.position.set(r.x * M, 0, r.z * M);
    this.root.add(g);
    this.rooms.set(r.id, [g]);
    const first = this.walls.length;
    const w = r.w * M, d = r.d * M, h = r.h * M;
    const scan = !!r.scanAt && this.wantedScans.has(r.id);
    const mine = this.data.places.filter((p) => p.roomId === r.id);
    const base = new THREE.Mesh(r.plan ? new THREE.ExtrudeGeometry(outline(r.plan, WALL), { depth: 0.12, bevelEnabled: false }) : new THREE.BoxGeometry(w + WALL * 2, 0.12, d + WALL * 2), mat("#d9dde7", 0.9));
    base.position.y = r.plan ? -0.124 : -0.064;
    if (r.plan) base.rotation.x = -Math.PI / 2;
    base.receiveShadow = base.castShadow = true;
    g.add(base);
    const mounted = new Map<string, THREE.Object3D>();
    if (scan) this.loadScan(r, g);
    else {
      const map = r.plan?.floor === "loseta" ? tileTexture(w, d) : floorTexture(w, d);
      const floor = new THREE.Mesh(r.plan ? new THREE.ShapeGeometry(outline(r.plan, 0)) : new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map, roughness: 0.5 }));
      if (r.plan) { const at = floor.geometry.getAttribute("position"), uv = floor.geometry.getAttribute("uv"); for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / w + 0.5, at.getY(i) / d + 0.5); }
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      g.add(floor);
      const plain = plaster("#eceaf0"), cap = mat("#ffffff", 0.8), skirt = mat("#fbfbfd", 0.5);
      const sides: [number, number, number, number, string?][] = r.plan ? planSides(r.plan).map((q, i) => [q.len * M, q.x * M, q.z * M, (q.rot * Math.PI) / 180, r.plan!.walls?.[i]]) : [[w, 0, -d / 2, 0], [w, 0, d / 2, Math.PI], [d, -w / 2, 0, Math.PI / 2], [d, w / 2, 0, -Math.PI / 2]];
      for (const [len, x, z, ry, tone] of sides) {
        const paint = tone ? plaster(tone) : plain;
        const inward = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
        const along = new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry));
        // Puertas y ventanas pegadas a esta pared le abren un hueco.
        const holes = mine.filter((p) => (p.kind === "puerta" || p.kind === "ventana") && !p.parentId && Math.abs(Math.sin((p.rot * Math.PI) / 180 - ry)) < 0.3)
          .map((p) => ({ p, rel: new THREE.Vector3(p.x * M - x, 0, p.z * M - z) }))
          .filter(({ rel }) => Math.abs(rel.dot(inward)) < 0.22)
          .map(({ p, rel }) => { const c = rel.dot(along); return { p, x0: Math.max(-len / 2 + 0.01, c - (p.w * M) / 2), x1: Math.min(len / 2 - 0.01, c + (p.w * M) / 2), y0: Math.max(0.001, p.y * M), y1: Math.min(h - 0.02, (p.y + p.h) * M) }; });
        const shape = new THREE.Shape();
        const e = len / 2 + WALL;
        shape.moveTo(-e, 0).lineTo(e, 0).lineTo(e, h).lineTo(-e, h).closePath();
        for (const q of holes) shape.holes.push(new THREE.Path().moveTo(q.x0, q.y0).lineTo(q.x0, q.y1).lineTo(q.x1, q.y1).lineTo(q.x1, q.y0).closePath());
        const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: WALL, bevelEnabled: false }), [paint, cap]);
        m.position.set(x, 0, z).addScaledVector(inward, -WALL);
        m.rotation.y = ry;
        m.receiveShadow = true;
        const shade = new THREE.Mesh(new THREE.PlaneGeometry(len, h), new THREE.MeshBasicMaterial({ map: this.wallShade, transparent: true, depthWrite: false }));
        shade.position.set(0, h / 2, WALL + 0.0015);
        m.add(shade);
        let from = -len / 2;
        for (const q of [...holes.filter((k) => k.p.kind === "puerta").sort((a, b) => a.x0 - b.x0), { x0: len / 2, x1: len / 2 }]) {
          const l = q.x0 - 0.06 - from;
          if (l > 0.03) { const s = new THREE.Mesh(new THREE.BoxGeometry(l, 0.09, 0.014), skirt); s.position.set(from + l / 2, 0.045, WALL + 0.007); s.receiveShadow = true; m.add(s); }
          from = q.x1 + 0.06;
        }
        g.add(m);
        for (const q of holes) mounted.set(q.p.id, m);
        // Lo que cuelga de esta pared se esconde junto con ella.
        for (const p of mine) if (!p.parentId && HANGS.includes(p.kind) && !mounted.has(p.id)) {
          const rel = new THREE.Vector3(p.x * M - x, 0, p.z * M - z);
          const near = Math.abs(rel.dot(inward)) < 0.26 && Math.abs(rel.dot(along)) < len / 2 + 0.05;
          if (near && (p.kind === "bocina" || Math.abs(Math.sin((p.rot * Math.PI) / 180 - ry)) < 0.3)) mounted.set(p.id, m);
        }
        this.walls.push({ len, mesh: m, inward, at: new THREE.Vector3(x + r.x * M, 0, z + r.z * M) });
      }
    }
    for (const p of mine.filter((q) => !q.parentId)) {
      const n = this.buildPlace(p, g, scan);
      n.wall = mounted.get(p.id);
      if (!scan && p.y === 0 && !["puerta", "ventana", "tapete", "cortina"].includes(p.kind)) {
        const s = new THREE.Mesh(new THREE.PlaneGeometry(p.w * M + 0.36, p.d * M + 0.36), new THREE.MeshBasicMaterial({ map: this.shade, transparent: true, depthWrite: false, opacity: p.kind === "librero" || p.kind === "closet" || p.kind === "cajonera" ? 0.62 : 0.4 }));
        s.rotation.x = -Math.PI / 2;
        s.position.y = 0.0135;
        s.renderOrder = 1;
        n.group.add(s);
      }
      for (const c of mine.filter((q) => q.parentId === p.id)) { this.buildPlace(c, n.group, scan, p).wall = n.wall; }
    }
    for (const dv of this.data.devices.filter((x) => x.roomId === r.id)) this.buildDevice(dv, g, h, this.walls.slice(first), r);
  }

  private buildPlace(p: Place, to: THREE.Object3D, ghost: boolean, holder?: Place): PlaceNode {
    const group = new THREE.Group();
    const base = new THREE.Vector3(p.x * M, p.y * M, p.z * M);
    group.position.copy(base);
    group.rotation.y = (p.rot * Math.PI) / 180;
    to.add(group);
    const model = furniture(p, this.data.items.filter((i) => i.placeId === p.id).map((i) => i.name), {
      stands: !!holder && Math.abs(p.y - holder.h) < 3,
      items: this.data.items.filter((i) => i.placeId === p.id),
      bare: this.data.places.some((q) => q.parentId === p.id && ["monitor", "laptop", "teclado"].includes(q.kind)) || (p.kind === "cama" && this.data.places.some((q) => q.roomId === p.roomId && q.kind === "cabecera")),
    });
    compact(model.group);
    model.group.visible = !ghost;
    group.add(model.group);
    const mats: THREE.MeshStandardMaterial[] = [];
    model.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.plain) return;
      o.castShadow = o.receiveShadow = true;
      const m = o.material as THREE.Material;
      if (m instanceof THREE.MeshStandardMaterial && !m.emissiveMap && m.emissiveIntensity === 1 && !m.userData.quiet && !mats.includes(m)) mats.push(m);
    });
    // Caja invisible para tocar, del tamaño real (con un mínimo cómodo para el dedo).
    const box = new THREE.Mesh(new THREE.BoxGeometry(Math.max(p.w * M, 0.1), Math.max(p.h * M, 0.05), Math.max(p.d * M, 0.1)));
    box.position.y = (p.h * M) / 2;
    box.userData.place = p.id;
    box.visible = false; // el rayo sí la toca
    group.add(box);
    // Una caja guardada sale de su repisa (o de abajo de la cama) antes de abrirse.
    const slide = new THREE.Vector3();
    if (holder && model.open && p.y < holder.h - 5) {
      if (holder.kind === "cama") {
        const a = (holder.rot * Math.PI) / 180;
        const side = holder.x * Math.cos(a) - holder.z * Math.sin(a) > 0 ? -1 : 1;
        slide.x = side * ((holder.w / 2 + p.w * 0.45) * M) - base.x;
      } else slide.z = (holder.d / 2 + p.d * 0.42) * M - base.z;
    }
    const node: PlaceNode = { place: p, group, base, slide, mats, box, open: model.open, t: 0 };
    this.places.set(p.id, node);
    return node;
  }

  /** 0–0.5 sale de la repisa, 0.5–1 levanta la tapa. */
  private setOpen(n: PlaceNode, t: number) {
    n.t = t;
    const slides = n.slide.lengthSq() > 0;
    n.group.position.copy(n.base).addScaledVector(n.slide, slides ? ease(Math.min(1, t * 2)) : 0);
    n.open?.(slides ? ease(Math.max(0, t * 2 - 1)) : ease(t));
  }

  private buildDevice(d: Device, parent: THREE.Object3D, roomH: number, walls: WallNode[], r: Room) {
    const g = new THREE.Group();
    g.position.set(d.x * M, d.y * M, d.z * M);
    parent.add(g);
    const node: DeviceNode = { device: d, group: g, hang: [], spin: 0 };
    const hit = new THREE.Mesh(new THREE.SphereGeometry(d.kind === "ventilador" ? 0.3 : 0.17, 10, 8), undefined);
    hit.userData.device = d.id;
    if (d.kind === "luz") {
      const ceiling = d.y * M > roomH * 0.65;
      node.bulb = new THREE.MeshStandardMaterial({ color: "#f3ead8", roughness: 0.5 });
      const flat = ceiling && d.y * M > roomH - 0.12;
      const shade = new THREE.Mesh(flat ? new THREE.CylinderGeometry(0.17, 0.16, 0.035, 40) : ceiling ? new THREE.SphereGeometry(0.13, 24, 16) : new THREE.CylinderGeometry(0.07, 0.11, 0.15, 24), node.bulb);
      shade.position.y = ceiling ? 0 : 0.28;
      g.add(shade);
      const dark = mat("#2b303c", 0.5);
      if (ceiling) {
        const len = Math.max(0.02, roomH - d.y * M);
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, len, 6), dark);
        cord.position.y = len / 2;
        if (!flat) g.add(cord);
        node.hang.push(cord, shade);
      } else {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 8), dark);
        pole.position.y = 0.11;
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.02, 24), dark);
        foot.position.y = 0.01;
        g.add(pole, foot);
      }
      node.light = new THREE.PointLight(0xffd9a0, 0, ceiling ? 7 : 3.2, 1.5);
      if (ceiling && !this.lite && this.shadowLamps < 3) { this.shadowLamps++; node.light.castShadow = true; node.light.shadow.mapSize.set(512, 512); node.light.shadow.bias = -0.004; node.light.shadow.radius = 5; node.light.shadow.autoUpdate = false };
      node.light.position.y = ceiling ? -0.2 : 0.3;
      node.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      node.halo.scale.setScalar(ceiling ? 1.1 : 0.7);
      node.halo.position.y = shade.position.y;
      hit.position.y = shade.position.y;
      g.add(node.light, node.halo);
    } else if (d.kind === "tira") {
      node.bulb = new THREE.MeshStandardMaterial({ color: "#efe9dc", roughness: 0.5 });
      node.wash = [];
      const wash = (x: number, y: number, z: number, reach: number) => { const q = new THREE.PointLight(0xffd9a0, 0, reach, 1.4); q.position.set(x, y, z); parent.add(q); node.wash!.push(q); };
      if (goesAround(d, roomH / M)) {
        node.paint = new THREE.MeshBasicMaterial({ map: fadeTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
        // Dos vueltas al cuarto. Cada tramo vive en su pared, así que se esconde con ella.
        for (const w of walls) {
          for (const drop of [0, 0.06]) {
            const s = new THREE.Mesh(new THREE.BoxGeometry(w.len - 0.03, 0.013, 0.008), node.bulb);
            s.position.set(0, d.y * M - drop, WALL + 0.012);
            w.mesh.add(s);
          }
          // El resplandor va pintado en la pared: una luz de verdad por pared haría lento el cel.
          const fall = Math.min(1.3, d.y * M);
          const p = new THREE.Mesh(new THREE.PlaneGeometry(w.len, fall), node.paint);
          p.position.set(0, d.y * M - fall / 2 + 0.02, WALL + 0.004);
          w.mesh.add(p);
        }
        wash(0, d.y * M - 0.25, 0, 5);
      } else {
        const here = new THREE.Vector3((d.x + r.x) * M, 0, (d.z + r.z) * M);
        const far = (w: WallNode) => Math.abs(here.clone().sub(w.at).dot(w.inward));
        const near = [...walls].sort((a, b) => far(a) - far(b))[0]?.inward ?? new THREE.Vector3(0, 0, 1);
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.016, 0.01), node.bulb);
        s.rotation.y = Math.atan2(near.x, near.z);
        g.add(s);
        wash(d.x * M - near.x * 0.06, d.y * M, d.z * M - near.z * 0.06, 2.2);
        node.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        node.halo.scale.set(1.5, 0.8, 1);
        g.add(node.halo);
      }
    } else if (d.kind === "ventilador" && /torre|vertical/i.test(d.name)) {
      const shell = mat("#23252d", 0.45), grille = mat("#0f1116", 0.8);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.03, 32), shell);
      foot.position.y = 0.015;
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.62, 10, 32), shell);
      body.position.y = 0.44;
      const face = new THREE.Group();
      face.rotation.y = Math.atan2(-d.x, -d.z);
      for (let i = 0; i < 17; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.008, 0.02), grille); s.position.set(0, 0.18 + i * 0.03, 0.078); face.add(s); }
      node.bulb = new THREE.MeshStandardMaterial({ color: "#8790a2" });
      const led = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 24), node.bulb);
      led.rotation.x = Math.PI / 2; led.position.set(0, 0.73, 0.084);
      face.add(led);
      hit.position.y = 0.45;
      g.add(foot, body, face);
    } else if (d.kind === "ventilador") {
      const dark = mat("#2b303c", 0.5);
      const light = mat("#dfe5f2", 0.6);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.03, 28), dark);
      foot.position.y = 0.015;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.85, 10), dark);
      pole.position.y = 0.45;
      const head = new THREE.Group();
      head.position.y = 0.95;
      if (d.y > 40) { pole.scale.y = 0.2; pole.position.y = 0.1; head.position.y = 0.26; } // de mesa
      head.rotation.y = Math.atan2(-d.x, -d.z);
      for (const z of [0.02, 0.1]) {
        const cage = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.007, 8, 40), light);
        cage.position.z = z;
        head.add(cage);
      }
      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 20), dark);
      motor.rotation.x = Math.PI / 2;
      const blades = new THREE.Group();
      blades.position.z = 0.06;
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        const b = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.15, 0.008, 2, 0.004), mat(d.y > 40 ? "#23252d" : "#6e8fff", 0.4));
        b.position.y = 0.105;
        b.rotation.y = 0.5;
        arm.rotation.z = (i * Math.PI) / 2;
        arm.add(b);
        blades.add(arm);
      }
      head.add(motor, blades);
      node.blades = blades;
      hit.position.y = 0.95;
      g.add(foot, pole, head);
    } else {
      const m = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.1, 0.05, 3, 0.012), mat("#eef1f8", 0.5));
      m.position.y = 0.05;
      node.bulb = new THREE.MeshStandardMaterial({ color: "#8790a2" });
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), node.bulb);
      led.position.set(0, 0.075, 0.027);
      hit.position.y = 0.05;
      g.add(m, led);
    }
    g.traverse((o) => { if (o instanceof THREE.Mesh && !isLight(d.kind)) o.castShadow = true; });
    hit.visible = false; // el rayo sí la toca
    g.add(hit);
    this.devices.set(d.id, node);
  }

  onScanError: (roomId: string) => void = () => {};

  private loadScan(r: Room, g: THREE.Group) {
    const place = (obj: THREE.Object3D) => {
      obj.rotation.y = (r.scanRot * Math.PI) / 180;
      obj.position.set(r.scanX * M, r.scanY * M, r.scanZ * M);
      g.add(obj);
      this.touch(4);
    };
    const cached = this.scans.get(r.id);
    if (cached && cached.at === r.scanAt) return place(cached.obj);
    new GLTFLoader().load(
      this.scanUrl(r),
      (gltf) => {
        if (this.disposed) return;
        const b = new THREE.Box3().setFromObject(gltf.scene);
        const c = b.getCenter(new THREE.Vector3());
        gltf.scene.position.set(-c.x, -b.min.y, -c.z);
        const obj = new THREE.Group();
        obj.userData.keep = true;
        obj.add(gltf.scene);
        this.scans.set(r.id, { at: r.scanAt!, obj });
        // Mientras cargaba pudo cambiar todo: se vuelve a armar con lo más nuevo.
        this.setData(this.data, this.wantedScans);
      },
      undefined,
      () => this.onScanError(r.id),
    );
  }

  private clear(o: THREE.Object3D) {
    for (const c of [...o.children]) {
      if (!c.userData.keep) {
        this.clear(c);
        if (c instanceof THREE.Mesh || c instanceof THREE.Sprite) {
          if (c instanceof THREE.Mesh) c.geometry.dispose();
          for (const m of [c.material].flat() as THREE.MeshStandardMaterial[]) { if (m.map && !m.map.userData.shared) m.map.dispose(); m.dispose(); }
        }
      }
      c.removeFromParent();
    }
  }

  // ───────── Tocar y arrastrar ─────────

  private ray(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    return rc;
  }

  private lamps = false;
  private pick(e: PointerEvent): { place?: string; device?: string; point: THREE.Vector3 } | null {
    const targets: THREE.Object3D[] = [];
    for (const n of this.places.values()) if (this.inView(n.place.roomId) && (!n.wall || n.wall.visible) && !this.hidden(n.place)) targets.push(n.box);
    // Las luces solo se tocan desde su apartado: si no, un clic a la repisa podía apagar la del techo.
    if (this.lamps) for (const n of this.devices.values()) if (this.inView(n.device.roomId)) n.group.traverse((o) => { if (o.userData.device) targets.push(o); });
    const hits = this.ray(e).intersectObjects(targets, false);
    const h = hits[0];
    if (!h) return null;
    // La caja de adentro gana sobre el mueble que la contiene.
    const child = hits.find((x) => x.object.userData.place && this.places.get(x.object.userData.place)!.place.parentId === h.object.userData.place);
    const best = child ?? h;
    return { place: best.object.userData.place, device: best.object.userData.device, point: best.point };
  }

  private onDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY };
    if (!this.editing || !e.isPrimary) return;
    const h = this.pick(e);
    // Solo se arrastra lo que ya está seleccionado, para no mover cosas sin querer.
    if (!h?.place || h.place !== this.focusId) return;
    const n = this.places.get(h.place)!;
    const pos = n.group.getWorldPosition(new THREE.Vector3());
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -h.point.y);
    this.drag = { id: h.place, plane, off: pos.sub(h.point).setY(0), moved: false };
    this.controls.enabled = false;
    this.renderer.domElement.setPointerCapture(e.pointerId);
  };

  private onMove = (e: PointerEvent) => {
    if (!this.drag) return;
    const n = this.places.get(this.drag.id);
    const at = this.ray(e).ray.intersectPlane(this.drag.plane, new THREE.Vector3());
    if (!n || !at) return;
    const local = n.group.parent!.worldToLocal(at.add(this.drag.off));
    const snap = n.place.parentId ? 1 : 5;
    const box = n.place.parentId ? this.places.get(n.place.parentId)!.place : this.data.rooms.find((r) => r.id === n.place.roomId)!;
    const to = clampInside({ ...n.place, x: Math.round(local.x / M / snap) * snap, z: Math.round(local.z / M / snap) * snap }, box);
    if (to.x === n.place.x && to.z === n.place.z) return;
    n.place = { ...n.place, ...to };
    n.base.set(to.x * M, n.place.y * M, to.z * M);
    this.setOpen(n, n.t);
    this.shadows(false);
    this.drag.moved = true;
    this.touch(4);
  };

  private onUp = (e: PointerEvent) => {
    const start = this.down;
    this.down = null;
    const d = this.endDrag();
    if (d?.moved) return this.ev.onMove(d.id, this.places.get(d.id)!.place.x, this.places.get(d.id)!.place.z);
    if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 7) return;
    const h = this.pick(e);
    if (h?.device) this.ev.onDevice(h.device);
    else this.ev.onPlace(h?.place ?? null);
  };
  private onCancel = () => { this.down = null; if (this.endDrag()?.moved) this.setData(this.data, this.wantedScans); };
  private endDrag() { const d = this.drag; this.drag = null; this.controls.enabled = true; return d; }

  // ───────── Cuadro a cuadro ─────────

  private touch(n = 2) { this.dirty = Math.max(this.dirty, n); }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, -this.inset.left / 2, this.inset.bottom / 2 - (this.embed ? 0 : this.inset.bottom ? 28 : 18), w, h);
    this.camera.updateProjectionMatrix();
    this.touch();
  }

  private worldBox(n: PlaceNode) {
    // Al abrir desde un enlace todavía no se ha dibujado nada: hay que calcular dónde quedó el mueble y todo lo que lo contiene.
    n.box.updateWorldMatrix(true, false);
    return new THREE.Box3().setFromObject(n.box);
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.visible && !document.hidden) this.step(dt);
  };

  /** Un paso de animación. Solo dibuja si algo cambió o se está moviendo. */
  step(dt: number) {
    this.clock += dt;
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / f.dur);
      const k = ease(f.t);
      this.camera.position.lerpVectors(f.p0, f.p1, k);
      if (f.dur > 1) this.camera.position.y += Math.sin(Math.PI * k) * 0.35;
      this.controls.target.lerpVectors(f.q0, f.q1, k);
      if (f.t >= 1) this.fly = null;
      this.touch();
    }
    this.controls.update();
    for (const [id, n] of this.devices) {
      if (!n.blades) continue;
      const goal = this.states[id]?.on ? 16 : 0;
      n.spin += (goal - n.spin) * Math.min(1, dt * 1.6);
      if (n.spin > 0.05) { n.blades.rotation.z -= (this.calm ? 0 : n.spin) * dt; if (!this.calm) this.touch(1); }
    }
    for (const [id, n] of this.places) {
      if (!n.open) continue;
      // Se abre cuando la cámara ya va llegando.
      const goal = id === this.focusId && !this.editing && (!this.fly || this.fly.t > 0.45) ? 1 : id === this.focusId && !this.editing ? n.t : 0;
      if (n.t === goal) continue;
      const by = this.calm ? 1 : dt / (goal ? 1.05 : 0.6);
      this.setOpen(n, goal > n.t ? Math.min(goal, n.t + by) : Math.max(goal, n.t - by));
      this.shadows(n.t === goal);
      this.touch();
    }
    this.dim = this.toward(this.dim, this.focusId && !this.editing ? 1 : 0, dt * 4);
    this.nightMix = this.toward(this.nightMix, this.night ? 1 : 0, dt * 5);
    const n = this.focusId ? this.places.get(this.focusId) : undefined;
    // El pulso llama la atención unos segundos y luego se queda quieto, para no gastar batería.
    if (n && this.clock - this.focusAt < 6) this.touch(1);
    if (this.dirty <= 0) {
      this.busy = 0;
      // Ya se quedó quieto: un último cuadro con toda la nitidez.
      if (this.ratio === this.sharp) return;
      this.resolution(this.sharp);
    } else {
      this.dirty--;
      this.pace(dt);
    }

    for (const w of this.walls) w.mesh.visible = this.camera.position.clone().sub(w.at).dot(w.inward) > 0;
    for (const p of this.places.values()) if (p.wall) p.group.visible = p.wall.visible || (this.editing && p === n);
    for (const p of this.places.values()) if (!p.place.parentId) { const off = this.hidden(p.place); if (off) p.group.visible = false; else if (!p.wall) p.group.visible = true; }
    // Las lámparas colgantes no deben tapar lo que buscabas.
    for (const q of this.devices.values()) for (const o of q.hang) o.visible = !this.focusId;
    if (this.focusId) for (const q of this.devices.values()) if (q.hang.length && q.halo) q.halo.visible = false;
    if (!this.focusId) for (const q of this.devices.values()) if (q.halo) q.halo.visible = true;
    const mix = (day: number, night: number) => day + (night - day) * this.nightMix;
    const k = 1 - this.dim * 0.5;
    this.hemi.intensity = mix(0.8, this.embed ? 0.42 : 0.16) * k;
    this.sun.intensity = mix(1.95, 0.22) * k;
    this.sun.color.setHex(0xfff0d8).lerp(new THREE.Color(0x8fa6ff), this.nightMix);
    this.scene.environmentIntensity = mix(0.42, 0.13) * k;
    this.highlight(n);
    this.renderer.render(this.scene, this.camera);
    this.ev.onFrame();
  }

  private resolution(r: number) {
    if (this.ratio === r) return;
    this.ratio = r;
    this.renderer.setPixelRatio(r);
  }

  /** En movimiento importa más la fluidez que la nitidez. */
  private pace(dt: number) {
    if (dt <= 0 || ++this.busy < 4) return;
    this.slow = dt > 0.024 ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow > 8 && this.brisk > 1) { this.brisk = Math.max(1, this.brisk - 0.25); this.slow = 0; }
    this.resolution(this.brisk);
  }

  private toward(v: number, goal: number, by: number) {
    if (Math.abs(goal - v) < 0.004) return goal;
    this.touch();
    return this.calm ? goal : v + (goal - v) * Math.min(1, by);
  }

  private lit: PlaceNode | null = null;
  private highlight(n: PlaceNode | undefined) {
    if (this.lit && this.lit !== n) for (const m of this.lit.mats) { m.emissive.setHex(0); m.emissiveIntensity = 1; }
    this.lit = n ?? null;
    this.outline.visible = !!n && this.editing;
    this.spot.intensity = 0;
    if (!n) return;
    const age = this.clock - this.focusAt;
    const pulse = this.calm || age > 6 ? 0.45 : 0.45 + 0.55 * Math.sin(age * 3.2) * Math.max(0, 1 - age / 6);
    const big = Math.max(n.place.w, n.place.d) > 75;
    for (const m of n.mats) { m.emissive.setHex(FOUND); m.emissiveIntensity = this.editing ? 0.06 : Math.max(0.02, (big ? 0.05 : 0.13) + pulse * (big ? 0.05 : 0.13)); }
    const b = this.worldBox(n);
    const c = b.getCenter(new THREE.Vector3());
    if (this.editing) {
      const q = (n.box.geometry as THREE.BoxGeometry).parameters;
      n.box.updateWorldMatrix(true, false);
      this.outline.matrix.copy(n.box.matrixWorld).multiply(new THREE.Matrix4().makeScale(q.width + 0.02, q.height + 0.02, q.depth + 0.02));
      this.outline.matrixWorldNeedsUpdate = true;
      return;
    }
    this.spot.position.set(c.x, b.max.y + (big ? 0.1 : 0.16), c.z);
    this.spot.intensity = (big ? 0.5 : 0.75 + pulse * 0.4) * this.dim;
  }
}

/** Junta las piezas del mismo material: el celular dibuja mucho menos cosas por cuadro. */
function compact(o: THREE.Object3D) {
  for (const c of [...o.children]) if (c instanceof THREE.Group) compact(c);
  const by = new Map<THREE.Material, THREE.Mesh[]>();
  for (const c of o.children) if (c instanceof THREE.Mesh && !(c instanceof THREE.InstancedMesh) && !c.userData.plain && !Array.isArray(c.material)) by.set(c.material, [...(by.get(c.material) ?? []), c]);
  for (const [m, list] of by) {
    if (list.length < 2) continue;
    const parts = list.map((q) => { q.updateMatrix(); const g = q.geometry.index ? q.geometry.toNonIndexed() : q.geometry.clone(); g.applyMatrix4(q.matrix); for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k); return g; });
    const merged = mergeGeometries(parts);
    if (!merged) continue;
    for (const q of list) { q.geometry.dispose(); q.removeFromParent(); }
    o.add(new THREE.Mesh(merged, m));
  }
}

// ───────── Texturas dibujadas ─────────

/** Duela con veta, y sombra suave junto a las paredes. */
let fade: THREE.Texture | null = null;
/** Resplandor que baja de una tira: fuerte arriba y nada abajo. */
function fadeTexture() {
  if (fade) return fade;
  const [c, x] = canvas(4, 128), g = x.createLinearGradient(0, 0, 0, 128);
  for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(255,255,255,${(1 - i / 8) ** 2.2})`);
  x.fillStyle = g; x.fillRect(0, 0, 4, 128);
  fade = tex(c);
  fade.userData.shared = true;
  return fade;
}

/** Muebles que cuelgan de una pared. */
const HANGS: PlaceKind[] = ["repisa", "skadis", "pizarron", "cortina", "bocina", "puerta", "ventana", "espejo", "cuadro", "gorras", "patineta", "volante", "reloj", "colgado"];

/** Contorno del piso (en metros), crecido `grow` hacia afuera. */
function outline(plan: Plan, grow: number) {
  const s = planSides(plan), n = s.length;
  const pts = s.map((b, i) => {
    // Cruce de esta pared con la anterior, ambas recorridas hacia afuera.
    const a = s[(i + n - 1) % n]!;
    const ca = a.nx * a.x * M + a.nz * a.z * M - grow, cb = b.nx * b.x * M + b.nz * b.z * M - grow;
    const det = a.nx * b.nz - a.nz * b.nx;
    return new THREE.Vector2((ca * b.nz - a.nz * cb) / det, -(a.nx * cb - ca * b.nx) / det);
  });
  return new THREE.Shape(pts);
}

function tileTexture(w: number, d: number) {
  const px = Math.min(230, 2048 / Math.max(w, d));
  const [c, x] = canvas(Math.ceil(w * px), Math.ceil(d * px));
  const r = random(9), s = 0.33 * px;
  for (let y = 0; y < c.height; y += s) for (let u = 0; u < c.width; u += s) {
    x.fillStyle = `hsl(${24 + r() * 4} ${24 + r() * 5}% ${58 + r() * 5}%)`;
    x.fillRect(u, y, s, s);
    for (let i = 0; i < 26; i++) { x.fillStyle = `hsla(22,26%,${r() > 0.5 ? 70 : 44}%,.09)`; x.beginPath(); x.ellipse(u + r() * s, y + r() * s, r() * s * 0.2, r() * s * 0.12, r() * 3, 0, 7); x.fill(); }
    x.strokeStyle = "rgba(70,48,36,.55)"; x.lineWidth = 2.2; x.strokeRect(u, y, s, s);
  }
  return tex(c);
}

function floorTexture(w: number, d: number) {
  const px = Math.min(230, 2048 / Math.max(w, d));
  const [c, x] = canvas(Math.ceil(w * px), Math.ceil(d * px));
  const plank = 0.145 * px;
  const r = random(7);
  for (let y = 0; y < c.height; y += plank) {
    for (let u = -r() * px * 1.2; u < c.width; ) {
      const len = px * (0.9 + r() * 0.7);
      const l = 55 + r() * 9;
      x.fillStyle = `hsl(${29 + r() * 5} ${32 + r() * 8}% ${l}%)`;
      x.fillRect(u, y, len, plank);
      for (let i = 0; i < 9; i++) {
        x.strokeStyle = `hsla(26,45%,${l - 14 + r() * 8}%,${0.12 + r() * 0.22})`;
        x.lineWidth = 0.5 + r() * 1.4;
        const yy = y + r() * plank, bend = (r() - 0.5) * plank * 0.3;
        x.beginPath();
        x.moveTo(u, yy);
        x.quadraticCurveTo(u + len / 2, yy + bend, u + len, yy);
        x.stroke();
      }
      x.fillStyle = "rgba(52,30,14,.5)";
      x.fillRect(u, y, 1.2, plank);
      u += len;
    }
    x.fillStyle = "rgba(52,30,14,.42)";
    x.fillRect(0, y, c.width, 1.2);
  }
  const e = 0.42 * px;
  const edge = (gx0: number, gy0: number, gx1: number, gy1: number) => { const g = x.createLinearGradient(gx0, gy0, gx1, gy1); g.addColorStop(0, "rgba(38,24,20,.42)"); g.addColorStop(0.35, "rgba(38,24,20,.13)"); g.addColorStop(1, "rgba(38,24,20,0)"); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); };
  edge(0, 0, 0, e); edge(0, c.height, 0, c.height - e); edge(0, 0, e, 0); edge(c.width, 0, c.width - e, 0);
  return tex(c);
}

/** Sombra de contacto: un rectángulo muy difuminado. */
function shadeTexture() {
  const [c, x] = canvas(128, 128);
  x.shadowColor = "rgba(24,14,12,1)";
  x.shadowBlur = 24;
  x.shadowOffsetX = 200;
  x.fillRect(24 - 200, 24, 80, 80);
  const t = tex(c);
  t.userData.shared = true;
  return t;
}

function wallShadeTexture() {
  const [c, x] = canvas(256, 128);
  const g = (a: number, b: number, cc: number, d: number, o: number) => { const q = x.createLinearGradient(a, b, cc, d); q.addColorStop(0, `rgba(40,36,60,${o})`); q.addColorStop(1, "rgba(40,36,60,0)"); x.fillStyle = q; x.fillRect(0, 0, 256, 128); };
  g(0, 128, 0, 92, 0.26); g(0, 0, 30, 0, 0.2); g(256, 0, 226, 0, 0.2);
  const t = tex(c);
  t.userData.shared = true;
  return t;
}

function glowTexture() {
  const [c, x] = canvas(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,.9)");
  g.addColorStop(0.25, "rgba(255,255,255,.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = tex(c);
  t.userData.shared = true;
  return t;
}
