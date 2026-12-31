import type { LightOrder } from "@/domain/casa";

export interface OrderResult { ok: boolean; message: string; /** Los que no cambiaron. */ failed?: string[] }

/**
 * Manda órdenes a los aparatos. Va por fetch y no por Server Action: esas se forman en fila,
 * y una tira Bluetooth lenta detenía el siguiente ambiente.
 */
export async function sendOrders(orders: LightOrder[]): Promise<OrderResult> {
  const res = await fetch("/api/casa/aparatos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orders }) });
  if (res.status === 401) return { ok: false, message: "Tu sesión terminó. Vuelve a entrar." };
  return (await res.json()) as OrderResult;
}
