const sleep = ms => new Promise(r => setTimeout(r, ms));

// Reads are retried while the free Render server wakes up (about a minute)
export async function api(path, { method = 'GET', body } = {}) {
  for (let attempt = 0; ; attempt++) {
    let res, data;
    try {
      res = await fetch(`/api${path}`, { method, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
      data = await res.json();
    } catch {
      if (method === 'GET' && attempt < 20) { await sleep(4000); continue; }
      throw new Error('Cannot reach the server. Wait a minute and try again.');
    }
    if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
    return data;
  }
}
