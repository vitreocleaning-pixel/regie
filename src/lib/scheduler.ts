import { processDuePublications } from "./publish";

type GlobalScheduler = typeof globalThis & { __pubnevoScheduler?: boolean; __pubnevoSchedulerBusy?: boolean };

export function startScheduler() {
  const globalScheduler = globalThis as GlobalScheduler;
  if (globalScheduler.__pubnevoScheduler) return;
  globalScheduler.__pubnevoScheduler = true;
  setInterval(() => {
    if (globalScheduler.__pubnevoSchedulerBusy) return;
    globalScheduler.__pubnevoSchedulerBusy = true;
    void processDuePublications(null).finally(() => {
      globalScheduler.__pubnevoSchedulerBusy = false;
    });
  }, 60_000);
}
