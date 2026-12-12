# Changelog

Alla ändringar som en användare eller en AI-klient märker står här. Formatet
följer [Keep a Changelog](https://keepachangelog.com/sv/1.1.0/) och versionerna
följer [SemVer](https://semver.org/lang/sv/).

**Till dig som är en AI som använder servern:** den här filen är källan för
`willys_release_notes`. Anropa verktyget med `since` = den version du senast
kände till, så får du bara det som är nytt. En version med `### Brytande` betyder
att verktygsnamn, parametrar eller svarsformat du minns kan vara fel. Läs då
`### Migrering`, som visar gammalt anrop → nytt anrop.

## Regler för den som skriver här

- Varje ändring en klient märker hamnar under `[Unreleased]` i samma commit som
  ändringen.
- Rubrikerna, i den här ordningen: `### Brytande`, `### Migrering`, `### Tillagt`,
  `### Ändrat`, `### Utfasat`, `### Borttaget`, `### Fixat`, `### Säkerhet`.
  Utelämna tomma rubriker.
- **Brytande** = ett verktyg tas bort eller döps om, en parameter blir
  obligatorisk eller byter betydelse, svarsformatet ändras så att ett fält
  försvinner eller byter namn, eller ett verktyg får nya bieffekter (t.ex. rör
  kundvagnen där det inte gjorde det förut). Det kräver en ny major-version.
- En brytande version **måste** ha `### Migrering` med konkreta före/efter-anrop,
  och varje borttaget verktyg läggs i `RETIRED_TOOLS` (`src/constants/tools.ts`).
- Skriv för en läsare som bara har verktygsbeskrivningarna. Namnge verktyg och
  parametrar exakt.

## [Unreleased]

### Tillagt

- `willys_check_stock`: lagerkontroll i butiken — samma koll som kassans
  "Hantera varukorg". Utan `productCodes` kontrolleras hela kundvagnen. Svarar
  per vara `i lager`, `SLUT i butiken` eller `säljs INTE i butiken`. Butik:
  `storeId`, annars `WILLYS_STORE_ID`.
- `willys_plan_status` och `willys_plan_apply` lagerkontrollerar varje vald
  produkt mot butiken: nytt fält `lager` per rad och blocket `lagerkontroll`
  (`lagerkontroll_plan` i apply). Rader som är slut blockeras och läggs aldrig i
  vagnen. Efter en riktig `willys_plan_apply` kontrolleras hela vagnen
  (`lagerkontroll_kundvagn`).

- `willys_release_notes`: svarar med ändringarna sedan en given version.
- Serverns version läses nu från `package.json`. Den skickas i
  `initialize`-svaret (`serverInfo.version`) och i instruktionerna, så att en
  AI-klient vet vilken version den pratar med.
- Borttagna verktyg svarar med sin ersättning i stället för "Okänt verktyg"
  (`RETIRED_TOOLS`).

### Ändrat

- Med `WILLYS_STORE_ID` satt aktiveras butiken i sessionen före varje inloggat
  anrop. Sök, `willys_find_cheapest` och planeringen visar då bara det som går
  att köpa i den butiken. Tidigare gällde e-handelns allmänna sortiment, och en
  vara som var slut i butiken såg köpbar ut ända till kassan.
- En blockerad planrad utan köpbar träff säger nu att varan kan vara slut i
  butiken, inte bara "kontrollera sökterm".

### Fixat

- `willys_login` misslyckades med "Willys avvisade inloggningen: Obligatoriskt
  fält". Willys sida har nu sökrutan före inloggningsformuläret och
  personnumret skrevs in i sökfältet. Inloggningen fyller nu i formulärets egna
  fält.

## [1.0.0] - 2026-07-31

Första versionen. Allt före den här är oversionerat.

### Tillagt

- Session: `willys_login`, `willys_check_auth`, `willys_logout`.
- Sök och pris: `willys_search`, `willys_search_suggestions`,
  `willys_find_cheapest` (rankar på jämförpris över hela träffmängden),
  `willys_get_product_detail`, `willys_get_campaigns`.
- Kundvagn: `willys_get_cart`, `willys_add_to_cart`, `willys_remove_from_cart`.
- Ordrar och profil: `willys_get_orders`, `willys_get_order_details`,
  `willys_get_frequent_products`, `willys_get_customer_info`.
- Butiker: `willys_find_stores`, `willys_nearest_stores`, `willys_get_store`,
  `willys_refresh_stores`.
- Receptplanering: `willys_plan_add_recipe`, `willys_plan_remove_recipe`,
  `willys_plan_set_ingredient`, `willys_plan_remove_ingredient`,
  `willys_plan_status`, `willys_plan_apply`, `willys_plan_clear`.
- Hjälp och uppsättning: `willys_read_doc`, `willys_fetch_url`,
  `willys_open_file`, `willys_setup`, `willys_setup_init`.
