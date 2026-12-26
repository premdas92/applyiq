import Link from "next/link";
import { Suspense } from "react";

type AnalysisSummary = {
  id: string;
  score: number | null;
  fit: "STRONG" | "BORDERLINE" | "POOR" | null;
  createdAt: string;
  job: {
    id: string;
    title: string;
    company: string | null;
  };
  resumeVersion: {
    id: string;
    label: string;
  };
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

async function AnalysisHistory() {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL;

  if (!apiBaseUrl) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  const response = await fetch(`${apiBaseUrl}/api/analyses`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`History request failed with status ${response.status}.`);
  }

  const analyses: AnalysisSummary[] = await response.json();

  if (analyses.length === 0) {
    return <p>No saved analyses yet. Run a job analysis to see it here.</p>;
  }

  return (
    <ul className="grid gap-3">
      {analyses.map((analysis) => (
        <li key={analysis.id} className="rounded-lg border p-4">
          <div className="flex flex-wrap justify-between gap-3">
            <div className="space-y-1">
              <Link
                href={`/history/${analysis.id}`}
                className="font-semibold underline underline-offset-4"
              >
                {analysis.job.title}
              </Link>

              {analysis.job.company && <p>{analysis.job.company}</p>}

              <p className="text-sm">
                Resume version {analysis.resumeVersion.label}
              </p>

              <time className="text-sm" dateTime={analysis.createdAt}>
                {dateFormatter.format(new Date(analysis.createdAt))}
              </time>
            </div>

            <div className="text-sm">
              <p className="font-semibold">
                {analysis.score === null
                  ? "Score unavailable"
                  : `${analysis.score}% match`}
              </p>
              {analysis.fit && <p>{fitLabels[analysis.fit]}</p>}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function HistoryPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="text-2xl font-semibold">Analysis history</h1>

      <Suspense fallback={<p role="status">Loading analysis history…</p>}>
        <AnalysisHistory />
      </Suspense>
    </main>
  );
}