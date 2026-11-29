export const analysisPollIntervalMs = 5000;

type AnalysisPollerOptions = {
  poll: () => void;
  intervalMs?: number;
  schedule?: (callback: () => void, delay: number) => ReturnType<typeof setInterval>;
  cancel?: (timer: ReturnType<typeof setInterval>) => void;
};

export function createAnalysisPoller({
  poll,
  intervalMs = analysisPollIntervalMs,
  schedule = (callback, delay) => setInterval(callback, delay),
  cancel = (timer) => clearInterval(timer),
}: AnalysisPollerOptions) {
  let timer: ReturnType<typeof setInterval> | null = null;
  let disposed = false;

  function setEnabled(enabled: boolean) {
    if (disposed) return;
    if (!enabled) {
      if (timer !== null) cancel(timer);
      timer = null;
      return;
    }
    if (timer === null) timer = schedule(poll, intervalMs);
  }

  function dispose() {
    if (timer !== null) cancel(timer);
    timer = null;
    disposed = true;
  }

  return { setEnabled, dispose };
}
