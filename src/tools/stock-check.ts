import { DEFAULT_STORE_ID } from "../config.js";
import { getCart } from "../upstream/cart.js";
import { checkStock, type StockLine } from "../upstream/stock.js";
import { ensureStore } from "../upstream/store-session.js";
import type { Result } from "../core/result.js";
import { ok } from "../core/result.js";

/**
 * Kassans lagerkoll som en funktion: aktivera butiken, kontrollera koderna,
 * forma svaret. Delas av willys_check_stock och willys_plan_apply.
 */
export interface StockReport {
  butik: string | null;
  kontrollerade: number;
  allt_i_lager: boolean;
  problem: Array<{ produkt: string; lager: string; notering?: string }>;
  orsak?: string;
}

const LABEL: Record<StockLine["status"], string> = {
  i_lager: "i lager",
  slut: "SLUT i butiken",
  ej_i_sortiment: "säljs INTE i butiken",
  okant: "okänt (kontrollen misslyckades)",
};

export async function stockReport(
  cookies: string,
  storeId: string | null,
  codes: string[],
  names: Map<string, string> = new Map(),
): Promise<Result<StockReport>> {
  if (!storeId) {
    return ok({
      butik: null,
      kontrollerade: 0,
      allt_i_lager: false,
      problem: [],
      orsak: "ingen butik vald (WILLYS_STORE_ID saknas och storeId angavs inte)",
    });
  }
  const store = await ensureStore(cookies, storeId);
  if (!store.ok) return store;

  const res = await checkStock(cookies, codes);
  if (!res.ok) return res;

  const problem = res.data
    .filter((s) => s.status !== "i_lager")
    .map((s) => ({
      produkt: `${s.name ?? names.get(s.code) ?? "?"} (${s.code})`,
      lager: LABEL[s.status],
      ...(s.note ? { notering: s.note } : {}),
    }));
  return ok({
    butik: `${store.data.name ?? "butik"} (${store.data.storeId})`,
    kontrollerade: res.data.length,
    allt_i_lager: problem.length === 0,
    problem,
  });
}

/** Lagerkoll av hela kundvagnen mot den konfigurerade butiken. Fel blir null. */
export async function cartStockCheck(cookies: string): Promise<StockReport | null> {
  const cart = await getCart(cookies);
  if (!cart.ok) return null;
  const names = new Map(cart.data.products.map((p) => [p.code, p.name]));
  const r = await stockReport(cookies, DEFAULT_STORE_ID(), [...names.keys()], names);
  return r.ok ? r.data : null;
}
