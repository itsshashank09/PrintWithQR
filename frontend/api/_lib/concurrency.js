// Preserve input order and drain in-flight work before returning an error.
// This keeps retries from racing uploads/validation from the previous attempt.
export async function mapWithConcurrency(items, concurrency, task) {
  const results = new Array(items.length);
  let next = 0, failure;
  async function worker() {
    while (!failure && next < items.length) {
      const index = next++;
      try { results[index] = await task(items[index], index); }
      catch (error) { failure ||= error; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  if (failure) throw failure;
  return results;
}
