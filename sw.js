/* Smart Book service worker — full offline after first load.
   App shell precached; pages network-first (fresh version when online,
   cache when offline); CDN libraries (jsPDF etc.) runtime-cached so PDF
   keeps working offline after first use. */
var CACHE = "smartbook-v31"; /* v31: Light/Dark/System theme (default Light) + delete party (long-press + detail menu, Recycle Bin) + v30 Party detail */
var CORE = ["./", "index.html", "manifest.json", "privacy-policy.html", "stock-tracking.html",
            "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", function(e){
  e.waitUntil(
    caches.open(CACHE).then(function(c){
      return Promise.all(CORE.map(function(u){
        return c.add(u).catch(function(){ /* one missing file must not block install */ });
      }));
    }).then(function(){ return self.skipWaiting(); })
  );
});
self.addEventListener("activate", function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){ return k !== CACHE; })
        .map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});
self.addEventListener("fetch", function(e){
  if(e.request.method !== "GET") return;
  var url = new URL(e.request.url);
  var sameOrigin = url.origin === location.origin;
  /* Only the exact pinned library paths the app loads — nothing else on
     those CDNs is ever cached. */
  var cdnLib = (url.hostname === "cdnjs.cloudflare.com" &&
      /^\/ajax\/libs\/(jspdf\/2\.5\.1|xlsx\/0\.18\.5|tesseract\.js\/5\.0\.5)\//.test(url.pathname)) ||
    (url.hostname === "cdn.jsdelivr.net" &&
      url.pathname.indexOf("/npm/tesseract.js-core@v5.0.0/") === 0);
  if(!sameOrigin && !cdnLib) return; /* supabase/tessdata etc. go straight to network */
  if(e.request.mode === "navigate" && sameOrigin){
    /* App shell: fresh when online, cached shell when offline. Only the
       shell routes ("/" and index.html) may overwrite the cached shell —
       e.g. privacy-policy.html must never replace it. */
    var isShell = /\/(index\.html)?$/.test(url.pathname);
    e.respondWith(
      fetch(e.request).then(function(res){
        if(res && res.ok && isShell){
          var copy = res.clone();
          caches.open(CACHE).then(function(c){ c.put("index.html", copy); });
        }
        return res;
      }).catch(function(){
        return caches.match(e.request, { ignoreSearch:true }).then(function(m){
          return m || caches.match("index.html").then(function(s2){ return s2 || caches.match("./"); });
        });
      })
    );
    return;
  }
  if(cdnLib){
    /* Libraries: cache-first (versioned URLs), fill cache on first use */
    e.respondWith(
      caches.match(e.request).then(function(hit){
        if(hit) return hit;
        return fetch(e.request).then(function(res){
          /* Never cache opaque/error responses: SRI-pinned scripts are CORS
             (anonymous), so a good copy is always res.ok. An opaque entry
             could pin a broken/poisoned library forever (cache-first). */
          if(res && res.ok){
            var copy = res.clone();
            caches.open(CACHE).then(function(c){ c.put(e.request, copy); });
          }
          return res;
        });
      })
    );
    return;
  }
  /* Same-origin assets: stale-while-revalidate */
  e.respondWith(
    caches.match(e.request).then(function(hit){
      var net = fetch(e.request).then(function(res){
        if(res && res.ok){
          var copy = res.clone();
          caches.open(CACHE).then(function(c){ c.put(e.request, copy); });
        }
        return res;
      }).catch(function(){ return hit; });
      return hit || net;
    })
  );
});
