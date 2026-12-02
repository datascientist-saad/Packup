'use client';

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="container-page py-20">
      <h1 className="text-4xl font-semibold">Something broke on this page.</h1>
      <p className="mt-3 text-muted">{error.message}</p>
      <button type="button" className="btn btn-ink mt-6" onClick={reset}>Try again</button>
    </div>
  );
}
