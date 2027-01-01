/* Anki Flower Garden — the catalogue: everything there is to choose, in one place for both languages.
 *
 * The pages load this file first, as window.CATALOG. catalog.py reads the same file, so what follows the equals sign is plain
 * JSON: no comments in it, no trailing commas.
 *
 * To add a plant that is an old one in other colours, add a line to "plants". For a new drawing, add it to gh-flora.js too.
 *
 *   sun       when early morning, day, late afternoon, evening and night begin in each season. The night goes over midnight
 *   plants    id, name, kind (pot, hang, climb or box), big and small: its drawings, as GH.SET names them, and
 *             dye: "from>to ...", colours of GH.C that are exchanged
 *   items     id, name, kind: yard (a decoration), tree, or pot (a glaze)
 *   glazes    the plain pots
 *   paints    of the house: its light and its dark colour. The first one is the usual
 *   places    what can grow in each place of the house, in the order of GH.strip.SLOTS, and then the climber
 *   yard      the places on the grass, in the porch and on the roof, for decorations and trees
 *   themes    what goes together, for "Surprise me" and the random gardens
 */
window.CATALOG = {
  "sun": {
    "spring": [5, 8, 17, 19, 21],
    "summer": [4, 6.5, 18.5, 20.5, 22],
    "autumn": [5, 8, 17, 19, 21],
    "winter": [6.5, 9, 15.5, 17, 18.5]
  },
  "plants": [
    { "id": "peony", "name": "Peony", "kind": "pot", "big": "peony", "small": "speony" },
    { "id": "white-peony", "name": "White peony", "kind": "pot", "big": "peony", "small": "speony", "dye": "rose4>paper rose3>paper rose2>lav3 rose1>lav2 plum>lav1" },
    { "id": "red-peony", "name": "Red peony", "kind": "pot", "big": "peony", "small": "speony", "dye": "rose4>terra3 rose3>poppy rose2>terra2 rose1>terra1" },
    { "id": "poppy", "name": "Poppy", "kind": "pot", "big": "poppy", "small": "spoppy" },
    { "id": "pink-poppy", "name": "Pink poppy", "kind": "pot", "big": "poppy", "small": "spoppy", "dye": "terra3>rose4 poppy>rose3 terra2>rose2 terra1>rose1" },
    { "id": "yellow-poppy", "name": "Yellow poppy", "kind": "pot", "big": "poppy", "small": "spoppy", "dye": "terra3>cream poppy>butter terra2>ochre terra1>wood2" },
    { "id": "daisy", "name": "Daisy", "kind": "pot", "big": "daisy", "small": "sdaisy" },
    { "id": "pink-daisy", "name": "Pink daisy", "kind": "pot", "big": "daisy", "small": "sdaisy", "dye": "paper>rose4 lav3>rose3 lav2>rose2" },
    { "id": "black-eyed-susan", "name": "Black-eyed Susan", "kind": "pot", "big": "daisy", "small": "sdaisy", "dye": "paper>butter lav3>ochre lav2>terra3 butter>wood2 ochre>wood1" },
    { "id": "lavender", "name": "Lavender", "kind": "pot", "big": "lav", "small": "slav" },
    { "id": "pink-lavender", "name": "Pink lavender", "kind": "pot", "big": "lav", "small": "slav", "dye": "lav3>rose4 lav2>rose3 lav1>rose2 plum>rose1" },
    { "id": "viola", "name": "Viola", "kind": "pot", "small": "vio" },
    { "id": "pink-viola", "name": "Pink viola", "kind": "pot", "small": "vio", "dye": "lav3>rose4 lav2>rose3 lav1>rose2 plum>rose1" },
    { "id": "fuchsia", "name": "Fuchsia", "kind": "hang", "big": "fuchsia" },
    { "id": "white-fuchsia", "name": "White fuchsia", "kind": "hang", "big": "fuchsiaw" },
    { "id": "morning-glory", "name": "Morning glory", "kind": "hang", "big": "trail" },
    { "id": "pink-glory", "name": "Pink glory", "kind": "hang", "big": "trail", "dye": "lav3>rose4 lav2>rose3 lav1>rose2 plum>rose1" },
    { "id": "climbing-glory", "name": "Climbing glory", "kind": "climb", "big": "glory" },
    { "id": "pink-climbing-glory", "name": "Pink climbing glory", "kind": "climb", "big": "glory", "dye": "lav3>rose4 lav2>rose3 lav1>rose2 plum>rose1" },
    { "id": "viola-box", "name": "Viola box", "kind": "box", "big": "trough" },
    { "id": "pink-viola-box", "name": "Pink viola box", "kind": "box", "big": "trough", "dye": "lav3>rose4 lav2>rose3 lav1>rose2 plum>rose1" },
    { "id": "tulip", "name": "Tulip", "kind": "pot", "big": "tulip", "small": "stulip" },
    { "id": "yellow-tulip", "name": "Yellow tulip", "kind": "pot", "big": "tulip", "small": "stulip", "dye": "rose4>cream rose3>butter rose2>ochre rose1>terra2" },
    { "id": "purple-tulip", "name": "Purple tulip", "kind": "pot", "big": "tulip", "small": "stulip", "dye": "rose4>lav3 rose3>lav2 rose2>lav1 rose1>plum" },
    { "id": "sunflower", "name": "Sunflower", "kind": "pot", "big": "sunflower", "small": "ssunflower" },
    { "id": "rose", "name": "Rose", "kind": "pot", "big": "rose", "small": "srose" },
    { "id": "pink-rose", "name": "Pink rose", "kind": "pot", "big": "rose", "small": "srose", "dye": "terra3>rose4 poppy>rose3 terra2>rose2 terra1>rose1" },
    { "id": "white-rose", "name": "White rose", "kind": "pot", "big": "rose", "small": "srose", "dye": "terra3>paper poppy>paper terra2>lav3 terra1>lav2" },
    { "id": "hydrangea", "name": "Hydrangea", "kind": "pot", "big": "hydrangea", "small": "shydrangea" },
    { "id": "pink-hydrangea", "name": "Pink hydrangea", "kind": "pot", "big": "hydrangea", "small": "shydrangea", "dye": "lav3>rose4 lav2>rose3 lav1>rose2" },
    { "id": "orchid", "name": "Orchid", "kind": "pot", "big": "orchid", "small": "sorchid" },
    { "id": "white-orchid", "name": "White orchid", "kind": "pot", "big": "orchid", "small": "sorchid", "dye": "rose4>paper rose3>paper rose2>lav3 rose1>lav2" },
    { "id": "cactus", "name": "Cactus", "kind": "pot", "big": "cactus", "small": "scactus" },
    { "id": "barrel-cactus", "name": "Barrel cactus", "kind": "pot", "big": "barrel", "small": "sbarrel" },
    { "id": "prickly-pear", "name": "Prickly pear", "kind": "pot", "big": "pricklypear", "small": "spricklypear" },
    { "id": "moon-cactus", "name": "Moon cactus", "kind": "pot", "big": "mooncactus", "small": "smooncactus" },
    { "id": "golden-moon-cactus", "name": "Golden moon cactus", "kind": "pot", "big": "mooncactus", "small": "smooncactus", "dye": "poppy>butter terra4>cream terra3>cream terra2>ochre" },
    { "id": "echeveria", "name": "Echeveria", "kind": "pot", "big": "echeveria", "small": "secheveria" },
    { "id": "pink-echeveria", "name": "Pink echeveria", "kind": "pot", "big": "echeveria", "small": "secheveria", "dye": "leaf5>rose4 leaf4>rose3 leaf3>rose2 leaf2>rose1 rose3>paper" },
    { "id": "aloe", "name": "Aloe", "kind": "pot", "big": "aloe", "small": "saloe" },
    { "id": "jade", "name": "Jade plant", "kind": "pot", "big": "jade", "small": "sjade" },
    { "id": "zebra-plant", "name": "Zebra plant", "kind": "pot", "big": "zebra", "small": "szebra" },
    { "id": "snake-plant", "name": "Snake plant", "kind": "pot", "big": "snakeplant", "small": "ssnakeplant" },
    { "id": "fern", "name": "Fern", "kind": "pot", "big": "fern", "small": "sfern" },
    { "id": "strawberry", "name": "Strawberry", "kind": "pot", "big": "strawberry", "small": "sstrawberry" },
    { "id": "bonsai", "name": "Bonsai", "kind": "pot", "big": "bonsai", "small": "sbonsai" },
    { "id": "string-of-pearls", "name": "String of pearls", "kind": "hang", "big": "trailpearls" },
    { "id": "golden-glory", "name": "Golden glory", "kind": "hang", "big": "trail", "dye": "lav3>cream lav2>butter lav1>ochre plum>terra2" },
    { "id": "golden-climbing-glory", "name": "Golden climbing glory", "kind": "climb", "big": "glory", "dye": "lav3>cream lav2>butter lav1>ochre plum>terra2" },
    { "id": "golden-viola-box", "name": "Golden viola box", "kind": "box", "big": "trough", "dye": "lav3>cream lav2>butter lav1>ochre plum>terra2" },
    { "id": "empty-pot", "name": "Empty pot", "kind": "pot", "big": "bare", "small": "bare" },
    { "id": "empty-basket", "name": "Empty basket", "kind": "hang", "big": "bare" },
    { "id": "empty-box", "name": "Empty box", "kind": "box", "big": "bare" }
  ],
  "items": [
    { "id": "gnome", "name": "Garden gnome", "kind": "yard" },
    { "id": "striped", "name": "Striped pot", "kind": "pot" },
    { "id": "apple", "name": "Apple tree", "kind": "tree" },
    { "id": "birdbath", "name": "Bird bath", "kind": "yard" },
    { "id": "dotted", "name": "Dotted pot", "kind": "pot" },
    { "id": "cherry", "name": "Cherry tree", "kind": "tree" },
    { "id": "lantern", "name": "Lantern", "kind": "yard" },
    { "id": "beehive", "name": "Beehive", "kind": "yard" },
    { "id": "teacup", "name": "Teacup", "kind": "pot" },
    { "id": "maple", "name": "Red maple", "kind": "tree" },
    { "id": "bench", "name": "Bench", "kind": "yard" },
    { "id": "pond", "name": "Little pond", "kind": "yard" },
    { "id": "pine", "name": "Pine tree", "kind": "tree" },
    { "id": "gilded", "name": "Gilded pot", "kind": "pot" },
    { "id": "cat", "name": "Sleepy cat", "kind": "yard" },
    { "id": "windmill", "name": "Windmill", "kind": "yard" },
    { "id": "mailbox", "name": "Mailbox", "kind": "yard" },
    { "id": "barrow", "name": "Wheelbarrow", "kind": "yard" },
    { "id": "scarecrow", "name": "Scarecrow", "kind": "yard" },
    { "id": "fairyhouse", "name": "Fairy house", "kind": "yard" },
    { "id": "lemon", "name": "Lemon tree", "kind": "tree" },
    { "id": "ginkgo", "name": "Ginkgo", "kind": "tree" },
    { "id": "willow", "name": "Willow", "kind": "tree" },
    { "id": "palm", "name": "Palm tree", "kind": "tree" },
    { "id": "seasonal", "name": "Season surprise", "kind": "yard" },
    { "id": "fourseasons", "name": "Four-season tree", "kind": "tree" },
    { "id": "checked", "name": "Checked pot", "kind": "pot" },
    { "id": "starry", "name": "Starry pot", "kind": "pot" },
    { "id": "mossy", "name": "Mossy pot", "kind": "pot" }
  ],
  "glazes": ["clay", "teal", "lilac", "cream"],
  "paints": {
    "green": ["leaf3", "leaf2"],
    "white": ["paper", "glass1"],
    "wood": ["wood2", "wood1"],
    "rose": ["rose3", "rose2"],
    "lilac": ["lav2", "lav1"],
    "plum": ["lav1", "plum"]
  },
  "places": ["pot", "pot", "pot", "pot", "hang", "box", "pot", "pot", "pot", "hang", "pot", "pot", "pot", "pot", "pot", "climb"],
  "yard": [
    { "kind": "yard", "x": -98, "base": 87, "where": "on the grass, left" },
    { "kind": "yard", "x": 16, "base": 85, "where": "on the step" },
    { "kind": "yard", "x": 95, "base": 87, "where": "on the grass, right" },
    { "kind": "tree", "x": -72, "base": 46, "where": "behind the house, left" },
    { "kind": "tree", "x": 73, "base": 46, "where": "behind the house, right" },
    { "kind": "yard", "x": -57, "base": 87, "where": "on the grass by the door, left" },
    { "kind": "yard", "x": 74, "base": 87, "where": "on the grass by the door, right" },
    { "kind": "yard", "x": -62, "base": 27, "roof": 1, "where": "on the roof, left" },
    { "kind": "yard", "x": 62, "base": 27, "roof": 1, "where": "on the roof, right" },
    { "kind": "tree", "x": -107, "base": 86, "where": "beside the house, left" },
    { "kind": "tree", "x": 107, "base": 86, "where": "beside the house, right" }
  ],
  "themes": [
    {
      "name": "A pink garden",
      "pot": ["peony", "pink-poppy", "pink-daisy", "pink-lavender", "pink-viola", "pink-rose", "pink-hydrangea", "tulip", "orchid"],
      "hang": ["fuchsia", "pink-glory"],
      "climb": ["pink-climbing-glory"],
      "box": ["pink-viola-box"],
      "glazes": ["cream", "lilac", "striped", "teacup"],
      "yard": ["bench", "birdbath", "mailbox", "cat", "seasonal"],
      "tree": ["cherry", "apple"],
      "paints": ["rose", "white"]
    },
    {
      "name": "A cottage garden",
      "pot": ["daisy", "poppy", "lavender", "rose", "viola", "hydrangea", "peony"],
      "hang": ["fuchsia", "morning-glory"],
      "climb": ["climbing-glory"],
      "box": ["viola-box"],
      "glazes": ["clay", "cream", "dotted"],
      "yard": ["bench", "birdbath", "mailbox", "barrow", "gnome", "seasonal"],
      "tree": ["apple", "fourseasons", "cherry"],
      "paints": ["green", "white"]
    },
    {
      "name": "A desert garden",
      "pot": ["cactus", "barrel-cactus", "prickly-pear", "moon-cactus", "golden-moon-cactus", "echeveria", "aloe", "zebra-plant", "snake-plant", "jade"],
      "hang": ["string-of-pearls", "golden-glory"],
      "climb": ["golden-climbing-glory"],
      "box": ["golden-viola-box"],
      "glazes": ["clay", "cream", "gilded"],
      "yard": ["windmill", "lantern", "cat", "barrow"],
      "tree": ["palm", "lemon"],
      "paints": ["wood", "white"]
    },
    {
      "name": "A Japanese garden",
      "pot": ["bonsai", "orchid", "white-orchid", "fern", "peony", "white-peony"],
      "hang": ["morning-glory", "white-fuchsia"],
      "climb": ["climbing-glory"],
      "box": ["viola-box"],
      "glazes": ["teal", "starry", "clay"],
      "yard": ["pond", "lantern", "bench", "birdbath"],
      "tree": ["cherry", "maple", "ginkgo"],
      "paints": ["wood", "plum"]
    },
    {
      "name": "A fairy garden",
      "pot": ["fern", "viola", "purple-tulip", "hydrangea", "strawberry", "lavender"],
      "hang": ["morning-glory", "fuchsia"],
      "climb": ["climbing-glory"],
      "box": ["viola-box"],
      "glazes": ["mossy", "starry", "teal"],
      "yard": ["fairyhouse", "gnome", "lantern", "cat", "pond"],
      "tree": ["pine", "willow", "maple"],
      "paints": ["plum", "green", "lilac"]
    },
    {
      "name": "A sunny garden",
      "pot": ["sunflower", "yellow-tulip", "yellow-poppy", "black-eyed-susan", "daisy"],
      "hang": ["golden-glory"],
      "climb": ["golden-climbing-glory"],
      "box": ["golden-viola-box"],
      "glazes": ["cream", "gilded", "clay"],
      "yard": ["beehive", "windmill", "scarecrow", "cat", "seasonal"],
      "tree": ["lemon", "ginkgo", "fourseasons"],
      "paints": ["white", "green"]
    },
    {
      "name": "A moonlight garden",
      "pot": ["white-peony", "white-rose", "white-orchid", "daisy", "lavender", "purple-tulip"],
      "hang": ["white-fuchsia"],
      "climb": ["climbing-glory"],
      "box": ["viola-box"],
      "glazes": ["lilac", "starry", "teacup", "cream"],
      "yard": ["lantern", "birdbath", "pond", "cat"],
      "tree": ["willow", "pine"],
      "paints": ["lilac", "white", "plum"]
    },
    {
      "name": "A kitchen garden",
      "pot": ["strawberry", "sunflower", "lavender", "daisy", "poppy"],
      "hang": ["fuchsia", "golden-glory"],
      "climb": ["golden-climbing-glory"],
      "box": ["golden-viola-box"],
      "glazes": ["clay", "checked", "dotted"],
      "yard": ["scarecrow", "barrow", "beehive", "windmill", "mailbox"],
      "tree": ["apple", "lemon"],
      "paints": ["wood", "green"]
    }
  ]
};
