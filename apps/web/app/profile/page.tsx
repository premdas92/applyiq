"use client";

import Link from "next/link";
import { useEffect, useState, type SubmitEvent } from "react";

type ResumeVersion = {
  id: string;
  label: string;
  createdAt: string;
  hasPdf: boolean;
};

type ResumeProfile = {
  resumes: ResumeVersion[];
  activeResumeVersionId: string | null;
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL;

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

async function loadProfile(signal?: AbortSignal): Promise<ResumeProfile> {
  if (!apiUrl) {
    throw new Error("Set NEXT_PUBLIC_API_URL in the frontend .env.local.");
  }

  const response = await fetch(`${apiUrl}/api/resumes`, {
    cache: "no-store",
    ...(signal ? { signal } : {}),
  });

  if (!response.ok) {
    throw new Error("Could not load resumes. Refresh the page to try again.");
  }

  return response.json();
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<ResumeProfile | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    void loadProfile(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setProfile(data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(
            error instanceof Error ? error.message : "Could not load resumes.",
          );
        }
      });

    return () => controller.abort();
  }, []);

  async function handleUpload(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!apiUrl || pendingAction) return;

    const form = event.currentTarget;
    const body = new FormData(form);

    setPendingAction("upload");
    setActionError("");
    setNotice("");

    try {
      const response = await fetch(`${apiUrl}/api/resumes/upload`, {
        method: "POST",
        // The browser adds the multipart boundary when it sends FormData.
        body,
      });

      if (!response.ok) {
        const result = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(result?.error || "Could not upload the resume.");
      }

      form.reset();
      setNotice("Resume uploaded and activated.");

      try {
        setProfile(await loadProfile());
      } catch {
        setActionError("The resume was saved. Refresh to see the updated list.");
      }
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Could not upload the resume.",
      );
    } finally {
      setPendingAction(null);
    }
  }

  async function activateResume(id: string) {
    if (!apiUrl || pendingAction) return;

    setPendingAction(id);
    setActionError("");
    setNotice("");

    try {
      const response = await fetch(`${apiUrl}/api/resumes/${id}/activate`, {
        method: "PUT",
      });

      if (!response.ok) {
        throw new Error("Could not activate this resume. Try again.");
      }

      setProfile((current) =>
        current ? { ...current, activeResumeVersionId: id } : current,
      );
      setNotice("Active resume updated.");
    } catch {
      setActionError("Could not activate this resume. Try again.");
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Profile</h1>
        <Link href="/jobs/new" className="text-primary underline">
          Analyze a job
        </Link>
      </header>

      <form onSubmit={handleUpload} className="rounded-lg border bg-card p-4">
        <fieldset disabled={!profile || pendingAction !== null} className="space-y-3">
          <label htmlFor="resume" className="block font-medium">
            Upload a resume PDF
          </label>
          <input
            id="resume"
            name="resume"
            type="file"
            accept="application/pdf,.pdf"
            required
            className="block w-full text-sm"
          />
          <button
            type="submit"
            className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60"
          >
            {pendingAction === "upload" ? "Uploading…" : "Upload and activate"}
          </button>
        </fieldset>
      </form>

      {notice && <p role="status">{notice}</p>}
      {actionError && <p role="alert" className="text-destructive">{actionError}</p>}

      <section className="rounded-lg border bg-card p-4">
        <h2 className="text-lg font-semibold">Resume versions</h2>
        {loadError && <p role="alert">{loadError}</p>}
        {!profile && !loadError && <p role="status">Loading resumes…</p>}
        {profile?.resumes.length === 0 && <p>No resumes saved yet.</p>}

        <ul className="mt-3 divide-y divide-border">
          {profile?.resumes.map((resume) => {
            const active = resume.id === profile.activeResumeVersionId;
            const pdfUrl = `${apiUrl}/api/resumes/${encodeURIComponent(resume.id)}/pdf`;

            return (
              <li
                key={resume.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="break-words font-medium">{resume.label}</p>
                  <p className="text-sm text-muted-foreground">
                    {resume.hasPdf ? "Uploaded" : "Created"}{" "}
                    <time dateTime={resume.createdAt}>
                      {dateFormatter.format(new Date(resume.createdAt))}
                    </time>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-sm">
                  {resume.hasPdf && (
                    <>
                      <a href={pdfUrl} target="_blank" rel="noopener noreferrer"
                        className="text-primary underline">
                        View
                      </a>
                      <a href={`${pdfUrl}?download=1`} className="text-primary underline">
                        Download
                      </a>
                    </>
                  )}

                  {active ? (
                    <span className="font-medium text-primary">Active</span>
                  ) : (
                    <button
                      type="button"
                      disabled={pendingAction !== null}
                      onClick={() => void activateResume(resume.id)}
                      className="rounded-md border px-3 py-1.5 disabled:opacity-60"
                    >
                      {pendingAction === resume.id ? "Activating…" : "Activate"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}