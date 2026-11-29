export function singleFlight<TArgs extends unknown[], TResult>(
  task: (...args: TArgs) => Promise<TResult>,
): (...args: TArgs) => Promise<TResult> {
  let pending: Promise<TResult> | null = null;
  return (...args: TArgs) => {
    if (pending) return pending;
    pending = Promise.resolve().then(() => task(...args)).finally(() => { pending = null; });
    return pending;
  };
}
