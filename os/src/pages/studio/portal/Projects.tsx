// The client's projects, as cards: progress, where each one is now and
// what's next.
import { EmptyState } from "../ui/index.ts";
import { usePortal, usePortalData, type ProjectCard } from "./api.ts";
import { PageHead, PageState, ProjectCards } from "./parts.tsx";
export function Projects() {
  const { me } = usePortal();
  const q = usePortalData<{ projects: ProjectCard[] }>("/projects");
  if (!q.data) return <PageState error={q.error} label="Loading your projects" />;
  return (
    <div className="pt-page">
      <PageHead title="Your projects" sub={`Everything ${me.agency.name} is working on for ${me.client.name}. Open a project to see its stages, the steps we've shared and their dates.`} />
      {q.data.projects.length ? (
        <ProjectCards projects={q.data.projects} />
      ) : (
        <EmptyState icon="briefcase" title="No projects here yet">
          When we start work for {me.client.name}, each project shows here with its progress and what's next.
        </EmptyState>
      )}
    </div>
  );
}
