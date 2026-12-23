import { getNextParishRefresh } from "./calendar";

const staleAfterMs = 5 * 60_000;

export function watchParishRefresh(
  page: EventTarget & { readonly hidden: boolean },
  refresh: () => void
) {
  let nextChange = getNextParishRefresh().getTime();
  let hiddenSince: number | undefined;
  let timer: ReturnType<typeof setTimeout>;

  function update() {
    clearTimeout(timer);
    const now = Date.now();

    // Keep the original deadline so a suspended tab catches up once on return.
    if (page.hidden) {
      hiddenSince ??= now;
      return;
    }

    const stale =
      hiddenSince !== undefined && now - hiddenSince >= staleAfterMs;
    hiddenSince = undefined;

    if (now >= nextChange || stale) {
      nextChange = getNextParishRefresh(new Date(now)).getTime();
      refresh();
    }
    timer = setTimeout(update, nextChange - now + 150);
  }

  update();
  page.addEventListener("visibilitychange", update);
  return () => {
    clearTimeout(timer);
    page.removeEventListener("visibilitychange", update);
  };
}
