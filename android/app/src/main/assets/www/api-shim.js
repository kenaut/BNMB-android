/*
 * 安卓 WebView fetch shim
 * ------------------------------------------------------------------
 * 把同源（appassets 虚拟域名）下的 /api/* 请求交给原生桥 BNMBNative.fetchApi
 * 转发到生产 Worker。原因：
 *   1. Worker 下发 SameSite=Lax Cookie，跨站 fetch（appassets → workers.dev）不会携带；
 *   2. WebView 的 shouldInterceptRequest 拿不到 POST 请求体，无法代理带 body 的请求。
 * 原生侧负责 Cookie 在 appassets 同源下的存取与回写 Set-Cookie（剥离 Domain）。
 *
 * 纯浏览器（无 window.BNMBNative）时直接退化为原生 fetch，不影响网页版与开发环境。
 * 必须作为经典脚本在 <head> 先于模块加载执行。
 */
(function () {
  if (window.__bnmbApiShimInstalled) return;
  window.__bnmbApiShimInstalled = true;

  var native = window.BNMBNative;
  var origFetch = window.fetch;
  if (!native || typeof native.fetchApi !== "function") {
    return; // 非安卓壳：保持原生 fetch
  }

  var callbacks = {};
  var seq = 0;

  window.__bnmbApiResolve = function (id, resp) {
    var cb = callbacks[id];
    if (!cb) return;
    delete callbacks[id];
    cb(resp);
  };

  function shouldProxy(input) {
    var href;
    try {
      href = new URL(input, window.location.href).href;
    } catch (e) {
      return null;
    }
    var u = new URL(href);
    // 只代理同源且路径以 /api/ 开头的请求
    if (u.origin !== window.location.origin) return null;
    if (u.pathname.indexOf("/api/") !== 0) return null;
    return href;
  }

  function serializeHeaders(headers) {
    var out = {};
    if (!headers) return out;
    if (headers instanceof Headers) {
      headers.forEach(function (v, k) {
        out[k] = v;
      });
    } else if (Array.isArray(headers)) {
      for (var i = 0; i < headers.length; i++) {
        out[headers[i][0]] = headers[i][1];
      }
    } else {
      for (var k in headers) {
        if (Object.prototype.hasOwnProperty.call(headers, k)) {
          out[k] = headers[k];
        }
      }
    }
    return out;
  }

  window.fetch = function (input, init) {
    init = init || {};
    var href = shouldProxy(input);
    if (!href) return origFetch.apply(this, arguments);

    var body = init.body;
    // 本应用 /api 只收发 JSON；FormData / Blob 原生代理不了，退回 WebView 原生栈（实际不会走到）
    if (body instanceof FormData || body instanceof Blob || body instanceof ArrayBuffer) {
      return origFetch.apply(this, arguments);
    }

    var id = ++seq;
    return new Promise(function (resolve, reject) {
      var settled = false;
      function onAbort() {
        if (settled) return;
        settled = true;
        delete callbacks[id];
        reject(new DOMException("Aborted", "AbortError"));
      }
      callbacks[id] = function (resp) {
        if (settled) return;
        // status=0 是原生侧约定的网络失败；不能构造 new Response(status:0)
        // （Response 构造器要求 status ∈ [200,599]），否则会抛 RangeError 卡死 Promise
        if (!resp || resp.status === 0) {
          settled = true;
          reject(new TypeError("network_error"));
          return;
        }
        settled = true;
        var opts = {
          status: resp.status,
          statusText: resp.statusText || "",
          headers: resp.headers || {},
        };
        try {
          resolve(new Response(resp.body == null ? null : resp.body, opts));
        } catch (e) {
          reject(new TypeError("network_error"));
        }
      };
      // 透传 AbortSignal：fetchMe 依赖 8s 超时中止离线探测
      var signal = init && init.signal;
      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener("abort", onAbort, { once: true });
      }
      try {
        native.fetchApi(
          JSON.stringify({
            id: id,
            method: (init.method || "GET").toUpperCase(),
            url: href,
            headers: serializeHeaders(init.headers),
            body: body == null ? null : String(body),
          }),
        );
      } catch (e) {
        settled = true;
        delete callbacks[id];
        reject(e);
      }
    });
  };
})();
