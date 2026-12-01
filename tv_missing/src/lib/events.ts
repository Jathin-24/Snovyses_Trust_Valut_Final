"use client";

import { useEffect, useRef } from "react";

/** Custom drag payload name used only inside the TrustVault UI. */
export const DRAG_TYPE = "application/x-trustvault-document-id";

type Listener = (event: Event) => void;

/** Dispatch a same-tab UI refresh event. This is not an authorization mechanism. */
export function emit(name: "tv:folders-changed" | "tv:documents-changed"): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(name));
}

/** Subscribe to a same-tab UI event and keep the latest callback without resubscribing. */
export function useOn(name: "tv:folders-changed" | "tv:documents-changed", callback: () => void): void {
  const callbackRef = useRef(callback);
  useEffect(() => { callbackRef.current = callback; }, [callback]);
  useEffect(() => {
    const listener: Listener = () => callbackRef.current();
    window.addEventListener(name, listener);
    return () => window.removeEventListener(name, listener);
  }, [name]);
}
