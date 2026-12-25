"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { detectSource, rememberSource } from "@/lib/visitSource";

/** Notes when a visit comes from Instagram or Facebook (see lib/visitSource). Renders nothing. */
export default function SourceTracker() {
  const path = usePathname();
  useEffect(() => {
    const s = detectSource(new URL(location.href), document.referrer, navigator.userAgent);
    if (s) rememberSource(s);
  }, [path]);
  return null;
}
