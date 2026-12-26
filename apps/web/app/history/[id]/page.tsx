import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type AnalysisDetail = {
  id: string;
  score: number | null;
  fit: "STRONG" | "BORDERLINE" | "POOR" | null;
  fitReason: string | null;
  matchedSkills: string[];
  gaps: string[];
  createdAt: string;
  job: {
    id: string;
    title: string;
    company: string | null;
    description: string;
  };
  resumeVersion: {
    id: string;
    label: string;
  };
};

type PageProps = {
  params: Promise<{ id: string }>;
};

const fitLabels = {
  STRONG: "Strong fit",
  BORDERLINE: "Borderline fit",
  POOR: "Poor fit",
};

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});

function SkillsSection({
  title,
  skills,
  emptyMessage,
}: {
  title: string;
  skills: string[];
  emptyMessage: string;
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {skills.length > 0 ? (
        <ul className="list-disc space-y-1 pl-5">
          {[...new Set(skills)].map((skill) => (
            <li key={skill}>{skill}</li>
          ))}
        </ul>
      ) : (
        <p>{emptyMessage}</p>
      )}
    </section>
  );
}

async function SavedAnalysis({ params }: PageProps) {
  const { id } = await params;
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;

  if (!apiBaseUrl) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  const response = await fetch(
    `${apiBaseUrl}/api/analyses/${encodeURIComponent(id)}`,
    { cache: "no-store" },
  );

  if (response.status === 400 || response.status === 404) {
    notFound();
  }

  if (!response.ok) {
    throw new Error(`Analysis request failed with status ${response.status}.`);
  }

  const analysis: AnalysisDetail = await response.json();

  return (
    <article className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{analysis.job.title}</h1>
        {analysis.job.company && <p>{analysis.job.company}</p>}
        <p className="text-sm">Resume version {analysis.resumeVersion.label}</p>
        <time className="text-sm" dateTime={analysis.createdAt}>
          {dateFormatter.format(new Date(analysis.createdAt))}
        </time>
      </header>

      <section className="space-y-2 rounded-lg border p-4">
        <h2 className="text-lg font-semibold">Match result</h2>
        <p className="text-xl font-semibold">
          {analysis.score === null
            ? "Score unavailable"
            : `${analysis.score}% match`}
        </p>
        {analysis.fit && <p>{fitLabels[analysis.fit]}</p>}
        {analysis.fitReason && <p>{analysis.fitReason}</p>}
      </section>

      <div className="grid gap-6 sm:grid-cols-2">
        <SkillsSection
          title="Matched skills"
          skills={analysis.matchedSkills}
          emptyMessage="No matched skills were recorded."
        />
        <SkillsSection
          title="Skill gaps"
          skills={analysis.gaps}
          emptyMessage="No skill gaps were recorded."
        />
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Job description</h2>
        <p className="whitespace-pre-wrap break-words">
          {analysis.job.description}
        </p>
      </section>
    </article>
  );
}

export default function AnalysisDetailPage({ params }: PageProps) {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <Link href="/history" className="underline underline-offset-4">
        Back to history
      </Link>

      <Suspense fallback={<p role="status">Loading saved analysis…</p>}>
        <SavedAnalysis params={params} />
      </Suspense>
    </main>
  );
}