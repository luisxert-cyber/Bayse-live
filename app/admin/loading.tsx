// Shown the moment a link in the side menu is clicked, while the next screen is fetched. The side menu stays put.
export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-1/3 animate-pulse rounded-xl bg-stone/60" />
      <div className="h-32 animate-pulse rounded-card bg-stone/40" />
      <div className="h-64 animate-pulse rounded-card bg-stone/40" />
    </div>
  );
}
