"""The decks of a second-year medical student in January, for trying the garden by hand.

A big Step deck in two parts: Step 1 by system, a good part of it suspended until the class gets there, and Step 2, nearly
all of it suspended. The pictures for bugs and drugs in decks of their own, the lectures of the last block and of this one,
with an exam on Friday and a filtered deck for it, last year's anatomy, and a short deck of missed questions.
Not every deck is finished every day: some are behind by days, and there are buried cards, leeches, flags and cards still
being learned. Cloze cards with an extra field, and one options group without a daily limit on reviews.
The facts were written for this file. The names of products only label decks: nothing was taken from them.
"""

from __future__ import annotations

ANKING, SKETCHY, CLASS = "AnKing Step Deck", "Sketchy", "In-House Lectures"
STEP, STEP2 = f"{ANKING}::Step 1", f"{ANKING}::Step 2 CK"
MISSED, ANATOMY = "UWorld Missed", "M1 Anatomy"
PAST, RENAL = f"{CLASS}::Block 4 Cardio-Pulm", f"{CLASS}::Block 5 Renal"
CRAM = "Renal exam Friday"

# name | class | what it does | what to watch for
DRUGS = """
Lisinopril | ACE inhibitor | less angiotensin II is made | cough and angioedema
Losartan | angiotensin receptor blocker | blocks the AT1 receptor | high potassium
Spironolactone | potassium-sparing diuretic | blocks the aldosterone receptor | gynecomastia
Digoxin | cardiac glycoside | blocks the Na-K ATPase | nausea and yellow vision
Warfarin | vitamin K antagonist | blocks epoxide reductase | bleeding; follow the INR
Heparin | anticoagulant | activates antithrombin | low platelets by antibodies (HIT)
Clopidogrel | antiplatelet drug | blocks the P2Y12 ADP receptor | bleeding
Atorvastatin | statin | blocks HMG-CoA reductase | muscle damage
Niacin | lipid drug | less breakdown of fat and less VLDL | flushing, eased by aspirin
Nitroglycerin | nitrate | more cGMP, which relaxes veins | headache, and tolerance
Verapamil | non-dihydropyridine calcium channel blocker | slows the AV node | constipation
Phenytoin | antiepileptic | blocks sodium channels | gum overgrowth
Valproate | antiepileptic | raises GABA and blocks sodium channels | neural tube defects and liver damage
Carbamazepine | antiepileptic | blocks sodium channels | low sodium and agranulocytosis
Lithium | mood stabilizer | acts on inositol signalling | nephrogenic diabetes insipidus
Haloperidol | typical antipsychotic | blocks D2 receptors | movement disorders
Clozapine | atypical antipsychotic | blocks D4 and 5-HT2 receptors | agranulocytosis
Fluoxetine | SSRI | blocks serotonin reuptake | sexual side effects
Methotrexate | antimetabolite | blocks dihydrofolate reductase | bone marrow suppression, rescued by leucovorin
Cyclophosphamide | alkylating agent | cross-links DNA | hemorrhagic cystitis, prevented by mesna
Doxorubicin | anthracycline | intercalates DNA and makes free radicals | dilated cardiomyopathy
Vincristine | vinca alkaloid | stops microtubules from forming | peripheral neuropathy
Cisplatin | platinum drug | cross-links DNA | kidney damage and hearing loss
Bleomycin | antitumor antibiotic | breaks DNA strands | lung fibrosis
Isoniazid | drug against tuberculosis | blocks mycolic acid synthesis | neuropathy, prevented by vitamin B6
Rifampin | drug against tuberculosis | blocks RNA polymerase | orange body fluids
Ethambutol | drug against tuberculosis | blocks arabinosyl transferase | optic neuritis
Fluconazole | azole | blocks ergosterol synthesis | slows cytochrome P450
Amphotericin B | polyene | binds ergosterol and makes pores | kidney damage
Ciprofloxacin | fluoroquinolone | blocks DNA gyrase | tendon rupture
"""
# name | how it looks | how to tell it | what it does
BUGS = """
Streptococcus pyogenes | gram-positive chains | sensitive to bacitracin | rheumatic fever after pharyngitis
Streptococcus agalactiae | gram-positive chains | positive CAMP test | meningitis in newborns
Clostridioides difficile | gram-positive rods | toxin in the stool | pseudomembranous colitis after antibiotics
Clostridium tetani | gram-positive rods | a spore at the end of the rod | spasms, as glycine and GABA release stops
Bacillus anthracis | gram-positive rods | a capsule of polypeptide | a black eschar
Neisseria meningitidis | gram-negative diplococci | ferments maltose and glucose | meningitis with petechiae
Neisseria gonorrhoeae | gram-negative diplococci | ferments glucose only | urethritis and septic arthritis
Haemophilus influenzae | small gram-negative rods | needs factors V and X | epiglottitis
Bordetella pertussis | small gram-negative rods | Regan-Lowe agar | whooping cough with many lymphocytes
Klebsiella pneumoniae | gram-negative rods | a thick mucoid capsule | pneumonia with currant jelly sputum
Helicobacter pylori | curved gram-negative rods | urease positive | duodenal ulcers
Vibrio cholerae | curved gram-negative rods | grows in alkaline media | rice-water diarrhea
Borrelia burgdorferi | a spirochete | carried by Ixodes ticks | erythema migrans
Treponema pallidum | a spirochete | dark-field microscopy | a painless chancre
Mycobacterium tuberculosis | acid-fast rods | Ziehl-Neelsen stain | caseating granulomas
Mycoplasma pneumoniae | no cell wall | cold agglutinins | walking pneumonia
Candida albicans | yeast with pseudohyphae | germ tubes at 37 degrees | oral thrush
Cryptococcus neoformans | yeast with a thick capsule | India ink | meningitis in AIDS
Aspergillus fumigatus | septate hyphae at acute angles | grows as a mould | a fungus ball in an old cavity
Giardia lamblia | a pear-shaped trophozoite | antigen in the stool | fatty diarrhea after camping
"""
# disease | what is missing or changed | what you find
GENES = """
Phenylketonuria | phenylalanine hydroxylase | a musty smell
Tay-Sachs disease | hexosaminidase A | a cherry-red spot without a large liver
Gaucher disease | glucocerebrosidase | macrophages like crumpled tissue paper
Fabry disease | alpha-galactosidase A | angiokeratomas and painful hands and feet
Niemann-Pick disease | sphingomyelinase | foam cells and a cherry-red spot
Von Gierke disease | glucose-6-phosphatase | severe fasting hypoglycemia
Pompe disease | lysosomal acid alpha-glucosidase | a large heart in a weak infant
McArdle disease | muscle glycogen phosphorylase | cramps and dark urine after exercise
Lesch-Nyhan syndrome | HGPRT | gout and self-injury
Cystic fibrosis | the CFTR chloride channel | thick mucus and salty sweat
Marfan syndrome | fibrillin-1 | long limbs and aortic root dilation
Huntington disease | CAG repeats in the HTT gene | chorea and caudate atrophy
Fragile X syndrome | CGG repeats in the FMR1 gene | a long face and large testes
Wilson disease | the ATP7B copper transporter | rings at the edge of the cornea
Hemochromatosis | the HFE gene | bronze skin and diabetes
Duchenne muscular dystrophy | dystrophin | large calves and the Gowers sign
"""
# the question | the answer. Step 2: what to do next
NEXT = """
Suspected pulmonary embolism, stable patient, likely by the Wells score: first test | CT pulmonary angiography
Right lower quadrant pain in a pregnant patient: first imaging | ultrasound
Painless jaundice with a palpable gallbladder: next test | CT of the abdomen
Diabetic ketoacidosis: what comes before insulin if potassium is below 3.3 | potassium
Status epilepticus: first drug | a benzodiazepine
Anaphylaxis: first drug | intramuscular epinephrine
Acute ST-elevation infarction, and a cath lab is near: best treatment | percutaneous coronary intervention
Testicular torsion: what to do | surgery at once
Infant with projectile, nonbilious vomiting: first test | abdominal ultrasound
Third-trimester bleeding without pain: what not to do | a digital cervical exam
Bacterial meningitis suspected, and the lumbar puncture is delayed: what to do | give antibiotics now
Unstable patient with a fast regular rhythm: what to do | synchronized cardioversion
Hyperkalemia with ECG changes: first drug | intravenous calcium
Variceal bleeding: drug to start before endoscopy | octreotide
Newborn with bilious vomiting: what to rule out | malrotation with volvulus
Postpartum hemorrhage with a soft uterus: first step | uterine massage and oxytocin
"""


def rows(table: str) -> list:
    return [[part.strip() for part in line.split("|")] for line in table.strip().splitlines()]


def drugs(some: list) -> str:
    return "\n".join(f"{n} is a(n) {{{{c1::{c}}}}}. It works like this: {{{{c2::{m}}}}} | Watch for {w}." for n, c, m, w in some) + "\n" + "\n".join(
        f"{n}: watch for {{{{c1::{w}}}}} | {c}: {m}." for n, c, m, w in some)


def bugs(some: list) -> str:
    return "\n".join(f"{n}: {{{{c1::{look}}}}}; {{{{c2::{tell}}}}}; {{{{c3::{does}}}}} | !{n}" for n, look, tell, does in some)


DRUG_ROWS, BUG_ROWS = rows(DRUGS), rows(BUGS)

# deck: how many of its last notes are still new, then its notes: text | extra
NOTES = {
    f"{STEP}::Cardiology": (2, """
The murmur of {{c1::aortic stenosis}} is a crescendo-decrescendo systolic murmur that radiates to the {{c2::carotids}} | Best heard at the right upper sternal border.
{{c1::Mitral valve prolapse}} gives a mid-systolic {{c2::click}}, often followed by a late systolic murmur | The click comes earlier with standing or Valsalva.
An S3 in an adult over 40 suggests {{c1::volume overload}}; an S4 suggests {{c2::a stiff ventricle}} | S4 is the atrial kick into a ventricle that does not relax.
Hypertrophic cardiomyopathy is most often due to mutations in genes of the {{c1::sarcomere}}, such as {{c2::beta-myosin heavy chain}} | The murmur is louder with less preload.
The most common cause of death in the first 24 hours after a myocardial infarction is {{c1::ventricular arrhythmia}} | Free wall rupture comes later, at about 3 to 14 days.
Janeway lesions are {{c1::painless}}, and Osler nodes are {{c2::painful}} | Both are seen in infective endocarditis.
Pulsus paradoxus is a fall in systolic pressure of more than {{c1::10 mmHg}} during {{c2::inspiration}} | Think of tamponade, severe asthma and croup.
"""),
    f"{STEP}::Pulmonology": (2, """
Surfactant is made by {{c1::type II pneumocytes}}, which also divide to replace {{c2::type I pneumocytes}} | The main lipid is dipalmitoylphosphatidylcholine.
Obstructive lung disease has an FEV1/FVC ratio {{c1::below 70%}}; in restrictive disease it is {{c2::normal or high}} | Total lung capacity is high in emphysema and low in fibrosis.
Panacinar emphysema is linked to {{c1::alpha-1 antitrypsin deficiency}} and centriacinar emphysema to {{c2::smoking}} | The first is worse in the lower lobes.
Non-caseating granulomas with bilateral hilar lymph nodes suggest {{c1::sarcoidosis}} | Calcium can be high: macrophages activate vitamin D.
The lung cancer most tied to SIADH and ectopic ACTH is {{c1::small cell carcinoma}} | Central, and strongly tied to smoking.
Asbestos exposure raises the risk of {{c1::bronchogenic carcinoma}} more often than that of {{c2::mesothelioma}} | Look for calcified pleural plaques.
"""),
    f"{STEP}::Renal": (2, """
Thiazides block the {{c1::Na-Cl cotransporter}} in the {{c2::distal convoluted tubule}} | They raise calcium in the blood and lower it in the urine.
Loop diuretics block the {{c1::NKCC2 cotransporter}} in the {{c2::thick ascending limb}} | Ototoxicity, low potassium, and calcium is lost.
Anion gap = {{c1::Na - (Cl + HCO3)}} | Usually 8 to 12 mEq/L.
Muddy brown granular casts point to {{c1::acute tubular necrosis}}; red cell casts point to {{c2::glomerulonephritis}} | White cell casts: pyelonephritis or interstitial nephritis.
The most common cause of nephrotic syndrome in children is {{c1::minimal change disease}}, which responds to {{c2::corticosteroids}} | Podocyte foot processes are effaced on electron microscopy.
Linear IgG along the glomerular basement membrane is seen in {{c1::anti-GBM disease}} | Lungs and kidneys; antibodies to type IV collagen.
"""),
    f"{STEP}::Endocrinology": (2, """
The most common cause of hyperthyroidism is {{c1::Graves disease}}, with antibodies that stimulate the {{c2::TSH receptor}} | Eye disease and pretibial myxedema are specific for it.
Primary hyperaldosteronism gives {{c1::high}} aldosterone with {{c2::low}} renin | Hypertension, often with low potassium.
Metformin lowers glucose mainly by reducing {{c1::hepatic gluconeogenesis}}; its feared side effect is {{c2::lactic acidosis}} | Care with poor kidney function.
MEN 1 is made of tumours of the {{c1::pituitary}}, {{c2::parathyroid}} and {{c3::pancreas}} | The three Ps; the MEN1 gene codes for menin.
Papillary thyroid cancer shows {{c1::psammoma bodies}} and nuclei with an {{c2::empty, ground-glass}} look | It spreads by lymph and has a good outlook.
"""),
    f"{STEP}::Gastroenterology": (2, """
Crohn disease can affect {{c1::any part of the gut}}, with {{c2::skip lesions}} and inflammation through the whole wall | The rectum is often spared.
Ulcerative colitis starts in the {{c1::rectum}} and is limited to the {{c2::mucosa and submucosa}} | Linked to primary sclerosing cholangitis.
Anti-tissue transglutaminase IgA suggests {{c1::celiac disease}} | Flat villi, deep crypts, lymphocytes in the epithelium.
Barrett esophagus is the change from squamous to {{c1::intestinal columnar}} epithelium and raises the risk of {{c2::adenocarcinoma}} | A metaplasia, from long reflux.
In acute pancreatitis the more specific enzyme is {{c1::lipase}} | The two main causes are gallstones and alcohol.
"""),
    f"{STEP}::Neurology": (2, """
Damage to Broca's area gives {{c1::nonfluent}} speech with {{c2::intact}} comprehension | Inferior frontal gyrus of the dominant side.
Lewy bodies are made of {{c1::alpha-synuclein}} | Parkinson disease: loss of dopamine neurons in the substantia nigra.
An epidural hematoma is most often from a torn {{c1::middle meningeal artery}}; a subdural one is from torn {{c2::bridging veins}} | Lens-shaped against crescent-shaped on CT.
Thiamine deficiency causes {{c1::Wernicke encephalopathy}}: confusion, ataxia and {{c2::eye movement problems}} | Give thiamine before glucose.
Myasthenia gravis has antibodies to the {{c1::postsynaptic acetylcholine receptor}} and is linked to {{c2::thymoma}} | Weakness gets worse with use.
"""),
    f"{STEP}::Heme-Onc": (2, """
The translocation t(9;22) makes {{c1::BCR-ABL}}, a tyrosine kinase blocked by {{c2::imatinib}} | Chronic myeloid leukemia.
Reed-Sternberg cells are positive for {{c1::CD15}} and {{c2::CD30}} | Hodgkin lymphoma.
Hypersegmented neutrophils are seen in {{c1::megaloblastic anemia}} | B12 deficiency also raises methylmalonic acid; folate deficiency does not.
Iron deficiency: ferritin is {{c1::low}} and total iron binding capacity is {{c2::high}} | In anemia of chronic disease it is the other way round.
Auer rods are seen in {{c1::acute myeloid leukemia}}; t(15;17) responds to {{c2::all-trans retinoic acid}} | Acute promyelocytic leukemia can cause DIC.
"""),
    f"{STEP}::Biochemistry": (4, "\n".join(f"{d}: the problem is in {{{{c1::{g}}}}}, and you find {{{{c2::{f}}}}} | Inherited." for d, g, f in rows(GENES))),
    f"{STEP}::Pharmacology": (6, drugs(DRUG_ROWS[:20])),
    f"{STEP}::Microbiology": (2, bugs(BUG_ROWS[:10])),
    f"{STEP2}::Medicine": (0, "\n".join(f"{q}: {{{{c1::{a}}}}} | Step 2." for q, a in rows(NEXT)[::2])),
    f"{STEP2}::Surgery, OB and Peds": (0, "\n".join(f"{q}: {{{{c1::{a}}}}} | Step 2." for q, a in rows(NEXT)[1::2])),
    f"{SKETCHY}::Micro": (2, bugs(BUG_ROWS[10:]) + """
Staphylococcus aureus is catalase {{c1::positive}} and coagulase {{c2::positive}} | !Staphylococcus aureus
Streptococcus pneumoniae is {{c1::alpha}}-hemolytic and {{c2::sensitive}} to optochin | !Streptococcus pneumoniae
Listeria monocytogenes moves inside cells with {{c1::actin rockets}} and grows at {{c2::refrigerator}} temperature | !Listeria monocytogenes
Pseudomonas aeruginosa is oxidase {{c1::positive}} and makes a {{c2::blue-green}} pigment | !Pseudomonas aeruginosa
The toxin of Corynebacterium diphtheriae inactivates {{c1::elongation factor 2}} | !Corynebacterium diphtheriae
Legionella is seen with {{c1::silver stain}} and grows on {{c2::charcoal yeast extract with iron and cysteine}} | !Legionella pneumophila
"""),
    f"{SKETCHY}::Pharm": (2, drugs(DRUG_ROWS[20:]) + """
Vancomycin binds {{c1::D-Ala-D-Ala}} and so blocks {{c2::cell wall}} synthesis | !Vancomycin
Aminoglycosides bind the {{c1::30S}} subunit and can harm the {{c2::kidney and the inner ear}} | !Aminoglycosides
Macrolides bind the {{c1::50S}} subunit and can lengthen the {{c2::QT interval}} | !Macrolides
Amiodarone: check the {{c1::lungs}}, the {{c2::liver}} and the {{c3::thyroid}} | !Amiodarone
The antidote for acetaminophen overdose is {{c1::N-acetylcysteine}}, which restores {{c2::glutathione}} | !Acetaminophen
"""),
    f"{PAST}::L1 Heart sounds": (0, """
A fixed split S2 points to {{c1::an atrial septal defect}} | Slide 8.
A continuous machine-like murmur points to {{c1::a patent ductus arteriosus}} | Slide 15.
Inspiration makes {{c1::right-sided}} murmurs louder | Slide 3.
"""),
    f"{PAST}::L2 Gas exchange": (0, """
A high A-a gradient is seen with {{c1::V/Q mismatch}}, diffusion problems and {{c2::shunt}} | Slide 11.
Carbon monoxide shifts the oxygen curve to the {{c1::left}} | Slide 20.
At altitude the early response is {{c1::hyperventilation}}, so pCO2 {{c2::falls}} | Slide 26.
"""),
    f"{RENAL}::L1 Glomerular filtration": (1, """
Constriction of the efferent arteriole {{c1::raises}} GFR and {{c2::lowers}} renal plasma flow | So the filtration fraction goes up. Slide 14.
ACE inhibitors dilate the {{c1::efferent}} arteriole; NSAIDs constrict the {{c2::afferent}} one | Both can lower GFR. Slide 21.
Clearance = {{c1::U x V / P}} | Inulin for GFR, PAH for plasma flow. Slide 6.
"""),
    f"{RENAL}::L2 Acid-base": (2, """
Winter's formula: expected pCO2 = {{c1::1.5 x HCO3 + 8, plus or minus 2}} | Only for metabolic acidosis. Slide 9.
Type 1 renal tubular acidosis is a failure to {{c1::secrete H+}} in the {{c2::collecting duct}} | Urine pH above 5.5, calcium phosphate stones. Slide 17.
Vomiting leads to metabolic {{c1::alkalosis}} with {{c2::low}} urine chloride | Gets better with saline. Slide 23.
Salicylate poisoning gives a respiratory {{c1::alkalosis}} together with a metabolic {{c2::acidosis}} | An exam favourite, says the lecturer. Slide 30.
"""),
    f"{RENAL}::L3 Nephritic and nephrotic": (3, """
Nephrotic syndrome means protein loss above {{c1::3.5 g}} a day | With edema, low albumin and high lipids. Slide 4.
IgA nephropathy brings blood in the urine {{c1::within days}} of a throat infection; poststreptococcal disease takes {{c2::weeks}} | Slide 12.
Membranous nephropathy is linked to antibodies to the {{c1::phospholipase A2 receptor}} | Spike and dome. Slide 19.
"""),
    MISSED: (1, """
Missed: a patient with a wide-complex QRS after a tricyclic overdose is given {{c1::sodium bicarbonate}} | I picked magnesium. Read the ECG first.
Missed: hypercalcemia with a low PTH and a high PTHrP suggests {{c1::squamous cell lung cancer}} | I picked primary hyperparathyroidism, where PTH is high.
Missed: the first step in tension pneumothorax is {{c1::needle decompression}}, before any {{c2::imaging}} | I picked chest X-ray.
"""),
    ANATOMY: (0, """
The {{c1::long thoracic}} nerve supplies serratus anterior; its injury causes a {{c2::winged scapula}} | M1, upper limb.
The {{c1::recurrent laryngeal}} nerve on the left loops under the {{c2::aortic arch}} | M1, thorax.
A fracture of the surgical neck of the humerus threatens the {{c1::axillary}} nerve | M1, upper limb.
Foot drop follows injury of the {{c1::common fibular}} nerve at the {{c2::neck of the fibula}} | M1, lower limb.
"""),
}

CSS = """.card { font-family: Arial, sans-serif; font-size: 22px; text-align: center; max-width: 720px; margin: 0 auto; }
.cloze { font-weight: bold; color: #2b62d9; } .nightMode .cloze { color: #7fa8ff; }
.extra { font-size: 17px; margin-top: 18px; opacity: .85; } .extra img { max-width: 100%; }
.tags { font-size: 12px; opacity: .5; margin-top: 24px; }"""


def scene(title: str) -> bytes:
    """Stands in for a picture to learn from: tall, so that the answer has to be scrolled."""
    colours = ("#f4c95d", "#e07a5f", "#81b29a", "#6d7fcc", "#c38d9e")
    parts = []
    for i in range(10):
        x, y, c = 150 + 400 * (i % 2), 190 + 190 * (i // 2), colours[i % 5]
        parts.append(f'<circle cx="{x}" cy="{y}" r="58" fill="{c}"/><rect x="{x + 75}" y="{y - 30}" width="170" height="14" rx="7" fill="#999"/>'
                     f'<rect x="{x + 75}" y="{y}" width="120" height="14" rx="7" fill="#bbb"/><text x="{x}" y="{y + 14}" font-size="40" text-anchor="middle" fill="#fff">{i + 1}</text>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="860" height="1100" viewBox="0 0 860 1100"><rect width="860" height="1100" fill="#f7f1e3"/>'
            f'<text x="430" y="80" font-size="38" text-anchor="middle" font-family="Arial" fill="#333">{title}</text>{"".join(parts)}</svg>').encode()


def note_type(col) -> dict:
    kind = col.models.copy(col.models.by_name("Cloze"), add=False)
    kind["name"] = "Step Cloze"
    kind["tmpls"][0]["qfmt"] = "{{cloze:Text}}"
    kind["tmpls"][0]["afmt"] = '{{cloze:Text}}<div class="extra">{{Back Extra}}</div><div class="tags">{{Tags}}</div>'
    kind["css"] = CSS
    col.models.add_dict(kind)
    return col.models.by_name("Step Cloze")


def options(col, decks: list) -> None:
    """What most of them set: no limit on reviews, a fixed number of new cards, two learning steps."""
    conf = col.decks.add_config("Step 1")
    conf["rev"]["perDay"] = 9999
    conf["new"]["perDay"] = 40
    conf["new"]["delays"] = [15.0, 1440.0]
    conf["lapse"]["delays"] = [15.0]
    col.decks.update_config(conf)
    for did in decks:
        deck = col.decks.get(did)
        deck["conf"] = conf["id"]
        deck["collapsed"] = False
        col.decks.save(deck)


SUSPENDED = {STEP2: 0.9, f"{STEP}::Heme-Onc": 0.5, f"{STEP}::Neurology": 0.4, f"{STEP}::Biochemistry": 0.35, f"{STEP}::Pharmacology": 0.3, ANATOMY: 0.3}
BEHIND = {f"{STEP}::Pharmacology": 9, f"{STEP}::Biochemistry": 6, f"{PAST}::L1 Heart sounds": 12, f"{PAST}::L2 Gas exchange": 12, f"{SKETCHY}::Pharm": 4}  # days


class Decks:
    """Makes the notes in a collection. ``seen``: cards with a past. ``resting``: those that are not due. ``add_new``: the rest, later."""

    def __init__(self, col, random) -> None:
        kind, self.waiting, self.random = note_type(col), [], random
        names = {name for deck in NOTES for name in ("::".join(deck.split("::")[:n + 1]) for n in range(deck.count("::") + 1))}
        options(col, [col.decks.id(name) for name in sorted(names)])
        self.seen, self.resting, self.suspended = [], set(), []
        for deck, (fresh, text) in NOTES.items():
            lines = [line.split(" | ") for line in text.strip().splitlines()]
            share = next((part for name, part in SUSPENDED.items() if deck.startswith(name)), 0)
            for i, (front, extra) in enumerate(lines):
                job = (kind, deck, front, extra)
                if i >= len(lines) - fresh:
                    self.waiting.append(job)
                elif random.random() < share:  # never reached yet
                    self.suspended += self.add(col, job)
                else:
                    cards = self.add(col, job)
                    self.seen += cards
                    if deck == ANATOMY:
                        self.resting.update(cards)
        col.sched.suspend_cards(self.suspended)

    def add(self, col, job) -> list:
        kind, deck, front, extra = job
        if extra.startswith("!"):  # a picture
            title = extra[1:]
            name = col.media.write_data(title.lower().replace(" ", "-") + ".svg", scene(title))
            extra = f'{title}<br><img src="{name}">'
        note = col.new_note(kind)
        note["Text"], note["Back Extra"] = front, extra
        note.tags = ["::".join(part.replace(" ", "_") for part in deck.split("::"))]
        col.add_note(note, col.decks.id(deck))
        return [card.id for card in note.cards()]

    def today(self, col) -> None:
        """What a real morning looks like: new cards, piles from the days before, and cards that are not in play."""
        for job in self.waiting:
            self.add(col, job)
        today, db = col.sched.today, col.db
        for deck, days in BEHIND.items():
            for card in col.find_cards(f'deck:"{deck}" is:due'):
                db.execute("update cards set due = ? where id = ?", today - self.random.randint(1, days), card)
        due = col.find_cards(f'deck:"{STEP}" is:due prop:due=0')
        self.random.shuffle(due)
        learning, lapsed, buried, leeches, flagged = due[:4], due[4:8], due[8:16], due[16:20], due[20:26]
        # the second step is a day: started or forgotten yesterday, asked again today
        db.executemany("update cards set type=1, queue=3, due=?, ivl=0, reps=1, left=1001 where id=?", [(today, c) for c in learning])
        db.executemany("update cards set type=3, queue=3, due=?, ivl=1, lapses=lapses+1, left=1001 where id=?", [(today, c) for c in lapsed])
        col.sched.bury_cards(buried, manual=True)
        db.executemany("update cards set lapses=8 where id=?", [(c,) for c in leeches])
        col.tags.bulk_add([col.get_card(c).nid for c in leeches], "leech")
        col.sched.suspend_cards(leeches)
        col.set_user_flag_for_cards(1, flagged)
        cram(col)


def cram(col) -> None:
    """A filtered deck for the exam, from this block's due cards."""
    from anki.decks import DeckId

    deck = col.sched.get_or_create_filtered_deck(DeckId(0))
    deck.name = CRAM
    del deck.config.search_terms[1:]
    term = deck.config.search_terms[0]
    term.search, term.limit = f'(deck:"{STEP}::Renal" OR deck:"{RENAL}") is:due', 8
    deck.config.reschedule = True
    col.sched.add_or_update_filtered_deck(deck)
