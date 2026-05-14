// ── Console interception ──────────────────────────────────────────────────────

const _console = {};
['log', 'warn', 'error', 'info', 'debug'].forEach((method) => {
  _console[method] = console[method].bind(console);
  console[method] = (...args) => {
    _console[method](...args);
    try {
      chrome.runtime.sendMessage({
        type: 'CONSOLE_EVENT',
        data: {
          level: method,
          message: args.map((a) => {
            try { return typeof a === 'object' ? JSON.stringify(a) : String(a); }
            catch (_) { return String(a); }
          }).join(' '),
          timestamp: Date.now(),
          url: location.href
        }
      });
    } catch (_) {}
  };
});

// Also capture unhandled errors
window.addEventListener('error', (e) => {
  try {
    chrome.runtime.sendMessage({
      type: 'CONSOLE_EVENT',
      data: {
        level: 'error',
        message: `[Uncaught] ${e.message} — ${e.filename}:${e.lineno}`,
        timestamp: Date.now(),
        url: location.href
      }
    });
  } catch (_) {}
}, true);

window.addEventListener('unhandledrejection', (e) => {
  try {
    chrome.runtime.sendMessage({
      type: 'CONSOLE_EVENT',
      data: {
        level: 'error',
        message: `[UnhandledRejection] ${e.reason?.message || String(e.reason)}`,
        timestamp: Date.now(),
        url: location.href
      }
    });
  } catch (_) {}
});

// ── Click interception ────────────────────────────────────────────────────────

document.addEventListener('click', (e) => {
  const el = e.target;
  try {
    chrome.runtime.sendMessage({
      type: 'CLICK_EVENT',
      data: {
        timestamp: Date.now(),
        x: e.clientX,
        y: e.clientY,
        selector: getCssSelector(el),
        tagName: el.tagName?.toLowerCase(),
        id: el.id || null,
        className: el.className && typeof el.className === 'string' ? el.className.split(' ').slice(0, 3).join(' ') : null,
        text: (el.innerText || el.value || el.alt || '').slice(0, 80).trim() || null,
        href: el.href || el.closest('a')?.href || null,
        url: location.href
      }
    });
  } catch (_) {}
}, true);

function getCssSelector(el) {
  if (!el || el.nodeType !== 1) return 'unknown';
  if (el === document.body) return 'body';

  const parts = [];
  let current = el;

  while (current && current !== document.body && current.nodeType === 1) {
    if (current.id) {
      parts.unshift(`#${current.id}`);
      break;
    }
    let seg = current.tagName.toLowerCase();
    const classes = [...(current.classList || [])].slice(0, 2);
    if (classes.length) seg += '.' + classes.join('.');

    const siblings = current.parentElement
      ? [...current.parentElement.children].filter(c => c.tagName === current.tagName)
      : [];
    if (siblings.length > 1) {
      seg += `:nth-of-type(${siblings.indexOf(current) + 1})`;
    }

    parts.unshift(seg);
    current = current.parentElement;
    if (parts.length >= 4) break;
  }

  return parts.join(' > ');
}

// ── DOM snapshot on request ───────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'TAKE_DOM_SNAPSHOT') {
    sendResponse({
      html: document.documentElement.outerHTML.slice(0, 60000),
      url: location.href,
      title: document.title,
      timestamp: Date.now()
    });
  }
  return true;
});
