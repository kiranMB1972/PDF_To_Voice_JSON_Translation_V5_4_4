// One place for every call. Each returns {ok, status, json}; failures always have {code, error, userGuidance} (never a raw exception).
async function call(url, init) {
  try {
    const res = await fetch(url, init);
    let json = null;
    try { json = await res.json(); } catch { /* not JSON */ }
    if (res.ok) return { ok: true, status: res.status, json };
    return { ok: false, status: res.status, json: json && json.code ? json : { code: 'HTTP_' + res.status, error: (json && json.error) || 'The server answered HTTP ' + res.status, userGuidance: 'Try again.' } };
  } catch {
    return { ok: false, status: 0, json: { code: 'NETWORK', error: 'The server could not be reached.', userGuidance: 'Check that the application is running and the internet is on.' } };
  }
}

const post = (url, body) => call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const api = {
  status: () => call('/api/v1/lang/status'),
  spell: (lang, text) => post('/api/v1/lang/spell', { lang, text, suggestions: 4 }),
  proofread: (lang, text, ai) => post('/api/v1/lang/proofread', { lang, text, ai }),
  ocrImage: (file, lang) => { const fd = new FormData(); fd.append('file', file); fd.append('lang', lang); return call('/api/v1/ocr/image', { method: 'POST', body: fd }); },
  ocrPdfPage: (file, page, lang) => { const fd = new FormData(); fd.append('file', file); fd.append('page', String(page)); fd.append('lang', lang); return call('/api/v1/ocr/page', { method: 'POST', body: fd }); }
};
