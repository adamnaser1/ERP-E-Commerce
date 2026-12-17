"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "@/i18n/navigation";

export function getOrCreateSessionId(): string {
  if (typeof window === "undefined") return "";
  try {
    let sid = window.localStorage.getItem("fa_analytics_sid");
    if (!sid) {
      sid = "s_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      window.localStorage.setItem("fa_analytics_sid", sid);
    }
    return sid;
  } catch {
    return "s_anon_" + Math.random().toString(36).slice(2, 10);
  }
}

export function sendAnalyticsEvent({
  tenantId,
  eventType,
  path,
  productId,
  referrer,
  genderTarget,
  metadata,
}: {
  tenantId: string;
  eventType:
    | "page_view"
    | "product_view"
    | "product_click"
    | "add_to_cart"
    | "checkout_start"
    | "order_placed"
    | "wishlist_add"
    | "wishlist_remove"
    | "page_duration";
  path?: string;
  productId?: string | null;
  referrer?: string | null;
  genderTarget?: "women" | "men" | "kids" | "unisex" | null;
  metadata?: Record<string, unknown>;
}) {
  if (typeof window === "undefined") return;

  const sessionId = getOrCreateSessionId();
  const currentPath = path || window.location.pathname;
  const currentReferrer = referrer !== undefined ? referrer : document.referrer || null;

  let inferredGender = genderTarget;
  if (!inferredGender) {
    const p = currentPath.toLowerCase();
    if (p.includes("femme") || p.includes("women") || p.includes("robe") || p.includes("jupe")) {
      inferredGender = "women";
    } else if (p.includes("homme") || p.includes("men") || p.includes("costume")) {
      inferredGender = "men";
    } else if (p.includes("enfant") || p.includes("kid") || p.includes("bebe")) {
      inferredGender = "kids";
    }
  }

  const payload = JSON.stringify({
    tenantId,
    sessionId,
    eventType,
    path: currentPath,
    productId,
    referrer: currentReferrer,
    genderTarget: inferredGender,
    metadata,
  });

  if (typeof navigator !== "undefined" && navigator.sendBeacon) {
    const blob = new Blob([payload], { type: "application/json" });
    navigator.sendBeacon("/api/analytics/collect", blob);
  } else {
    fetch("/api/analytics/collect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  }
}

export function AnalyticsTracker({ tenantId }: { tenantId: string }) {
  const pathname = usePathname();
  const startRef = useRef<number>(Date.now());
  const lastPathRef = useRef<string>("");

  useEffect(() => {
    const currentFull = typeof window !== "undefined" ? window.location.pathname : pathname;
    startRef.current = Date.now();
    lastPathRef.current = currentFull;

    // 1. Dispatch page_view on every route change
    sendAnalyticsEvent({
      tenantId,
      eventType: "page_view",
      path: currentFull,
    });

    const flushDuration = () => {
      const elapsedSec = Math.round((Date.now() - startRef.current) / 1000);
      if (elapsedSec >= 2 && elapsedSec <= 3600) {
        sendAnalyticsEvent({
          tenantId,
          eventType: "page_duration",
          path: lastPathRef.current,
          metadata: { duration_sec: elapsedSec },
        });
        startRef.current = Date.now();
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushDuration();
      } else {
        startRef.current = Date.now();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", flushDuration);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", flushDuration);
      flushDuration();
    };
  }, [pathname, tenantId]);

  return null;
}
