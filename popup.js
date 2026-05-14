// ── State ─────────────────────────────────────────────────────────────────────
let isRecording = false;
let recordingData = null;
let hasVideo = false;
let startTs = null;
let pollTimer = null;
let clockTimer = null;
let currentTabId = null;

// ── DOM refs ──────────────────────────────────────────────────────────────────
const dot         = document.getElementById('dot');
const statusLabel = document.getElementById('statusLabel');
const pageTitle   = document.getElementById('pageTitle');
const clickCount  = document.getElementById('clickCount');
const netCount    = document.getElementById('netCount');
const consCount   = document.getElementById('consCount');
const recBar      = document.getElementById('recBar');
const recTimer    = document.getElementById('recTimer');
const mainBtn     = document.getElementById('mainBtn');
const githubBtn   = document.getElementById('githubBtn');
const videoBtn    = document.getElementById('videoBtn');
const clearBtn    = document.getElementById('clearBtn');
const tlList      = document.getElementById('tlList');
const tlCount     = document.getElementById('tlCount');
const toastEl     = document.getElementById('toast');

// ── Init ──────────────────────────────────────────────────────────────────────
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  if (!tab) return;
  currentTabId = tab.id;
  pageTitle.textContent = (tab.title || tab.url || 'current tab').slice(0, 35);

  chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (res) => {
    if (chrome.runtime.lastError || !res) return;
    if (res.isRecording) {
      isRecording = true;
      startTs = Date.now(); // approx
      updateUI(true);
      startPolling();
    }
  });

  // Load last saved recording
  chrome.storage.local.get('lastRecording', (d) => {
    if (d.lastRecording && !isRecording) {
      recordingData = d.lastRecording;
      renderCounters(recordingData);
      renderTimeline(recordingData);
      githubBtn.disabled = false;
      clearBtn.disabled = false;
    }
  });
});

// ── Button handlers ───────────────────────────────────────────────────────────
mainBtn.addEventListener('click', () => {
  if (!isRecording) startRecording();
  else stopRecording();
});

githubBtn.addEventListener('click', generateIssue);
videoBtn.addEventListener('click', downloadVideo);
clearBtn.addEventListener('click', clearAll);

// ── Recording ─────────────────────────────────────────────────────────────────
function startRecording() {
  chrome.runtime.sendMessage({
    type: 'START_RECORDING',
    tabId: currentTabId,
    url: '',
    title: pageTitle.textContent
  }, (res) => {
    if (chrome.runtime.lastError || !res?.success) {
      toast('Failed to start recording', true);
      return;
    }
    hasVideo = res.hasVideo || false;
    isRecording = true;
    startTs = Date.now();
    recordingData = null;
    updateUI(true);
    startPolling();
    toast('Recording started' + (hasVideo ? ' + video' : ''));
  });
}

async function stopRecording() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.runtime.sendMessage({
    type: 'STOP_RECORDING',
    tabId: tab?.id || currentTabId
  }, (res) => {
    if (chrome.runtime.lastError) {
      toast('Error stopping recording', true);
      return;
    }
    isRecording = false;
    stopPolling();
    updateUI(false);

    if (res?.data) {
      recordingData = res.data;
      renderCounters(recordingData);
      renderTimeline(recordingData);
      githubBtn.disabled = false;
      clearBtn.disabled = false;
    }
    toast('Recording saved!');
  });
}

// ── Polling ───────────────────────────────────────────────────────────────────
function startPolling() {
  clockTimer = setInterval(() => {
    const s = Math.floor((Date.now() - startTs) / 1000);
    recTimer.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }, 500);

  pollTimer = setInterval(() => {
    chrome.runtime.sendMessage({ type: 'GET_RECORDING' }, (res) => {
      if (chrome.runtime.lastError || !res?.data) return;
      renderCounters(res.data);
      renderTimeline(res.data);
    });
  }, 600);
}

function stopPolling() {
  clearInterval(pollTimer);
  clearInterval(clockTimer);
}

// ── UI helpers ────────────────────────────────────────────────────────────────
function updateUI(recording) {
  if (recording) {
    mainBtn.className = 'main-btn btn-stop';
    mainBtn.innerHTML = '⏹ &nbsp;Stop Recording';
    dot.className = 'dot recording';
    statusLabel.innerHTML = 'Recording… <b id="recTimer2"></b>';
    recBar.classList.add('active');
  } else {
    mainBtn.className = 'main-btn btn-start';
    mainBtn.innerHTML = '⏺ &nbsp;Start Recording';
    dot.className = 'dot';
    statusLabel.innerHTML = 'Done — <b>ready to export</b>';
    recBar.classList.remove('active');
  }
}

function renderCounters(data) {
  clickCount.textContent = data.clicks?.length ?? 0;
  netCount.textContent   = data.network?.length ?? 0;
  consCount.textContent  = data.console?.length ?? 0;
}

function renderTimeline(data) {
  const events = [];
  const t0 = data.startTime || 0;

  (data.clicks  || []).forEach(e => events.push({ ts: e.timestamp, kind: 'click',   e }));
  (data.network || []).forEach(e => events.push({ ts: e.timestamp, kind: 'network', e }));
  (data.console || []).forEach(e => events.push({ ts: e.timestamp, kind: 'console', e }));
  events.sort((a, b) => a.ts - b.ts);

  tlCount.textContent = events.length + ' event' + (events.length !== 1 ? 's' : '');

  if (!events.length) {
    tlList.innerHTML = '<div class="empty">No events yet.</div>';
    return;
  }

  const html = events.slice(-60).map(({ ts, kind, e }) => {
    const rel = ((ts - t0) / 1000).toFixed(1);
    let ico, txt;

    if (kind === 'click') {
      ico = '🖱';
      const label = e.text || (e.id ? `#${e.id}` : e.tagName || 'element');
      txt = `Click on ${esc(label.slice(0, 55))}`;
    } else if (kind === 'network') {
      ico = e.status >= 400 || e.error ? '❌' : '🌐';
      let path = '';
      try { path = new URL(e.url).pathname.slice(0, 50); } catch (_) { path = e.url.slice(0, 50); }
      txt = `${e.method} ${esc(path)} [${e.status || e.error || '?'}]`;
    } else {
      ico = e.level === 'error' ? '🔴' : e.level === 'warn' ? '🟡' : '⚪';
      txt = `${e.level.toUpperCase()}: ${esc(e.message.slice(0, 70))}`;
    }

    return `<div class="tl-item">
      <span class="tl-ico">${ico}</span>
      <div class="tl-body">
        <div class="tl-txt">${txt}</div>
        <div class="tl-t">+${rel}s</div>
      </div>
    </div>`;
  }).join('');

  tlList.innerHTML = html;
  tlList.scrollTop = tlList.scrollHeight;
}

// ── GitHub Issue ──────────────────────────────────────────────────────────────
function generateIssue() {
  if (!recordingData) return;
  const d = recordingData;
  const dur = d.endTime ? ((d.endTime - d.startTime) / 1000).toFixed(1) : '?';
  const errors = (d.console || []).filter(e => e.level === 'error' || e.level === 'warn');
  const failed = (d.network || []).filter(e => e.status >= 400 || e.error);

  const steps = buildSteps(d);

  const md = `## 🐛 Bug Report

**URL:** ${d.url || d.title || 'N/A'}
**Recorded:** ${new Date(d.startTime).toLocaleString()}
**Duration:** ${dur}s

---

## Steps to Reproduce

${steps}

---

## Console Errors (${errors.length})

${errors.length
    ? errors.map(e => `\`\`\`\n[${e.level.toUpperCase()}] ${e.message}\n\`\`\``).join('\n')
    : '_No console errors recorded._'}

---

## Failed Network Requests (${failed.length})

${failed.length
    ? `| Method | URL | Status |\n|--------|-----|--------|\n` +
      failed.map(r => `| ${r.method} | \`${r.url.slice(0, 80)}\` | ${r.status || r.error} |`).join('\n')
    : '_No failed requests._'}

---

## All Network Requests

<details>
<summary>${(d.network || []).length} requests</summary>

| Method | URL | Status | Duration |
|--------|-----|--------|----------|
${(d.network || []).map(r =>
  `| ${r.method} | \`${r.url.slice(0, 60)}\` | ${r.status || r.error || '?'} | ${r.duration != null ? r.duration + 'ms' : '?'} |`
).join('\n') || '_None_'}

</details>

---

## Environment

- **Browser:** Chrome (Manifest V3 Extension)
- **Clicks:** ${(d.clicks || []).length}
- **Network calls:** ${(d.network || []).length}
- **Console events:** ${(d.console || []).length}

---
_Generated by **Bug Reproducer** Chrome Extension_`;

  navigator.clipboard.writeText(md).then(() => {
    toast('Issue copied! Opening GitHub…');
    setTimeout(() => chrome.tabs.create({ url: 'https://github.com/issues/new' }), 700);
  }).catch(() => toast('Clipboard error — check permissions', true));
}

function buildSteps(data) {
  const clicks = data.clicks || [];
  if (!clicks.length) return '_No interaction steps recorded._';
  const t0 = data.startTime || clicks[0]?.timestamp || 0;
  return clicks.map((c, i) => {
    const rel = ((c.timestamp - t0) / 1000).toFixed(1);
    const target = c.text
      ? `"${c.text.slice(0, 50)}"`
      : (c.id ? `#${c.id}` : (c.tagName || 'element'));
    return `${i + 1}. *(+${rel}s)* Click on ${target}${c.href ? ` → \`${c.href.slice(0, 60)}\`` : ''}`;
  }).join('\n');
}

// ── Video ─────────────────────────────────────────────────────────────────────
function downloadVideo() {
  // The recorder window handles its own download.
  // This button is shown when hasVideo = true; instruct user.
  toast('Video saves automatically when you stop recording.');
}

// ── Clear ─────────────────────────────────────────────────────────────────────
function clearAll() {
  recordingData = null;
  hasVideo = false;
  chrome.storage.local.remove('lastRecording');
  clickCount.textContent = netCount.textContent = consCount.textContent = '0';
  tlList.innerHTML = '<div class="empty">No events yet.<br>Click "Start Recording" to begin.</div>';
  tlCount.textContent = '0 events';
  githubBtn.disabled = true;
  videoBtn.disabled = true;
  clearBtn.disabled = true;
  statusLabel.innerHTML = 'Ready — <b id="pageTitle">' + pageTitle?.textContent + '</b>';
  dot.className = 'dot';
  toast('Recording cleared');
}

// ── Utils ─────────────────────────────────────────────────────────────────────
function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function toast(msg, isErr = false) {
  toastEl.textContent = msg;
  toastEl.className = 'toast show' + (isErr ? ' err' : '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { toastEl.classList.remove('show'); }, 3000);
}
