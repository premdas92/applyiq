"use client";

import { useState, type SubmitEvent } from "react";

export default function NewJobPage() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedId, setSavedId] = useState("");

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    const fields = new FormData(form);

    const company = String(fields.get("company") ?? "").trim();

    setSaving(true);
    setError("");
    setSavedId("");

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL;
      if (!apiUrl) {
        throw new Error("Set NEXT_PUBLIC_API_URL in the frontend .env.local.");
      }

      const response = await fetch(`${apiUrl}/api/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: fields.get("title"),
          company: company || undefined,
          description: fields.get("description"),
        }),
      });

      if (response.status === 400) {
        throw new Error("Enter a job title and description with text.");
      }

      if (!response.ok) {
        throw new Error("Could not save the job. Please try again.");
      }

      const job = await response.json();
      setSavedId(job.id);
      form.reset();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the job.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-semibold">Add a job</h1>

      <form onSubmit={handleSubmit}>
        <fieldset disabled={saving} className="space-y-4">
          <label className="block">
            Job title
            <input name="title" required className="mt-1 w-full rounded-md border bg-card p-2" />
          </label>

          <label className="block">
            Company (optional)
            <input name="company" className="mt-1 w-full rounded-md border bg-card p-2" />
          </label>

          <label className="block">
            Job description
            <textarea
              name="description"
              required
              rows={8}
              className="mt-1 w-full rounded-md border bg-card p-2"
            />
          </label>

          <button
            type="submit"
            className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save job"}
          </button>
        </fieldset>

        {error && <p role="alert" className="mt-4 text-destructive">{error}</p>}
        {savedId && <p role="status" className="mt-4">Job saved. ID: {savedId}</p>}
      </form>
    </main>
  );
}