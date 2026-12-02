import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="container-page py-20">
      <p className="text-sm font-semibold text-orange">404</p>
      <h1 className="mt-2 text-4xl font-semibold">That page is not on the floor.</h1>
      <p className="mt-3 text-muted">The format may have moved. Try the catalogue.</p>
      <Link href="/en/packaging" className="btn btn-ink mt-6">Browse packaging</Link>
    </div>
  );
}
