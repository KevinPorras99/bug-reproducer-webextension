const params   = new URLSearchParams(location.search);
const streamId = params.get('streamId');

const timerEl  = document.getElementById('timer');
const sizeEl   = document.getElementById('sizeLabel');
const stopBtn  = document.getElementById('stopBtn');

let mediaRecorder = null;
let chunks = [];
let startTime = Date.now();
let clockInterval = null;
let totalBytes = 0;

// ── Clock ────────────────────────────────────────────────────────────────────
clockInterval = setInterval(() => {
  const s = Math.floor((Date.now() - startTime) / 1000);
  timerEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}, 500);

// ── Capture tab stream ────────────────────────────────────────────────────────
async function startCapture() {
  if (!streamId) {
    timerEl.textContent = 'No stream';
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'tab',
          chromeMediaSourceId: streamId,
          maxWidth: 1920,
          maxHeight: 1080,
          maxFrameRate: 15
        }
      }
    });

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

    mediaRecorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 });

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
        totalBytes += e.data.size;
        sizeEl.textContent = (totalBytes / (1024 * 1024)).toFixed(1) + ' MB';
      }
    };

    mediaRecorder.onstop = () => {
      clearInterval(clockInterval);
      saveVideo();
    };

    mediaRecorder.start(1000); // 1-second chunks

  } catch (err) {
    timerEl.textContent = 'Error';
    sizeEl.textContent = err.message.slice(0, 30);
  }
}

// ── Save video ────────────────────────────────────────────────────────────────
function saveVideo() {
  if (!chunks.length) return;
  const blob = new Blob(chunks, { type: 'video/webm' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `bug-recording-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.webm`;
  document.body.appendChild(a);
  a.click();
  URL.revokeObjectURL(url);
}

// ── Stop handlers ─────────────────────────────────────────────────────────────
function stopAndSave() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
    mediaRecorder.stream?.getTracks().forEach(t => t.stop());
  } else {
    clearInterval(clockInterval);
    saveVideo();
  }
}

stopBtn.addEventListener('click', stopAndSave);

// Listen for stop signal from background
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'RECORDER_STOP') stopAndSave();
});

// Auto-stop if background recording ends
setInterval(() => {
  chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (res) => {
    if (chrome.runtime.lastError) return;
    if (res && !res.isRecording && mediaRecorder?.state === 'recording') {
      stopAndSave();
    }
  });
}, 2000);

// ── Start ─────────────────────────────────────────────────────────────────────
startCapture();
