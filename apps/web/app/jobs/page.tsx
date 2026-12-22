import Link from "next/link";
import { Suspense } from "react";

type SavedJob = {
  id: string;
  title: string;
  company: string | null;
  createdAt: string;
};

async function loadJobs(): Promise<SavedJob[]> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  if (!apiUrl) {
    throw new Error("NEXT_PUBLIC_API_URL is missing.");
  }

  // Fetch fresh records so newly saved jobs appear on the next visit.
  const response = await fetch(`${apiUrl}/api/jobs`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Could not load jobs. API returned ${response.status}.`);
  }

  return response.json();
}

async function SavedJobsList() {
  let jobs: SavedJob[];

  try {
    jobs = await loadJobs();
  } catch (error) {
    console.error("Could not load saved jobs:", error);

    return <p role="alert">Could not load saved jobs. Refresh to try again.</p>;
  }

  if (jobs.length === 0) {
    return <p>No saved jobs yet.</p>;
  }

  return (
    <ul className="space-y-3">
      {jobs.map((job) => (
        <li key={job.id} className="rounded-md border bg-card p-4">
          {/* <h2 className="font-medium">{job.title}</h2> */}
          <Link href={`/jobs/${job.id}`} className="text-primary underline">
            {job.title}
          </Link>
          {job.company && (
            <p className="text-sm text-muted-foreground">{job.company}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function JobsPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Saved jobs</h1>
        <Link href="/jobs/new" className="text-primary underline">
          Add a job
        </Link>
      </div>

      {/* Render the page header while the API loads the jobs. */}
      <Suspense fallback={<p role="status">Loading saved jobs…</p>}>
        <SavedJobsList />
      </Suspense>
    </main>
  );
}
