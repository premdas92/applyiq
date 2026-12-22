"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type ResumeProfile = {
  resumes: { id: string; label: string; createdAt: string }[];
  activeResumeVersionId: string | null;
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL;

export default function ProfilePage() {
  const [profile, setProfile] = useState<ResumeProfile | null>(null);
  const [loadError, setLoadError] = useState("");
  const [activationError, setActivationError] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProfile() {
      try {
        if (!apiUrl) throw new Error("The API URL is missing.");

        const response = await fetch(`${apiUrl}/api/resumes`, {
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) throw new Error("Could not load resume versions.");

        const data: ResumeProfile = await response.json();
        if (!controller.signal.aborted) setProfile(data);
      } catch {
        if (!controller.signal.aborted) {
          setLoadError("Could not load resume versions. Refresh to try again.");
        }
      }
    }

    void loadProfile();
    return () => controller.abort();
  }, []);

  async function activateResume(id: string) {
    if (!apiUrl || pendingId) return;

    setPendingId(id);
    setActivationError("");

    try {
      const response = await fetch(`${apiUrl}/api/resumes/${id}/activate`, {
        method: "PUT",
      });

      if (!response.ok) throw new Error("Activation failed.");

      // Update the badge after Express confirms the change.
      setProfile((current) =>
        current ? { ...current, activeResumeVersionId: id } : current,
      );
    } catch {
      setActivationError("Could not activate this resume. Try again.");
    } finally {
      setPendingId(null);
    }
  }

  const activeResume = profile?.resumes.find(
    (resume) => resume.id === profile.activeResumeVersionId,
  );

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Profile</h1>
        <Link href="/jobs/new" className="text-primary underline">
          Analyze a job
        </Link>
      </div>

      <section className="mt-6 space-y-4 rounded-lg border bg-card p-4">
        <h2 className="text-lg font-semibold">Resume versions</h2>

        {loadError && <p role="alert">{loadError}</p>}
        {!profile && !loadError && <p role="status">Loading resumes…</p>}
        {profile?.resumes.length === 0 && <p>No resume versions saved yet.</p>}
        {profile && profile.resumes.length > 0 && (
          <p role="status" className="text-sm text-muted-foreground">
            {activeResume ? `Active resume: ${activeResume.label}` : "Select a resume to activate."}
          </p>
        )}

        {activationError && <p role="alert">{activationError}</p>}

        {profile && profile.resumes.length > 0 && (
          <ul className="divide-y divide-border">
            {profile.resumes.map((resume) => (
              <li
                key={resume.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <span className="font-medium">{resume.label}</span>
                {resume.id === profile.activeResumeVersionId ? (
                  <span className="text-sm font-medium text-primary">Active</span>
                ) : (
                  <button
                    type="button"
                    disabled={pendingId !== null}
                    onClick={() => void activateResume(resume.id)}
                    className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-60"
                  >
                    {pendingId === resume.id ? "Activating…" : "Activate"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}