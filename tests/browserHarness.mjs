import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

export function findBrowserExecutable() {
  const candidates = [
    process.env.PIPETOOLS_BROWSER_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) || null;
}

export function startStaticServer(root=repoRoot, handleRequest) {
  root=path.resolve(root);
  const failedRequests = [];
  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url, 'http://127.0.0.1');
      if(handleRequest&&await handleRequest(reqUrl,req,res))return;
      let rel = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
      if (rel === 'favicon.ico') { res.writeHead(204); res.end(); return; }
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const target = path.resolve(root, rel);
      if (!(target===root||target.startsWith(root+path.sep)) || !existsSync(target)) {
        failedRequests.push(`404 ${reqUrl.pathname}`);
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const data = await readFile(target);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream' });
      res.end(data);
    } catch (err) {
      failedRequests.push(`500 ${req.url}: ${err.message}`);
      res.writeHead(500);
      res.end(err.message);
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, failedRequests })));
}

async function waitForPageWebSocket(browserUrl, proc) {
  const listUrl = browserUrl.replace(/^ws:/, 'http:').replace(/\/devtools\/browser\/.*/, '/json/list');
  const deadline = Date.now() + 10_000;
  while (proc.exitCode === null && Date.now() < deadline) {
    try {
      const response = await fetch(listUrl, { signal: AbortSignal.timeout(1000) });
      if(response.ok){
        const targets = await response.json();
        const page = targets.find(target => target.type === 'page' && target.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch(error) {
      if(!['TimeoutError','AbortError','TypeError'].includes(error.name))throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('Chromium did not publish its initial page target');
}

export async function launchBrowserCdp(exe,{advanced=true}={}) {
  const userDir = await mkdtemp(path.join(os.tmpdir(), 'pipetools-cdp-'));
  const proc = spawn(exe, [
    '--headless=new',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    ...(process.getuid?.()===0?['--no-sandbox']:[]),
    '--window-size=1440,900',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDir}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const browserUrl = new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error(`Browser CDP timeout: ${stderr}`)), 15000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/i);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    proc.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Browser exited (${code}): ${stderr}`)); });
    proc.on('error', (error) => { clearTimeout(timer); reject(error); });
  });
  let ws;
  try {
    ws = new WebSocket(await waitForPageWebSocket(await browserUrl, proc));
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  } catch (error) {
    proc.kill();
    await rm(userDir, { recursive: true, force: true }).catch(() => {});
    throw error;
  }

  let nextId = 1;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(`PageException: ${msg.params?.exceptionDetails?.text || 'error'} ${msg.params?.exceptionDetails?.exception?.description || ''}`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
      errors.push(`ConsoleError: ${(msg.params.args || []).map((a) => a.value || a.description).join(' ')}`);
    }
  };

  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  await cdp('Page.enable');
  // Full-workspace regressions exercise the preserved advanced UI explicitly.
  if(advanced)await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`try{if(!localStorage.getItem('pipetools.ui.settings.v1'))localStorage.setItem('pipetools.ui.settings.v1',JSON.stringify({showAdvanced3d:true,defaultStaticMethod:'piping-load-cases'}));}catch{}`});
  await cdp('Runtime.enable');

  const close = async () => {
    try { ws.close(); } catch { /* ignore */ }
    try { proc.kill(); } catch { /* ignore */ }
    await rm(userDir, { recursive: true, force: true }).catch(() => {});
  };
  return { cdp, errors, close };
}


export async function selectBrowserModule(page, name) {
  if(name!=='2D Bundle Calc'){const rack=page.locator('[data-analysis-rack-close]');if(await rack.isVisible())await rack.click();}
  const tab = page.locator(`#module-tabs [data-module="${name}"]`);
  await tab.waitFor({state:'attached'});
  const menu = page.locator('#mobile-module-trigger');
  if (!(await tab.isVisible()) && await menu.isVisible()) await menu.click();
  await tab.click();
}

// Opt into advanced workspaces through the production settings UI, not a
// fabricated session or a changed product default. Older render baselines
// that already expose the Network module need no settings interaction.
export async function enableAdvancedWorkspace(page) {
  const network = page.locator('[data-module="3D Stress & Network"]');
  const settings = page.locator('[data-module="Settings"]');
  await settings.waitFor({state:'attached',timeout:30000});
  if (await network.count()) return;
  await selectBrowserModule(page,'Settings');
  const preference = page.locator('[data-setting-field="showAdvanced3d"]');
  await preference.waitFor({state:'visible'});
  await preference.selectOption('true');
  await network.waitFor({state:'attached',timeout:30000});
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('pipetools.ui.settings.v1') || '{}').showAdvanced3d === true);
}

// Exercise the real, owner-required benchmark dialog on every new page load.
// Its unlock state is intentionally memory-only. Never bypass production access.
export async function openBenchmarkReports(page){
 const report=page.locator('[data-module="Reports"]');
 if(await report.getAttribute('aria-current')!=='page')await selectBrowserModule(page,'Reports');
 const summary=page.locator('[data-validation-summary]'),unlock=page.locator('#rep-unlock-benchmarks');
 await summary.or(unlock).waitFor({state:'visible',timeout:60000});
 if(await unlock.isVisible()){
  await unlock.click();const access=page.locator('[data-benchmark-access]');
  await access.locator('input[type=password]').fill('PSV');
  await access.locator('button[type=submit]').click();
 }
 await summary.waitFor({state:'visible',timeout:60000});return summary;
}

// Follow the actual grouped Analysis controls; no session manipulation or
// hidden legacy buttons. This function is also serializable for CDP fixtures.
export async function selectAnalysisToolInDocument(tool){
 const active=()=>document.querySelector('[data-bundle-active]')?.dataset.bundleActive;
 const wait=async(fn,label)=>{for(let i=0;i<160;i++){if(fn())return;await new Promise(r=>setTimeout(r,25));}throw Error('Analysis navigation: '+label);};
 const click=selector=>{const el=document.querySelector(selector);if(!el)throw Error(selector+' missing');el.click();};
 const select=(selector,value)=>{const el=document.querySelector(selector);if(!el||!Array.from(el.options).some(o=>o.value===value))throw Error(selector+' option '+value+' missing');el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));};
 // Module changes render asynchronously; await the real Analysis controls and panel
 // before issuing the first click (fast hosted Chromium can reach this first).
 await wait(()=>document.querySelector('[data-analysis-tab="2d"]')&&document.querySelector('[data-analysis-tab="3d"]')&&active(),'workspace readiness');
 if(active()===tool)return true;
 const twoD=['loop','screening2d','rack'].includes(tool),threeD=['simp','project'].includes(tool);
 if(twoD||threeD){
  const group=twoD?'2d':'3d';
  click('[data-analysis-tab="'+group+'"]');
  await wait(()=>document.querySelector('[data-analysis-tab="'+group+'"]')?.getAttribute('aria-selected')==='true'&&!document.querySelector('#analysis-rack-popup'),'dimension');
  if(active()!==tool){
   if(tool==='rack')click('[data-bundle-nav="rack"]');
   else select('[data-analysis-mode]',tool);
  }
 }else select('[data-analysis-utility]',tool);
 await wait(()=>active()===tool,'tool '+tool);return true;
}
export const selectAnalysisTool=(page,tool)=>page.evaluate(selectAnalysisToolInDocument,tool);
export const selectAnalysisToolCdp=(evaluate,tool)=>evaluate('('+selectAnalysisToolInDocument.toString()+')('+JSON.stringify(tool)+')');

// The viewport-first Network workspace collapses secondary source controls
// on compact viewports. Browser journeys must open the actual visible menu.
export async function revealNetworkSourceControl(page,selector) {
 const control=page.locator(selector);
 await control.waitFor({state:'attached'});
 if(!await control.isVisible()&&await page.locator('[data-network-source-more]').isVisible()){
   await page.locator('[data-network-source-more]').click();
 }
 await control.waitFor({state:'visible'});
 return control;
}
