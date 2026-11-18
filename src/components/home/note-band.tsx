import Image from "next/image";
import { getTranslations } from "next-intl/server";
import noteBand from "@/assets/images/studio/note-band.jpg";
import { BloomMark } from "@/components/brand/botanical-marks";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/**
 * A full-width flower photo with a white card floating on it, like a gift card tucked into a
 * bouquet (design/references/nice-message.PNG). It speaks for the gift message customers can
 * add at checkout (specs/007-checkout).
 */
export async function NoteBand() {
  const t = await getTranslations("home.note");
  return (
    <section
      data-slot="home-note"
      aria-labelledby="home-note-title"
      className="relative isolate flex min-h-[34rem] items-center justify-center overflow-hidden px-4 py-20 sm:min-h-[40rem] sm:px-6"
    >
      <Image
        src={noteBand}
        alt={""}
        fill
        sizes="100vw"
        placeholder={"blur"}
        className="-z-10 object-cover"
      />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-foreground/25" />
      <div className="reveal flex w-full max-w-2xl flex-col items-center rounded-sm bg-card px-6 py-12 text-center shadow-soft sm:px-14 sm:py-14">
        <BloomMark className="size-8 text-primary" />
        <p className="label-caps mt-5 text-primary">{t("eyebrow")}</p>
        <h2
          id="home-note-title"
          className="mt-4 font-caps text-3xl leading-[1.25] tracking-[0.08em] text-foreground uppercase sm:text-4xl [&:lang(ar)]:font-display [&:lang(ar)]:text-5xl [&:lang(ar)]:leading-[1.4]"
        >
          {t("title")}
        </h2>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{t("body")}</p>
        <Button asChild variant="outline" size="lg" className="mt-8">
          <Link href="/shop" className="relative">
            {t("cta")}
            <PendingLinkIndicator />
          </Link>
        </Button>
      </div>
    </section>
  );
}
