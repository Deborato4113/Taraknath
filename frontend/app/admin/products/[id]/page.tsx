import { notFound } from "next/navigation";
import { callAdminApi } from "../../../../lib/adminServer";
import type { ApiProduct } from "../../../../lib/types";
import ProductForm from "../../../../components/admin/ProductForm";

export const dynamic = "force-dynamic";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ok, status, data } = await callAdminApi<ApiProduct>(`/products/${id}`);
  // Backend asleep: app/error.tsx waits for it, then loads this page again.
  if (status === 503) throw new Error("Backend is starting up");
  if (!ok) notFound();

  return (
    <div>
      <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-2">
        Catalog
      </p>
      <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 heading-font uppercase mb-8">
        Edit Product
      </h1>
      <ProductForm initialProduct={data} />
    </div>
  );
}
