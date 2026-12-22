"use client";

import Link from "next/link";
import { useEffect, useState, type SubmitEvent } from "react";

type ResumeVersion = {
  id: string;
  label: string;
};

type ResumeProfile = {
  resumes: ResumeVersion[];
  activeResumeVersionId: string | null;
};

type JobAnalysis = {
  score: number;
  matchedSkills: string[];
  gaps: string[];
};

type AnalyzeJobResponse = {
  analyses: JobAnalysis[];
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL;
const fieldClass = "mt-1 w-full rounded-md border bg-card p-2";

export default function NewJobPage() {
  const [activeResume, setActiveResume] = useState<ResumeVersion | null>(null);
  const [loadingResume, setLoadingResume] = useState(true);
  const [resumeError, setResumeError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [analysis, setAnalysis] = useState<JobAnalysis | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadActiveResume() {
      try {
        if (!apiUrl) {
          setResumeError("Set NEXT_PUBLIC_API_URL in the frontend .env.local.");
          return;
        }

        const response = await fetch(`${apiUrl}/api/resumes`, {
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Resume request returned HTTP ${response.status}.`);
        }

        const profile: ResumeProfile = await response.json();
        const resume = profile.resumes.find(
          (version) => version.id === profile.activeResumeVersionId,
        );

        if (!controller.signal.aborted) {
          setActiveResume(resume ?? null);
        }
      } catch {
        if (!controller.signal.aborted) {
          setResumeError("Could not load the active resume. Refresh to retry.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingResume(false);
        }
      }
    }

    void loadActiveResume();

    // Cancel the request if the user leaves this page.
    return () => controller.abort();
  }, []);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!apiUrl || !activeResume || analyzing) return;

    const fields = new FormData(event.currentTarget);
    const title = String(fields.get("title") ?? "").trim();
    const company = String(fields.get("company") ?? "").trim();
    const description = String(fields.get("description") ?? "").trim();

    setAnalysis(null);
    setAnalysisError("");

    if (!title || !description) {
      setAnalysisError("Enter a job title and description.");
      return;
    }

    setAnalyzing(true);

    try {
      // Express reads the active resume ID from the profile.
      const response = await fetch(`${apiUrl}/api/jobs/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          company: company || undefined,
          description,
        }),
      });

      if (response.status === 409) {
        setActiveResume(null);
        return;
      }

      if (response.status === 400) {
        throw new Error("Check the job title and description.");
      }

      if (!response.ok) {
        throw new Error("Could not analyze this job. Try again.");
      }

      const job: AnalyzeJobResponse = await response.json();
      const result = job.analyses?.[0];

      if (!result) {
        throw new Error("The API did not return a match result.");
      }

      setAnalysis(result);
    } catch (error) {
      setAnalysisError(
        error instanceof Error ? error.message : "Could not analyze this job.",
      );
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Analyze a job</h1>
        <Link href="/jobs" className="text-primary underline">
          Saved jobs
        </Link>
      </div>

      {loadingResume && <p role="status">Loading active resume…</p>}
      {resumeError && <p role="alert">{resumeError}</p>}

      {!loadingResume && !resumeError && (
        <p role="status" className="text-sm text-muted-foreground">
          {activeResume ? (
            <>Using <strong>{activeResume.label}</strong>. </>
          ) : (
            "Activate a resume before analyzing a job. "
          )}
          <Link href="/profile" className="text-primary underline">
            {activeResume ? "Change in Profile" : "Go to Profile"}
          </Link>
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-4">
        <fieldset disabled={analyzing} className="space-y-4">
          <label className="block">
            Job title
            <input name="title" required className={fieldClass} />
          </label>

          <label className="block">
            Company (optional)
            <input name="company" className={fieldClass} />
          </label>

          <label className="block">
            Job description
            <textarea
              name="description"
              rows={8}
              required
              className={fieldClass}
            />
          </label>

          <button
            type="submit"
            disabled={loadingResume || !activeResume}
            className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-60"
          >
            {analyzing ? "Analyzing…" : "Analyze match"}
          </button>
        </fieldset>
      </form>

      {analyzing && (
        <p role="status" className="mt-4">
          Comparing your resume with the job description…
        </p>
      )}

      {analysisError && (
        <p role="alert" className="mt-4 text-destructive">
          {analysisError}
        </p>
      )}

      {analysis && (
        <section
          aria-labelledby="match-score"
          aria-live="polite"
          className="mt-6 space-y-4 rounded-md border bg-card p-4"
        >
          <h2 id="match-score" className="text-xl font-semibold">
            Match score {analysis.score}%
          </h2>

          <div>
            <h3 className="font-medium">Matched skills</h3>
            {analysis.matchedSkills.length > 0 ? (
              <ul className="list-disc pl-5">
                {analysis.matchedSkills.map((skill) => (
                  <li key={skill}>{skill}</li>
                ))}
              </ul>
            ) : (
              <p>No matched skills identified.</p>
            )}
          </div>

          <div>
            <h3 className="font-medium">Gaps</h3>
            {analysis.gaps.length > 0 ? (
              <ul className="list-disc pl-5">
                {analysis.gaps.map((gap) => (
                  <li key={gap}>{gap}</li>
                ))}
              </ul>
            ) : (
              <p>No gaps identified.</p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}