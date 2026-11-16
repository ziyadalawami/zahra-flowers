import Image, { type StaticImageData } from "next/image";

type OccasionHeroProps = {
  src: StaticImageData | string;
  alt: string;
};

/**
 * The large real flower photo that opens the occasions overview and every occasion page
 * (specs/005-shop-discovery FR-005, FR-006, research R14). Constitution Principle VII: photos
 * are the main visual; the occasion illustrations only support them.
 */
export function OccasionHero({ src, alt }: OccasionHeroProps) {
  return (
    <div
      data-slot="occasion-hero"
      className="relative aspect-[16/9] w-full overflow-hidden bg-muted lg:aspect-[21/8]"
    >
      <Image
        src={src}
        alt={alt}
        fill
        priority
        sizes="100vw"
        placeholder={typeof src === "string" ? "empty" : "blur"}
        className="object-cover"
      />
    </div>
  );
}
