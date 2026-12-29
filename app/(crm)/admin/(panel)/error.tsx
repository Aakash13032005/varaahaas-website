"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card text-center">
      <h2 className="font-semibold">Something went wrong</h2>
      <p className="mt-1 text-sm text-slate-500">Check your internet connection and try again.</p>
      <button className="btn btn-primary mt-4" onClick={reset}>Try again</button>
    </div>
  );
}
