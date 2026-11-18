import type { OccasionSeed } from "../../src/lib/catalog/product-schema";

/**
 * The eight occasions allowed by constitution Principle VII, in display order
 * (specs/005-shop-discovery FR-001, FR-002, data-model.md "Seed data"). General, non-religious
 * celebrations only; `content-rules.test.ts` guards the wording in both languages.
 */
export const OCCASION_SEEDS: readonly OccasionSeed[] = [
  {
    position: 1,
    slug: "wedding",
    nameEn: "Wedding",
    nameAr: "زفاف",
    descriptionEn: "Soft, romantic flowers for the happiest day, and for the couple after it.",
    descriptionAr: "أزهار رقيقة ورومانسية لأسعد الأيام، وللعروسين من بعده.",
  },
  {
    position: 2,
    slug: "new-home",
    nameEn: "New home",
    nameAr: "منزل جديد",
    descriptionEn: "Fresh flowers and easy plants to make a new place feel like home.",
    descriptionAr: "أزهار نضرة ونباتات سهلة العناية تجعل المكان الجديد بيتًا دافئًا.",
  },
  {
    position: 3,
    slug: "graduation",
    nameEn: "Graduation",
    nameAr: "تخرّج",
    descriptionEn: "Bright flowers and lasting plants for a hard-earned milestone.",
    descriptionAr: "أزهار مشرقة ونباتات تدوم طويلًا لإنجاز يستحق الاحتفاء.",
  },
  {
    position: 4,
    slug: "new-baby",
    nameEn: "New baby",
    nameAr: "مولود جديد",
    descriptionEn: "Gentle colours and light scents to welcome someone new.",
    descriptionAr: "ألوان هادئة وروائح خفيفة للترحيب بالقادم الجديد.",
  },
  {
    position: 5,
    slug: "get-well-soon",
    nameEn: "Get well soon",
    nameAr: "تمنيات بالشفاء",
    descriptionEn: "Cheerful flowers and easy plants to brighten a slow recovery.",
    descriptionAr: "أزهار مبهجة ونباتات سهلة العناية تضيء أيام التعافي.",
  },
  {
    position: 6,
    slug: "thank-you",
    nameEn: "Thank you",
    nameAr: "شكراً",
    descriptionEn: "A warm way to say thank you, from a single stem to a full basket.",
    descriptionAr: "طريقة دافئة لقول شكرًا، من زهرة واحدة إلى سلة كاملة.",
  },
  {
    position: 7,
    slug: "sympathy",
    nameEn: "Sympathy",
    nameAr: "مواساة",
    descriptionEn: "Quiet, gentle flowers to show you are thinking of them.",
    descriptionAr: "أزهار هادئة ورقيقة تعبّر عن مشاعرك وقربك منهم.",
  },
  {
    position: 8,
    slug: "just-because",
    nameEn: "Just because",
    nameAr: "بلا مناسبة",
    descriptionEn: "No reason needed: flowers for the simple joy of giving.",
    descriptionAr: "لا حاجة إلى سبب: أزهار لمتعة الإهداء فحسب.",
  },
];
