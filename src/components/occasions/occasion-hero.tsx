import Image, { type StaticImageData } from "next/image";

type OccasionHeroProps = {
  src: StaticImageData | string;
  alt: string;
};

/**
 * The large real flower photo that opens the occasions overview and every occasion page
 * (specs/005-shop-discovery FR-005, FR-006, research R14). Constitution Principle VII: photos
 * are the main visual; the occasion illustrations only support them. Framed with soft corners
 * and a narrow margin, like the home page hero (redesign 2026-11-25).
 */
export function OccasionHero({ src, alt }: OccasionHeroProps) {
  return (
    <div className="p-2 sm:p-3">
      <div
        data-slot="occasion-hero"
        className="relative aspect-[16/9] w-full overflow-hidden rounded-[1.25rem] bg-muted sm:rounded-[2rem] lg:aspect-[21/8]"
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
    </div>
  );
}
