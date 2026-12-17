/**
 * The queue of the writes of a datastore and of the memory adapter.
 *
 * This queue is local, because no shared package has it. `@mark1russell7/service` 0.13.9 has no lock, and its pools do not fit:
 * - `workerPool` with one worker gives the results on one channel, and not to the caller of each task. It also starts each task in the context of the worker, so the task loses the trace of its caller.
 * - `preemptivePool` with a maximum of 1 stops the task before the new task.
 *
 * When a shared package gets such a queue for browsers and Node.js, use it here and remove this file.
 */

/** This function makes a queue: each task starts after the end of the task before it. A task that fails does not stop the queue. */
export function serial(): <T>(task: () => Promise<T>) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve();
  return (task) => {
    const run = last.then(task);
    last = run.catch(() => undefined);
    return run;
  };
}
