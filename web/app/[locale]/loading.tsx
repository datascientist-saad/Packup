export default function Loading() {
  return (
    <div className="container-page space-y-3 py-10" aria-busy="true">
      <div className="skel h-10 w-64" />
      <div className="skel h-48 w-full" />
    </div>
  );
}
