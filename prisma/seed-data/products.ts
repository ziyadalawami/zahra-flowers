import type { ProductSeed } from "../../src/lib/catalog/product-schema";

/**
 * Sample products so the shop is not empty (specs/004-product-catalog US4, FR-039). At least
 * three per category, every text in English and Arabic, prices in US cents (the default
 * STORE_CURRENCY). `position` is the store's display order across the whole catalog.
 *
 * Each product also has its colors (read from its photos), its occasions and a featured mark
 * (specs/005-shop-discovery data-model.md "Seed data"); the four bouquets are featured.
 *
 * Photos are freely licensed placeholders in public/images/products/; photo 2 of each product
 * is a closer view cut from the same original. Sources, licenses and known shortfalls are in
 * src/assets/images/CREDITS.md (FR-041, FR-046).
 */

function images(
  slug: string,
  main: { altEn: string; altAr: string },
  detail: { altEn: string; altAr: string },
): ProductSeed["images"] {
  return [
    { position: 1, path: `/images/products/${slug}-1.jpg`, ...main },
    { position: 2, path: `/images/products/${slug}-2.jpg`, ...detail },
  ];
}

export const PRODUCT_SEEDS: readonly ProductSeed[] = [
  {
    slug: "tulip-carnival",
    categorySlug: "bouquets",
    colors: ["white", "pink", "red", "yellow", "purple"],
    occasionSlugs: ["graduation", "thank-you", "just-because"],
    featured: true,
    position: 1,
    nameEn: "Tulip Carnival",
    nameAr: "كرنفال التوليب",
    descriptionEn:
      "A generous armful of tulips in every colour we grow: hot pink, cherry red, cream, butter yellow and violet, gathered while the buds are still tight so they open at home.\n\nIt is our happiest bouquet, made for good news, a thank-you, or no reason at all.",
    descriptionAr:
      "حزمة سخية من زهور التوليب بكل الألوان التي نزرعها: الوردي الزاهي والأحمر الكرزي والكريمي والأصفر الزبدي والبنفسجي، نقطفها وبراعمها ما زالت مغلقة لتتفتح في بيتك.\n\nإنها أبهج باقاتنا، تناسب الأخبار السعيدة وكلمات الشكر، أو بلا مناسبة على الإطلاق.",
    priceMinor: 5800,
    scentLevel: "LIGHT",
    meaningEn: "Tulips stand for cheerful thoughts and a fresh start; a mix of colours says simply that you wish someone joy.",
    meaningAr: "يرمز التوليب إلى الأفكار المبهجة والبدايات الجديدة، وتشكيلة الألوان تقول ببساطة إنك تتمنى الفرح لمن تحب.",
    careTipsEn: [
      "Cut 2 cm off the stems at an angle before placing them in water.",
      "Use cold water and fill the vase only one third: tulips drink quickly.",
      "Keep them away from direct sun and fruit bowls.",
      "Tulips keep growing in the vase; trim the stems again after three days.",
    ],
    careTipsAr: [
      "قص سنتيمترين من السيقان بشكل مائل قبل وضعها في الماء.",
      "استخدم ماءً باردًا واملأ ثلث المزهرية فقط، فالتوليب يشرب بسرعة.",
      "أبعدها عن الشمس المباشرة وعن أطباق الفاكهة.",
      "يواصل التوليب النمو في المزهرية، فقص السيقان مرة أخرى بعد ثلاثة أيام.",
    ],
    lifespanMin: 5,
    lifespanMax: 7,
    lifespanUnit: "DAY",
    images: images(
      "tulip-carnival",
      {
        altEn: "A hand-tied bouquet of pink, red, cream, yellow and violet tulips with a cream ribbon, floating against a warm beige backdrop",
        altAr: "باقة توليب مربوطة باليد بألوان الوردي والأحمر والكريمي والأصفر والبنفسجي بشريطة كريمية، معلقة في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "The same tulip bouquet seen from directly above, a round dome of colourful blooms",
        altAr: "باقة التوليب نفسها من الأعلى مباشرة، قبة مستديرة من الأزهار الملونة",
      },
    ),
  },
  {
    slug: "coral-garden-rose",
    categorySlug: "single-flowers",
    colors: ["pink", "orange"],
    occasionSlugs: ["new-home", "just-because"],
    featured: false,
    position: 2,
    nameEn: "Coral Garden Rose",
    nameAr: "وردة الحديقة المرجانية",
    descriptionEn:
      "One large garden rose in warm coral, its petals freckled with deeper red and opening in a perfect spiral.\n\nSold as a single long stem, wrapped in paper and ready to give.",
    descriptionAr:
      "وردة حديقة كبيرة بلون مرجاني دافئ، بتلاتها منقطة بأحمر أغمق وتتفتح في شكل حلزوني بديع.\n\nتُباع ساقًا طويلة واحدة، ملفوفة بالورق وجاهزة للإهداء.",
    priceMinor: 900,
    scentLevel: "STRONG",
    meaningEn: "A coral rose speaks of warmth, enthusiasm and admiration.",
    meaningAr: "الوردة المرجانية تعبّر عن الدفء والحماس والإعجاب.",
    careTipsEn: [
      "Recut the stem under running water and remove leaves below the waterline.",
      "Change the water every two days.",
      "Keep it in a cool room, away from heaters and draughts.",
    ],
    careTipsAr: [
      "أعد قص الساق تحت الماء الجاري وأزل الأوراق التي تقع تحت مستوى الماء.",
      "غيّر الماء كل يومين.",
      "ضعها في غرفة معتدلة البرودة بعيدًا عن المدافئ وتيارات الهواء.",
    ],
    lifespanMin: 7,
    lifespanMax: 7,
    lifespanUnit: "DAY",
    images: images(
      "coral-garden-rose",
      {
        altEn: "A single long-stemmed coral rose with red-freckled petals, floating against a warm beige backdrop",
        altAr: "وردة مرجانية واحدة بساق طويلة وبتلات منقطة بالأحمر، معلقة في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "Looking straight down into the open coral rose, its freckled petals spiralling to the centre",
        altAr: "نظرة من الأعلى إلى داخل الوردة المرجانية المتفتحة، وبتلاتها المنقطة تلتف نحو القلب",
      },
    ),
  },
  {
    slug: "keepsake-flower-box",
    categorySlug: "gift-boxes",
    colors: ["white"],
    occasionSlugs: ["new-home", "thank-you"],
    featured: false,
    position: 3,
    nameEn: "Keepsake Flower Box",
    nameAr: "صندوق الزهور التذكاري",
    descriptionEn:
      "A black gift box lined with golden paper straw, holding two hand-carved wooden flowers in cream and a glass candle scattered with small red wax hearts, under a wooden lid.\n\nNothing in it needs water, so it lasts long after the day it is opened.",
    descriptionAr:
      "صندوق هدايا أسود مبطّن بقش ورقي ذهبي، يضم زهرتين خشبيتين منحوتتين يدويًا بلون كريمي وشمعة زجاجية تتناثر عليها قلوب شمعية حمراء صغيرة، مع غطاء خشبي.\n\nلا يحتاج أي شيء فيه إلى الماء، فيبقى طويلًا بعد يوم فتحه.",
    priceMinor: 7200,
    scentLevel: "MEDIUM",
    meaningEn: "Flowers that never fade stand for lasting affection: a feeling you want someone to keep.",
    meaningAr: "الزهور التي لا تذبل ترمز إلى المودة الدائمة: شعور تريد لمن تحب أن يحتفظ به.",
    careTipsEn: [
      "Keep the box dry; the wooden flowers must never be watered.",
      "Display it out of direct sunlight so the colours do not fade.",
      "Dust gently with a soft, dry brush.",
      "Never leave the candle burning unattended.",
    ],
    careTipsAr: [
      "حافظ على الصندوق جافًا، ولا تسقِ الزهور الخشبية أبدًا.",
      "اعرضه بعيدًا عن أشعة الشمس المباشرة حتى لا تبهت الألوان.",
      "أزل الغبار برفق بفرشاة ناعمة وجافة.",
      "لا تترك الشمعة مشتعلة دون مراقبة.",
    ],
    lifespanMin: 6,
    lifespanMax: 12,
    lifespanUnit: "MONTH",
    images: images(
      "keepsake-flower-box",
      {
        altEn: "An open black gift box with two cream wooden flowers and a candle with red wax hearts on golden paper straw, floating against a warm beige backdrop",
        altAr: "صندوق هدايا أسود مفتوح فيه زهرتان خشبيتان بلون كريمي وشمعة بقلوب شمعية حمراء فوق قش ورقي ذهبي، معلق في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "The same gift box seen from directly above, showing the wooden flowers and the candle inside",
        altAr: "صندوق الهدايا نفسه من الأعلى مباشرة، تظهر فيه الزهرتان الخشبيتان والشمعة",
      },
    ),
  },
  {
    slug: "vintage-rose-garden",
    categorySlug: "bouquets",
    colors: ["white", "pink", "purple"],
    occasionSlugs: ["wedding", "new-home", "get-well-soon"],
    featured: true,
    position: 4,
    nameEn: "Vintage Rose Garden",
    nameAr: "حديقة الورد العتيقة",
    descriptionEn:
      "Antique-toned roses in cream, dusty mauve and soft blush, tied with scabiosa pods and feathery astilbe.\n\nA quiet, romantic bouquet that looks as if it was gathered from an old walled garden.",
    descriptionAr:
      "ورود بألوان عتيقة تتدرج بين الكريمي والبنفسجي الهادئ والوردي الناعم، مربوطة مع قرون السكابيوزا وأزهار الأستيلبي الريشية.\n\nباقة هادئة ورومانسية تبدو كأنها قُطفت من حديقة قديمة محاطة بالأسوار.",
    priceMinor: 8900,
    scentLevel: "MEDIUM",
    meaningEn: "Cream and mauve roses express grace, thoughtfulness and lasting admiration.",
    meaningAr: "الورود الكريمية والبنفسجية تعبّر عن الرقة والاهتمام والإعجاب الدائم.",
    careTipsEn: [
      "Trim the stems at an angle and place them in fresh, cool water.",
      "Add the flower food sachet and change the water every two days.",
      "Remove any petals or leaves that fall into the water.",
      "Keep the bouquet away from direct sun and ripening fruit.",
    ],
    careTipsAr: [
      "قص السيقان بشكل مائل وضعها في ماء عذب بارد.",
      "أضف كيس غذاء الزهور وغيّر الماء كل يومين.",
      "أزل أي بتلات أو أوراق تسقط في الماء.",
      "أبعد الباقة عن الشمس المباشرة وعن الفاكهة الناضجة.",
    ],
    lifespanMin: 7,
    lifespanMax: 10,
    lifespanUnit: "DAY",
    images: images(
      "vintage-rose-garden",
      {
        altEn: "A hand-tied bouquet of cream, mauve and blush roses with astilbe, wrapped in pale paper with a ribbon, floating against a warm beige backdrop",
        altAr: "باقة مربوطة باليد من الورود الكريمية والبنفسجية الفاتحة والوردية مع زهور الأستيلبي، ملفوفة بورق فاتح وشريطة، معلقة في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "The same rose bouquet seen from directly above, a round dome of soft-coloured roses",
        altAr: "باقة الورود نفسها من الأعلى مباشرة، قبة مستديرة من الورود بألوان هادئة",
      },
    ),
  },
  {
    slug: "zebra-haworthia-pot",
    categorySlug: "plants",
    colors: ["green"],
    occasionSlugs: ["get-well-soon", "thank-you"],
    featured: false,
    position: 5,
    nameEn: "Zebra Haworthia in Terracotta",
    nameAr: "هاورثيا مخططة في أصيص فخاري",
    descriptionEn:
      "A striped zebra haworthia planted in a hand-thrown terracotta pot and dressed with pale gravel.\n\nIt stays small, forgives a missed watering, and is happy on a desk or a bright shelf.",
    descriptionAr:
      "نبتة هاورثيا مخططة مزروعة في أصيص فخاري مصنوع يدويًا ومغطاة بحصى فاتح اللون.\n\nتبقى صغيرة الحجم وتتحمل نسيان الري، وتسعد على المكتب أو على رف مضيء.",
    priceMinor: 2400,
    scentLevel: "NONE",
    meaningEn: "Succulents stand for endurance and steady, lasting care.",
    meaningAr: "النباتات العصارية ترمز إلى الصبر والعناية الثابتة الدائمة.",
    careTipsEn: [
      "Water only when the soil is completely dry, about every two weeks.",
      "Give it bright light, but shade it from harsh midday sun.",
      "Never let the pot stand in water.",
    ],
    careTipsAr: [
      "اسقها فقط عندما تجف التربة تمامًا، أي كل أسبوعين تقريبًا.",
      "وفّر لها ضوءًا ساطعًا مع حمايتها من شمس الظهيرة القاسية.",
      "لا تترك الأصيص واقفًا في الماء أبدًا.",
    ],
    lifespanMin: 5,
    lifespanMax: 10,
    lifespanUnit: "YEAR",
    images: images(
      "zebra-haworthia-pot",
      {
        altEn: "A striped zebra haworthia in a terracotta pot with pale gravel, floating against a warm beige backdrop",
        altAr: "نبتة هاورثيا مخططة في أصيص فخاري مع حصى فاتح، معلقة في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "The haworthia seen from directly above, its striped leaves forming a star over the gravel",
        altAr: "الهاورثيا من الأعلى مباشرة، وأوراقها المخططة تشكل نجمة فوق الحصى",
      },
    ),
  },
  {
    slug: "blush-rose-posy",
    categorySlug: "bouquets",
    colors: ["pink"],
    occasionSlugs: ["wedding", "new-home", "new-baby", "sympathy"],
    featured: true,
    position: 6,
    nameEn: "Blush Rose Posy",
    nameAr: "باقة الورد الوردي الناعم",
    descriptionEn:
      "Pale pink roses with deeper centres, set against silvery dusty miller leaves.\n\nA small, soft posy for saying thank you, get well soon, or welcome to the world.",
    descriptionAr:
      "ورود وردية فاتحة بقلوب أغمق لونًا، تحيط بها أوراق فضية ناعمة.\n\nباقة صغيرة ورقيقة لتقول شكرًا، أو تتمنى الشفاء العاجل، أو ترحب بمولود جديد.",
    priceMinor: 6400,
    scentLevel: "MEDIUM",
    meaningEn: "Pink roses carry gratitude, gentleness and joy.",
    meaningAr: "الورود الوردية تحمل معاني الامتنان والرقة والفرح.",
    careTipsEn: [
      "Trim the stems at an angle before arranging them.",
      "Change the water every two days and recut the stems each time.",
      "Remove the outer guard petals if they look bruised.",
    ],
    careTipsAr: [
      "قص السيقان بشكل مائل قبل تنسيقها.",
      "غيّر الماء كل يومين وأعد قص السيقان في كل مرة.",
      "أزل البتلات الخارجية إذا بدت عليها كدمات.",
    ],
    lifespanMin: 7,
    lifespanMax: 10,
    lifespanUnit: "DAY",
    images: images(
      "blush-rose-posy",
      {
        altEn: "A small round posy of pale pink roses with silvery leaves and a blush ribbon, floating against a warm beige backdrop",
        altAr: "باقة صغيرة مستديرة من الورود الوردية الفاتحة مع أوراق فضية وشريطة وردية، معلقة في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "The same posy seen from directly above, pale pink roses ringed with silver leaves",
        altAr: "الباقة نفسها من الأعلى مباشرة، ورود وردية فاتحة تحيط بها أوراق فضية",
      },
    ),
  },
  {
    slug: "flame-tulip",
    categorySlug: "single-flowers",
    colors: ["orange", "yellow"],
    occasionSlugs: ["thank-you", "just-because"],
    featured: false,
    position: 7,
    nameEn: "Flame Tulip",
    nameAr: "توليب اللهب",
    descriptionEn:
      "A single tulip that shades from deep orange at the base to gold at the tips, on a strong green stem.\n\nBeautiful alone in a narrow vase, or add several to build your own bunch.",
    descriptionAr:
      "زهرة توليب واحدة يتدرج لونها من البرتقالي العميق عند القاعدة إلى الذهبي عند الأطراف، على ساق خضراء قوية.\n\nجميلة وحدها في مزهرية ضيقة، أو أضف عدة سيقان لتكوّن حزمتك الخاصة.",
    priceMinor: 600,
    scentLevel: "LIGHT",
    meaningEn: "An orange tulip stands for energy, warmth and happiness shared.",
    meaningAr: "التوليب البرتقالي يرمز إلى الحيوية والدفء والسعادة المشتركة.",
    careTipsEn: [
      "Cut the stem at an angle and stand it in a little cold water.",
      "Turn the vase each day: tulips bend toward the light.",
      "Keep it cool to slow the opening of the bloom.",
    ],
    careTipsAr: [
      "قص الساق بشكل مائل وضعها في قليل من الماء البارد.",
      "أدر المزهرية كل يوم، فالتوليب يميل نحو الضوء.",
      "أبقها في مكان بارد لتتفتح الزهرة ببطء.",
    ],
    lifespanMin: 5,
    lifespanMax: 7,
    lifespanUnit: "DAY",
    images: images(
      "flame-tulip",
      {
        altEn: "A single orange and gold tulip on a long green stem, floating against a warm beige backdrop",
        altAr: "زهرة توليب واحدة برتقالية وذهبية على ساق خضراء طويلة، معلقة في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "Looking straight down into the orange tulip's cup of petals edged with gold",
        altAr: "نظرة من الأعلى إلى داخل كأس التوليب البرتقالية ذات الحواف الذهبية",
      },
    ),
  },
  {
    slug: "ranunculus-harvest-basket",
    categorySlug: "gift-boxes",
    colors: ["white", "pink"],
    occasionSlugs: ["get-well-soon", "thank-you"],
    featured: false,
    position: 8,
    nameEn: "Ranunculus Harvest Basket",
    nameAr: "سلة حصاد الرانونكيلس",
    descriptionEn:
      "Pink and white ranunculus laid over a wooden harvest basket, as if just carried in from the field.\n\nThe basket arrives ready to give, and can be kept and reused long after the flowers.",
    descriptionAr:
      "زهور رانونكيلس وردية وبيضاء موضوعة فوق سلة حصاد خشبية، كأنها جُلبت للتو من الحقل.\n\nتصل السلة جاهزة للإهداء، ويمكن الاحتفاظ بها وإعادة استخدامها طويلًا بعد الزهور.",
    priceMinor: 9500,
    scentLevel: "LIGHT",
    meaningEn: "Ranunculus says \"I am dazzled by your charm\": a flower for admiration.",
    meaningAr: "الرانونكيلس يقول: \"لقد أبهرني جمالك\"، فهو زهرة الإعجاب.",
    careTipsEn: [
      "Move the flowers into a vase of shallow, cool water as soon as they arrive.",
      "Ranunculus stems are hollow and soft: handle them gently.",
      "Change the water daily; these flowers are thirsty.",
      "Keep them cool and out of direct sun.",
    ],
    careTipsAr: [
      "انقل الزهور إلى مزهرية فيها ماء بارد قليل العمق فور وصولها.",
      "سيقان الرانونكيلس مجوفة وطرية، فتعامل معها برفق.",
      "غيّر الماء يوميًا، فهذه الزهور كثيرة العطش.",
      "أبقها في مكان بارد وبعيد عن الشمس المباشرة.",
    ],
    lifespanMin: 5,
    lifespanMax: 7,
    lifespanUnit: "DAY",
    images: images(
      "ranunculus-harvest-basket",
      {
        altEn: "A round wooden harvest basket full of pink and white ranunculus, floating against a warm beige backdrop",
        altAr: "سلة حصاد خشبية مستديرة مليئة بزهور الرانونكيلس الوردية والبيضاء، معلقة في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "The same basket seen from directly above, a round bed of pink and white ranunculus",
        altAr: "السلة نفسها من الأعلى مباشرة، دائرة من زهور الرانونكيلس الوردية والبيضاء",
      },
    ),
  },
  {
    slug: "evergreen-desk-plant",
    categorySlug: "plants",
    colors: ["green"],
    occasionSlugs: ["new-home", "graduation"],
    featured: false,
    position: 9,
    nameEn: "Evergreen Desk Plant",
    nameAr: "نبتة المكتب دائمة الخضرة",
    descriptionEn:
      "A young, glossy-leaved plant in a clay pot with a fresh green rim, small enough for a desk or a windowsill.\n\nAn easy first plant, and a gift that grows.",
    descriptionAr:
      "نبتة فتية بأوراق لامعة في أصيص فخاري بحافة خضراء زاهية، صغيرة بما يكفي للمكتب أو لحافة النافذة.\n\nنبتة أولى سهلة العناية، وهدية تنمو مع الأيام.",
    priceMinor: 1800,
    scentLevel: "NONE",
    meaningEn: "A young green plant stands for growth, new beginnings and good wishes for what comes next.",
    meaningAr: "النبتة الخضراء الفتية ترمز إلى النمو والبدايات الجديدة وأطيب الأمنيات لما هو قادم.",
    careTipsEn: [
      "Water when the top of the soil feels dry.",
      "Place it in bright, indirect light.",
      "Turn the pot every week so it grows evenly.",
      "Move it to a larger pot once roots show at the base.",
    ],
    careTipsAr: [
      "اسقها عندما يجف سطح التربة.",
      "ضعها في ضوء ساطع غير مباشر.",
      "أدر الأصيص كل أسبوع لتنمو بشكل متوازن.",
      "انقلها إلى أصيص أكبر عندما تظهر الجذور من القاعدة.",
    ],
    lifespanMin: 2,
    lifespanMax: 4,
    lifespanUnit: "YEAR",
    images: images(
      "evergreen-desk-plant",
      {
        altEn: "A young glossy-leaved plant in a clay pot with a green rim, floating against a warm beige backdrop",
        altAr: "نبتة فتية بأوراق لامعة في أصيص فخاري بحافة خضراء، معلقة في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "The same plant seen from directly above, its glossy leaves filling the pot",
        altAr: "النبتة نفسها من الأعلى مباشرة، وأوراقها اللامعة تملأ الأصيص",
      },
    ),
  },
  {
    slug: "sunset-tulips",
    categorySlug: "bouquets",
    colors: ["orange", "purple"],
    occasionSlugs: ["get-well-soon", "just-because"],
    featured: true,
    position: 10,
    nameEn: "Sunset Tulips",
    nameAr: "توليب الغروب",
    descriptionEn:
      "Orange and plum tulips with long green leaves, laid loose and natural the way they come from the grower.\n\nWarm colours for a thank-you, a graduation, or a friend who needs cheering.",
    descriptionAr:
      "زهور توليب برتقالية وبنفسجية داكنة بأوراق خضراء طويلة، منسقة بعفوية كما تأتي من المزرعة.\n\nألوان دافئة لكلمة شكر، أو لحفل تخرج، أو لصديق يحتاج إلى ما يبهجه.",
    priceMinor: 5200,
    scentLevel: "LIGHT",
    meaningEn: "Orange tulips stand for warmth and understanding; purple ones for admiration.",
    meaningAr: "التوليب البرتقالي يرمز إلى الدفء والتفاهم، والبنفسجي يرمز إلى الإعجاب.",
    careTipsEn: [
      "Cut 2 cm off the stems and place them in cold water.",
      "Keep the paper wrap on for the first two hours so the stems straighten.",
      "Top up the water every day.",
    ],
    careTipsAr: [
      "قص سنتيمترين من السيقان وضعها في ماء بارد.",
      "أبقِ ورق التغليف عليها في أول ساعتين لتستقيم السيقان.",
      "أضف الماء كل يوم.",
    ],
    lifespanMin: 5,
    lifespanMax: 7,
    lifespanUnit: "DAY",
    images: images(
      "sunset-tulips",
      {
        altEn: "A loose hand-tied bunch of orange and plum tulips with long leaves, floating against a warm beige backdrop",
        altAr: "حزمة مربوطة باليد من التوليب البرتقالي والبنفسجي الداكن بأوراق طويلة، معلقة في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "The same tulips seen from directly above, orange and plum blooms among green leaves",
        altAr: "التوليب نفسه من الأعلى مباشرة، أزهار برتقالية وبنفسجية داكنة بين أوراق خضراء",
      },
    ),
  },
  {
    slug: "ranunculus-stems",
    categorySlug: "single-flowers",
    colors: ["white", "purple"],
    occasionSlugs: ["wedding", "new-baby", "just-because"],
    featured: false,
    position: 11,
    nameEn: "Ranunculus Stems",
    nameAr: "سيقان الرانونكيلس",
    descriptionEn:
      "Ranunculus sold by the stem: tightly layered blooms in cream brushed with plum, each on its own curving stalk.\n\nThree or five in a bud vase make an arrangement by themselves.",
    descriptionAr:
      "رانونكيلس يُباع بالساق: أزهار كثيفة الطبقات بلون كريمي تتخلله لمسات بنفسجية داكنة، كل زهرة على ساقها المنحنية.\n\nثلاث أو خمس منها في مزهرية صغيرة تكفي لتكون تنسيقًا كاملًا.",
    priceMinor: 700,
    scentLevel: "NONE",
    meaningEn: "Ranunculus stands for charm and attraction; it tells someone they are radiant.",
    meaningAr: "الرانونكيلس يرمز إلى الجاذبية والسحر، ويقول لمن تهديه إنه متألق.",
    careTipsEn: [
      "Use a clean vase with only a few centimetres of cool water.",
      "Change the water every day.",
      "Support heavy blooms with a tall, narrow vase.",
    ],
    careTipsAr: [
      "استخدم مزهرية نظيفة فيها بضعة سنتيمترات فقط من الماء البارد.",
      "غيّر الماء كل يوم.",
      "ادعم الأزهار الثقيلة بمزهرية طويلة وضيقة.",
    ],
    lifespanMin: 5,
    lifespanMax: 7,
    lifespanUnit: "DAY",
    images: images(
      "ranunculus-stems",
      {
        altEn: "Three cream and plum ranunculus on curving stems tied with string, floating against a warm beige backdrop",
        altAr: "ثلاث زهرات رانونكيلس كريمية وبنفسجية على سيقان منحنية مربوطة بخيط، معلقة في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "Looking straight down into an open ranunculus, its layered cream petals edged with plum",
        altAr: "نظرة من الأعلى إلى داخل زهرة رانونكيلس متفتحة، بتلاتها الكريمية المتراكبة بحواف بنفسجية",
      },
    ),
  },
  {
    slug: "crimson-bloom-basket",
    categorySlug: "gift-boxes",
    colors: ["red"],
    occasionSlugs: ["new-home", "thank-you"],
    featured: false,
    position: 12,
    nameEn: "Crimson Bloom Basket",
    nameAr: "سلة الأزهار القرمزية",
    descriptionEn:
      "A woven straw basket filled with deep crimson blooms, simple and bright against any table.\n\nIt arrives arranged and watered: there is nothing to do but set it down.",
    descriptionAr:
      "سلة من القش المنسوج مليئة بأزهار قرمزية عميقة اللون، بسيطة وزاهية على أي طاولة.\n\nتصل منسقة ومروية، فلا يبقى عليك سوى وضعها في مكانها.",
    priceMinor: 6800,
    scentLevel: "LIGHT",
    meaningEn: "Deep red blooms speak of heartfelt thanks, respect and courage.",
    meaningAr: "الأزهار الحمراء الداكنة تعبّر عن الشكر الصادق والاحترام والشجاعة.",
    careTipsEn: [
      "Add a little water to the liner inside the basket every two days.",
      "Keep the basket on a waterproof surface.",
      "Pinch off blooms as they fade to keep the rest fresh.",
    ],
    careTipsAr: [
      "أضف قليلًا من الماء إلى البطانة داخل السلة كل يومين.",
      "ضع السلة على سطح لا يتأثر بالماء.",
      "أزل الأزهار الذابلة أولًا بأول لتبقى البقية نضرة.",
    ],
    lifespanMin: 1,
    lifespanMax: 2,
    lifespanUnit: "WEEK",
    images: images(
      "crimson-bloom-basket",
      {
        altEn: "A woven straw basket filled with deep crimson flowers, floating against a warm beige backdrop",
        altAr: "سلة قش منسوجة مليئة بزهور قرمزية داكنة، معلقة في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "The same basket seen from directly above, a mound of crimson blooms",
        altAr: "السلة نفسها من الأعلى مباشرة، كومة من الأزهار القرمزية",
      },
    ),
  },
  {
    slug: "blooming-pincushion-cactus",
    categorySlug: "plants",
    colors: ["pink", "green"],
    occasionSlugs: ["graduation", "new-baby"],
    featured: false,
    position: 13,
    nameEn: "Blooming Pincushion Cactus",
    nameAr: "صبار الوسادة المزهر",
    descriptionEn:
      "A round pincushion cactus covered in fine white spines and crowned with a bright pink flower, planted in a white ceramic pot.\n\nIt asks for almost nothing: light, a little water, and time.",
    descriptionAr:
      "صبار كروي من نوع الوسادة تغطيه أشواك بيضاء دقيقة وتتوّجه زهرة وردية زاهية، مزروع في أصيص خزفي أبيض.\n\nلا يطلب شيئًا يُذكر: ضوءًا وقليلًا من الماء وبعض الوقت.",
    priceMinor: 2200,
    scentLevel: "NONE",
    meaningEn: "A cactus stands for endurance and protection; one in flower adds a wish for unexpected joy.",
    meaningAr: "الصبار يرمز إلى الصبر والحماية، وحين يزهر يضيف أمنية بفرح غير متوقع.",
    careTipsEn: [
      "Water lightly every three weeks, and only once a month in winter.",
      "Give it the sunniest spot you have.",
      "Handle the pot, not the plant: the spines are fine and sharp.",
    ],
    careTipsAr: [
      "اسقه قليلًا كل ثلاثة أسابيع، ومرة واحدة في الشهر فقط خلال الشتاء.",
      "ضعه في أكثر الأماكن تعرضًا للشمس لديك.",
      "أمسك الأصيص لا النبتة، فالأشواك دقيقة وحادة.",
    ],
    lifespanMin: 10,
    lifespanMax: 10,
    lifespanUnit: "YEAR",
    images: images(
      "blooming-pincushion-cactus",
      {
        altEn: "A round pincushion cactus with one pink flower in a white ceramic pot, floating against a warm beige backdrop",
        altAr: "صبار دبوسي مستدير بزهرة وردية واحدة في أصيص خزفي أبيض، معلق في الهواء أمام خلفية بيج دافئة",
      },
      {
        altEn: "The cactus seen from directly above, its white spines circling the pink flower",
        altAr: "الصبار من الأعلى مباشرة، وأشواكه البيضاء تحيط بالزهرة الوردية",
      },
    ),
  },
];
