const base = '/api/document-tools';
const activeJobs = new Map();

async function request(path, { token, ...init } = {}) {
  const response = await fetch(base + path, { credentials: 'same-origin', ...init, headers: { ...(token ? { 'X-Job-Token': token } : {}), ...init.headers } });
  if (!response.ok) {
    let detail;
    try { detail = (await response.json()).detail; } catch { /* use safe fallback */ }
    throw new Error(typeof detail === 'string' ? detail.slice(0, 300) : 'The processing service is not available.');
  }
  return response;
}

export async function connectTools(signal) {
  await request('/session', { method: 'POST', signal });
  return (await request('/capabilities', { signal })).json();
}

function uploadFile(job, index, file, signal, progress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    xhr.open('PUT', `${base}/jobs/${job.id}/files/${index}`);
    xhr.setRequestHeader('X-Job-Token', job.accessToken);
    xhr.upload.onprogress = event => progress(index, Math.min(file.size, event.loaded));
    const done = callback => { signal.removeEventListener('abort', abort); callback(); };
    xhr.onload = () => done(() => {
      if (xhr.status >= 200 && xhr.status < 300) { progress(index, file.size); resolve(); }
      else { let message; try { message = JSON.parse(xhr.responseText).detail; } catch {} reject(new Error(typeof message === 'string' ? message : 'Upload failed. Try again.')); }
    });
    xhr.onerror = () => done(() => reject(new Error('Upload interrupted. Check your connection and try again.')));
    xhr.onabort = () => done(() => reject(new DOMException('Cancelled', 'AbortError')));
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) return done(() => reject(new DOMException('Cancelled', 'AbortError')));
    xhr.send(file);
  });
}

export async function executeTool({ toolId, files, options, signal, onProgress = () => {} }) {
  const job = await (await request('/jobs', { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: toolId, files: files.map(file => ({ name: file.name, size: file.size })), options }) })).json();
  const abort = new AbortController();
  const cancel = () => abort.abort();
  signal.addEventListener('abort', cancel, { once: true });
  if (signal.aborted) abort.abort();
  const sent = new Array(files.length).fill(0);
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  let completed = 0;
  const progress = (index, bytes) => { sent[index] = Math.max(sent[index], bytes); onProgress({ phase: 'uploading', completed, total: files.length, sent: sent.reduce((sum, value) => sum + value, 0), totalBytes }); };
  try {
    let next = 0;
    const uploads = await Promise.allSettled(Array.from({ length: Math.min(2, files.length) }, async () => {
      while (next < files.length && !abort.signal.aborted) {
        const index = next++;
        try { await uploadFile(job, index, files[index], abort.signal, progress); completed++; progress(index, files[index].size); }
        catch (error) { abort.abort(); throw error; }
      }
    }));
    const failure = uploads.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
    let state = await (await request(`/jobs/${job.id}/run`, { method: 'POST', token: job.accessToken, signal: abort.signal })).json();
    while (['queued', 'processing'].includes(state.status)) {
      onProgress({ phase: state.status, completed, total: files.length, sent: totalBytes, totalBytes });
      await new Promise((resolve, reject) => { const stop = () => { clearTimeout(timer); reject(new DOMException('Cancelled', 'AbortError')); }; const timer = setTimeout(() => { abort.signal.removeEventListener('abort', stop); resolve(); }, 500); abort.signal.addEventListener('abort', stop, { once: true }); if (abort.signal.aborted) stop(); });
      state = await (await request(`/jobs/${job.id}`, { token: job.accessToken, signal: abort.signal })).json();
    }
    if (state.status !== 'completed' || !state.outputs?.length) throw new Error(state.error || 'No completed result was returned.');
    activeJobs.set(job.id, { token: job.accessToken, outputs: state.outputs, expiresAt: state.expiresAt });
    return { id: job.id, name: state.outputs[0].name, bytes: state.outputs.reduce((sum, output) => sum + output.bytes, 0), status: 'Completed', outputs: state.outputs, expiresAt: state.expiresAt };
  } catch (error) {
    await request(`/jobs/${job.id}`, { method: 'DELETE', token: job.accessToken, signal: AbortSignal.timeout(5000) }).catch(() => {});
    throw error;
  } finally { signal.removeEventListener('abort', cancel); }
}

export async function downloadToolResult(record, outputIndex) {
  const job = activeJobs.get(record.id);
  if (!job || Date.now() >= job.expiresAt * 1000) throw new Error('This result expired. Process the document again.');
  const outputs = outputIndex == null ? job.outputs : job.outputs.filter(output => output.index === outputIndex);
  if (!outputs.length) throw new Error('This result file is not available.');
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, outputs.length) }, async () => {
    while (next < outputs.length) {
      const output = outputs[next++];
      const blob = await (await request(`/jobs/${record.id}/outputs/${output.index}`, { token: job.token })).blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = output.name; document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  }));
}

export async function deleteToolResult(record) {
  const job = activeJobs.get(record.id);
  if (job) await request(`/jobs/${record.id}`, { method: 'DELETE', token: job.token });
  activeJobs.delete(record.id);
}
