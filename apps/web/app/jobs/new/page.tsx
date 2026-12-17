"use client";

import Link from "next/link";
import { useEffect, useState, type SubmitEvent } from "react";

type ResumeVersion = {
  id: string;
  label: string;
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
  const [resumes, setResumes] = useState<ResumeVersion[]>([]);
  const [loadingResumes, setLoadingResumes] = useState(true);
  const [resumeError, setResumeError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [analysis, setAnalysis] = useState<JobAnalysis | null>(null);

  useEffect(() => {
    if (!apiUrl) {
      setResumeError("Set NEXT_PUBLIC_API_URL in the frontend .env.local.");
      setLoadingResumes(false);
      return;
    }

    const controller = new AbortController();

    async function loadResumes() {
      try {
        const response = await fetch(`${apiUrl}/api/resumes`, {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`Resume list returned HTTP ${response.status}.`);
        }

        const versions: ResumeVersion[] = await response.json();
        setResumes(versions);
      } catch {
        if (!controller.signal.aborted) {
          setResumeError("Could not load resumes. Refresh the page to retry.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingResumes(false);
        }
      }
    }

    void loadResumes();

    // Cancel the list request if the user leaves the page.
    return () => controller.abort();
  }, []);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!apiUrl || analyzing) return;

    const fields = new FormData(event.currentTarget);
    const title = String(fields.get("title") ?? "").trim();
    const description = String(fields.get("description") ?? "").trim();
    const company = String(fields.get("company") ?? "").trim();
    const resumeVersionId = String(fields.get("resumeVersionId") ?? "");

    setAnalysis(null);
    setAnalysisError("");

    if (!title || !description || !resumeVersionId) {
      setAnalysisError("Select a resume and enter a job title and description.");
      return;
    }

    setAnalyzing(true);

    try {
      // Express loads the selected resume text and saves the analysis.
      const response = await fetch(`${apiUrl}/api/jobs/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          company: company || undefined,
          resumeVersionId,
        }),
      });

      if (response.status === 400) {
        throw new Error("Check the resume selection, title, and description.");
      }

      if (response.status === 404) {
        throw new Error(
          "The selected resume is no longer available. Refresh and select another.",
        );
      }

      if (!response.ok) {
        throw new Error("Analysis failed. Check that Ollama is running and try again.");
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
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Analyze a job</h1>
        <Link href="/jobs" className="text-primary underline">
          Saved jobs
        </Link>
      </div>

      {loadingResumes && <p role="status">Loading resume versions…</p>}
      {resumeError && <p role="alert">{resumeError}</p>}
      {!loadingResumes && !resumeError && resumes.length === 0 && (
        <p>Save a resume version before analyzing a job.</p>
      )}

      <form onSubmit={handleSubmit} className="mt-4">
        <fieldset disabled={analyzing} className="space-y-4">
          <label className="block">
            Resume version
            <select
              name="resumeVersionId"
              defaultValue=""
              required
              disabled={loadingResumes || resumes.length === 0}
              className={fieldClass}
            >
              <option value="" disabled>
                Select a resume
              </option>
              {resumes.map((resume) => (
                <option key={resume.id} value={resume.id}>
                  {resume.label}
                </option>
              ))}
            </select>
          </label>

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
            <textarea name="description" rows={8} required className={fieldClass} />
          </label>

          <button
            type="submit"
            disabled={loadingResumes || resumes.length === 0}
            className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-60"
          >
            {analyzing ? "Analyzing…" : "Analyze match"}
          </button>
        </fieldset>
      </form>

      {analyzing && (
        <p role="status" className="mt-4">
          Comparing the selected resume with the job description…
        </p>
      )}

      {analysisError && (
        <p role="alert" className="mt-4 text-destructive">
          {analysisError}
        </p>
      )}

      {analysis && (
        <section
          aria-label="Match result"
          aria-live="polite"
          className="mt-6 space-y-4 rounded-md border bg-card p-4"
        >
          <h2 className="text-xl font-semibold">Match score {analysis.score}%</h2>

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