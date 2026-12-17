# Evaluation summary

## 1. Agreement between the two KR techniques

Cypher query on the Neo4j graph and the Python forward-chaining rule engine were run on every recipe for 12 single allergens and 4 combinations: 14,048 pairs, 0 disagreements (verdict and safe-choice advice compared). The web list view, which rates recipes with its own JavaScript code in server.js, was compared with Cypher on the same pairs: 0 disagreements.

## 2. Hand-written test cases

| Category | Cases | Passed |
|---|---|---|
| direct ingredient | 9 | 9 |
| is-a hierarchy | 4 | 4 |
| composition | 3 | 3 |
| specific name wins | 3 | 3 |
| uncertainty | 7 | 7 |
| alternatives (A / B) | 5 | 5 |
| optional ingredient | 2 | 2 |
| sourced design decision | 4 | 4 |
| several allergens | 2 | 2 |
| known limit (written to probe) | 2 | 0 |
| robustness | 7 | 7 |
| **total** | 48 | 46 |

Failed cases:

- K40 recipe 6 (CHICKEN): expected DOES NOT CONTAIN, got CONTAINS. "penyedap rasa kaldu (ayam, sapi, jamur, etc)" lists choices, mushroom stock is safe, but the curation split it into separate chicken and beef lines
- K41 recipe 63 (EGG): expected DOES NOT CONTAIN, got CONTAINS. "Tahu atau telor optional": the English word "optional" and "atau" (or) were not recognised, so egg counts as required

## 3. Accuracy against the Mendeley annotation (200 recipes, 2,400 recipe-allergen pairs)

| Reference | Positive = | Accuracy | Precision | Recall | F1 |
|---|---|---|---|---|---|
| annotation as is | CONTAINS | 98.8% | 93.5% | 94.7% | 94.1% |
| annotation as is | CONTAINS or MAY CONTAIN | 97.4% | 81.4% | 96.7% | 88.4% |
| after manual review | CONTAINS | 99.7% | 100.0% | 97.6% | 98.8% |

Three-class accuracy after review: 2394 / 2400 (99.8%). Recipes correct on all 12 allergens: 176 / 200 (annotation as is), 194 / 200 (after review).

Reviewed disagreements by cause: intended MAY CONTAIN 43, annotation missed it 13, ingredient from title or method 4, knowledge gap (system error) 6, optional-ingredient rule 1.

## 4. Response time

| Measure | n | Median (ms) | p95 (ms) |
|---|---|---|---|
| Python engine: load files and forward chaining | 1 | 49.02 | 49.02 |
| Python engine: check one recipe, 1 allergen | 878 | 0.009 | 0.017 |
| Cypher query: check one recipe, 1 allergen | 878 | 0.638 | 0.918 |
| Python engine: check one recipe, 12 allergens | 878 | 0.01 | 0.018 |
| Cypher query: check one recipe, 12 allergens | 878 | 0.709 | 0.981 |
| Web API: rate all 878 recipes, first call (empty cache) | 1 | 64.207 | 64.207 |
| Web API: rate all 878 recipes, later calls (cached) | 30 | 5.262 | 6.48 |
| Web API: one recipe detail with paths and sources | 100 | 2.663 | 3.634 |
