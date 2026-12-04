export default function Loading() {
  return (
    <div role="status" aria-label="Chargement de la page" className="mx-auto max-w-5xl space-y-5 px-4 py-10 sm:px-6">
      <div className="skeleton h-10 w-1/2" />
      <div className="skeleton h-5 w-3/4" />
      <div className="skeleton h-64" />
      <span className="sr-only">Chargement…</span>
    </div>
  );
}
