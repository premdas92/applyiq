import Link from "next/link";
import { Suspense } from "react";

type SavedAnalysis = {
  id: string;
  score: number;
  matchedSkills: string[];
  gaps: string[];
  resumeVersion: { id: string; label: string };
};

type SavedJob = {
  id: string;
  title: string;
  company: string | null;
  description: string;
  analyses: SavedAnalysis[];
};

type SavedJobPageProps = {
  params: Promise<{ id: string }>;
};

async function loadSavedJob(id: string): Promise<SavedJob | null> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  if (!apiUrl) {
    throw new Error("NEXT_PUBLIC_API_URL is missing.");
  }

  const response = await fetch(`${apiUrl}/api/jobs/${encodeURIComponent(id)}`, {
    cache: "no-store",
  });

  if (response.status === 400 || response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Saved job request returned HTTP ${response.status}.`);
  }

  return response.json();
}

function SkillList({
  title,
  skills,
  emptyMessage,
}: {
  title: string;
  skills: string[];
  emptyMessage: string;
}) {
  return (
    <div>
      <h3 className="font-medium">{title}</h3>
      {skills.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {skills.map((skill) => (
            <li key={skill}>{skill}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">{emptyMessage}</p>
      )}
    </div>
  );
}

async function SavedJobDetails({ params }: SavedJobPageProps) {
  const { id } = await params;
  let job: SavedJob | null;

  try {
    job = await loadSavedJob(id);
  } catch (error) {
    console.error("Could not load saved job:", error);
    return <p role="alert">Could not load this saved job. Refresh to retry.</p>;
  }

  if (!job) {
    return <p>Saved analysis not found.</p>;
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="break-words text-2xl font-semibold">{job.title}</h1>
        {job.company && <p className="text-muted-foreground">{job.company}</p>}
      </header>

      {job.analyses.map((analysis) => (
        <section key={analysis.id} className="space-y-4 rounded-lg border bg-card p-4">
          <h2 className="text-xl font-semibold">
            Match score <span className="text-primary">{analysis.score}%</span>
          </h2>
          <p className="text-sm text-muted-foreground">
            Resume used: {analysis.resumeVersion.label}
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <SkillList
              title="Matched skills"
              skills={analysis.matchedSkills}
              emptyMessage="No matched skills identified."
            />
            <SkillList
              title="Gaps"
              skills={analysis.gaps}
              emptyMessage="No gaps identified."
            />
          </div>
        </section>
      ))}

      <section className="space-y-2 rounded-lg border bg-card p-4">
        <h2 className="font-semibold">Job description</h2>
        <p className="whitespace-pre-wrap break-words">{job.description}</p>
      </section>
    </div>
  );
}

export default function SavedJobPage({ params }: SavedJobPageProps) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <Link href="/jobs" className="mb-6 inline-block text-primary underline">
        Back to saved jobs
      </Link>

      <Suspense fallback={<p role="status">Loading saved analysis…</p>}>
        <SavedJobDetails params={params} />
      </Suspense>
    </main>
  );
}