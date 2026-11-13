type PlaceholderPageProps = {
  title: string;
  body: string;
};

export function PlaceholderPage({ title, body }: PlaceholderPageProps) {
  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-12 sm:py-16 lg:py-24">
      <h1 className="text-3xl font-semibold tracking-tight text-ink break-words sm:text-4xl">
        {title}
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-muted break-words">{body}</p>
    </section>
  );
}
