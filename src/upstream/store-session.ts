import { ENDPOINTS } from "../constants/index.js";
import { fetchCsrf, request } from "../core/http.js";
import { log } from "../core/logger.js";
import { err, ok, type Result } from "../core/result.js";

/**
 * Vilken butik sessionen räknar sortiment och lager mot.
 *
 * Willys avgör `outOfStock` och om en produkt alls finns (404 på
 * produktsidan) utifrån sessionens aktiva butik. Är ingen butik aktiv visas
 * e-handelns allmänna sortiment, och en vara som är slut i användarens butik
 * ser köpbar ut tills kassans "Hantera varukorg" säger annat. Att aktivera
 * butiken i sessionen gör alltså sök, planering och lagerkontroll ärliga.
 */

export interface ActiveStore {
  storeId: string;
  name: string | null;
}

/** Senast bekräftade butik per session — sparar ett anrop per verktygsanrop. */
const confirmed = new Map<string, { storeId: string; name: string | null; at: number }>();
const CONFIRM_TTL_MS = 10 * 60 * 1000;

export async function getActiveStore(
  cookies: string,
): Promise<Result<ActiveStore | null>> {
  const res = await request<Record<string, unknown>>(ENDPOINTS.storeActive, {
    cookies,
  });
  if (!res.ok) return res;
  const d = res.data ?? {};
  const id = d.storeId ?? d.uid;
  if (id === undefined || id === null || id === "") return ok(null);
  return ok({
    storeId: String(id),
    name: typeof d.name === "string" ? d.name : null,
  });
}

async function postActivate(
  cookies: string,
  storeId: string,
  activelySelected: boolean,
): Promise<Result<unknown>> {
  const csrf = await fetchCsrf(cookies);
  if (!csrf.ok) return csrf;
  const q = new URLSearchParams({
    storeId,
    activelySelected: String(activelySelected),
    forceAsPickingStore: "false",
  });
  const res = await request(`${ENDPOINTS.storeActivate}?${q}`, {
    method: "POST",
    cookies,
    csrfToken: csrf.data,
  });
  // Ett tomt 200-svar är ett lyckat byte, inte ett formatfel.
  if (!res.ok && res.kind === "SHAPE" && res.status !== undefined && res.status < 300) {
    return ok(null);
  }
  return res;
}

/**
 * Se till att sessionen räknar mot `storeId`. Byter bara om det behövs och
 * verifierar bytet: först utan att markera butiken som användarens aktiva val,
 * och om Willys inte tog det, som ett aktivt val (samma som när användaren
 * väljer butik på willys.se).
 */
export async function ensureStore(
  cookies: string,
  storeId: string,
): Promise<Result<ActiveStore & { changed: boolean }>> {
  const hit = confirmed.get(cookies);
  if (hit && hit.storeId === storeId && Date.now() - hit.at < CONFIRM_TTL_MS) {
    return ok({ storeId, name: hit.name, changed: false });
  }

  const current = await getActiveStore(cookies);
  if (!current.ok) return current;
  if (current.data?.storeId === storeId) {
    confirmed.set(cookies, { storeId, name: current.data.name, at: Date.now() });
    return ok({ ...current.data, changed: false });
  }

  for (const activelySelected of [false, true]) {
    const r = await postActivate(cookies, storeId, activelySelected);
    if (!r.ok) {
      if (r.kind === "AUTH_EXPIRED") return r;
      log.warn("kunde inte aktivera butik", { storeId, kind: r.kind, message: r.message });
      continue;
    }
    const now = await getActiveStore(cookies);
    if (now.ok && now.data?.storeId === storeId) {
      confirmed.set(cookies, { storeId, name: now.data.name, at: Date.now() });
      return ok({ ...now.data, changed: true });
    }
  }

  confirmed.delete(cookies);
  return err(
    "UPSTREAM",
    `Willys tog inte emot butik ${storeId} som aktiv butik — sortiment och lager ` +
      `gäller då e-handelns allmänna sortiment, inte butiken.`,
  );
}

/** Glöm den bekräftade butiken, t.ex. vid utloggning. */
export function forgetStore(cookies: string): void {
  confirmed.delete(cookies);
}
