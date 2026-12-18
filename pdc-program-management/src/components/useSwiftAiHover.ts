import { useSession } from "next-auth/react";
import { useSyncExternalStore } from "react";

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  return () => window.removeEventListener("storage", notify);
}

export default function useSwiftAiHover() {
  const { data: session } = useSession();
  const account = session?.user?.email?.trim().toLowerCase();
  const key = "pdc.swift-ai.hover:" + account;

  const enabled = useSyncExternalStore(subscribe, () => {
    if (!account) return null;
    try {
      return localStorage.getItem(key) === "on";
    } catch {
      return false;
    }
  }, () => null);

  function toggle() {
    if (enabled === null) return false;
    try {
      localStorage.setItem(key, enabled ? "off" : "on");
      // Native storage events only reach the other tabs.
      window.dispatchEvent(new StorageEvent("storage", {key}));
      return true;
    } catch {
      return false;
    }
  }

  return { enabled, toggle };
}
