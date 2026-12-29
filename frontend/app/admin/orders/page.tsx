"use client";

import { useEffect, useState } from "react";
import { statusLabel, STATUS_COLORS } from "../../../lib/orderStatus";
import type { AdminOrder, ApiError, ApiResponse, OrderStatus } from "../../../lib/types";

// PENDING, PAID and PROCESSING are set automatically by the payment system
// (see backend/src/routes/orders.js) — not selectable here. This mirrors
// the same rule enforced server-side in backend/src/routes/admin.js.
const ADMIN_SETTABLE_STATUSES: OrderStatus[] = ["SHIPPED", "DELIVERED", "CANCELLED"];

// What the admin is allowed to move an order to FROM its current status —
// mirrors the validation in backend/src/routes/admin.js so the dropdown
// never offers a choice the server would reject.
function nextStatusOptions(currentStatus: OrderStatus): OrderStatus[] {
  if (currentStatus === "PENDING") return ["CANCELLED"]; // not paid yet — can't ship/deliver
  if (currentStatus === "PAID" || currentStatus === "PROCESSING" || currentStatus === "SHIPPED") {
    return ADMIN_SETTABLE_STATUSES;
  }
  return []; // DELIVERED / CANCELLED are terminal — nothing further to set
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState("");
  const [exportFrom, setExportFrom] = useState("");
  const [exportTo, setExportTo] = useState("");

  useEffect(() => {
    load();
  }, []);

  // A plain link would work too, but building it here keeps the filters in
  // one place. The browser downloads the file (Content-Disposition:
  // attachment) without navigating away from this page.
  const exportHref = (() => {
    const params = new URLSearchParams();
    if (exportStatus) params.set("status", exportStatus);
    if (exportFrom) params.set("from", exportFrom);
    if (exportTo) params.set("to", exportTo);
    const qs = params.toString();
    return `/api/admin/orders/export${qs ? `?${qs}` : ""}`;
  })();

  async function load() {
    const res = await fetch("/api/admin/orders");
    const data: ApiResponse<AdminOrder[]> = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to load orders");
      return;
    }
    setOrders(data);
  }

  async function handleStatusChange(orderId: string, status: OrderStatus) {
    setUpdatingId(orderId);
    const res = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data: ApiError = await res.json();
    setUpdatingId(null);

    if (!res.ok) {
      alert(data.error || "Failed to update status");
      return;
    }
    setOrders((prev) => prev && prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
  }

  return (
    <div>
      <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-2">
        Sales
      </p>
      <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 heading-font uppercase mb-8">
        Orders
      </h1>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {/* CSV export */}
      <div className="bg-white border border-gray-200 px-4 py-3 mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="block mono text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-1">Status</label>
          <select
            value={exportStatus}
            onChange={(e) => setExportStatus(e.target.value)}
            className="border border-gray-300 text-xs px-2 py-2 focus:outline-none focus:border-blue-800"
          >
            <option value="">All</option>
            {["PENDING", "PAID", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block mono text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-1">From</label>
          <input
            type="date"
            value={exportFrom}
            onChange={(e) => setExportFrom(e.target.value)}
            className="border border-gray-300 text-xs px-2 py-1.5 focus:outline-none focus:border-blue-800"
          />
        </div>
        <div>
          <label className="block mono text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-1">To</label>
          <input
            type="date"
            value={exportTo}
            onChange={(e) => setExportTo(e.target.value)}
            className="border border-gray-300 text-xs px-2 py-1.5 focus:outline-none focus:border-blue-800"
          />
        </div>
        <a
          href={exportHref}
          className="inline-block bg-gray-900 hover:bg-red-600 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-5 py-2.5"
        >
          Export CSV
        </a>
      </div>

      {!orders ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : orders.length === 0 ? (
        <p className="text-sm text-gray-500">No orders yet.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((order) => (
            <div key={order.id} className="bg-white border border-gray-200">
              <div className="flex items-center justify-between px-4 py-3 flex-wrap gap-3">
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => setExpandedId(expandedId === order.id ? null : order.id)}
                    className="text-xs font-semibold text-blue-800 hover:underline"
                  >
                    {expandedId === order.id ? "Hide" : "Details"}
                  </button>
                  <div>
                    <p className="text-sm font-semibold text-gray-900">
                      {order.user?.name || order.user?.email}
                    </p>
                    <p className="text-xs text-gray-500">
                      {new Date(order.createdAt).toLocaleString("en-IN")} · {order.items.length} item(s)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <span className="text-sm font-bold text-gray-900">
                    ₹{Number(order.total).toLocaleString("en-IN")}
                  </span>
                  <span
                    className={`inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${STATUS_COLORS[order.status] || ""}`}
                  >
                    {statusLabel(order.status)}
                  </span>
                  <select
                    value={order.status}
                    disabled={updatingId === order.id}
                    onChange={(e) => handleStatusChange(order.id, e.target.value as OrderStatus)}
                    className="border border-gray-300 text-xs px-2 py-1.5 focus:outline-none focus:border-blue-800 disabled:opacity-50"
                  >
                    {/* Current status is always shown, even if it's not
                        one the admin can pick — this is just so the
                        select's value has a matching <option>. */}
                    {!nextStatusOptions(order.status).includes(order.status) && (
                      <option value={order.status} disabled>{statusLabel(order.status)}</option>
                    )}
                    {nextStatusOptions(order.status).map((s) => (
                      <option key={s} value={s}>{statusLabel(s)}</option>
                    ))}
                  </select>
                </div>
              </div>

              {expandedId === order.id && (
                <div className="border-t border-gray-100 px-4 py-4 bg-gray-50 text-sm">
                  <div className="grid sm:grid-cols-2 gap-6">
                    <div>
                      <p className="mono text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-2">
                        Items
                      </p>
                      <ul className="flex flex-col gap-1">
                        {order.items.map((item) => (
                          <li key={item.id} className="flex justify-between text-gray-700">
                            <span>
                              {item.product?.name} <span className="text-gray-400">× {item.quantity}</span>
                            </span>
                            <span>₹{Number(item.price).toLocaleString("en-IN")}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="mono text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-2">
                        Shipping Address
                      </p>
                      {order.address ? (
                        <p className="text-gray-700 leading-relaxed">
                          {order.address.line1}
                          {order.address.line2 ? `, ${order.address.line2}` : ""}
                          <br />
                          {order.address.city}, {order.address.state} {order.address.pincode}
                          <br />
                          {order.address.country} · {order.address.phone}
                        </p>
                      ) : (
                        <p className="text-gray-400">No address on file</p>
                      )}
                      <p className="mono text-[10px] font-semibold tracking-widest uppercase text-gray-500 mt-4 mb-1">
                        Contact
                      </p>
                      <p className="text-gray-700">{order.user?.email}</p>
                      {order.gstin && (
                        <>
                          <p className="mono text-[10px] font-semibold tracking-widest uppercase text-gray-500 mt-4 mb-1">
                            GST Invoice Details
                          </p>
                          <p className="text-gray-700">
                            {order.billingName ? `${order.billingName} · ` : ""}
                            <span className="mono">{order.gstin}</span>
                          </p>
                        </>
                      )}
                      {order.payment && (
                        <>
                          <p className="mono text-[10px] font-semibold tracking-widest uppercase text-gray-500 mt-4 mb-1">
                            Payment
                          </p>
                          <p className="text-gray-700">
                            {order.payment.status} · {order.payment.razorpayPaymentId || "—"}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
