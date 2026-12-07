import React, { useEffect, useState } from 'react';
import { api } from './api.js';
import { LANGUAGES, byCode, HELPERS, PAID } from './languages.js';
import Highlighted from './Highlighted.jsx';

function Problem({ error }) {
  if (!error) return null;
  return (
    <div className="problem" role="alert">
      <b>{error.error}</b>
      {error.userGuidance ? <div>{error.userGuidance}</div> : null}
      <small>{error.code}</small>
    </div>
  );
}

function LanguagePicker({ value, onChange, id }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Language">
      {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name} - {l.native}</option>)}
    </select>
  );
}

function CheckText() {
  const [lang, setLang] = useState('kn');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [fixed, setFixed] = useState(null);

  const run = async () => {
    setBusy(true); setError(null); setFixed(null);
    const r = await api.spell(lang, text);
    setBusy(false);
    if (!r.ok) { setError(r.json); setResult(null); return; }
    setResult(r.json);
  };
  const proof = async (ai) => {
    setBusy(true); setError(null);
    const r = await api.proofread(lang, text, ai);
    setBusy(false);
    if (!r.ok) { setError(r.json); return; }
    setFixed(r.json);
  };
  const l = byCode(lang);
  return (
    <section aria-labelledby="h-check">
      <h2 id="h-check">Check text with the dictionary</h2>
      <label htmlFor="check-lang">Language</label>
      <LanguagePicker id="check-lang" value={lang} onChange={setLang} />
      <label htmlFor="check-text">Text</label>
      <textarea id="check-text" dir={l.rtl ? 'rtl' : 'ltr'} rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste or type text here" />
      <div className="row">
        <button onClick={run} disabled={busy || !text.trim()}>Check spelling</button>
        <button onClick={() => proof(true)} disabled={busy || !text.trim()} className="ghost">Proofread (dictionary + AI)</button>
      </div>
      <Problem error={error} />
      {result && (
        <div className="result">
          <p><b>{result.misspelled}</b> doubtful word(s) of {result.checked} checked - <b>{Math.round(result.hitRate * 100)}%</b> found in the dictionary.</p>
          <Highlighted text={text} issues={result.issues} />
          {result.issues.length > 0 && (
            <ul>
              {result.issues.slice(0, 30).map((i, k) => (
                <li key={k}><b>{i.word}</b>{i.suggestions.length ? ' → ' + i.suggestions.join(', ') : ' (no suggestion)'}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {fixed && (
        <div className="result" data-testid="proofread">
          <p>Source: <b>{fixed.source}</b>{fixed.note ? ' - ' + fixed.note : ''}</p>
          <pre className="corrected" dir={l.rtl ? 'rtl' : 'ltr'}>{fixed.corrected}</pre>
          <button className="ghost" onClick={() => { setText(fixed.corrected); setFixed(null); setResult(null); }}>Use the corrected text</button>
        </div>
      )}
    </section>
  );
}

function ReadPicture() {
  const [lang, setLang] = useState('kn');
  const [file, setFile] = useState(null);
  const [page, setPage] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [out, setOut] = useState(null);
  const isPdf = file && /pdf$/i.test(file.name);
  const run = async () => {
    setBusy(true); setError(null); setOut(null);
    const r = isPdf ? await api.ocrPdfPage(file, Math.max(1, parseInt(page, 10) || 1), byCode(lang).ocr + '+eng') : await api.ocrImage(file, byCode(lang).ocr + '+eng');
    setBusy(false);
    if (!r.ok) { setError(r.json); return; }
    setOut(r.json);
  };
  return (
    <section aria-labelledby="h-ocr">
      <h2 id="h-ocr">Read text from a picture or a PDF page</h2>
      <label htmlFor="ocr-lang">Language of the text</label>
      <LanguagePicker id="ocr-lang" value={lang} onChange={setLang} />
      <label htmlFor="ocr-file">Picture (PNG / JPEG) or PDF</label>
      <input id="ocr-file" type="file" accept="image/png,image/jpeg,application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
      {isPdf && (<><label htmlFor="ocr-page">Page</label><input id="ocr-page" type="number" min="1" value={page} onChange={(e) => setPage(e.target.value)} /></>)}
      <div className="row"><button onClick={run} disabled={busy || !file}>{busy ? 'Reading...' : 'Read it'}</button></div>
      <Problem error={error} />
      {out && (
        <div className="result" data-testid="ocr-result">
          <p>{out.characters ?? out.text.length} characters{out.dictionaryHitRate != null ? ' - ' + Math.round(out.dictionaryHitRate * 100) + '% found in the dictionary' : ''}</p>
          <pre className="corrected" dir={byCode(lang).rtl ? 'rtl' : 'ltr'}>{out.text}</pre>
        </div>
      )}
    </section>
  );
}

function Services() {
  const [state, setState] = useState({ loading: true });
  const load = async () => { setState({ loading: true }); const r = await api.status(); setState({ loading: false, r }); };
  useEffect(() => { load(); }, []);
  const s = state.r && state.r.ok ? state.r.json : null;
  const svc = s && s.status;
  return (
    <section aria-labelledby="h-svc">
      <h2 id="h-svc">Services</h2>
      <button className="ghost" onClick={load}>Refresh</button>
      {state.loading && <p>Checking...</p>}
      {!state.loading && !s && <Problem error={state.r && state.r.json} />}
      {s && s.available === false && (
        <div className="problem" role="alert"><b>{s.error || 'The language service is not running'}</b><div>{s.userGuidance}</div></div>
      )}
      {svc && (
        <ul className="badges">
          <li className="up">Language service: up</li>
          <li className={svc.ocr && svc.ocr.available ? 'up' : 'down'}>OCR (Tesseract): {svc.ocr && svc.ocr.available ? svc.ocr.languages.join(', ') : 'not installed'}</li>
          <li className={svc.ai && svc.ai.enabled ? 'up' : 'down'}>AI proofreading (Spring AI): {svc.ai && svc.ai.enabled ? 'on' : 'off'}</li>
          <li className={svc.rabbit && svc.rabbit.enabled ? 'up' : 'down'}>RabbitMQ workers: {svc.rabbit && svc.rabbit.enabled ? 'on' : 'off'}</li>
          {svc.dictionaries.map((d) => <li key={d.code} className={d.loaded ? 'up' : 'down'}>{d.name}: {d.loaded ? d.words.toLocaleString() + ' words' : 'loading...'}</li>)}
        </ul>
      )}
    </section>
  );
}

function Helpers() {
  const [lang, setLang] = useState('kn');
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
  };
  return (
    <section aria-labelledby="h-help">
      <h2 id="h-help">Online grammar helpers</h2>
      <p>These tools have no public interface, so they open in their own tab. Copy your text first, then paste it there.</p>
      <label htmlFor="help-lang">Language</label>
      <LanguagePicker id="help-lang" value={lang} onChange={setLang} />
      <label htmlFor="help-text">Text to take along</label>
      <textarea id="help-text" rows={4} value={text} onChange={(e) => { setText(e.target.value); setCopied(false); }} />
      <div className="row"><button onClick={copy} disabled={!text.trim()} className="ghost">{copied ? 'Copied' : 'Copy the text'}</button></div>
      <ul className="helpers">
        {HELPERS[lang].map((h) => (
          <li key={h.name}><a href={h.url} target="_blank" rel="noopener noreferrer" onClick={copy}>{h.name}</a> - {h.note}</li>
        ))}
        {PAID.map((h) => <li key={h.name}><a href={h.url} target="_blank" rel="noopener noreferrer">{h.name}</a> - {h.note}</li>)}
      </ul>
    </section>
  );
}

const TABS = [['check', 'Check text', CheckText], ['ocr', 'Read a picture', ReadPicture], ['svc', 'Services', Services], ['help', 'Grammar helpers', Helpers]];

export default function App() {
  const [tab, setTab] = useState('check');
  const Current = TABS.find((t) => t[0] === tab)[2];
  return (
    <main>
      <header>
        <h1>Language Workbench</h1>
        <p>Dictionary, picture reading and proofreading for ten languages - run by the Language Service microservice.</p>
        <a href="/">← Back to the reader</a>
      </header>
      <nav role="tablist" aria-label="Workbench">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'tab on' : 'tab'} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>
      <Current />
    </main>
  );
}
