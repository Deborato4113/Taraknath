"use client";

import { useEffect, useSyncExternalStore } from "react";
import { AWAKE_FOR_MS, installFetchRecovery, isAwake, isWaiting, subscribe, wakeBackend } from "../lib/wakeBackend";

// Runs as soon as this file loads, before any page starts fetching.
installFetchRecovery();

// Wakes the backend when someone opens the site, keeps it awake while they
// are looking at it, and shows a notice if they have to wait for it.
export default function BackendWaker() {
  const waiting = useSyncExternalStore(subscribe, isWaiting, () => false);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible" && !isAwake()) wakeBackend();
    };
    check();
    const timer = setInterval(check, AWAKE_FOR_MS / 10);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  return (
    <div role="status" className="fixed top-4 inset-x-0 z-[100] flex justify-center px-4 pointer-events-none">
      {waiting && (
        <p className="flex items-center gap-3 bg-gray-900 text-white text-sm px-5 py-3 shadow-lg">
          <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" aria-hidden="true" />
          Starting our server. This can take up to a minute…
        </p>
      )}
    </div>
  );
}
