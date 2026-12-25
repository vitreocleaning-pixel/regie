import { processDuePublications } from "./publish";

type GlobalScheduler = typeof globalThis & { __regieScheduler?: boolean; __regieSchedulerBusy?: boolean };

export function startScheduler() {
  const globalScheduler = globalThis as GlobalScheduler;
  if (globalScheduler.__regieScheduler) return;
  globalScheduler.__regieScheduler = true;
  setInterval(() => {
    if (globalScheduler.__regieSchedulerBusy) return;
    globalScheduler.__regieSchedulerBusy = true;
    void processDuePublications(null).finally(() => {
      globalScheduler.__regieSchedulerBusy = false;
    });
  }, 60_000);
}
