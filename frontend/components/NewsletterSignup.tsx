"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import type { ApiError } from "../lib/types";

// Email signup, designed for the dark footer. Posts to /api/newsletter,
// which stores the address (the backend validates it).
export default function NewsletterSignup() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setState("sending");

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data: ApiError = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Couldn't subscribe right now. Please try again.");
        setState("idle");
        return;
      }
      setState("done");
    } catch {
      setError("Couldn't reach the server. Please try again.");
      setState("idle");
    }
  }

  return (
    <div>
      <p className="font-bold text-sm heading-font uppercase tracking-wide mb-1">Stay in the loop</p>
      <p className="text-gray-400 text-sm mb-4 max-w-md">
        New products and offers from Taraknath Engineering Works, straight to your inbox.
      </p>

      {state === "done" ? (
        <p className="text-green-400 text-sm" role="status">
          Thanks for subscribing! We'll keep you posted.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 max-w-md" noValidate>
          <label htmlFor="newsletter-email" className="sr-only">Email address</label>
          <input
            id="newsletter-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="flex-1 bg-gray-900 border border-gray-700 focus:border-blue-500 focus:outline-none text-sm text-white placeholder-gray-500 px-4 py-3"
          />
          <button
            type="submit"
            disabled={state === "sending"}
            className="bg-red-600 hover:bg-red-700 disabled:opacity-60 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-6 py-3"
          >
            {state === "sending" ? "Subscribing…" : "Subscribe"}
          </button>
        </form>
      )}
      {error && <p className="text-red-400 text-sm mt-2" role="alert">{error}</p>}
    </div>
  );
}
