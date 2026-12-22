/* 看著拍網頁版離線快取：載過一次後飛航重開可用 */
var CACHE = "kanzhepai-v4";
var FILES = [
  "./",
  "./index.html",
  "./asr-worker.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-180.png",
  "./asr/sherpa-onnx-asr.js",
  "./asr/sherpa-onnx-wasm-main-asr.js",
  "./asr/sherpa-onnx-wasm-main-asr.wasm",
  "./asr/sherpa-onnx-wasm-main-asr.data"
];
self.addEventListener("install", function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){
    /* 逐檔快取，單檔失敗不擋其他檔案 */
    return Promise.all(FILES.map(function(f){
      return c.add(f).catch(function(){});
    }));
  }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener("activate", function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k !== CACHE; })
      .map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener("fetch", function(e){
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request, { ignoreSearch:true }).then(function(hit){
    var net = fetch(e.request).then(function(res){
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put(e.request, copy); });
      }
      return res;
    }).catch(function(){ return hit; });
    /* 引擎大檔用快取優先（快、省流量），頁面用網路優先拿新版 */
    var url = e.request.url;
    if (url.indexOf("/asr/") >= 0 && hit) return hit;
    return hit && e.request.mode !== "navigate" ? hit : net;
  }));
});
