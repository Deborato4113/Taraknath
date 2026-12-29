"use client";

import { useEffect, useState } from "react";
import type { ApiResponse, NewsletterSubscribers } from "../../../lib/types";

export default function AdminSubscribersPage() {
  const [data, setData] = useState<NewsletterSubscribers | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/newsletter")
      .then((res) => res.json().then((body: ApiResponse<NewsletterSubscribers>) => ({ ok: res.ok, body })))
      .then(({ ok, body }) => (ok ? setData(body) : setError(body.error || "Failed to load subscribers")))
      .catch(() => setError("Failed to load subscribers"));
  }, []);

  // Built in the browser from what's already loaded — no extra endpoint
  // needed for a list this small.
  function downloadCsv() {
    if (!data) return;
    const rows = ["Email,Subscribed on", ...data.subscribers.map((s) => `${s.email},${new Date(s.createdAt).toISOString().slice(0, 10)}`)];
    const blob = new Blob(["﻿" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "newsletter-subscribers.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-2">Marketing</p>
      <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 heading-font uppercase mb-6">Newsletter Subscribers</h1>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {!data && !error ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : data ? (
        <>
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm text-gray-600">
              <strong className="text-gray-900">{data.count}</strong> subscriber{data.count === 1 ? "" : "s"}
            </p>
            {data.count > 0 && (
              <button
                onClick={downloadCsv}
                className="bg-gray-900 hover:bg-red-600 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-5 py-2.5"
              >
                Download CSV
              </button>
            )}
          </div>

          {data.count === 0 ? (
            <p className="text-sm text-gray-500">No one has subscribed yet.</p>
          ) : (
            <div className="bg-white border border-gray-200 divide-y divide-gray-100">
              {data.subscribers.map((s) => (
                <div key={s.id} className="flex justify-between px-4 py-2.5 text-sm">
                  <span className="text-gray-800">{s.email}</span>
                  <span className="text-gray-400 text-xs">{new Date(s.createdAt).toLocaleDateString("en-IN")}</span>
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
