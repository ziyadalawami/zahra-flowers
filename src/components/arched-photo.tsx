import Image, { type StaticImageData } from "next/image";
import { cn } from "@/lib/utils";

type ArchedPhotoProps = {
  src: StaticImageData;
  alt: string;
  sizes: string;
  /** Placement and width of the window in its grid. */
  className?: string;
};

/**
 * A photo in the arched window (redesign 2026-11-25): a 4:5 frame rounded at the top, a thin arch
 * traced just outside it, and a sill below, as on the home page's occasion index. Used beside the
 * opening words of Contact and the auth pages. The photo settles in once on load and zooms
 * slightly on hover.
 */
export function ArchedPhoto({ src, alt, sizes, className }: ArchedPhotoProps) {
  return (
    <div className={cn("relative", className)}>
      <div className="relative mx-3 aspect-[4/5]">
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 100 125"
          preserveAspectRatio="none"
          className="absolute -inset-3 size-[calc(100%+1.5rem)] overflow-visible text-primary/35"
        >
          <path
            d="M1 124V50A49 49 0 0 1 99 50V124"
            fill="none"
            stroke="currentColor"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="group absolute inset-0 isolate overflow-hidden rounded-t-full rounded-b-sm bg-muted">
          <Image
            src={src}
            alt={alt}
            fill
            preload
            sizes={sizes}
            placeholder={"blur"}
            className="hero-photo-enter object-cover transition-transform duration-700 ease-(--ease-photo) group-hover:scale-[1.03] motion-reduce:duration-0 pointer-fine:will-change-transform"
          />
        </div>
        <span aria-hidden="true" className="absolute inset-x-[-1.25rem] -bottom-4 h-2 rounded-full bg-border" />
      </div>
    </div>
  );
}
