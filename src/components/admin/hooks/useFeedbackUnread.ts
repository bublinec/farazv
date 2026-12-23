"use client";

import { useEffect, useState } from "react";
import { readAdminJson } from "../admin-api";

/** Unread visitor messages, refreshed on focus and after an inbox change. */
export function useFeedbackUnread(enabled: boolean) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!enabled) return;

    let request: AbortController | null = null;

    async function refresh() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      try {
        const data = await readAdminJson(
          await fetch("/api/admin/feedback?summary=1", {
            cache: "no-store",
            signal: controller.signal
          })
        );
        if (!controller.signal.aborted)
          setCount(typeof data.unreadCount === "number" ? data.unreadCount : 0);
      } catch {
        if (!controller.signal.aborted) setCount(0);
      }
    }

    function update() {
      void refresh();
    }

    update();
    window.addEventListener("focus", update);
    window.addEventListener("feedback:changed", update);
    return () => {
      request?.abort();
      window.removeEventListener("focus", update);
      window.removeEventListener("feedback:changed", update);
    };
  }, [enabled]);

  return enabled ? count : 0;
}
