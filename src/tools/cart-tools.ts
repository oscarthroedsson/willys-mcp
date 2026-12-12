import { z } from "zod";
import { LIMITS, TOOL } from "../constants/index.js";
import { compact, pruneProduct } from "../mappers/prune.js";
import * as api from "../upstream/index.js";
import { DEFAULT_STORE_ID } from "../config.js";
import { defineTool, respond } from "./kit.js";
import { productCode, sessionId } from "./schema-parts.js";
import { stockReport } from "./stock-check.js";

export const cartTools = [
  defineTool({
    name: TOOL.checkStock,
    description:
      "Lagerkontroll i butiken — samma koll som kassans \"Hantera varukorg\", men " +
      "innan användaren går till kassan. Utan productCodes kontrolleras hela " +
      "kundvagnen. Svarar per vara: i lager, SLUT i butiken, eller säljs INTE i " +
      "butiken. Butik: storeId, annars WILLYS_STORE_ID. Läser bara — ändrar inte " +
      "kundvagnen (men sätter sessionens aktiva butik, som sök och planering " +
      "sedan räknar mot). Hittar den problem: föreslå ersättare och fråga " +
      "användaren innan något tas bort.",
    needsAuth: true,
    schema: z
      .object({
        sessionId,
        productCodes: z
          .array(productCode)
          .min(1)
          .max(50)
          .optional()
          .describe("Produktkoder att kontrollera. Utelämna för hela kundvagnen."),
        storeId: z
          .string()
          .regex(/^\d{3,6}$/, "butiks-id är 3-6 siffror")
          .optional()
          .describe("Butiks-id. Utelämnas: WILLYS_STORE_ID."),
      })
      .strict(),
    async handle(a, ctx) {
      let codes = a.productCodes ?? [];
      let names = new Map<string, string>();
      if (codes.length === 0) {
        const cart = await api.getCart(ctx.cookies);
        if (!cart.ok) return respond(cart, () => "");
        names = new Map(cart.data.products.map((p) => [p.code, p.name]));
        codes = [...names.keys()];
      }
      const r = await stockReport(
        ctx.cookies,
        a.storeId ?? DEFAULT_STORE_ID(),
        codes,
        names,
      );
      return respond(r, (d) =>
        compact({
          ...d,
          ...(d.problem.length > 0
            ? {
                nasta_steg:
                  "Föreslå ersättare (willys_find_cheapest räknar nu mot butiken) och " +
                  "fråga användaren innan du byter eller tar bort något i vagnen.",
              }
            : {}),
        }),
      );
    },
  }),

  defineTool({
    name: TOOL.getCart,
    description: "Hämta kundvagnens innehåll.",
    needsAuth: true,
    schema: z.object({ sessionId }).strict(),
    async handle(_a, ctx) {
      const r = await api.getCart(ctx.cookies);
      return respond(r, (d) =>
        compact({
          antal: d.items,
          summa: d.total,
          rabatt: d.discount,
          varor: d.products.map((p) => ({
            ...pruneProduct(p),
            // Unit-tagged so the model never reports "900 g" as "9×".
            mangd: p.quantityDisplay,
          })),
        }),
      );
    },
  }),

  defineTool({
    name: TOOL.addToCart,
    description: "Lägg en produkt i kundvagnen.",
    needsAuth: true,
    schema: z
      .object({
        sessionId,
        productCode,
        // Upper bound is deliberate: an unbounded quantity from a model is a
        // real-money mistake, not a validation nicety.
        quantity: z.number().int().min(LIMITS.minQuantity).max(LIMITS.maxQuantity).default(1),
      })
      .strict(),
    async handle(a, ctx) {
      const r = await api.addToCart(ctx.cookies, a.productCode, a.quantity);
      return respond(r, (d) => `Lade ${d.quantity} st ${d.added} i kundvagnen.`);
    },
  }),

  defineTool({
    name: TOOL.removeFromCart,
    description: "Ta bort en produkt ur kundvagnen.",
    needsAuth: true,
    schema: z.object({ sessionId, productCode }).strict(),
    async handle(a, ctx) {
      const r = await api.removeFromCart(ctx.cookies, a.productCode);
      return respond(r, (d) => `Tog bort ${d.removed} ur kundvagnen.`);
    },
  }),
];
