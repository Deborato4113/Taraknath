import { signIn } from "next-auth/react";
import { ensureAwake, waitForBackend } from "./wakeBackend";

// signIn() that waits for a sleeping backend instead of failing.
export async function signInAwake(provider: "credentials" | "firebase", details: Record<string, string>) {
  await ensureAwake();
  const res = await signIn(provider, { ...details, redirect: false });
  if (res?.error !== "BACKEND_WAKING") return res;
  await waitForBackend();
  return signIn(provider, { ...details, redirect: false });
}
