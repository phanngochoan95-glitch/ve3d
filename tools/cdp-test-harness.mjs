// Shared isolated Chrome runner. No fixed ports, user profiles, or repository screenshots.
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { makeStaticHandler } from './serve-static.mjs';

export function testOptions() {
  const option = name => process.argv.find(a => a.startsWith('--' + name + '='))?.slice(name.length + 3);
  return {
    root: path.resolve(option('root') || process.env.SOLAR3D_ROOT || fileURLToPath(new URL('..', import.meta.url))),
    url: option('url'),
    output: option('output'),
  };
}

function findChrome() {
  const candidates = [process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  const chrome = candidates.find(p => p && existsSync(p));
  if (!chrome) throw new Error('Chrome not found. Set CHROME_PATH to its executable.');
  return chrome;
}

export async function createHarness(options = {}) {
  const config = { ...testOptions(), ...options };
  const outputDir = config.output ? path.resolve(config.output) : await fs.mkdtemp(path.join(os.tmpdir(), 'solar3d-results-'));
  await fs.mkdir(outputDir, { recursive: true });
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'solar3d-test-'));
  const runtimeErrors = [];
  let server, chrome, ws, spawnError, stderr = '', nextId = 1, closing = false;
  const pending = new Map();
  const executionContexts = new Map();
  const timeoutMs = config.commandTimeoutMs || 20000;
  const cleanup = async () => {
    if (closing) return;
    closing = true;
    for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error('Chrome session closed')); }
    pending.clear();
    if (ws) { try { ws.send(JSON.stringify({ id: nextId++, method: 'Browser.close' })); } catch {} ws.close(); }
    if (chrome && chrome.exitCode === null) {
      await Promise.race([new Promise(resolve => chrome.once('exit', resolve)), sleep(1200)]);
      if (chrome.exitCode === null) chrome.kill();
    }
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    // Only remove the unique profile created above, never a user's Chrome profile.
    if (path.dirname(path.resolve(profile)) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith('solar3d-test-')) {
      await fs.rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 }).catch(() => {});
    }
  };
  try {
    let url = config.url;
    if (!url) {
      server = http.createServer(makeStaticHandler(config.root));
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
      url = 'http://127.0.0.1:' + server.address().port + '/';
    }
    chrome = spawn(findChrome(), ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
      '--window-size=1360,920', '--disable-gpu', '--no-first-run', '--no-default-browser-check', config.initScript ? 'about:blank' : url],
    { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    chrome.on('error', e => { spawnError = e; });
    chrome.stderr.on('data', b => { stderr = (stderr + b.toString()).slice(-4000); });
    let endpoint;
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      if (chrome.exitCode !== null) throw new Error('Chrome exited before startup: ' + stderr);
      try {
        const port = Number((await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0]);
        if (port > 0) { endpoint = 'http://127.0.0.1:' + port; break; }
      } catch {}
      await sleep(150);
    }
    if (!endpoint) throw new Error('Chrome startup timed out: ' + stderr);
    let target;
    while (Date.now() < deadline && !target) {
      const pages = await (await fetch(endpoint + '/json/list', { signal: AbortSignal.timeout(2500) })).json();
      target = pages.find(t => t.type === 'page' && (config.initScript || t.url !== 'about:blank'));
      if (!target) await sleep(150);
    }
    if (!target) throw new Error('Chrome page target not found');
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP WebSocket open timed out')), 10000);
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('CDP WebSocket failed')); }, { once: true });
    });
    ws.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.executionContextCreated') {
        const context = message.params.context;
        executionContexts.set((message.sessionId || '') + ':' + context.id, { contextId: context.id,
          frameId: context.auxData?.frameId, isDefault: context.auxData?.isDefault, sessionId: message.sessionId });
      }
      if (message.method === 'Runtime.executionContextDestroyed') executionContexts.delete((message.sessionId || '') + ':' + message.params.executionContextId);
      if (message.method === 'Runtime.executionContextsCleared') {
        for (const [key, context] of executionContexts) if (context.sessionId === message.sessionId) executionContexts.delete(key);
      }
      if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      const request = pending.get(message.id);
      if (!request) return;
      pending.delete(message.id); clearTimeout(request.timer);
      if (message.error) request.reject(new Error('CDP: ' + message.error.message));
      else request.resolve(message);
    });
    ws.addEventListener('close', () => {
      for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error('CDP connection closed')); }
      pending.clear();
    });
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      try { ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); } catch (e) { clearTimeout(timer); pending.delete(id); reject(e); }
    });
    const evalJs = async (expression, sessionId, contextId) => {
      const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, ...(contextId ? { contextId } : {}) }, sessionId);
      const result = response.result;
      if (result.exceptionDetails) throw new Error('Page evaluation: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text));
      return result.result.value;
    };
    const evalJson = async (expression, sessionId) => {
      const value = await evalJs(expression, sessionId);
      if (typeof value !== 'string') throw new Error('Expected JSON string from: ' + expression.slice(0, 100));
      return JSON.parse(value);
    };
    await send('Page.enable'); await send('Runtime.enable');
    if (config.initScript) {
      await send('Page.addScriptToEvaluateOnNewDocument', { source: config.initScript });
      await send('Page.navigate', { url });
    }
    const readyDeadline = Date.now() + 30000;
    let ready = false;
    while (Date.now() < readyDeadline) {
      if (await evalJs(config.readyExpression || 'typeof window.__solar !== "undefined" && !!window.__solar.state')) { ready = true; break; }
      await sleep(150);
    }
    if (!ready) throw new Error('Application startup timed out: ' + runtimeErrors.join('\n'));
    const artifact = async (name, value) => {
      if (name !== path.basename(name)) throw new Error('Artifact name must be a filename');
      const file = path.join(outputDir, name);
      await fs.writeFile(file, value);
      return file;
    };
    const shot = async name => {
      const response = await send('Page.captureScreenshot', { format: 'png' });
      return artifact(name, Buffer.from(response.result.data, 'base64'));
    };
    const displayUrl = new URL(url);
    console.log('Test URL: ' + displayUrl.origin + displayUrl.pathname + (displayUrl.hash.startsWith('#/') ? displayUrl.hash.split('?')[0] : '') + '\nArtifacts: ' + outputDir);
    const attachTarget = async targetId => {
      const response = await send('Target.attachToTarget', { targetId, flatten: true });
      const sessionId = response.result.sessionId;
      await send('Runtime.enable', {}, sessionId);
      return { sessionId, send: (method, params) => send(method, params, sessionId),
        evalJs: expression => evalJs(expression, sessionId), evalJson: expression => evalJson(expression, sessionId) };
    };
    const frameClient = frameId => {
      const context = [...executionContexts.values()].find(c => c.frameId === frameId && c.isDefault);
      return context ? { evalJs: expression => evalJs(expression, context.sessionId, context.contextId) } : null;
    };
    return { send, evalJs, evalJson, attachTarget, frameClient, shot, artifact, runtimeErrors, cleanup, outputDir, url };
  } catch (e) { await cleanup(); throw e; }
}
