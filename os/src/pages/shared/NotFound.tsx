import { ButtonLink, Empty, PageHead } from "../../components/ui.tsx";

export function NotFound() {
  return (
    <>
      <PageHead title="That page isn't here" />
      <Empty icon="search" title="It may have moved, or the link has a typo." action={<ButtonLink to="/">Go to Today</ButtonLink>} />
    </>
  );
}
