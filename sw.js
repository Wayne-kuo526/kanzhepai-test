/* 看著拍網頁版離線快取：載過一次後飛航重開可用
   策略：
   - 頁面（index.html / navigate）與小檔（asr-worker.js、manifest、圖示）：
     網路優先且繞過瀏覽器 HTTP 快取（no-store），改版立刻生效；
     網路失敗（飛航/離線）才用快取。
   - 辨識引擎大檔（/asr/ 約 37MB）：快取優先，省流量、開得快。 */
var CACHE = "kanzhepai-v5";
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
    /* 逐檔快取，單檔失敗不擋其他檔案；
       預快取也繞過 HTTP 快取，避免把舊版 index.html 存進新快取 */
    return Promise.all(FILES.map(function(f){
      return fetch(f, { cache: "no-store" }).then(function(res){
        if (res && res.ok) return c.put(f, res);
      }).catch(function(){});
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
  var url = e.request.url;
  var isEngine = url.indexOf("/asr/") >= 0;
  e.respondWith(caches.match(e.request, { ignoreSearch:true }).then(function(hit){
    /* 引擎大檔：快取優先，沒有才上網抓並存起來 */
    if (isEngine && hit) return hit;
    /* 其餘（含 index.html）：網路優先，no-store 繞過 HTTP 快取拿最新版；
       失敗（飛航/離線）退回快取，兩者都沒有才真的失敗 */
    return fetch(e.request, { cache: "no-store" }).then(function(res){
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put(e.request, copy); });
      }
      return res;
    }).catch(function(){
      if (hit) return hit;
      /* 離線且請求的路徑沒快取到時，導覽請求退回快取的 index.html */
      if (e.request.mode === "navigate") {
        return caches.match("./index.html", { ignoreSearch:true });
      }
      return Response.error();
    });
  }));
});
