=========================================================
Indonesian Allergen Named Entity Recognition (NER) Dataset
=========================================================

Dataset Title:
Indonesian Allergen Named Entity Recognition Dataset from Food Recipes

Description:
---------------------------------------------------------
This dataset is developed for food allergen Named Entity
Recognition (NER) tasks in Indonesian recipe texts.

The dataset contains annotated allergen entities extracted
from Indonesian food recipes. Each sentence is annotated
using the BIO (Beginning-Inside-Outside) tagging scheme at
the token level.

The dataset is designed to support research on Natural
Language Processing (NLP), particularly sequence labeling,
Named Entity Recognition, and food allergen information
extraction.


Dataset Information:
---------------------------------------------------------

Language:
Indonesian

Task:
Food Allergen Named Entity Recognition (NER)

Annotation Scheme:
BIO (Beginning-Inside-Outside)

Data Format:
Token-level sequence labeling


Dataset Statistics:
---------------------------------------------------------

Number of recipes:
337 annotated recipes

Number of Allergen Categories:
12 categories


Allergen Entity Categories:
---------------------------------------------------------

1. Chicken
   Description:
   Ingredients derived from chicken, including chicken
   meat and chicken-based food products.

2. Bovine
   Description:
   Ingredients originating from cattle, including beef
   and bovine-derived products.

3. Cereals
   Description:
   Cereal-based allergens, especially wheat and other
   gluten-containing grains.

4. Fish
   Description:
   Fish species and fish-derived ingredients that may
   trigger allergic reactions.

5. Peanuts
   Description:
   Peanut-based ingredients such as peanuts, peanut flour,
   and peanut-derived products.

6. Soybeans
   Description:
   Soybean-derived ingredients including tofu, tempeh,
   soy sauce, and soy-based products.

7. Crustaceans
   Description:
   Crustacean allergens including shrimp, crab, lobster,
   and related shellfish.

8. Molluscs
   Description:
   Mollusc allergens including squid, octopus, mussels,
   oysters, and clams.

9. Celery
   Description:
   Celery and celery-derived ingredients used as food
   seasonings or flavoring agents.

10. Milk
    Description:
    Milk and dairy-derived ingredients including milk,
    cheese, yogurt, butter, and cream.

11. Eggs
    Description:
    Egg-derived ingredients including chicken eggs and
    processed foods containing egg components.

12. Sesame seeds
    Description:
    Sesame seeds and sesame-derived ingredients such as
    sesame oil and sesame paste.


Files Description:
---------------------------------------------------------

1. allergen_ner_dataset.csv

Contains the complete annotated dataset.

Columns:

- sentence
  Identifier of the original Indonesian recipe.

- token
  Individual word/token extracted from the sentence.

- pos
  Part-of-speech tag of each token.

- label
  BIO annotation label for allergen entities.


2. training_POS_allergen.xlsx

Training dataset in token-level BIO format and POS Tag.

Example:

ayam B-Chicken
goreng I-Chicken
dengan O
bumbu O

3. annotation_guideline.pdf

Contains detailed annotation rules, BIO tagging examples,
multi-word entity rules, and quality control procedures.


Annotation Guidelines:
---------------------------------------------------------

The annotation follows the BIO tagging scheme:

B_Category:
The first token of an allergen entity.

Example:
susu B_Milk


I_Category:
The following token(s) belonging to the same allergen
entity.

Example:
susu B_Milk
sapi I_Milk


O:
Tokens that are not part of any allergen entity.

Example:
masak O
dengan O
bumbu O


Multi-word Entity Rules:
---------------------------------------------------------

Multi-word allergen expressions are annotated as one entity.

Example:

"kacang tanah"

Correct:

kacang B_Peanuts
tanah I_Peanuts


Incorrect:

kacang B_Peanuts
tanah B_Peanuts


Quality Control:
---------------------------------------------------------

The annotation process includes:

1. Token-level annotation using BIO scheme.
2. Review of allergen entity consistency.
3. Verification of multi-word allergen expressions.
4. Resolution of annotation disagreements.


Potential Applications:
---------------------------------------------------------

This dataset can be used for:

- Food allergen information extraction.
- Indonesian NLP research.
- Named Entity Recognition benchmarking.
- Sequence labeling model evaluation.
- Development of food safety information systems.


Citation:
---------------------------------------------------------

If you use this dataset, please cite:

[Insert publication citation here]


License:
---------------------------------------------------------

This dataset is released for academic and research
purposes.

License:
CC BY 4.0


Contact:
---------------------------------------------------------

For questions regarding this dataset, please contact:

[Devi Dwi Purwanto, Aji Prasetya Wibawa, Mazarina Devi]
[Universitas Negeri Malang]
[ddevi.dwi.2505349@students.um.ac.id]

=========================================================
End of README
=========================================================