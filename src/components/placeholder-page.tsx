import { PageSection } from "./page-section";

type PlaceholderPageProps = {
  title: string;
  body: string;
};

export function PlaceholderPage({ title, body }: PlaceholderPageProps) {
  return <PageSection title={title} body={body} />;
}
