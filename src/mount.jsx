import React, { useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import anime from 'animejs';

window.anime = anime;
// API 使用当前文档的课件目录，保留教师挂载前缀。
// Vite BASE_URL 继续只负责构建资源的地址。
const lessonDirectory = new URL(window.location.href);
lessonDirectory.search = '';
lessonDirectory.hash = '';
if (/\/(?:index|game-friction|game-coulomb)\.html$/.test(lessonDirectory.pathname)) {
  lessonDirectory.pathname = lessonDirectory.pathname.slice(0, lessonDirectory.pathname.lastIndexOf('/') + 1);
} else if (!lessonDirectory.pathname.endsWith('/')) {
  lessonDirectory.pathname += '/';
}
window.GEWU_BASE = lessonDirectory.pathname;
try { localStorage.removeItem('gewu-ai'); } catch (_) { /* Storage may be unavailable. */ }

const nativeFetch = window.fetch.bind(window);
const sessionURL = new URL('api/session', lessonDirectory);
const feedbackURL = new URL('api/feedback', lessonDirectory);
let student = null;
let generation = 0;
let snapshotKey;
let sessionReady = Promise.resolve(null);
let sessionController;
const modelControllers = new Set();

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  return value;
}

function confirmIdentity() {
  const current = ++generation;
  student = null;
  sessionController?.abort();
  for (const controller of modelControllers) controller.abort();
  modelControllers.clear();
  sessionController = new AbortController();
  sessionReady = nativeFetch(sessionURL, { credentials: 'same-origin', cache: 'no-store', signal: sessionController.signal })
    .then(response => response.ok ? response.json() : null)
    .then(value => {
      if (current === generation) student = value?.student ?? null;
      return current === generation ? student : null;
    })
    .catch(() => null);
  return sessionReady;
}

function requestLogin() {
  window.frameElement?.dispatchEvent(new CustomEvent('rdfz:lesson-identity'));
}

window.addEventListener('message', event => {
  if (event.source !== window.parent || event.origin !== location.origin || event.data?.type !== 'rdfz:lesson-identity-changed') return;
  const key = JSON.stringify(stable(event.data.student ?? null));
  if (key === snapshotKey) return;
  snapshotKey = key;
  confirmIdentity();
});

window.GEWUIdentity = {
  requestLogin,
  confirmIdentity,
  getStudent: () => student ? structuredClone(student) : null
};
confirmIdentity();

window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  if (url.href !== feedbackURL.href) return nativeFetch(input, init);
  let pending;
  do { pending = sessionReady; await pending; } while (pending !== sessionReady);
  if (!student) {
    requestLogin();
    return new Response(null, { status: 401 });
  }
  const current = generation;
  const controller = new AbortController();
  const callerSignal = init?.signal || (input instanceof Request ? input.signal : null);
  const abort = () => controller.abort();
  if (callerSignal?.aborted) controller.abort();
  callerSignal?.addEventListener('abort', abort, { once: true });
  modelControllers.add(controller);
  try {
    const response = await nativeFetch(input, { ...init, signal: controller.signal });
    const body = await response.arrayBuffer();
    if (current !== generation) return new Response(null, { status: 409 });
    if (response.status === 401) student = null;
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  } finally {
    modelControllers.delete(controller);
    callerSignal?.removeEventListener('abort', abort);
  }
};

function Lesson({ html, script }) {
  useLayoutEffect(() => {
    const element = document.createElement('script');
    element.textContent = script;
    document.body.appendChild(element);
    return () => element.remove();
  }, [script]);
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

export function mount(html, script) {
  createRoot(document.getElementById('root')).render(<Lesson html={html} script={script} />);
}
