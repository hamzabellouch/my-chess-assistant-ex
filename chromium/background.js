// Bridge: content script <-> offscreen document (which runs Stockfish).
let creating = null;
let resolveReady = null;

async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  if (!creating) {
    const readyPromise = new Promise((resolve) => {
      resolveReady = resolve;
      setTimeout(resolve, 2000); // safety fallback
    });
    creating = chrome.offscreen
      .createDocument({
        url: "offscreen.html",
        reasons: ["WORKERS"],
        justification: "Run the Stockfish WebAssembly engine in a Web Worker"
      })
      .then(() => readyPromise)
      .finally(() => {
        creating = null;
        resolveReady = null;
      });
  }
  await creating;
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type === "OFFSCREEN_READY") {
    if (resolveReady) resolveReady();
    return;
  }
  if (msg.type === "ANALYZE" && sender.tab) {
    ensureOffscreen()
      .then(() =>
        chrome.runtime.sendMessage({ ...msg, target: "offscreen", tabId: sender.tab.id })
      )
      .catch(() => {});
  } else if ((msg.type === "ENGINE_LINE" || msg.type === "ENGINE_DONE") && msg.tabId != null) {
    chrome.tabs.sendMessage(msg.tabId, msg).catch(() => {});
  }
});
