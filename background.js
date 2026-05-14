// In-memory state (persists while SW is alive)
let isRecording = false;
let recordingData = null;
let recorderWindowId = null;
const pendingRequests = new Map();

// Restore state on SW restart
chrome.storage.local.get(['isRecording', 'recordingData'], (data) => {
  if (data.isRecording && data.recordingData) {
    isRecording = true;
    recordingData = data.recordingData;
    chrome.alarms.create('keepAlive', { periodInMinutes: 0.3 });
  }
});

// Keep service worker alive during recording
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'keepAlive') {
    chrome.storage.local.get('_ping');
    if (isRecording && recordingData) {
      chrome.storage.local.set({ recordingData });
    }
  }
});

// ── Network interception ──────────────────────────────────────────────────────

chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (!isRecording || details.url.startsWith('chrome-extension://')) return;
    pendingRequests.set(details.requestId, {
      url: details.url,
      method: details.method,
      type: details.type,
      startTime: details.timeStamp,
      tabId: details.tabId
    });
  },
  { urls: ['<all_urls>'] }
);

chrome.webRequest.onCompleted.addListener(
  (details) => {
    if (!isRecording) return;
    const req = pendingRequests.get(details.requestId);
    if (req && recordingData) {
      recordingData.network.push({
        ...req,
        status: details.statusCode,
        duration: Math.round(details.timeStamp - req.startTime),
        timestamp: req.startTime
      });
      pendingRequests.delete(details.requestId);
    }
  },
  { urls: ['<all_urls>'] }
);

chrome.webRequest.onErrorOccurred.addListener(
  (details) => {
    if (!isRecording) return;
    const req = pendingRequests.get(details.requestId);
    if (req && recordingData) {
      recordingData.network.push({
        ...req,
        error: details.error,
        status: 0,
        duration: Math.round(details.timeStamp - req.startTime),
        timestamp: req.startTime
      });
      pendingRequests.delete(details.requestId);
    }
  },
  { urls: ['<all_urls>'] }
);

// ── Message handling ──────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handleMessage(msg, sender).then(sendResponse).catch((e) => {
    sendResponse({ error: e.message });
  });
  return true;
});

async function handleMessage(msg, sender) {
  switch (msg.type) {

    case 'START_RECORDING': {
      isRecording = true;
      recordingData = {
        url: msg.url,
        title: msg.title,
        tabId: msg.tabId,
        startTime: Date.now(),
        clicks: [],
        network: [],
        console: [],
        domSnapshots: []
      };
      await chrome.storage.local.set({ isRecording: true, recordingData });
      chrome.alarms.create('keepAlive', { periodInMinutes: 0.3 });

      // Start video capture
      let hasVideo = false;
      try {
        const streamId = await new Promise((resolve, reject) => {
          chrome.tabCapture.getMediaStreamId({ targetTabId: msg.tabId }, (id) => {
            if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
            else resolve(id);
          });
        });

        const win = await chrome.windows.create({
          url: `recorder.html?streamId=${encodeURIComponent(streamId)}&tabId=${msg.tabId}`,
          type: 'popup',
          width: 300,
          height: 90,
          top: 10,
          left: 10,
          focused: false
        });
        recorderWindowId = win.id;
        hasVideo = true;
      } catch (e) {
        // Video is optional — continue without it
      }
      return { success: true, hasVideo };
    }

    case 'STOP_RECORDING': {
      isRecording = false;
      chrome.alarms.clear('keepAlive');

      if (recordingData) {
        recordingData.endTime = Date.now();

        // Request DOM snapshot from the recorded tab
        if (msg.tabId) {
          try {
            const snap = await new Promise((resolve) => {
              chrome.tabs.sendMessage(msg.tabId, { type: 'TAKE_DOM_SNAPSHOT' }, (r) => {
                resolve(chrome.runtime.lastError ? null : r);
              });
            });
            if (snap) recordingData.domSnapshots.push(snap);
          } catch (_) {}
        }

        await chrome.storage.local.set({
          isRecording: false,
          lastRecording: recordingData,
          recordingData: null
        });
      }

      // Tell recorder window to stop + save video
      try {
        if (recorderWindowId) {
          const views = chrome.extension.getViews({ windowId: recorderWindowId });
          // Close via message first so recorder can finalize
          await chrome.runtime.sendMessage({ type: 'RECORDER_STOP' }).catch(() => {});
          await new Promise(r => setTimeout(r, 800));
          await chrome.windows.remove(recorderWindowId).catch(() => {});
          recorderWindowId = null;
        }
      } catch (_) {}

      return { success: true, data: recordingData };
    }

    case 'GET_STATUS':
      return {
        isRecording,
        counts: recordingData ? {
          clicks: recordingData.clicks.length,
          network: recordingData.network.length,
          console: recordingData.console.length
        } : { clicks: 0, network: 0, console: 0 }
      };

    case 'GET_RECORDING':
      return { data: recordingData };

    case 'CLICK_EVENT':
      if (isRecording && recordingData) {
        recordingData.clicks.push(msg.data);
      }
      return { ok: true };

    case 'CONSOLE_EVENT':
      if (isRecording && recordingData) {
        recordingData.console.push(msg.data);
      }
      return { ok: true };

    default:
      return { ok: true };
  }
}

chrome.windows.onRemoved.addListener((wid) => {
  if (wid === recorderWindowId) recorderWindowId = null;
});
