/* Smart Book DEVICE TEST service worker — NOT LIVE.
   Scope sirf /device-test/ (jahan ye file rakhi hai wahi scope).
   Root live app ko control nahi karta, us ka cache delete nahi karta.
   Sirf apne "smartbook-device-voice-test*" cache saaf karta hai. */
var CACHE = "smartbook-device-voice-test-NOTLIVE-v2";
var CORE = ["./", "index.html", "manifest.json",
            "icons/icon-192.png", "icons/icon-512.png"];
function scopePath(){
  try { return new URL(self.registration.scope).pathname; }
  catch(e){ return "/device-test/"; }
}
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
      /* SIRF apne purane test cache delete karo. Root live app ke cache
         (ya kisi aur ke) ko haath nahi lagana — caches origin-wide hain. */
      return Promise.all(keys.filter(function(k){
        return k.indexOf("smartbook-device-voice-test") === 0 && k !== CACHE;
      }).map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});
self.addEventListener("fetch", function(e){
  if(e.request.method !== "GET") return;
  var url = new URL(e.request.url);
  var sameOrigin = url.origin === location.origin;
  /* Same-origin sirf apne scope ke andar ki requests handle karo.
     Root live app ki koi request yahan kabhi nahi aani chahiye
     (scope se bahar ki pages is SW ke control mein hi nahi hotin),
     ye guard phir bhi lazmi hai. */
  var inScope = sameOrigin && url.pathname.indexOf(scopePath()) === 0;
  var cdnLib = (url.hostname === "cdnjs.cloudflare.com" &&
      /^\/ajax\/libs\/(jspdf\/2\.5\.1|xlsx\/0\.18\.5|tesseract\.js\/5\.0\.5|pdf\.js\/3\.11\.174)\//.test(url.pathname)) ||
    (url.hostname === "cdn.jsdelivr.net" &&
      url.pathname.indexOf("/npm/tesseract.js-core@v5.0.0/") === 0);
  if(!inScope && !cdnLib) return; /* baqi sab seedha network */
  if(e.request.mode === "navigate" && inScope){
    e.respondWith(
      fetch(e.request).then(function(res){
        if(res && res.ok){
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
    e.respondWith(
      caches.match(e.request).then(function(hit){
        if(hit) return hit;
        return fetch(e.request).then(function(res){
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
  /* Scope ke andar ke assets: stale-while-revalidate */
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
