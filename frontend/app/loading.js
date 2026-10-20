import Header from "../components/Header";
import { PageSkeleton } from "../components/Skeleton";

export default function Loading() {
  return (
    <div className="min-h-screen bg-white">
      <Header />
      <PageSkeleton />
    </div>
  );
}