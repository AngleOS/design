---
type: reference
status: active
tags: [brand, print]
updated: 2026-12-12
---
# Print kit ordering

Written ordering recommendation for the physical brand kit ([design#207](https://github.com/AngleOS/design/issues/207),
[design#214](https://github.com/AngleOS/design/issues/214)). Compares vendors, template and print-area specs, file
requirements, API support for design upload and draft orders, unit and setup costs, and embroidery digitizing fees.
Primary vendor documentation and catalog pages were verified on 2026-12-12.

## Approval rule and scope

Ordering physical goods spends money. **Every order requires Colton's explicit approval before payment is authorized or
production starts.** Nothing is ordered automatically.

- Current repo state: no code in `@angleos/brand`, `@angleos/print`, the CLI, or Storybook uploads files, drafts
  orders, or places orders with any vendor. The kit produces mockups and vendor-ready production files only.
- Future integration boundary: if ordering is wired up later, the kit may only fetch quotes, upload production files,
  and create an unconfirmed draft order. It must never call a confirmation or send-to-production endpoint, and it must
  never call an API that charges a payment method on order creation. Colton reviews the draft (items, sizes, shipping
  address, itemized cost, and vendor proofs) in the vendor dashboard and approves payment himself.
- Credentials: any future vendor API token lives in 1Password's Angle vault, scoped without confirmation rights where
  the vendor supports granular scopes, and is never committed or bundled into a package.

## Recommendations by product

One primary vendor per product type:

| Product | Primary recommendation | Fallback / later option | Why |
|---|---|---|---|
| T-shirts (DTG / DTF) | Printful | Printify (only if high-volume Premium spend justifies $24.99–$39/mo) | In-house fulfillment gives consistent blanks and colour across small intermittent batches. Printful API v2 creates orders as drafts by design and cannot charge on creation. |
| Polos (embroidery) | Printful | Local commercial embroiderer for 25+ exact Pantone/Madeira spot-thread runs | Same draft-only API v2 as tees, manual digitization with a visual approval sheet before stitching, and Coloreel Unlimited Color Embroidery where brand greens/yellows miss the 15-thread palette. |
| Hats (embroidery) | Printful | Local commercial embroiderer | Same as polos; keeps all apparel on one vendor, one File Library, and one draft-only API. |
| Die-cut stickers | Sticker Mule (manual web upload) | Printful (1-off POD samples alongside apparel only) | Sticker Mule costs ~$0.73–$1.20/sticker at 50–100 units with free shipping, accepts vector PDF/SVG, and sends a human-reviewed cut-line proof. Printful die-cut stickers cost $3.86 + $5.19 shipping for one and auto-trace PNGs only. Do not automate Sticker Mule ordering: its API bills immediately on `POST /api/orders`. |
| Business cards | Moo (manual web upload) | Gelato API v4 (if programmatic draft orders are needed later); GotPrint (budget 500+ bulk) | Neither Printful nor Printify prints business cards. Moo offers 16pt–32pt paper stocks and Printfinity (multiple backs per pack at $0 extra), matching executive and client card quality. Moo has no public REST API; Gelato v4 is the clean API fallback with native uncharged drafts. |

## Apparel and stickers: Printful vs Printify (plus Sticker Mule)

Printful fulfills orders in-house across its own facilities, while Printify is a marketplace of 70+ third-party print
providers across 2,000+ catalog items. For an internal and client brand kit that orders small batches intermittently
rather than running a storefront, repeat consistency and draft-order safety outweigh saving ~$1 on a blank.

### Print-area and file specs

| Spec | Printful | Printify | Sticker Mule (die-cut stickers) |
|---|---|---|---|
| T-shirt print area (DTG / DTF) | Front/back up to 12" × 16" (15" × 18" on select blanks); left chest ~4" × 4" | Varies by print provider and blueprint (commonly ~12" × 16" / 4500 × 5100 px) | Not compared for POD apparel |
| T-shirt file requirements | Transparent PNG (preferred) or JPEG, 150 DPI min (300 DPI recommended), `sRGB IEC61966-2.1`, max 200 MB | PNG, JPEG (max 100 MB), or SVG (max 20 MB); 300 DPI recommended, sRGB | N/A |
| Polo embroidery area | Left chest ~3.5"–4" wide (plus sleeve and center placements on blanks such as Port Authority K500) | Varies by embroidery provider (~3.5"–4" left chest; 80+ embroidery blanks in catalog) | N/A |
| Hat embroidery area | Dad/structured cap front panel ~4"–5.5" wide × 2"–2.25" high (plus back and side placements) | Constrained front panel per provider blueprint | N/A |
| Embroidery file requirements | 300 DPI transparent PNG. Does not accept `.dst`, `.pes`, or `.exp` stitch files. Min line 0.05" (1.27 mm) flat / 0.2" (5 mm) 3D puff; min text height 0.25" (6.35 mm); no gradients in standard mode; max 6 thread colours | 300 DPI transparent PNG, JPEG, or SVG. Does not accept `.dst`, `.pes`, or `.exp` stitch files. Min line 0.05" (1.27 mm); min text height 0.25" (6.35 mm); shape thickness 0.05"–0.5"; no gradients; max 6 thread colours | N/A |
| Sticker file and cut-contour requirements | 300 DPI transparent PNG, sRGB, white vinyl only. Printful auto-traces the cut contour around artwork; no custom vector cut-contour layer; small details may merge. Sizes: 2"×2"–6"×6" (die-cut), 3"×3"–15"×3.75" (kiss-cut), 5.83"×8.27" (kiss-cut sheet) | 300 DPI transparent PNG; provider auto-generates kiss-cut or die-cut border; laser cutters cannot cleanly cut tight internal negative spaces | Vector PDF, SVG, AI, EPS (or 300+ PPI PNG/TIFF/PSD), max 200 MB. Accepts vector artwork/cut paths (`CutContour` spot/layer) or draws the cut line in prepress and sends a free online proof before printing. Matte waterproof vinyl, custom sizes |

### Angle brand embroidery note (thread palette vs Pear)

Printful's API v2 catalog schema lists its fixed 15-colour Madeira Polyneon standard thread palette:

- `#FFFFFF` (1801 White), `#000000` (1800 Black), `#96A1A8` (1718 Grey), `#A67843` (1672 Old Gold), `#FFCC00` (1951
  Gold), `#E25C27` (1987 Orange), `#CC3366` (1910 Flamingo), `#CC3333` (1839 Red), `#660000` (1784 Maroon), `#333366`
  (1966 Navy), `#005397` (1842 Royal), `#3399FF` (1695 Aqua/Teal), `#6B5294` (1832 Purple), `#01784E` (1751 Kelly
  Green), and `#7BA35A` (1848 Kiwi Green).

Gelato's embroidery API uses almost the same 15-thread set. Comparing those threads against `@angleos/brand`
(`packages/brand/lib/brand.js`):

- Night `#07120F` maps cleanly to `1800 Black`, and White `#FFFFFF` maps to `1801 White`.
- Silver `#C8C8C8` shifts slightly darker to `1718 Grey` (`#96A1A8`).
- Castleton Green `#145237` has no deep forest match in the 15-thread list (`1751 Kelly Green` `#01784E` is noticeably
  brighter).
- Pear `#E3EF26` has no chartreuse match (`1951 Gold` `#FFCC00` and `1848 Kiwi Green` `#7BA35A` both miss the hue).

Two practical paths for Angle polos and hats ([design#212](https://github.com/AngleOS/design/issues/212)):

1. Default for standard embroidery: use the approved mono colourways (`mono-white` with `1801 White` on Night/black
   apparel, or `mono-night` with `1800 Black` on white/light apparel). Zero colour drift and no per-item surcharge.
2. When Pear or Castleton is required in thread: test Printful's Unlimited Color Embroidery (Coloreel instant-dyed
   recycled polyester thread, +$3.50/item on eligible blanks like Yupoong 6245CM, 30+ catalog products). Printful notes
   that neon and metallic colours cannot be embroidered and Unlimited Color cannot combine with 3D puff, so order one
   20%-off sample before any team batch. For exact Pantone/Madeira spot threads on batches of 25+ polos, send the
   SVG/PDF and Madeira thread list from `design#212` to a local commercial embroiderer.

### API comparison (upload and draft orders)

| Capability | Printful API v2 | Printify API v1 | Sticker Mule API |
|---|---|---|---|
| Auth | Private token or OAuth 2.0 Bearer token (granular v2 scopes) | Personal Access Token (Bearer) + `User-Agent` header | Personal API key (Bearer); personal accounts only, single global key |
| Rate limits | Leaky bucket (v2); v1 was 120 req/min | 600 req/min global; 100 req/min catalog; 200 req / 30 min product publishing | Not published in docs; supports `Idempotency-Key` |
| Design upload | Pass a public HTTPS URL directly in `placements[].layers[].url`, or pre-upload via `POST /v2/files` to reuse File Library IDs | `POST /v1/uploads/images.json` (public URL recommended over 5 MB, or base64 `contents`); returns `image_id` | `POST /api/artworks` (`multipart/form-data`, up to 200 MB); returns `artworkId` |
| Price quote before drafting | `POST /v2/orders/{id}/estimation-tasks` and shipping rates endpoint | `POST /v1/shops/{shop_id}/orders/shipping.json` + catalog variant pricing | `POST /api/prices` (single item) and `POST /api/orders/quote` (whole order with tax and shipping) |
| Draft order support | **Safe by design.** `POST /v2/orders` always creates a `draft` order; v2 rejects creating a confirmed order in one step. Drafts are never charged or fulfilled until an explicit `POST /v2/orders/{id}/confirm` call or dashboard confirmation. | Requires manual account guard. `POST /v1/shops/{shop_id}/orders.json` creates an `on-hold` order, but Printify's default store setting auto-submits held orders after 24 hours unless Order Approval is set to Manual. Production is triggered by `POST /v1/shops/{shop_id}/orders/{id}/send_to_production.json`. | **None.** `POST /api/orders` immediately places the order and charges a saved `paymentId` (requires `write_orders` scope). Cannot cancel orders or receive webhooks via API. Unsafe for automated drafting. |
| Embroidery approval holds | Supported: if a digitizer must adjust thin lines or size, Printful holds the order and emits an approval-sheet webhook (`approval_sheet_status_changed`) for human review; unclaimed holds auto-cancel and refund after 30 days. | No equivalent digitizer approval-sheet workflow; automated digitization may simplify or enlarge small details directly. | N/A (stickers send a proof after checkout; proof endpoints exist, but payment has already occurred). |

### Unit and setup costs (USD, verified 2026-12-12)

Printful prices below come directly from public catalog pages on 2026-12-12. Printify's per-SKU catalog pages sit
behind account login, so Printify unit figures marked `~` reflect public pricing examples and third-party provider ranges
and should be verified inside a Printify account before quoting.

| Cost item | Printful | Printify | Sticker Mule |
|---|---|---|---|
| Subscription plan | Free $0/mo (20% off samples). Growth $24.99/mo (up to 33% off, 25% off samples, free sample digitization; free at $12K/yr sales) | Free $0/mo. Premium $39/mo monthly or $24.99/mo ($299/yr) yearly (up to 20% off catalog) | Free $0/mo (Pro $9/mo optional) |
| T-shirt: Bella+Canvas 3001 (1 print) | $11.92 Free ($10.37 Growth) + $4.95 US first-item shipping (~$2.20 each additional) | ~$10.98–$11.29 Free by provider ($8.77 example on Premium) + ~$3.99+ shipping | Not recommended for POD tees |
| Polo: embroidered (1 placement) | Gildan 64800 $16.88, SOL'S 11362 $18.31, Port Authority K500 $19.99 ($19.19 Growth) + $4.95 US shipping | ~$18–$25+ by blank and provider + ~$4+ shipping | N/A |
| Hat: Yupoong 6245CM dad hat (embroidered) | $14.02–$14.94 Free ($13.89 Growth) + $4.69 US shipping. Unlimited Color adds +$3.50/item | ~$13–$18 by provider + ~$4+ shipping | N/A |
| Embroidery digitization fee | $6.50 one-time per new flat/3D/unlimited design; $3.95 Design Maker text; $2.95 back/side hat placement; $2.95 hat-to-apparel adjustment (stitch density differs; 3D puff cannot convert to apparel). Free at 25+ embroidered items in one order. Reusing a digitized File Library ID costs $0; digitized files cannot be exported. | $0 (free automatic digitization; adds up to 36 hours to the first order per unique design, product, and size) | N/A |
| Extra placement fee | +$2.95 per extra standard embroidery placement; large embroidery tiered by stitch count | Varies by provider | N/A |
| Stickers (die-cut / kiss-cut) | Die-cut (2"×2"–6"×6"): from $3.86 + $5.19 US shipping ($9.05 for 1). Kiss-cut (3"×3"–15"×3.75"): from $2.34 ($2.18 Growth) + $4.49 shipping. Kiss-cut sheet (5.83"×8.27"): $5.15 + shipping | Kiss-cut/die-cut: ~$1.21–$4.23 by provider and outdoor vinyl spec + ~$4+ shipping | Die-cut 3"×3" matte vinyl (min 10): ~$60 for 50 ($1.20/ea), ~$73 for 100 ($0.73/ea); free shipping, 4-day turnaround |
| Bulk discounts | Automatic at 25+ units of the same product (220+ catalog items) | Provider-dependent or Enterprise custom pricing | Built-in volume breaks (50, 100, 200, 500, 1,000+) |

## Business cards: Moo vs Gelato vs GotPrint (and Vistaprint)

Printful and Printify do not print standard business cards (Printful's stationery catalog is greeting cards and
notebooks). Business card printers split between manual design printers (heavier stocks, lowest bulk cost) and
print-on-demand API networks (programmatic draft orders).

### Specs, API, and cost comparison

| Dimension | Moo | Gelato | GotPrint | Vistaprint |
|---|---|---|---|---|
| Trim sizes | US Standard 3.50" × 2.00" (89 × 51 mm), MOO Size 3.30" × 2.16" (84 × 55 mm), Square 2.56" × 2.56" | US 3.5" × 2.0" and EU 85 × 55 mm (selected via `productUid`, e.g. `cards_pf_bx_pt_110-lb-cover-uncoated_cl_4-4_hor`) | US Standard 3.50" × 2.00" (plus square, slim, rounded, folded) | US Standard 3.50" × 2.00" (plus square, rounded) |
| Bleed and safe area | Bleed 3.66" × 2.16" (0.08" / 2 mm per side); safe area 3.34" × 1.84" (0.08" inset). No crop marks (Moo adds its own). | Standard 2–3 mm (0.125") bleed; preflight checked on upload (`fitMethod`: `slice`, `meet`, or `nofit`) | Standard cut bleed 0.1" (3.60" × 2.10"; rounded corners need 0.325"); safe zone 0.125" inset | Standard 0.125" bleed |
| File and colour specs | Vector PDF/X-1a:2001 preferred (PNG/JPEG accepted), CMYK (`Coated GRACoL 2006`), no spot colours, 300 ppi raster min, 8pt+ text, 100% K (not rich black) for small black text | PDF, PNG, TIFF, SVG, or JPEG via `files[].url` or `fileUrl`; CMYK, 300 DPI, outlined or embedded fonts | PDF, TIFF, JPEG, EPS, AI, PSD; CMYK, 300–350 DPI, flattened transparency, outlined fonts | PDF/PNG/JPEG via web studio |
| Paper stocks and features | 16pt Original (350 GSM, matte/gloss), 18pt Super (Soft Touch/High Gloss, foil/spot gloss), 32pt Luxe (Mohawk Superfine, 8 colour seams). Printfinity puts a different back on each card in one pack at $0 extra. | 100 lb coated silk / 110 lb uncoated matte cover; printed locally across 30+ countries. No Printfinity or 32pt Luxe. | 10pt–16pt matte, gloss, uncoated, soft-touch velvet, ultra-thick, raised foil/UV | Standard 14pt–18pt matte, gloss, linen, soft-touch |
| API support (upload + draft orders) | No public self-serve REST API. Legacy API is restricted/retired. Moo Business Plans ($149 / $299 / $699 per year) offer a managed web portal and account-manager spreadsheet batching rather than a self-serve API. | **Full REST API v4 with native drafts.** `POST https://order.gelatoapis.com/v4/orders` with `"orderType": "draft"` saves an uncharged draft editable in the dashboard or via `PATCH /v4/orders/{id}`. Quote via `POST /v4/orders:quote`. Live submission requires `PATCH` with `{"orderType": "order"}`. | No public REST API (web portal + CSV bulk ordering; instant online proof or 24h manual PDF proof). | No public self-serve REST API (consumer web studio + corporate portals). |
| Setup cost | $0 | $0 | $0 | $0 |
| Unit and pack cost (USD) | Original (16pt): 50 for $23 ($0.46/ea), 100 for $45 ($0.45), 200 for $78 ($0.39), 400 for $135 ($0.34), 1,000 for $263 ($0.26). Super (18pt): 50 $33, 100 $64, 200 $110. Luxe (32pt): 50 $43, 100 $86, 200 $149. | ~$14–$15 for 100 uncoated 110 lb cards before shipping (exact live tiers via `GET /v3/products/{productUid}/prices`) | Standard 2"×3.5" starts at $9.59 for 100 (~$24–$25 for 500; ~$0.03/card at 1,000) | ~$10–$12 for 50–100 (frequent promo pricing) |

### Implications for the business-card generator (`design#211`)

[design#211](https://github.com/AngleOS/design/issues/211) specifies US 3.5" × 2.0" and EU 85 × 55 mm PDFs with 0.125"
bleed, crop marks, safe area, and outlined fonts. Two export flags let the same generator target Moo, Gelato, and
GotPrint without manual edits in a design app:

1. Crop marks toggle (`--no-crop-marks`): Moo and Gelato add their own crop marks and expect bleed-box PDFs without
   drawn marks. Keep crop marks on for generic press PDFs and omit them in the Moo/Gelato export preset.
2. Bleed preset: 0.125" (3.175 mm) matches Gelato and standard US commercial printers; Moo expects 0.08" per side
   (3.66" × 2.16" total) and GotPrint expects 0.10" (3.60" × 2.10") on square-corner cards. Setting the PDF `TrimBox`
   to 3.50" × 2.00" while extending the background through each printer's `BleedBox` keeps one layout for all three.
3. CMYK shift on Pear (`#E3EF26`): Moo (`Coated GRACoL 2006`), Gelato, and GotPrint print 4-colour CMYK without Pantone
   spot inks. Bright chartreuse desaturates slightly in CMYK; inspect one 50-card test pack before ordering for a team.

## Blueprint for a future draft-only integration

If Colton later approves adding an ordering command (for example `angle-brand print order --draft`), limit automation
strictly to APIs that enforce drafts structurally:

1. Apparel (and optional 1-off sample stickers) via Printful API v2:
   - Upload each generated 300 DPI PNG to Printful's File Library (`POST /v2/files`) or pass a short-lived signed URL.
   - Store returned `file_id` values per brand and product type so embroidered designs reuse their `Digitization paid
     for` file and avoid repeat $6.50 fees.
   - Create an unconfirmed draft via `POST /v2/orders`, run cost estimation, and print the Printful dashboard link plus
     itemized cost for Colton. Do not implement `POST /v2/orders/{id}/confirm`.
2. Business cards via Gelato API v4 (optional, only if Moo manual upload becomes a bottleneck):
   - Quote first with `POST https://order.gelatoapis.com/v4/orders:quote`.
   - Create a draft with `POST https://order.gelatoapis.com/v4/orders` and `"orderType": "draft"`, referencing a
     short-lived signed PDF URL (personal contact details never go on the public CDN).
   - Print the Gelato dashboard draft link for Colton to inspect and approve. Do not implement `PATCH /v4/orders/{id}`
     with `{"orderType": "order"}`.
3. Manual-only vendors: keep Moo, GotPrint, and Sticker Mule manual-upload only. Sticker Mule's `POST /api/orders/quote`
   is safe for read-only price estimates, while `POST /api/orders` is off-limits because it charges a saved card
   immediately.

## Sources

Primary vendor pages and API documentation checked on 2026-12-12:

- Printful
  - API v2 docs (draft orders, files, rate limits, 15-colour Madeira thread schema): https://developers.printful.com/docs/v2-beta/
  - Pricing plans (Free vs Growth, embroidery fees, sample discounts): https://www.printful.com/pricing
  - Embroidery digitization and adjustment fees ($6.50 / $3.95 / $2.95, 25+ waiver): https://help.printful.com/hc/en-us/articles/50263327450257-What-are-digitization-and-adjustment-fees-for-embroidery
  - Embroidery digitization workflow (no DST/PES/EXP, 6-colour limit, approval sheets, File Library reuse): https://help.printful.com/hc/en-us/articles/50264003645073-What-is-embroidery-digitization
  - Creating embroidery files: https://www.printful.com/creating-embroidery-file
  - Unlimited Color Embroidery (Coloreel, constraints): https://www.printful.com/unlimited-color-embroidery
  - Bulk order discounts (25+ threshold): https://www.printful.com/bulk-orders
  - Catalog pages checked: [Bella+Canvas 3001](https://www.printful.com/custom/mens/t-shirts/unisex-staple-t-shirt-bella-canvas-3001), [Port Authority K500 polo](https://www.printful.com/custom/mens/polo-shirts/premium-polo-shirt-port-authority-k500), [polo catalog](https://www.printful.com/custom/mens/polo-shirts), [Yupoong 6245CM dad hat](https://www.printful.com/custom/hats/dad-hats/classic-dad-cap-yupoong-6245cm), [die-cut stickers](https://www.printful.com/custom/stickers/die-cut/die-cut-sticker), [kiss-cut stickers](https://www.printful.com/custom/stickers/die-cut/kiss-cut-stickers), [stickers catalog](https://www.printful.com/custom/stickers/die-cut)
- Printify
  - Developer API docs (uploads, orders `on-hold`, `send_to_production`, rate limits): https://developers.printify.com/
  - Pricing plans (Free $0, Premium $39/mo or $24.99/mo yearly): https://printify.com/pricing/
  - Custom embroidery (free auto-digitization, catalog): https://printify.com/custom-embroidery/
  - Custom stickers: https://printify.com/custom-stickers/
- Sticker Mule
  - Die-cut stickers product page (min 10, free proof, free shipping, 4-day turnaround): https://www.stickermule.com/products/die-cut-stickers
  - REST API docs (`POST /api/artworks`, `POST /api/orders/quote`, `POST /api/orders` immediate billing, no drafts): https://www.stickermule.com/api
- Moo
  - Business cards pricing and bleed/trim/safe specs: [Original 16pt](https://www.moo.com/us/business-cards/original), [Super 18pt](https://www.moo.com/us/business-cards/super), [Luxe 32pt](https://www.moo.com/us/business-cards/luxe)
  - Business card size and dimension guide: https://www.moo.com/blog/inspiration/business-card-size-and-dimension-guide
  - Business printing services plans ($149/$299/$699/yr managed portal): https://www.moo.com/us/business-printing-services
- Gelato
  - Create order API v4: https://dashboard.gelato.com/docs/orders/v4/create/
  - Edit and submit draft orders (`orderType: "draft"` and `PATCH` submission): https://dashboard.gelato.com/docs/guides/edit-and-submit-orders/
  - Supplying artwork (PDF/PNG/TIFF/SVG/JPEG, business card `productUid`): https://dashboard.gelato.com/docs/guides/order-artwork/
  - Embroidery integration (15-colour palette): https://dashboard.gelato.com/docs/guides/embroidery/
- GotPrint
  - Standard business cards (pricing from $9.59, paper stocks): https://www.gotprint.com/products/business-cards/info.html

## Related
- [[projects/design/03 - Constraints]]
- [[projects/design/Email signature]]
