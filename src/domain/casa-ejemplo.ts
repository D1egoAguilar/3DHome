import { KIND, levels, type CasaData, type Device, type Item, type Place, type PlaceKind } from "./casa";

/** Casa FICTICIA para la demo. No corresponde a ninguna casa real. */
export function exampleCasa(): CasaData {
  const room = (id: string, name: string, w: number, d: number, x: number) => ({ id, name, w, d, h: 240, x, z: 0, scanAt: null, scanRot: 0, scanX: 0, scanY: 0, scanZ: 0 });
  const places: Place[] = [];
  const put = (id: string, kind: PlaceKind, name: string, roomId: string, x: number, z: number, o: Partial<Place> = {}) => {
    const k = KIND[kind];
    places.push({ id, roomId, parentId: null, name, kind, x, y: 0, z, w: k.w, d: k.d, h: k.h, rot: 0, color: k.color, ...o });
  };
  const inside = (id: string, parent: string, level: number, name: string, x: number, color: string, o: Partial<Place> = {}) => {
    const p = places.find((q) => q.id === parent)!;
    put(id, o.kind ?? "caja", name, p.roomId, x, 0, { parentId: parent, y: levels(p)[level]!.y, w: 26, d: 24, h: 18, color, ...o });
  };
  const C = "ej-cuarto";
  const T = "ej-taller";
  put("ej-librero", "librero", "Librero", C, -145, -158, { w: 100, h: 184 });
  put("ej-escritorio", "escritorio", "Escritorio", C, 10, -140, { w: 150 });
  put("ej-buro", "cajonera", "Buró", C, 172, -152, { w: 45, d: 40, h: 55 });
  put("ej-cama", "cama", "Cama", C, 124, 62, {});
  put("ej-closet", "closet", "Clóset", C, -168, 88, { rot: 90, w: 150 });
  put("ej-cockpit", "cockpit", "Cockpit", C, -40, 78, {});
  put("ej-silla", "silla", "Silla", C, 5, -72, { rot: 180 });
  put("ej-ventana", "ventana", "Ventana", C, 95, -177, { y: 105 });
  put("ej-puerta", "puerta", "Puerta", C, -197, -45, { rot: 90 });
  put("ej-tapete", "tapete", "Tapete", C, -38, -10, { w: 150, d: 100, color: "#3f5f8a" });
  put("ej-planta", "planta", "Planta", C, 100, -155, {});
  put("ej-pc", "pc", "Compu", C, 0, 0, { parentId: "ej-escritorio", x: 58, z: -4, y: 0 });
  put("ej-dj", "consola", "Controlador DJ", C, 0, 0, { parentId: "ej-escritorio", x: -48, z: 12, y: 75 });
  put("ej-imp", "impresora", "Impresora 3D", T, 0, 0, { parentId: "ej-mesa", x: 54, z: 0, y: 85 });
  inside("ej-c-video", "ej-librero", 3, "Caja de cables de video", -30, "#6e8fff");
  inside("ej-c-usb", "ej-librero", 3, "Caja de cables USB", 0, "#f25d52");
  inside("ej-c-audio", "ej-librero", 3, "Caja de audio", 30, "#35c57e");
  inside("ej-c-red", "ej-librero", 2, "Caja de red", -30, "#a88cff");
  inside("ej-c-pilas", "ej-librero", 2, "Pilas y cargadores", 2, "#f0c02e");
  inside("ej-c-docs", "ej-librero", 4, "Documentos", -18, "#e4e0d8", { w: 40 });
  inside("ej-c-ropa", "ej-closet", 0, "Ropa de frío", -35, "#9aa3b6", { w: 55, d: 40, h: 26 });
  inside("ej-c-cama", "ej-cama", 1, "Caja debajo de la cama", 0, "#5fa8a0", { w: 70, d: 55, h: 18 });
  put("ej-mesa", "mesa", "Mesa de trabajo", T, 42, -118, { w: 150, d: 60, h: 85 });
  put("ej-repisa", "librero", "Repisa metálica", T, -101, 10, { rot: 90, w: 120, d: 38, h: 150, color: "#717a8c" });
  inside("ej-t-roja", "ej-mesa", 0, "Caja de herramientas", -40, "#d2352b", { kind: "herramientas", w: 48, d: 24, h: 24 });
  inside("ej-t-torn", "ej-mesa", 0, "Tornillos y taquetes", 8, "#f0c02e", { w: 30, h: 12 });
  inside("ej-t-elec", "ej-repisa", 1, "Material eléctrico", -38, "#6e8fff", { w: 34, d: 28 });
  inside("ej-t-3d", "ej-repisa", 1, "Impresión 3D", 2, "#35c57e", { w: 34, d: 28 });
  inside("ej-t-pint", "ej-repisa", 2, "Pintura y cintas", -20, "#a88cff", { w: 40, d: 28 });

  const items: Item[] = [];
  const add = (placeId: string, list: [string, number?, string?][]) =>
    list.forEach(([name, qty = 1, spot = null as unknown as string]) => items.push({ id: `ej-i${items.length}`, placeId, name, qty, spot, notes: null, photoAt: null }));
  add("ej-c-video", [["Cable HDMI 2 m", 3], ["Cable HDMI 5 m"], ["Cable DisplayPort 1.5 m", 2], ["Adaptador HDMI a VGA"], ["Adaptador USB-C a HDMI"]]);
  add("ej-c-usb", [["Cable USB-C a USB-C 1 m", 4], ["Cable USB-C 3 m"], ["Cable USB-A a micro USB", 5], ["Hub USB 4 puertos"], ["Memoria USB 64 GB", 2]]);
  add("ej-c-audio", [["Cable RCA 1 m", 2], ["Adaptador 6.3 mm a 3.5 mm", 2], ["Cable auxiliar 3.5 mm"], ["Audífonos de repuesto"]]);
  add("ej-c-red", [["Cable Ethernet 3 m", 4], ["Cable Ethernet 10 m"], ["Conectores RJ45", 30, "bolsita transparente"], ["Pinzas para RJ45"]]);
  add("ej-c-pilas", [["Pilas AA", 12], ["Pilas AAA", 8], ["Cargador USB-C 30 W", 2], ["Batería portátil"]]);
  add("ej-c-docs", [["Pasaporte", 1, "folder azul"], ["Garantías de aparatos", 1, "folder rojo"], ["Facturas"]]);
  add("ej-escritorio", [["Tijeras", 1, "cajón derecho"], ["Controlador DJ"], ["Teclado extra", 1, "cajón izquierdo"]]);
  add("ej-buro", [["Termómetro", 1, "cajón de arriba"], ["Lámpara de lectura"], ["Control de la tele"]]);
  add("ej-closet", [["Maleta mediana", 1, "arriba"], ["Traje negro", 1, "colgado al fondo"]]);
  add("ej-c-ropa", [["Chamarra gruesa"], ["Guantes", 2], ["Bufanda"]]);
  add("ej-c-cama", [["Cobija extra", 2], ["Colchón inflable"]]);
  add("ej-t-roja", [["Desarmador de cruz", 2], ["Desarmador plano", 2], ["Martillo"], ["Pinzas de punta"], ["Flexómetro 5 m"], ["Llaves Allen", 1, "charola de arriba"]]);
  add("ej-t-torn", [["Tornillos M3", 50], ["Tornillos para madera", 40], ["Taquetes de 1/4", 25]]);
  add("ej-t-elec", [["Multímetro"], ["Cinta de aislar", 3], ["Cautín"], ["Extensión eléctrica 5 m"]]);
  add("ej-t-3d", [["Filamento PLA negro"], ["Boquilla 0.4 mm", 3], ["Espátula"]]);
  add("ej-t-pint", [["Cinta masking", 2], ["Brochas", 3], ["Pintura blanca"]]);
  add("ej-mesa", [["Taladro", 1, "colgado abajo"], ["Brocas", 1, "estuche verde"]]);

  const devices: Device[] = [
    { id: "ej-d-techo", roomId: C, name: "Luz del techo", kind: "luz", entityId: null, x: 0, y: 222, z: 0 },
    { id: "ej-d-escr", roomId: C, name: "Lámpara del escritorio", kind: "luz", entityId: null, x: 78, y: 75, z: -158 },
    { id: "ej-d-buro", roomId: C, name: "Lámpara del buró", kind: "luz", entityId: null, x: 172, y: 55, z: -152 },
    { id: "ej-d-vent", roomId: C, name: "Ventilador", kind: "ventilador", entityId: null, x: -85, y: 0, z: -95 },
    { id: "ej-d-taller", roomId: T, name: "Luz del taller", kind: "luz", entityId: null, x: 0, y: 222, z: 0 },
  ];
  return { rooms: [room(C, "Mi cuarto", 400, 360, 0), room(T, "Taller", 240, 300, 340)], places, items, devices };
}
