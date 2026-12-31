"use client";

import { useEffect, useRef, useState } from "react";

const MAX_SIDE = 640;

/** Reduce la foto en el propio teléfono (JPEG, máx. 640 px); de paso se pierde la ubicación y demás datos de la cámara. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Foto opcional de una prenda. Manda `photo`: data URL nueva, "quitar" o vacío (sin cambios). */
export function PhotoInput({ id, current }: { id: string; current?: string | null }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  // El formulario se limpia al guardar: también hay que limpiar la vista previa.
  useEffect(() => {
    const form = input.current?.form;
    const reset = () => {
      setValue("");
      setError("");
    };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);

  // Tras guardar una edición la foto nueva ya viene del servidor.
  useEffect(() => {
    setValue("");
    if (input.current) input.current.value = "";
  }, [current]);

  async function pick(file: File | undefined) {
    const el = input.current!;
    setError("");
    if (!file) return setValue("");
    el.setCustomValidity("Espera un momento: se está preparando la foto.");
    try {
      setValue(await shrink(file));
    } catch {
      setValue("");
      el.value = "";
      setError("No se pudo leer esa foto. Intenta con otra.");
    } finally {
      el.setCustomValidity("");
    }
  }

  const preview = value === "quitar" ? null : value || current;
  return (
    <div>
      <label className="label" htmlFor={id}>Foto (opcional)</label>
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview && <img src={preview} alt="Vista previa" className="h-14 w-14 shrink-0 rounded-lg border border-line object-cover" />}
        <input ref={input} id={id} type="file" accept="image/*" className="input min-w-0 text-xs" onChange={(e) => void pick(e.target.files?.[0])} />
        {preview && (
          <button
            type="button"
            className="shrink-0 text-xs text-muted hover:text-neg"
            onClick={() => {
              input.current!.value = "";
              setValue(value || !current ? "" : "quitar");
            }}
          >
            Quitar
          </button>
        )}
      </div>
      <input type="hidden" name="photo" value={value} />
      {value === "quitar" && <p className="mt-1 text-xs text-muted">La foto se borra al guardar.</p>}
      {error && <p role="alert" className="mt-1 text-xs text-neg">{error}</p>}
    </div>
  );
}
