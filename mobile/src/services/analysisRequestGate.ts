export function createAnalysisRequestGate() {
  let inFlight = false;
  return {
    async run(work: () => Promise<boolean>): Promise<boolean> {
      if (inFlight) return false;
      inFlight = true;
      try {
        return await work();
      } finally {
        inFlight = false;
      }
    },
  };
}
