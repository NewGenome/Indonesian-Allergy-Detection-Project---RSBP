# Source references (RSBP final project)

Updated: 2026-12-17. Since 2026-12-17, sources from the same publisher are merged into one ID (SRC-KBBI, SRC-FARE, SRC-FDA, SRC-ROYCO). Lemma or page details per relation from before the merge are kept in section J.

Since the graph slimming on 2026-12-16, the Sumber nodes only contain sources that are referenced by a relation. Sources that support a decision without a relation (for example tapioca is gluten free: SRC-HELLOSEHAT-BEBAS-GLUTEN, SRC-CNN-PENGGANTI-TAPIOKA) and sources for ingredients that recipes no longer use (SRC-KBBI, SRC-KIKKOMAN-CHIKUWA, SRC-SANTOS-KRIMER) are still recorded in this file, but they are not in the graph.

## A. Official sources used

| ID | Source | Link | Supported fact |
|---|---|---|---|
| SRC-FDA | FDA, Food Allergies | https://www.fda.gov/food/food-labeling-nutrition/food-allergies | List of major food allergens |
| SRC-FDA | FDA, gluten | (see database) | Gluten comes from wheat and other sources |
| SRC-KBBI | KBBI VI Online (copy at kbbi.web.id), terigu | https://kbbi.web.id/terigu | Terigu (wheat flour) is flour made from wheat |
| SRC-KBBI | KBBI VI Online (copy at kbbi.web.id), pangsit | (see database) | Pangsit (wonton) is made from wheat flour dough, filled with minced meat |
| SRC-KBBI | KBBI VI Online (copy at kbbi.web.id), kerupuk | https://kbbi.web.id/kerupuk | Kerupuk (crackers) are made from flour dough with mashed shrimp or fish |
| SRC-KBBI | KBBI VI Online (copy at kbbi.web.id), udang | https://kbbi.web.id/udang | Udang (shrimp) is a hard-shelled water animal (Crustacea) |
| SRC-KBBI | KBBI VI Online (copy at kbbi.web.id), gabus | https://kbbi.web.id/gabus-3 | Gabus (snakehead) is a freshwater fish |
| SRC-KBBI | KBBI VI Online (copy at kbbi.web.id), pempek | https://kbbi.web.id/pempek | Pempek is made from wheat flour dough and fish |
| SRC-KBBI | KBBI VI Online (copy at kbbi.web.id), perkedel | https://kbbi.web.id/perkedel | Used to map perkedel kentang (potato fritter) to kentang (potato) |
| SRC-TEKS-JELAS | Recipe text with clarified ingredients (teks_jelas), on the lecturer's instruction 2026-12-13 | (internal, no link) | Ingredients that are written clearly in the recipe text. Not an external source |

## B. Supporting web sources (not official sources)

Recorded as supporting material. Not an official source from BPOM or the manufacturer, unless stated.

| ID | Source | Link | Supported fact |
|---|---|---|---|
| SRC-SANTOS-KRIMER | Santos Krimer (creamer manufacturer), Serba-serbi Krimer | https://santos-krimer.co.id/id/kegiatan/serba-serbi-krimer | Creamer can contain casein (milk protein) |
| SRC-HALODOC-TERIGU-GANDUM | Halodoc, Tepung terigu vs gandum | https://www.halodoc.com/artikel/tepung-terigu-vs-gandum-ini-bedanya | Gluten is found in wheat, rye, and barley |
| SRC-HELLOSEHAT-BEBAS-GLUTEN | Hellosehat, Jenis tepung bebas gluten | https://hellosehat.com/nutrisi/fakta-gizi/jenis-tepung-bebas-gluten/ | Tapioca, sago, cornstarch, rice, and corn flours are gluten free |
| SRC-CNN-PENGGANTI-TAPIOKA | CNN Indonesia, 6 pengganti tepung tapioka bebas gluten | https://www.cnnindonesia.com/gaya-hidup/20251126061828-262-1299442/6-pengganti-tepung-tapioka-yang-sama-sama-bebas-gluten | Supports tapioca and other gluten-free flours |
| SRC-KIKKOMAN-CHIKUWA | Kikkoman glossary, chikuwa | https://www.kikkoman.com/en/cookbook/glossary/chikuwa.html | Chikuwa (cikuwa) is a tube-shaped fish paste product. Used to map cikuwa mini to ikan (fish). Taken from search results, the page has not been opened directly |

## C. Project assumption relations

There are no more relations labelled as project assumptions. Relations without an official source were removed, and those ingredients are not checked for allergens. For special flours that were previously linked to wheat, the relation was removed and the ingredient is marked INFORMASI TIDAK CUKUP (insufficient information), by the user's decision.

## D. Relations labelled from recipe text (SRC-TEKS-JELAS)

The ingredient name already states the fact itself, for example kaldu ikan -> ikan, kuah kacang -> kacang tanah, ati ampela ayam -> ayam, beef -> daging sapi, paru sapi -> daging sapi, tengiri giling -> ikan, bakso ikan -> ikan, ikan salem panggang -> ikan, sambel kacang -> kacang tanah, tahu bakso sapi -> tahu dan bakso sapi, rempelo ayam -> ayam, adonan basah -> terigu, homemade chicken luncheon -> ayam.

## E. Not yet verified

- SRC-DS-RECIPES-V5 (used 108 times after the slimming, from the dataset). Not yet verified.
- SRC-FARE (foodallergy.org). Not yet verified.
- The "taken from ..." lines have not been reviewed by a second person.

## F. Dataset source notes (decision 2026-12-13)

- SRC-DS-RECIPES-V5 (doi 10.17632/8b4ztns76h.5) is an Indonesian recipe nutrition analysis dataset. Its page does not mention allergens. This source is kept as the dataset reference for 332 relations (ALERGEN, ADALAH, MENGANDUNG) that were built from that data. This is not evidence that each relation is officially correct. User decision: kept with this note.
- SRC-DS-ANNOT-V1 (doi 10.17632/mb544fn3mg.1) is an allergen annotation dataset for Indonesian recipes. Generally relevant, but its page does not detail each ingredient.
- SRC-FARE (7 pages, foodallergy.org) has been opened and its content matches the general allergen claims.

## G. Additional sources (2026-12-13)

| ID | Source | Link | Supported fact |
|---|---|---|---|
| SRC-KBBI | KBBI VI Online (mirror typoonline.com), mi | https://typoonline.com/kbbi/mi | Mi (noodles) is a food made from wheat flour, shaped like strings. Used to map mie (noodles) to tepung terigu (gluten) |
| SRC-IPB-KECAP | IPB, Comparison between traditional and industrial soy sauce (kecap) fermentation in Indonesia | https://repository.ipb.ac.id/handle/123456789/27909 | The main ingredient of kecap is soybean. Used to map kecap and kecap manis to kedelai (soy) |

Bumbu kacang (peanut sauce seasoning) is mapped to kacang tanah (peanut) with source SRC-TEKS-JELAS, because the name already states kacang. The allergen "mie" from the annotation dataset (egg and cereal) was removed and replaced with a relation to tepung terigu.

## H. Decisions without a relation (2026-12-17)

| Ingredient | Decision | Source | Basis |
|---|---|---|---|
| penyedap, penyedap rasa, micin, MSG (without a type) | does not contain allergens | SRC-DS-ANNOT-V1 (Mendeley, doi 10.17632/mb544fn3mg.1) | In training_POS_Alergen.xlsx, all 63 penyedap words, 3 micin, and 6 msg are labelled O |

This decision does not create a relation in the graph, so the source is recorded here only.

## I. Ingredient dictionary sources (2026-12-17, already in the graph)

| ID | Source | Link | Supported fact |
|---|---|---|---|
| SRC-KBBI | KBBI VI Online (copy at kbbi.web.id), bakso | https://kbbi.web.id/bakso | Bakso (meatball) is a food of minced and mashed meat, shrimp, or fish, bound with starch and egg white. Used so that bakso without a type maps to MUNGKIN MENGANDUNG Sapi, Ayam, Krustasea, Ikan, and so that all bakso (including bakso sapi, ayam, ikan, udang, pentol sapi) map to MUNGKIN MENGANDUNG Telur. All have pasti = false |
| SRC-KBBI | KBBI VI Online (copy at kbbi.web.id), ceker | https://kbbi.web.id/ceker | Ceker (chicken feet) is the long foot and claws (of chicken, duck, and similar). Used so that ceker without a type maps to MUNGKIN MENGANDUNG ayam (pasti = false) |
| SRC-KBBI | KBBI VI Online (copy at kbbi.web.id), pecel | https://kbbi.web.id/pecel | Pecel is a food of vegetables such as long beans, spinach, and bean sprouts, drizzled with peanut sambal sauce. Used so that bumbu pecel maps to MENGANDUNG kacang tanah |

User decision 2026-12-17: bakso without a type is no longer rewritten as bakso sapi. The result is MUNGKIN MENGANDUNG because all bakso types contain meat, shrimp, or fish, but the type is not stated. Penyedap without a type still does not contain allergens (section H), because the common type (MSG) contains no allergens.

Egg from egg white in the KBBI definition is counted for all bakso, as MUNGKIN (user decision 2026-12-17). Bakso broth and pentol tekwan are not included, because they are not meatballs.

Kaldu salmon bubuk (salmon stock powder) contains ikan, using SRC-DS-ANNOT-V1, because the annotation dataset labels the phrase "Kaldu Salmon" as FISH (training_POS_Alergen.xlsx).

## J. Merged sources (2026-12-17)

One publisher became one Sumber node in the graph. This table keeps the old IDs so that every relation can still be traced to its original lemma or page.

| Old ID | Current ID | Title | Link | Relations |
|---|---|---|---|---|
| SRC-KBBI-MI | SRC-KBBI | mi, KBBI VI Online (mirror typoonline.com): food made from wheat flour, shaped like strings | https://typoonline.com/kbbi/mi | 1 |
| SRC-KBBI-GABUS | SRC-KBBI | gabus, KBBI VI Online (copy at kbbi.web.id) | https://kbbi.web.id/gabus-3 | 1 |
| SRC-KBBI-PERKEDEL | SRC-KBBI | perkedel, KBBI VI Online (copy at kbbi.web.id) | https://kbbi.web.id/perkedel | 1 |
| SRC-FARE-EGG | SRC-FARE | Egg Allergy | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/egg | 2 |
| SRC-FARE-MILK | SRC-FARE | Milk Allergy | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/milk | 6 |
| SRC-FARE-PEANUT | SRC-FARE | Peanut Allergy | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/peanut | 1 |
| SRC-FARE-SESAME | SRC-FARE | Sesame Allergy | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/sesame | 1 |
| SRC-FARE-SHELLFISH | SRC-FARE | Shellfish Allergy | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/shellfish | 4 |
| SRC-FARE-WHEAT | SRC-FARE | Wheat Allergy | https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens/wheat | 1 |
| SRC-FDA-ALLERGEN | SRC-FDA | Food Allergies | https://www.fda.gov/food/food-labeling-nutrition/food-allergies | 85 |
| SRC-FDA-GLUTEN | SRC-FDA | Gluten and Food Labeling | https://www.fda.gov/food/nutrition-education-resources-materials/gluten-and-food-labeling | 2 |
| SRC-KBBI-AYAM | SRC-KBBI | ayam | https://kbbi.kemendikdasmen.go.id/entri/ayam | 3 |
| SRC-KBBI-EBI | SRC-KBBI | ebi, KBBI VI Online | https://kbbi.kemendikdasmen.go.id/entri/ebi | 4 |
| SRC-KBBI-KALDU-AYAM | SRC-KBBI | kaldu ayam | https://kbbi.kemendikdasmen.go.id/entri/kaldu%20ayam | 6 |
| SRC-KBBI-KALDU-SAPI | SRC-KBBI | kaldu sapi | https://kbbi.kemendikdasmen.go.id/entri/kaldu%20sapi | 4 |
| SRC-KBBI-KECAP | SRC-KBBI | kecap | https://kbbi.kemendikdasmen.go.id/entri/kecap | 3 |
| SRC-KBBI-KEJU | SRC-KBBI | keju, KBBI VI Online | https://kbbi.kemendikdasmen.go.id/entri/keju | 2 |
| SRC-KBBI-KERUPUK | SRC-KBBI | kerupuk | https://kbbi.kemendikdasmen.go.id/entri/kerupuk | 5 |
| SRC-KBBI-MENTEGA | SRC-KBBI | mentega | https://kbbi.kemendikdasmen.go.id/entri/mentega | 2 |
| SRC-KBBI-MOLUSKA | SRC-KBBI | moluska, KBBI VI Online | https://kbbi.kemendikdasmen.go.id/entri/moluska | 2 |
| SRC-KBBI-PEMPEK | SRC-KBBI | KBBI: pempek = Palembang specialty food made from wheat flour dough and fish (copy at kbbi.web.id) | https://kbbi.web.id/pempek | 8 |
| SRC-KBBI-SAPI | SRC-KBBI | sapi | https://kbbi.kemendikdasmen.go.id/entri/sapi | 17 |
| SRC-KBBI-SELEDRI | SRC-KBBI | seledri | https://kbbi.kemendikdasmen.go.id/entri/seledri | 2 |
| SRC-KBBI-SIPUT | SRC-KBBI | siput, KBBI VI Online | https://kbbi.kemendikdasmen.go.id/entri/siput | 1 |
| SRC-KBBI-SUSU-BUBUK | SRC-KBBI | susu bubuk, KBBI VI Online | https://kbbi.kemendikdasmen.go.id/entri/susu%20bubuk | 1 |
| SRC-KBBI-TAHU | SRC-KBBI | tahu, KBBI VI Online | https://kbbi.kemendikdasmen.go.id/entri/tahu | 15 |
| SRC-KBBI-TAOCO | SRC-KBBI | taoco, KBBI VI Online | https://kbbi.kemendikdasmen.go.id/entri/taoco | 3 |
| SRC-KBBI-TERASI | SRC-KBBI | terasi | https://kbbi.kemendikdasmen.go.id/entri/terasi | 2 |
| SRC-KBBI-TERI | SRC-KBBI | teri, KBBI VI Online | https://kbbi.kemendikdasmen.go.id/entri/teri | 9 |
| SRC-KBBI-TERIGU | SRC-KBBI | terigu, KBBI VI Online | https://kbbi.kemendikdasmen.go.id/entri/terigu | 1 |
| SRC-KBBI-TONGKOL | SRC-KBBI | tongkol, KBBI VI Online | https://kbbi.kemendikdasmen.go.id/entri/tongkol | 1 |
| SRC-ROYCO-AYAM | SRC-ROYCO | Royco Kaldu Ayam (product label) | https://royco.co.id/p/kaldu-ayam-big-pack.html/08999999193317 | 4 |
| SRC-ROYCO-SAPI | SRC-ROYCO | Royco Kaldu Sapi (product label) | https://royco.co.id/p/kaldu-sapi-big-pack.html/08999999193324 | 5 |
| SRC-KBBI-BAKSO | SRC-KBBI | bakso, KBBI VI Online (copy at kbbi.web.id): food of minced and mashed meat, shrimp, or fish, bound with starch and egg white | https://kbbi.web.id/bakso | 13 |
| SRC-KBBI-CEKER | SRC-KBBI | ceker, KBBI VI Online (copy at kbbi.web.id): long foot and claws (of chicken, duck, and similar) | https://kbbi.web.id/ceker | 1 |
| SRC-KBBI-PECEL | SRC-KBBI | pecel, KBBI VI Online (copy at kbbi.web.id): food of vegetables such as long beans, spinach, and bean sprouts, drizzled with peanut sambal sauce and similar | https://kbbi.web.id/pecel | 1 |
| SRC-KBBI-UDANG | SRC-KBBI | KBBI, udang | https://kbbi.web.id/udang | 0 (its relation belonged to a messy ingredient name that has been cleaned up) |
| SRC-KBBI-PANGSIT | SRC-KBBI | KBBI, pangsit | (see section A) | 0 |
