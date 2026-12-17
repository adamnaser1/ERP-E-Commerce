"use client";
import Script from "next/script";
import { useEffect, useRef } from "react";

/**
 * Cloudflare Turnstile widget.
 * Renders when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set; otherwise renders nothing (dev bypass).
 *
 * Usage:
 *   <TurnstileWidget onToken={(t) => setToken(t)} />
 *   Then include the token in your server action call.
 */

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          "error-callback": () => void;
          "expired-callback": () => void;
          theme?: "light" | "dark" | "auto";
          size?: "normal" | "compact";
        }
      ) => string;
      reset: (widgetId: string) => void;
    };
    _turnstileCallbacks?: Array<() => void>;
  }
}

interface Props {
  onToken: (token: string | null) => void;
  theme?: "light" | "dark" | "auto";
}

export function TurnstileWidget({ onToken, theme = "auto" }: Props) {
  const configuredSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  // In localhost development, use Cloudflare's official dummy test sitekey
  // (1x00000000000000000000AA) which always succeeds and avoids 110200 domain mismatch errors.
  const isLocal =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  const siteKey = isLocal ? "1x00000000000000000000AA" : configuredSiteKey;

  useEffect(() => {
    if (!siteKey || !containerRef.current) return;

    if (isLocal) {
      onToken("dev-localhost-bypass");
    }

    function renderWidget() {
      if (!containerRef.current || !window.turnstile) return;
      try {
        if (widgetIdRef.current) {
          try {
            window.turnstile.reset(widgetIdRef.current);
          } catch {
            // ignore
          }
        }
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey!,
          callback: (token: string) => onToken(token),
          "error-callback": () => {
            if (isLocal) {
              console.warn("[Turnstile] Localhost bypass activated due to widget error.");
              onToken("dev-localhost-bypass");
            } else {
              onToken(null);
            }
          },
          "expired-callback": () => {
            if (isLocal) {
              onToken("dev-localhost-bypass");
            } else {
              onToken(null);
            }
          },
          theme,
          size: "normal",
        });
      } catch (err) {
        console.warn("Turnstile render error:", err);
        if (isLocal) {
          onToken("dev-localhost-bypass");
        }
      }
    }

    if (window.turnstile) {
      renderWidget();
    } else {
      window._turnstileCallbacks = window._turnstileCallbacks ?? [];
      window._turnstileCallbacks.push(renderWidget);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteKey]);

  if (!siteKey) {
    // Dev mode: return a hidden input so server actions get an empty token (bypassed server-side)
    return <input type="hidden" name="cf-turnstile-response" value="" />;
  }

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js"
        strategy="lazyOnload"
        onLoad={() => {
          window._turnstileCallbacks?.forEach((cb) => cb());
          window._turnstileCallbacks = [];
        }}
      />
      <div ref={containerRef} />
    </>
  );
}

