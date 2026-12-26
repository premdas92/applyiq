"use client";

export default function AnalysisHistoryError() {
  return (
    <section className="mx-auto max-w-3xl space-y-3 px-4 py-8">
      <h1 className="text-2xl font-semibold">Analysis history</h1>
      <p role="alert">Couldn’t load your saved analyses.</p>
      <a href="/history" className="underline underline-offset-4">
        Try again
      </a>
    </section>
  );
}