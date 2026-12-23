"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { watchParishRefresh } from "@/lib/parish-refresh";

/** Date-derived labels and visibility must change even without a content publish. */
export function DateRefresh() {
  const router = useRouter();

  useEffect(
    () => watchParishRefresh(document, () => router.refresh()),
    [router]
  );

  return null;
}
