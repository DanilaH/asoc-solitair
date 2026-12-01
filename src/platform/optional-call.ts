/** A deadline limits the caller's wait. The bridge call keeps its slot until it settles. */
export function singleFlight<T>(start: () => Promise<T>) {
  let pending: Promise<T> | undefined;
  return () => pending ??= Promise.resolve().then(start).finally(() => { pending = undefined; });
}

export async function withinDeadline<T>(pending: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([pending, new Promise<undefined>(resolve => {
      timer = setTimeout(() => resolve(undefined), ms);
    })]);
  } finally { clearTimeout(timer); }
}
