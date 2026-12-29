"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";

// App-wide toast notifications — small messages that slide in at the corner
// and disappear on their own, like "Added to cart" on Amazon/Flipkart.
//
//   const toast = useToast();
//   toast.success("Added to cart", { action: { label: "View cart", href: "/cart" } });
//   toast.error("Couldn't add to cart");
//   toast.info("Removed from cart");

type ToastType = "success" | "error" | "info";

interface ToastOptions {
  action?: { label: string; href: string };
  duration?: number; // milliseconds
}

interface Toast {
  id: number;
  type: ToastType;
  message: string;
  action?: ToastOptions["action"];
}

interface ToastApi {
  success: (message: string, opts?: ToastOptions) => number;
  error: (message: string, opts?: ToastOptions) => number;
  info: (message: string, opts?: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const MAX_VISIBLE = 3;

const STYLES: Record<ToastType, { Icon: LucideIcon; bar: string; icon: string }> = {
  success: { Icon: CheckCircle2, bar: "border-l-green-600", icon: "text-green-600" },
  error: { Icon: AlertCircle, bar: "border-l-red-600", icon: "text-red-600" },
  info: { Icon: Info, bar: "border-l-blue-800", icon: "text-blue-800" },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (type: ToastType, message: string, { action, duration = type === "error" ? 6000 : 4000 }: ToastOptions = {}) => {
      const id = ++nextId.current;
      // Keep only the newest few so a burst of clicks can't bury the page
      setToasts((list) => [...list.slice(-(MAX_VISIBLE - 1)), { id, type, message, action }]);
      timers.current.set(id, setTimeout(() => dismiss(id), duration));
      return id;
    },
    [dismiss]
  );

  // Clear any pending timers if the provider ever unmounts
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((t) => clearTimeout(t));
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (message, opts) => push("success", message, opts),
      error: (message, opts) => push("error", message, opts),
      info: (message, opts) => push("info", message, opts),
      dismiss,
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="fixed z-[100] bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 flex flex-col items-stretch sm:items-end gap-2 pointer-events-none"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const [shown, setShown] = useState(false);
  const { Icon, bar, icon } = STYLES[toast.type] || STYLES.info;

  // Mount hidden, then flip to visible on the next frame so the CSS
  // transition actually runs (slide up + fade in).
  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      role={toast.type === "error" ? "alert" : "status"}
      className={`pointer-events-auto w-full sm:w-auto sm:min-w-[280px] sm:max-w-sm flex items-start gap-3 bg-white border border-gray-200 border-l-4 ${bar} shadow-lg px-4 py-3 transition-all duration-300 ${
        shown ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
      }`}
    >
      <Icon size={18} className={`${icon} flex-shrink-0 mt-0.5`} />
      <p className="flex-1 text-sm text-gray-800 leading-snug">{toast.message}</p>
      {toast.action && (
        <Link
          href={toast.action.href}
          onClick={onDismiss}
          className="text-xs font-semibold tracking-widest uppercase text-blue-800 hover:underline whitespace-nowrap mt-0.5"
        >
          {toast.action.label}
        </Link>
      )}
      <button onClick={onDismiss} aria-label="Dismiss" className="text-gray-400 hover:text-gray-700 mt-0.5">
        <X size={15} />
      </button>
    </div>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
