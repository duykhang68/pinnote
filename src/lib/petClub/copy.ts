/**
 * English copy for Pet Club — paired with the Vietnamese source data in
 * `catalog.ts` / `engine.ts` (Vietnamese first, English second). The view
 * picks exactly one language by `locale`; nothing stacks VI + EN.
 */

export const CHARACTER_DESC_EN: Readonly<Record<string, string>> = {
  "labubu-macaron": "Classic moss-green Labubu with a calm temper that loves having its ears stroked.",
  "labubu-seat": "Sweet cream Labubu that always smiles when fed right on schedule.",
  "labubu-happy": "Warm dusty-rose Labubu, a little shy but bonds with its owner very fast.",
  "labubu-matcha-zen": "Serene matcha Labubu with a young tea sprout on its head.",
  "labubu-taro-cloud": "Pastel purple taro Labubu with a white cloud hairclip and a yellow star.",
  "labubu-berry-secret": "Raspberry Labubu wearing a forest mulberry-leaf hat dotted with sparkles.",
  "pikachu-classic-spark": "Blocky yellow Pikachu with a lightning tail and a blue spark.",
  "labubu-pumpkin-boo": "Bright orange pumpkin Labubu feeling playful in a pixel witch hat.",
  "labubu-arctic-snow": "Warm grey arctic Labubu bundled in a blue scarf.",
  "labubu-sakura-mochi": "Pastel pink sakura Labubu with a spring blossom hairclip.",
  "labubu-gold-imperial": "Ultra-rare golden Labubu crowned with a jewel-studded crown.",
  "labubu-galaxy-astro": "Night-blue cosmic Labubu with glowing pixel goggles.",
  "labubu-honey-bee": "Honey-bee Labubu with yellow-black stripes and white pixel wings.",
  "labubu-panda-bamboo": "Rare black-and-white panda Labubu holding a green bamboo sprig.",
  "pikachu-detective-hat": "Pikachu in a chestnut detective hat with a pixel magnifying glass.",
  "pikachu-surf-wave": "Pikachu rocking cool sunglasses and an aqua surf-bandana.",
  "pikachu-forest-ninja": "Pikachu wearing a forest-green ninja headband with a pixel shuriken.",
  "pikachu-royal-shiny": "Rare orange-gold Shiny Pikachu wearing a ruby-studded crown.",
  "labubu-emerald-dragon": "Extremely rare emerald Labubu dragon that only appears at night, wearing a Night badge.",
  "labubu-cyber-neon": "Neon-bright cyberpunk Labubu of the night, wearing a Night badge.",
  "labubu-obsidian-king": "Pitch-black obsidian Labubu dominating the night, wearing a Night badge.",
  "labubu-crystal-aurora": "Sparkling aurora-crystal Labubu under the night sky, wearing a Night badge.",
  "labubu-jade-lotus": "Quiet jade-lotus Labubu under the night moon, wearing a Night badge.",
  "labubu-phoenix-ember": "Gently embering phoenix Labubu of the night, wearing a Night badge.",
  "labubu-lunar-eclipse": "Moon-veiled Labubu of the night, wearing a Night badge.",
  "labubu-steampunk-clock": "Antique steampunk-clock Labubu of the night, wearing a Night badge.",
  "labubu-coral-mermaid": "Coral-rock mermaid Labubu under the night sea, wearing a Night badge.",
  "labubu-phantom-opera": "Beautiful phantom-opera Labubu of the night, wearing a Night badge.",
  "labubu-velvet-vampire": "Velvet pink-purple vampire Labubu of the night, wearing a Night badge.",
  "labubu-samurai-shogun": "Shogun Labubu in a night hat, wearing a Night badge.",
  "labubu-porcelain-ming": "Delicate white Ming-porcelain Labubu of the night, wearing a Night badge.",
  "labubu-amber-fossil": "Amber-fossil Labubu of the night, wearing a Night badge.",
  "labubu-prism-diamond": "Starlit prism-diamond Labubu of the night, wearing a Night badge.",
  "labubu-celestial-angel": "Celestial-angel Labubu of the night, wearing a Night badge.",
  "labubu-espresso-barista": "Espresso-barista Labubu of the night, wearing a Night badge.",
  "labubu-moss-guardian": "Forest-moss guardian Labubu of the night, wearing a Night badge.",
  "labubu-thunder-kirin": "Thunder-kirin Labubu of the night, wearing a Night badge.",
  "labubu-starlight-alchemist": "Starlight-alchemist Labubu sealed in the night, wearing a Night badge.",
};

export const PASS_PLAN_EN: Readonly<Record<string, { name: string; subtitle: string; badge: string }>> = {
  half_year: {
    name: "Half-Year Pack",
    subtitle: "180 days of pet camp and daily blind-bag openings",
    badge: "180 days",
  },
  full_year: {
    name: "Full-Year Pack",
    subtitle: "365 days of care, streaks, and Secret hunting",
    badge: "365 days · Full year",
  },
};

export const GOLDEN_WINDOW_EN: Readonly<Record<string, { name: string; note: string }>> = {
  dawn: { name: "Dawn Blind Bag", note: "Start the day · unlocks the morning cycle" },
  noon: { name: "Noon Blind Bag", note: "Lunch break · earn mystery shards" },
  midnight: { name: "Midnight Blind Bag · 2× Secret", note: "Doubles the Secret rate (6% → 12%)" },
};

export const AFFECTION_TITLE_EN: readonly string[] = [
  "New acquaintance",
  "Campmate",
  "Close friend",
  "Pixel soulmate",
  "Absolute bond",
];

export const CARE_LABEL_EN: Readonly<Record<string, string>> = {
  feed: "Feed",
  drink: "Give water",
  pet: "Cuddle & stroke",
};

export const CARE_REACTION_EN: Readonly<Record<string, readonly string[]>> = {
  "feed:labubu": ["Yum! Chomp chomp!", "Full belly, thank you!", "So crispy and delicious!"],
  "feed:pikachu": ["Pika! Those berries are tasty!", "Charged up with spark energy!", "Pika-pi~ just a little more!"],
  "drink:labubu": ["So refreshing!", "Wide awake after that drink!", "Sweet forest honey water!"],
  "drink:pikachu": ["Pika~ ice cold!", "Vitality surging up!", "Sparks flying everywhere!"],
  "pet:labubu": ["Heehee, keep stroking!", "Blushing already~", "Affection skyrocketing!"],
  "pet:pikachu": ["Pika-chuuu~ so warm!", "Happy lightning tail wag!", "Too happy, eyes sparkling!"],
};
