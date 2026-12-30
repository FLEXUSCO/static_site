const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const root = path.join(__dirname, "..");
const port = 8771;

const files = {
  "/": "index.html",
  "/contact": "contact.html",
  "/thanks": "thanks.html",
  "/specifiers": "specifiers.html",
  "/specifiers.html": "specifiers.html",
  "/pavement-systems": "pavement-systems.html",
  "/projects/mary-esther-azalea-trail": "mary-esther-azalea-trail.html"
};

const MOCK = [
  "window.dataLayer = window.dataLayer || [];",
  "window.__events = window.__events || [];",
  "window.__clarity = window.__clarity || [];",
  "window.gtag = function () { window.__events.push([].slice.call(arguments)); window.dataLayer.push(arguments); };",
  "window.clarity = function () { window.__clarity.push([].slice.call(arguments)); };"
].join("\n");

function startServer() {
  const posts = [];
  const server = http.createServer(function (req, res) {
    const url = new URL(req.url, "http://127.0.0.1");
    if (req.method === "POST") {
      const chunks = [];
      req.on("data", function (chunk) { chunks.push(chunk); });
      req.on("end", function () {
        posts.push({ path: url.pathname, search: url.search, body: Buffer.concat(chunks).toString("utf8") });
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(fs.readFileSync(path.join(root, "thanks.html")));
      });
      return;
    }
    const mapped = files[url.pathname];
    let file = mapped ? path.join(root, mapped) : "";
    if (!file) {
      const candidate = path.normalize(path.join(root, decodeURIComponent(url.pathname)));
      if (candidate.startsWith(root) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) file = candidate;
    }
    if (!file || !fs.existsSync(file)) {
      res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
      res.end(fs.readFileSync(path.join(root, "404.html")));
      return;
    }
    const ext = path.extname(file);
    const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".mp4": "video/mp4", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
    res.writeHead(200, { "content-type": (types[ext] || "application/octet-stream") + (ext === ".html" || ext === ".js" || ext === ".css" ? "; charset=utf-8" : "") });
    res.end(fs.readFileSync(file));
  });
  server.posts = posts;
  return new Promise(function (resolve) {
    server.listen(port, "127.0.0.1", function () { resolve(server); });
  });
}

function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let next = 1;
  const pending = new Map();
  const waits = [];
  const listeners = [];
  const api = {
    send: function (method, params) {
      const id = next++;
      return new Promise(function (res, rej) {
        pending.set(id, { resolve: res, reject: rej });
        ws.send(JSON.stringify({ id: id, method: method, params: params || {} }));
      });
    },
    wait: function (method) {
      return new Promise(function (res) { waits.push({ method: method, resolve: res }); });
    },
    on: function (method, fn) { listeners.push({ method: method, fn: fn }); },
    close: function () { ws.close(); }
  };
  ws.addEventListener("message", function (ev) {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const item = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) item.reject(new Error(JSON.stringify(msg.error)));
      else item.resolve(msg.result);
      return;
    }
    listeners.forEach(function (listener) {
      if (listener.method === msg.method) listener.fn(msg.params || {});
    });
    waits.slice().forEach(function (wait) {
      if (wait.method === msg.method) {
        waits.splice(waits.indexOf(wait), 1);
        wait.resolve(msg.params);
      }
    });
  });
  return new Promise(function (resolve, reject) {
    ws.addEventListener("open", function () { resolve(api); });
    ws.addEventListener("error", reject);
  });
}

async function evalJson(client, expression) {
  const result = await client.send("Runtime.evaluate", {
    expression: expression,
    returnByValue: true,
    awaitPromise: true
  });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}

async function open(client, urlPath) {
  const loaded = client.wait("Page.loadEventFired");
  await client.send("Page.navigate", { url: "http://127.0.0.1:" + port + urlPath });
  await loaded;
  await evalJson(client, "new Promise(function (r) { setTimeout(r, 80); })");
}

async function clickSelector(client, selector) {
  const box = await evalJson(client, `(() => {
    var node = document.querySelector(${JSON.stringify(selector)});
    if (!node) return { missing: true };
    node.scrollIntoView({ block: "center" });
    var rect = node.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + Math.min(rect.height / 2, 12) };
  })()`);
  if (box.missing) throw new Error("missing " + selector);
  await client.send("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x, y: box.y, button: "left", clickCount: 1 });
  await client.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x, y: box.y, button: "left", clickCount: 1 });
}

async function launch(debugPort, extraArgs) {
  const chrome = spawn("/usr/bin/google-chrome", [
    "--headless=new", "--no-sandbox", "--disable-gpu",
    "--remote-debugging-port=" + debugPort, "--remote-allow-origins=*",
    "--user-data-dir=/tmp/flexus-analytics-" + debugPort
  ].concat(extraArgs || []), { stdio: "ignore" });
  let version;
  for (let i = 0; i < 80 && !version; i++) {
    try { version = await fetch("http://127.0.0.1:" + debugPort + "/json/version").then(function (r) { return r.json(); }); }
    catch (_err) { await new Promise(function (r) { setTimeout(r, 150); }); }
  }
  if (!version) throw new Error("chrome did not start on " + debugPort);
  const targets = await fetch("http://127.0.0.1:" + debugPort + "/json/list").then(function (r) { return r.json(); });
  const page = targets.filter(function (item) { return item.type === "page" && item.webSocketDebuggerUrl; })[0];
  const client = await cdp(page.webSocketDebuggerUrl);
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Network.enable");
  return { chrome: chrome, client: client };
}

async function main() {
  const server = await startServer();
  const local = await launch(9231);
  const client = local.client;
  await client.send("Page.addScriptToEvaluateOnNewDocument", { source: MOCK });

  await open(client, "/contact?internal=1&utm_source=newsletter");
  const opted = await evalJson(client, `({
    search: location.search,
    flag: localStorage.getItem("flexus_internal"),
    cookie: document.cookie,
    toast: document.body.innerText.includes("Internal opt-out is on"),
    gtagNative: typeof window.gtag
  })`);
  if (opted.search.includes("internal=")) throw new Error("internal param stayed in the URL " + opted.search);
  if (!opted.search.includes("utm_source=newsletter")) throw new Error("opt-out stripped attribution " + opted.search);
  if (opted.flag !== "1" || opted.cookie.indexOf("flexus_internal=1") === -1) throw new Error("opt-out was not persisted " + JSON.stringify(opted));
  if (!opted.toast) throw new Error("opt-out confirmation missing");

  await open(client, "/contact");
  const later = await evalJson(client, `({
    toast: document.body.innerText.includes("Internal opt-out is on"),
    flag: localStorage.getItem("flexus_internal")
  })`);
  if (later.toast) throw new Error("confirmation showed on a later visit");
  if (later.flag !== "1") throw new Error("opt-out did not persist");

  await open(client, "/?internal=0");
  const cleared = await evalJson(client, `({
    search: location.search,
    flag: localStorage.getItem("flexus_internal"),
    cookie: document.cookie,
    toast: document.body.innerText.includes("Internal opt-out is off")
  })`);
  if (cleared.search.includes("internal=")) throw new Error("internal=0 stayed in the URL");
  if (cleared.flag) throw new Error("internal=0 did not clear localStorage");
  if (cleared.cookie.indexOf("flexus_internal=1") !== -1) throw new Error("internal=0 did not clear the cookie");
  if (!cleared.toast) throw new Error("clear confirmation missing");

  await open(client, "/thanks");
  const direct = await evalJson(client, `(window.__events || []).filter(function (row) { return row[1] === "generate_lead"; }).length`);
  if (direct !== 0) throw new Error("direct thanks visit counted a lead");

  await open(client, "/contact?topic=materials-quote");
  await evalJson(client, `(() => {
    document.getElementById("name").value = "Local Check";
    document.getElementById("email").value = "local-check@example.com";
    document.querySelector('input[name="Product"][value="rubber-mulch"]').checked = true;
    document.querySelector('input[name="Product"][value="colored-granules"]').checked = true;
    document.getElementById("qty").value = "2";
    document.getElementById("zip").value = "30301";
    document.getElementById("grade").disabled = false;
    document.getElementById("grade").value = "5/9";
    return true;
  })()`);
  const submitted = client.wait("Page.loadEventFired");
  await clickSelector(client, 'form[data-flexus-form] button[type="submit"]');
  await submitted;
  await evalJson(client, "new Promise(function (r) { setTimeout(r, 80); })");
  const lead = await evalJson(client, `({
    events: (window.__events || []).filter(function (row) { return row[0] === "event" && row[1] === "generate_lead"; }),
    clarity: window.__clarity || [],
    stash: sessionStorage.getItem("flexus_lead_v1"),
    posts: true
  })`);
  if (server.posts.length !== 1) throw new Error("expected one local mocked form post");
  if (lead.events.length !== 1) throw new Error("generate_lead count " + JSON.stringify(lead.events));
  const params = lead.events[0][2] || {};
  if (params.lead_form !== "contact" || params.lead_topic !== "materials-quote") throw new Error("lead params " + JSON.stringify(params));
  if (params.lead_product !== "rubber-mulch,colored-granules") throw new Error("lead product " + params.lead_product);
  if (JSON.stringify(params).includes("local-check@example.com") || JSON.stringify(params).includes("Local Check")) {
    throw new Error("lead event contained PII");
  }
  if (lead.stash) throw new Error("lead stash was not consumed");
  const clarityNames = lead.clarity.map(function (row) { return row[0] + ":" + row[1]; });
  if (clarityNames.indexOf("event:generate_lead") === -1) throw new Error("Clarity missed generate_lead " + JSON.stringify(lead.clarity));
  if (clarityNames.indexOf("set:lead_topic") === -1 || clarityNames.indexOf("set:lead_product") === -1) {
    throw new Error("Clarity lead tags missing " + JSON.stringify(lead.clarity));
  }
  if (clarityNames.indexOf("upgrade:generate_lead") === -1) throw new Error("Clarity upgrade missing");

  await open(client, "/thanks");
  const reload = await evalJson(client, `(window.__events || []).filter(function (row) { return row[1] === "generate_lead"; }).length`);
  if (reload !== 0) throw new Error("thanks reload counted a lead");

  await open(client, "/specifiers");
  await evalJson(client, `(() => {
    document.getElementById("cad-request").open = true;
    document.getElementById("cad-name").value = "Local Check";
    document.getElementById("cad-email").value = "local-check@example.com";
    document.getElementById("cad-series").value = "CP";
    document.getElementById("cad-files").value = "project-support";
    return true;
  })()`);
  const cadPosted = client.wait("Page.loadEventFired");
  await clickSelector(client, 'form[name="cad-request"] button[type="submit"]');
  await cadPosted;
  await evalJson(client, "new Promise(function (r) { setTimeout(r, 80); })");
  const cadLead = await evalJson(client, `(window.__events || []).filter(function (row) { return row[1] === "generate_lead"; })`);
  if (cadLead.length !== 1 || cadLead[0][2].lead_form !== "cad-request" || cadLead[0][2].lead_topic !== "project-support" || cadLead[0][2].lead_product !== "CP") {
    throw new Error("cad-request lead " + JSON.stringify(cadLead));
  }

  await open(client, "/specifiers");
  await evalJson(client, `document.addEventListener("click", function (event) {
    var link = event.target.closest && event.target.closest("a");
    if (link) event.preventDefault();
  }, true)`);
  await clickSelector(client, 'a[href="/assets/cad/ap/AP_OC.dwg"]');
  await clickSelector(client, 'a[href="/assets/pdfs/ap/ap-details.pdf"]');
  const downloads = await evalJson(client, `({
    cad: (window.__events || []).filter(function (row) { return row[1] === "cad_download"; }),
    file: (window.__events || []).filter(function (row) { return row[1] === "file_download"; }),
    clarity: (window.__clarity || []).filter(function (row) { return row[1] === "cad_download"; })
  })`);
  if (downloads.cad.length !== 1 || downloads.cad[0][2].cad_file !== "AP_OC.dwg" || downloads.cad[0][2].cad_series !== "AP") {
    throw new Error("cad_download failed " + JSON.stringify(downloads.cad));
  }
  if (downloads.file.length) throw new Error("file_download double counted");
  if (!downloads.clarity.length) throw new Error("Clarity missed cad_download");

  await open(client, "/pavement-systems");
  const beforeEstimate = await evalJson(client, `(window.__events || []).filter(function (row) { return row[1] === "estimator_use"; }).length`);
  if (beforeEstimate !== 0) throw new Error("estimator_use fired on load");
  await clickSelector(client, 'label.config-card input[value="CP"]');
  await clickSelector(client, 'label.config-card input[value="AP"]');
  const estimate = await evalJson(client, `(window.__events || []).filter(function (row) { return row[1] === "estimator_use"; }).length`);
  if (estimate !== 1) throw new Error("estimator_use count " + estimate);

  await open(client, "/projects/mary-esther-azalea-trail");
  await evalJson(client, `(() => {
    var video = document.getElementById("azalea-film");
    video.dispatchEvent(new Event("play"));
    video.dispatchEvent(new Event("play"));
    video.dispatchEvent(new Event("ended"));
    video.dispatchEvent(new Event("ended"));
    return true;
  })()`);
  const video = await evalJson(client, `({
    play: (window.__events || []).filter(function (row) { return row[1] === "project_video_play"; }),
    complete: (window.__events || []).filter(function (row) { return row[1] === "project_video_complete"; })
  })`);
  if (video.play.length !== 1 || video.play[0][2].video_name !== "mary_esther") throw new Error("video play " + JSON.stringify(video.play));
  if (video.complete.length !== 1 || video.complete[0][2].video_name !== "mary_esther") throw new Error("video complete " + JSON.stringify(video.complete));

  const missing = await fetch("http://127.0.0.1:" + port + "/no-such-flexus-page?email=person@example.com");
  if (missing.status !== 404) throw new Error("404 status was " + missing.status);
  await open(client, "/no-such-flexus-page?email=person@example.com");
  const notFound = await evalJson(client, `({
    title: document.title,
    events: (window.__events || []).filter(function (row) { return row[1] === "page_not_found"; }),
    tracking: !!document.querySelector('script[src="/tracking.js"]')
  })`);
  if (!notFound.tracking || notFound.title.indexOf("Page not found") === -1) throw new Error("404 page markup " + JSON.stringify(notFound));
  if (notFound.events.length !== 1 || notFound.events[0][2].missing_path !== "/no-such-flexus-page") {
    throw new Error("page_not_found " + JSON.stringify(notFound.events));
  }
  if (JSON.stringify(notFound.events).includes("email=")) throw new Error("404 path kept the query");

  await evalJson(client, `window.clarity = function () { throw new Error("blocked"); }; true`);
  await clickSelector(client, 'header a[href="/contact?topic=spec-support"]');
  const survived = await evalJson(client, `document.title`);
  if (!survived) throw new Error("blocked Clarity broke the page");

  local.client.close();
  local.chrome.kill();

  const prod = await launch(9232, ["--host-resolver-rules=MAP www.flexusco.com 127.0.0.1"]);
  const leaked = [];
  prod.client.on("Fetch.requestPaused", function (params) {
    const url = params.request && params.request.url || "";
    leaked.push(url);
    prod.client.send("Fetch.fulfillRequest", {
      requestId: params.requestId,
      responseCode: 200,
      responseHeaders: [{ name: "Content-Type", value: "text/javascript" }],
      body: Buffer.from("").toString("base64")
    }).catch(function () {});
  });
  await prod.client.send("Fetch.enable", { patterns: [
    { urlPattern: "*googletagmanager.com*", requestStage: "Request" },
    { urlPattern: "*clarity.ms*", requestStage: "Request" },
    { urlPattern: "*google-analytics.com*", requestStage: "Request" }
  ] });
  const origin = "http://www.flexusco.com:" + port;
  let loaded = prod.client.wait("Page.loadEventFired");
  await prod.client.send("Page.navigate", { url: origin + "/contact?internal=1" });
  await loaded;
  await evalJson(prod.client, "new Promise(function (r) { setTimeout(r, 120); })");
  const blocked = await evalJson(prod.client, `({
    gtag: typeof window.gtag,
    clarity: typeof window.clarity,
    flag: localStorage.getItem("flexus_internal")
  })`);
  if (blocked.flag !== "1") throw new Error("production opt-out flag missing");
  if (blocked.gtag !== "undefined" || blocked.clarity !== "undefined") throw new Error("opt-out still booted tags " + JSON.stringify(blocked));
  if (leaked.length) throw new Error("opt-out still requested analytics " + leaked[0]);

  loaded = prod.client.wait("Page.loadEventFired");
  await prod.client.send("Page.navigate", { url: origin + "/contact?internal=0" });
  await loaded;
  await evalJson(prod.client, "new Promise(function (r) { setTimeout(r, 150); })");
  if (!leaked.some(function (url) { return url.indexOf("googletagmanager.com") !== -1; })) {
    throw new Error("clearing opt-out did not restore GA load");
  }
  if (!leaked.some(function (url) { return url.indexOf("clarity.ms") !== -1; })) {
    throw new Error("clearing opt-out did not restore Clarity load");
  }

  prod.client.close();
  prod.chrome.kill();
  server.close();
  console.log(JSON.stringify({
    lead: params,
    cad: downloads.cad[0][2],
    estimator: estimate,
    video: video.play[0][2],
    missing: notFound.events[0][2],
    posts: server.posts.length,
    restored: leaked.length
  }, null, 2));
}

main().catch(function (err) {
  console.error(err);
  process.exit(1);
});
