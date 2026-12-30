import Link from "next/link";
import { callAdminApi } from "../../lib/adminServer";
import SalesChart from "../../components/SalesChart";
import type { AdminStats } from "../../lib/types";

export const dynamic = "force-dynamic";

const inr = (n?: number) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export default async function AdminDashboardPage() {
  const { ok, status, data } = await callAdminApi<Partial<AdminStats>>("/stats");
  // Backend asleep: app/error.tsx waits for it, then loads this page again.
  if (status === 503) throw new Error("Backend is starting up");
  // On any other error the numbers are simply missing.
  const stats = ok ? data : undefined;

  const cards = [
    { label: "Products", value: stats?.productCount ?? "—", href: "/admin/products" },
    { label: "Orders", value: stats?.orderCount ?? "—", href: "/admin/orders" },
    { label: "Pending orders", value: stats?.pendingOrders ?? "—", href: "/admin/orders" },
    {
      label: "Revenue (paid orders)",
      value: stats ? inr(stats.revenue) : "—",
      href: "/admin/orders",
    },
  ];

  const salesByDay = stats?.salesByDay || [];
  const windowDays = stats?.salesWindowDays || 30;
  const windowRevenue = salesByDay.reduce((a, d) => a + d.revenue, 0);
  const windowOrders = salesByDay.reduce((a, d) => a + d.orders, 0);
  const topProducts = stats?.topProducts || [];
  const lowStock = stats?.lowStock || [];

  return (
    <div>
      <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-2">
        Overview
      </p>
      <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 heading-font uppercase mb-8">
        Dashboard
      </h1>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="bg-white border border-gray-200 p-5 hover:border-blue-800 transition-colors"
          >
            <p className="mono text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-2">
              {card.label}
            </p>
            <p className="text-3xl font-bold text-gray-900 heading-font">{card.value}</p>
          </Link>
        ))}
      </div>

      {/* Sales over time */}
      <section className="mt-8 bg-white border border-gray-200 p-5">
        <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
          <div>
            <p className="mono text-[10px] font-semibold tracking-widest uppercase text-gray-500">
              Sales — last {windowDays} days
            </p>
            <p className="text-2xl font-bold text-gray-900 heading-font mt-1">{inr(windowRevenue)}</p>
          </div>
          <p className="text-xs text-gray-500">
            {windowOrders} paid order{windowOrders === 1 ? "" : "s"}
          </p>
        </div>
        {salesByDay.length ? (
          <SalesChart data={salesByDay} />
        ) : (
          <p className="text-sm text-gray-400">Sales data isn't available right now.</p>
        )}
      </section>

      <div className="mt-6 grid md:grid-cols-2 gap-6">
        {/* Best sellers */}
        <section className="bg-white border border-gray-200 p-5">
          <p className="mono text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-4">
            Top products — last {windowDays} days
          </p>
          {topProducts.length === 0 ? (
            <p className="text-sm text-gray-400">No paid orders in this period yet.</p>
          ) : (
            <ol className="divide-y divide-gray-100">
              {topProducts.map((p, i) => (
                <li key={p.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="mono text-xs text-gray-400 w-4">{i + 1}</span>
                  <Link href={`/admin/products/${p.id}`} className="flex-1 text-gray-800 hover:text-blue-800 truncate">
                    {p.name}
                  </Link>
                  <span className="text-gray-500 whitespace-nowrap">{p.units} sold</span>
                  <span className="font-semibold text-gray-900 whitespace-nowrap w-24 text-right">{inr(p.revenue)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Low stock */}
        <section className="bg-white border border-gray-200 p-5">
          <p className="mono text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-4">
            Low stock{stats ? ` (${stats.lowStockThreshold} or fewer)` : ""}
          </p>
          {lowStock.length === 0 ? (
            <p className="text-sm text-gray-400">Nothing is running low. 👍</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {lowStock.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <Link href={`/admin/products/${p.id}`} className="flex-1 text-gray-800 hover:text-blue-800 truncate">
                    {p.name}
                  </Link>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${
                      p.stock === 0 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {p.stock === 0 ? "Out of stock" : `${p.stock} left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-10 flex flex-wrap gap-4">
        <Link
          href="/admin/products/new"
          className="inline-block bg-red-600 hover:bg-red-700 text-white text-sm font-semibold px-6 py-3 transition-colors"
        >
          + Add Product
        </Link>
        <Link
          href="/admin/orders"
          className="inline-block border border-gray-300 hover:bg-gray-100 text-gray-700 text-sm font-semibold px-6 py-3 transition-colors"
        >
          View Orders
        </Link>
      </div>
    </div>
  );
}
