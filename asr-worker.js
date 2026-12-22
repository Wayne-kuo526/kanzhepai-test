/* 看著拍網頁版離線辨識 Worker
   sherpa-onnx WASM 載入與解碼都在這裡跑，不跟主執行緒的錄影 canvas 合成搶時間。
   主執行緒只送 16kHz PCM（transferable），這裡回傳辨識文字與分段事件。
   路徑都相對本檔（repo 根目錄），適用 GitHub Pages /kanzhepai-test/。 */
"use strict";

var recognizer = null;
var stream = null;
var lastText = "";
var initStarted = false;

function post(msg){ self.postMessage(msg); }

function init(){
  if (initStarted) return;
  initStarted = true;
  try {
    importScripts("asr/sherpa-onnx-asr.js");
    self.Module = {
      locateFile: function(path){ return "asr/" + path; },
      setStatus: function(status){
        var m = String(status).match(/Downloading data\.\.\. \((\d+)\/(\d+)\)/);
        if (m) {
          var pct = Math.floor(Number(m[1]) * 100 / Math.max(1, Number(m[2])));
          post({ type: "progress", pct: pct });
        }
      },
      onRuntimeInitialized: function(){
        try {
          recognizer = createOnlineRecognizer(self.Module);
          stream = recognizer.createStream();
          lastText = "";
          post({ type: "ready" });
        } catch (e) {
          post({ type: "error", message: String(e && e.message || e) });
        }
      },
      onAbort: function(what){
        post({ type: "error", message: String(what || "abort") });
      }
    };
    importScripts("asr/sherpa-onnx-wasm-main-asr.js");
  } catch (e) {
    post({ type: "error", message: String(e && e.message || e) });
  }
}

function resetStream(){
  if (recognizer && stream) {
    try { recognizer.reset(stream); } catch (e) {}
  }
  lastText = "";
}

self.onmessage = function(e){
  var msg = e.data || {};
  if (msg.type === "init") { init(); return; }
  if (msg.type === "reset") { resetStream(); return; }
  if (msg.type === "pcm") {
    if (!recognizer || !stream) { post({ type: "ack" }); return; }
    try {
      var pcm = new Float32Array(msg.buffer);
      stream.acceptWaveform(16000, pcm);
      while (recognizer.isReady(stream)) recognizer.decode(stream);
      var text = recognizer.getResult(stream).text || "";
      var endpoint = recognizer.isEndpoint(stream);
      if (endpoint) {
        recognizer.reset(stream);
        lastText = "";
      }
      /* 文字有變或分段才回報，減少主執行緒訊息量；ack 每包都回，做流量控制 */
      if (text !== lastText || endpoint) {
        if (!endpoint) lastText = text;
        post({ type: "result", text: text, endpoint: !!endpoint });
      }
    } catch (err) {
      /* 單次解碼失敗不中斷跟讀 */
    }
    post({ type: "ack" });
  }
};
