# AlergiCek: allergen checking for Indonesian recipes

Final project for Knowledge-Based Systems Engineering (RSBP), ITS Surabaya.

**Team Members:**

| Name | NRP |
|---|---|
| Severinus Fabian Tanuwidjaja | 5025241110 |
| Steven Alvin Christian | 5025241116 |
| Felix Aldorino | 5025241162 |

## Project description

AlergiCek is a knowledge-based system that tells a person with food allergies whether an Indonesian home recipe CONTAINS, MAY CONTAIN or DOES NOT CONTAIN the allergens they avoid. It explains every decision as a path from the recipe ingredient to the allergen, with a recorded source for each step, and advises the safe choice when a recipe line offers alternatives (for example "Kaldu ayam / ikan").

The knowledge covers 878 curated recipes, 680 ingredients, and the 12 allergen categories of the Mendeley
annotated recipe dataset. Every allergen relation records the source it comes from (see `SOURCES.md`).

## Neo4j knowledge base

The knowledge is a semantic network in a Neo4j property graph, with four labels and no helper nodes:

| Label | Properties | Meaning |
|---|---|---|
| `Resep` | `id`, `nama` | Recipe |
| `Bahan` | `nama` | Ingredient |
| `Alergen` | `kode`, `nama` | One of the 12 allergen categories |
| `Sumber` | `id`, `judul`, `tautan` | Source (title and link) |

| Relation | Meaning |
|---|---|
| `(Resep)-[:MEMAKAI {teks, teks_asli?, opsional, urutan}]->(Bahan)` | The recipe uses the ingredient. Same `urutan` in one recipe means choices (A / B) |
| `(Bahan)-[:ADALAH {sumber}]->(Bahan)` | Is-a, for example `ikan kembung` is `ikan` |
| `(Bahan)-[:MENGANDUNG {sumber}]->(Bahan)` | Composition, for example `pempek ikan` contains `tepung terigu` |
| `(Bahan)-[:ALERGEN {pasti, sumber}]->(Alergen)` | Allergen link. `pasti = false` means the type is not certain, so the result is MAY CONTAIN |

The check itself is a Cypher query in `neo4j/3_check_allergen.cypher`. It uses rules R1 to R11: links are followed
up to five steps, optional ingredients are ignored, and a line is hit only if all of its choices are hit. The same rules are implemented independently in Python (`rules/`). The two must agree (see Evaluation).

Ingredient names were cleaned with `scripts/match_ingredients.py`. This is a data preparation step, run only when
the recipe data or the ingredient dictionary changes. 

## Requirements

- Neo4j 5 or later (Community is enough), with a database that you can overwrite
- Node.js 20.6 or later
- Python 3.9 or later, only for the rule engine and the evaluation

## Run

1. Start Neo4j. Either use Neo4j Desktop, or run `docker compose up -d` (the file `docker-compose.yml` reads the password
   from `.env`).
2. Copy the settings and fill in the password:

       cp .env.example .env

   Set `NEO4J_PASSWORD`. `NEO4J_URI` defaults to `bolt://127.0.0.1:7687`.  
3. Load the knowledge base. **This deletes everything in the target database first.**

       npm install
       node --env-file=.env scripts/load-graph.js

   Alternatively, run `neo4j/1_knowledge.cypher` and then `neo4j/2_recipes.cypher` in cypher-shell or Neo4j Browser.
4. Start the web application and open http://127.0.0.1:3000

       npm start

5. Rule engine from the command line (no Neo4j needed):

       python3 -m rules cek 666 FISH
       python3 -m rules cek 343 BOVINE,SOY
       python3 -m rules aturan


## Web API

| Endpoint | Purpose |
|---|---|
| `GET /api/alergen` | The 12 allergen categories |
| `GET /api/resep?q=&alergi=&risiko=&skip=` | Recipe list rated for `alergi` (comma-separated codes). `risiko`: semua, tinggi, sedang, nol |
| `GET /api/resep/:id?alergi=` | Ingredients, every allergen path with sources, `pilihan_aman` (safe choices), and `hasil` (verdict) |

## Evaluation

Neo4j must be running and loaded. Results go to `evaluation/results/`.

    pip install -r requirements.txt
    python3 evaluation/cross_check.py      # Cypher and Python agree on 14,048 pairs
    python3 evaluation/run_cases.py        # 48 hand-written cases
    python3 evaluation/annotation_eval.py  # accuracy against the Mendeley annotation
    python3 evaluation/speed.py            # response times

Results: 46 of 48 hand-written cases pass. The 2 failures were written to probe known curation limits. Against
the annotation (200 recipes, 2,400 pairs): 98.8% accuracy. After reviewing every disagreement, 6 allergens were
missed and there were no false alarms.

## Folders

| Folder | Content |
|---|---|
| `neo4j/` | Knowledge base, recipes, and the check query (Cypher) |
| `rules/` | Rule engine in Python (standard library only) |
| `data/` | `recipes.jsonl` (curated recipes) and `raw/` (Mendeley dataset, CC BY 4.0) |
| `server.js`, `public/` | Web application (Node.js, Express, plain HTML and JavaScript) |
| `scripts/` | `load-graph.js` (load the graph), `match_ingredients.py` (ingredient name curation) |
| `evaluation/` | Test cases, evaluation scripts, and `results/` |
| `report/`, `presentation/` | Final report (.docx, .pdf) and slides |
| `SOURCES.md` | Every source, and the decisions and relations it supports |
| `SUBMISSION.md` | Submission text with links to every deliverable |
