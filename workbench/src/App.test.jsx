import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import App from './App.jsx';
import { LANGUAGES, HELPERS } from './languages.js';

const json = (status, body) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
let calls;
beforeEach(() => { calls = []; });
const mockFetch = (routes) => vi.stubGlobal('fetch', vi.fn((url, init) => { calls.push({ url, init }); const f = routes[url]; return f ? f(init) : json(404, {}); }));

describe('Language Workbench', () => {
  it('has the ten project languages with their own script names and helpers for each', () => {
    expect(LANGUAGES.map((l) => l.code)).toEqual(['kn', 'ta', 'te', 'ml', 'ur', 'hi', 'mr', 'en', 'es', 'fr']);
    LANGUAGES.forEach((l) => expect(HELPERS[l.code].length).toBeGreaterThan(0));
    expect(HELPERS.fr.map((h) => h.name)).toContain('LanguageTool');
    expect(HELPERS.kn.map((h) => h.name)).toContain('Sariya');
  });

  it('checks spelling: marks the doubtful word, lists suggestions and shows the dictionary hit rate', async () => {
    mockFetch({ '/api/v1/lang/spell': () => json(200, { lang: 'en', tokens: 3, checked: 3, misspelled: 1, hitRate: 0.6667, truncated: false, issues: [{ word: 'teh', offset: 4, length: 3, suggestions: ['the', 'tea'] }] }) });
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByLabelText('Language'), 'en');
    await user.type(screen.getByLabelText('Text'), 'Say teh word');
    await user.click(screen.getByRole('button', { name: 'Check spelling' }));
    const box = await screen.findByTestId('highlighted');
    expect(box.querySelector('mark').textContent).toBe('teh');
    expect(box.querySelector('mark').title).toContain('the, tea');
    expect(screen.getByText(/67%/)).toBeInTheDocument();
    expect(JSON.parse(calls[0].init.body)).toMatchObject({ lang: 'en', text: 'Say teh word', suggestions: 4 });
  });

  it('proofreading shows the source and lets the corrected text be taken over', async () => {
    mockFetch({ '/api/v1/lang/proofread': () => json(200, { source: 'dictionary', corrected: 'Say the word', note: 'No AI model is configured; the dictionary suggestions are shown.' }) });
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText('Text'), 'Say teh word');
    await user.click(screen.getByRole('button', { name: /Proofread/ }));
    const box = await screen.findByTestId('proofread');
    expect(box).toHaveTextContent('dictionary'); expect(box).toHaveTextContent('Say the word');
    await user.click(screen.getByRole('button', { name: 'Use the corrected text' }));
    expect(screen.getByLabelText('Text')).toHaveValue('Say the word');
  });

  it('a service that is down gives a plain explanation, not a stack trace', async () => {
    mockFetch({ '/api/v1/lang/spell': () => json(503, { code: 'LANG_SERVICE_OFFLINE', error: 'The language service is not running', userGuidance: 'Start it with docker compose' }) });
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText('Text'), 'hello');
    await user.click(screen.getByRole('button', { name: 'Check spelling' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The language service is not running'); expect(alert).toHaveTextContent('Start it with docker compose');
  });

  it('a network failure is explained too', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText('Text'), 'hello');
    await user.click(screen.getByRole('button', { name: 'Check spelling' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be reached');
  });

  it('reads a picture: the language goes to the server as a Tesseract code and the text comes back', async () => {
    mockFetch({ '/api/v1/ocr/image': () => json(200, { text: 'ಕನ್ನಡ ಪಠ್ಯ', characters: 9, dictionaryHitRate: 0.9 }) });
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('tab', { name: 'Read a picture' }));
    await user.upload(screen.getByLabelText(/Picture/), new File(['png'], 'page.png', { type: 'image/png' }));
    await user.click(screen.getByRole('button', { name: 'Read it' }));
    const out = await screen.findByTestId('ocr-result');
    expect(out).toHaveTextContent('ಕನ್ನಡ ಪಠ್ಯ'); expect(out).toHaveTextContent('90%');
    expect(calls[0].init.body.get('lang')).toBe('kan+eng');
  });

  it('a PDF asks for a page number and uses the PDF-page endpoint', async () => {
    mockFetch({ '/api/v1/ocr/page': () => json(200, { page: 3, text: 'text', lang: 'tam' }) });
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('tab', { name: 'Read a picture' }));
    await user.selectOptions(screen.getByLabelText('Language'), 'ta');
    await user.upload(screen.getByLabelText(/Picture/), new File(['%PDF'], 'book.pdf', { type: 'application/pdf' }));
    const page = screen.getByLabelText('Page'); await user.clear(page); await user.type(page, '3');
    await user.click(screen.getByRole('button', { name: 'Read it' }));
    await screen.findByTestId('ocr-result');
    expect(calls[0].url).toBe('/api/v1/ocr/page'); expect(calls[0].init.body.get('page')).toBe('3'); expect(calls[0].init.body.get('lang')).toBe('tam+eng');
  });

  it('shows the state of the services: dictionaries, OCR, AI, RabbitMQ', async () => {
    mockFetch({ '/api/v1/lang/status': () => json(200, { available: true, status: { ocr: { available: true, languages: ['kan', 'eng'] }, ai: { enabled: false }, rabbit: { enabled: true }, dictionaries: [{ code: 'kn', name: 'Kannada', loaded: true, words: 61073 }, { code: 'ta', name: 'Tamil', loaded: false }] } }) });
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('tab', { name: 'Services' }));
    expect(await screen.findByText(/Kannada: 61,073 words/)).toBeInTheDocument();
    expect(screen.getByText(/OCR \(Tesseract\): kan, eng/)).toBeInTheDocument();
    expect(screen.getByText(/AI proofreading \(Spring AI\): off/)).toBeInTheDocument();
    expect(screen.getByText(/RabbitMQ workers: on/)).toBeInTheDocument();
    expect(screen.getByText(/Tamil: loading/)).toBeInTheDocument();
  });

  it('when the language service is offline the Services tab says how to start it', async () => {
    mockFetch({ '/api/v1/lang/status': () => json(200, { available: false, error: 'The language service is not running', userGuidance: 'Start it: docker compose up' }) });
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('tab', { name: 'Services' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Start it: docker compose up');
  });

  it('grammar helpers: per-language tools from the list, the text is copied for the user', async () => {
    const user = userEvent.setup();                                   // user-event installs its own clipboard: spy on it afterwards
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    render(<App />);
    await user.click(screen.getByRole('tab', { name: 'Grammar helpers' }));
    expect(screen.getByRole('link', { name: 'Sariya' })).toHaveAttribute('href', 'https://sariya.app');
    expect(screen.getByRole('link', { name: 'Kuraly' })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Language'), 'fr');
    expect(screen.getByRole('link', { name: 'LanguageTool' })).toHaveAttribute('target', '_blank');
    await user.type(screen.getByLabelText('Text to take along'), 'Bonjour');
    await user.click(screen.getByRole('button', { name: 'Copy the text' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('Bonjour'));
  });
});
