import { ENDPOINTS } from "../constants/index.js";
import { request } from "../core/http.js";
import { err, ok, type Result } from "../core/result.js";

/**
 * Lagerkontroll mot sessionens aktiva butik — samma bedömning som kassans
 * "Hantera varukorg". Kör `ensureStore` först, annars gäller svaret e-handelns
 * allmänna sortiment.
 *
 * - `i_lager`: produkten finns och går att köpa i butiken.
 * - `slut`: produkten finns i butikens sortiment men är tillfälligt slut.
 * - `ej_i_sortiment`: produktsidan svarar 404/400 med butiken aktiv — butiken
 *   säljer den inte (eller inte just nu). Så såg den slutsålda eko-kycklingen ut.
 * - `okant`: kontrollen misslyckades av annat skäl; behandla som osäker.
 */
export type StockStatus = "i_lager" | "slut" | "ej_i_sortiment" | "okant";

export interface StockLine {
  code: string;
  name: string | null;
  status: StockStatus;
  note?: string;
}

const CONCURRENCY = 4;

async function checkOne(cookies: string, code: string): Promise<Result<StockLine>> {
  const res = await request<Record<string, unknown>>(
    `${ENDPOINTS.product}/${encodeURIComponent(code)}`,
    { cookies },
  );
  if (!res.ok) {
    if (res.kind === "AUTH_EXPIRED") return res;
    if (res.status === 404 || res.status === 400) {
      return ok({ code, name: null, status: "ej_i_sortiment" });
    }
    return ok({ code, name: null, status: "okant", note: `${res.kind}: ${res.message}` });
  }
  const d = res.data ?? {};
  const name = typeof d.name === "string" ? d.name : null;
  if (d.outOfStock === true) return ok({ code, name, status: "slut" });
  if (d.addToCartDisabled === true || d.online === false) {
    return ok({ code, name, status: "slut", note: "går inte att lägga i varukorgen" });
  }
  return ok({ code, name, status: "i_lager" });
}

/** Kontrollera upp till 50 produktkoder. Ordningen i svaret följer indata. */
export async function checkStock(
  cookies: string,
  codes: string[],
): Promise<Result<StockLine[]>> {
  const unique = [...new Set(codes)].slice(0, 50);
  const out: StockLine[] = new Array(unique.length);
  let next = 0;
  let authError: Result<never> | null = null;

  async function worker(): Promise<void> {
    while (next < unique.length && !authError) {
      const i = next++;
      const r = await checkOne(cookies, unique[i]!);
      if (!r.ok) {
        authError = err(r.kind, r.message, r.status);
        return;
      }
      out[i] = r.data;
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, unique.length) }, worker));
  if (authError) return authError;
  return ok(out);
}
