// Grey pulsing placeholders shown while data loads, so the page keeps its
// shape instead of flashing "Loading…" text. Used by the loading.tsx files
// and by the product search page while results are fetching.

export function Skeleton({ className = "" }) {
  return <div className={`animate-pulse bg-gray-200 rounded-sm ${className}`} aria-hidden="true" />;
}

// Matches the card grid on /products
export function ProductGridSkeleton({ count = 6 }) {
  return (
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-6" role="status" aria-label="Loading products">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="border border-gray-200 bg-white">
          <Skeleton className="aspect-square w-full rounded-none" />
          <div className="p-4 space-y-3">
            <Skeleton className="h-2.5 w-1/3" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

// Matches the row list on /products/[category]
export function ProductRowSkeleton({ count = 4 }) {
  return (
    <div className="flex flex-col divide-y divide-gray-200 border border-gray-200" role="status" aria-label="Loading products">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex gap-5 sm:gap-8 p-5 sm:p-6 bg-white">
          <Skeleton className="w-[140px] sm:w-[180px] aspect-square flex-shrink-0 rounded-none" />
          <div className="flex-1 space-y-3 py-1">
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="h-5 w-3/5" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-4 w-32 mt-4" />
          </div>
        </div>
      ))}
    </div>
  );
}

// Matches the two-column layout of a product detail page
export function ProductDetailSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8 grid lg:grid-cols-2 gap-8 xl:gap-14" role="status" aria-label="Loading product">
      <Skeleton className="w-full h-[300px] sm:h-[380px] lg:h-[440px] rounded-none" />
      <div className="space-y-4">
        <Skeleton className="h-2.5 w-28" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-px w-full" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-8 w-40 mt-4" />
        <div className="flex gap-3 pt-4">
          <Skeleton className="h-14 w-44 rounded-none" />
          <Skeleton className="h-14 w-36 rounded-none" />
        </div>
      </div>
    </div>
  );
}

// Generic page-body skeleton for routes without a more specific one
export function PageSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 space-y-6" role="status" aria-label="Loading page">
      <Skeleton className="h-3 w-32" />
      <Skeleton className="h-10 w-2/3 max-w-xl" />
      <Skeleton className="h-3 w-full max-w-2xl" />
      <Skeleton className="h-3 w-5/6 max-w-2xl" />
      <div className="grid sm:grid-cols-3 gap-6 pt-8">
        <Skeleton className="h-40 rounded-none" />
        <Skeleton className="h-40 rounded-none" />
        <Skeleton className="h-40 rounded-none" />
      </div>
    </div>
  );
}
