// One synchronous head script. It runs before site.js and before any production tag.
// Enhanced measurement owns form and download events until an owner turns those
// Admin toggles off and a later deploy enables the matching flags in analytics.js.
// Renaming an event does not dedupe the enhanced hit.
(function (root) {
  "use strict";

  var MEASUREMENT_ID = "G-5T6ESYM3SB";
  var CLARITY_ID = "zd6h7tk5io";
  var PRODUCTION_HOSTS = { "www.flexusco.com": true, "flexusco.com": true };
  var TOKEN = /^[A-Za-z0-9][A-Za-z0-9 ._+~-]{0,79}$/;
  var CLICK = /^[A-Za-z0-9_-]{8,250}$/;
  var RULES = {
    topic: /^(spec-support|sample|materials-quote|spec|spec-pack|materials|quote)$/,
    product: /^(rubber-mulch|colored-granules|rubber-buffings)$/,
    grade: /^(5\/9|6\/16|10-20|infill)$/,
    color: /^(Black|Forest Green|Green|Teal Green|Espresso|Brown|Cedar|Gold|Red)$/,
    to: /^[A-Za-z][A-Za-z0-9_-]{0,40}$/,
    blend: /^(CE275|SD255|NT265|CG218)$/,
    pack: /^(Full|AP|CP)$/,
    from: /^contact$/,
    utm_source: TOKEN,
    utm_medium: TOKEN,
    utm_campaign: TOKEN,
    utm_content: TOKEN,
    utm_term: TOKEN,
    utm_id: TOKEN,
    gclid: CLICK,
    gbraid: CLICK,
    wbraid: CLICK,
    dclid: CLICK,
    fbclid: CLICK,
    srsltid: CLICK,
    msclkid: /^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i,
    gad_source: /^[0-9]{1,4}$/,
    gad_campaignid: /^[0-9]{1,20}$/,
    _gl: /^[A-Za-z0-9._*~-]{8,512}$/
  };
  var QUERY_ALLOW = Object.keys(RULES);
  var TEXT_KEYS = { utm_source: true, utm_medium: true, utm_campaign: true, utm_content: true, utm_term: true, utm_id: true };
  var ATTR_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id", "gclid", "fbclid"];
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var PHONE = /^\+?[0-9][0-9().\-\s]{8,}$/;
  var HASH_OK = /^#[A-Za-z0-9_-]{1,64}$/;
  var ATTR_STORAGE = "flexus_attr_v1";
  var INTERNAL_KEY = "flexus_internal";
  var LEAD_STORAGE = "flexus_lead_v1";
  var INTERNAL_MAX_AGE = 34560000;
  var LEAD_FORMS = { contact: true, "cad-request": true };
  var LEAD_TOPICS = {
    "spec-support": true,
    sample: true,
    "materials-quote": true,
    updates: true,
    "project-support": true,
    both: true
  };
  var LEAD_PRODUCTS = {
    AP: true,
    CP: true,
    Both: true,
    "rubber-mulch": true,
    "colored-granules": true,
    "rubber-buffings": true
  };
  var VIDEO_NAMES = { mary_esther: true };
  var CAD_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.(dwg|dxf)$/i;
  var PATH_SAFE = /^\/[A-Za-z0-9._~\/-]{0,119}$/;

  function productionHost(hostname) {
    return PRODUCTION_HOSTS[String(hostname || "").toLowerCase()] === true;
  }

  function acceptValue(key, value) {
    var rule = RULES[key];
    var text = value == null ? "" : String(value);
    if (!rule || !rule.test(text)) return "";
    if (EMAIL.test(text)) return "";
    if (TEXT_KEYS[key] && PHONE.test(text.trim())) return "";
    return text;
  }

  function allowParams(search) {
    var raw = String(search || "");
    if (raw.charAt(0) === "?") raw = raw.slice(1);
    var incoming = new URLSearchParams(raw);
    var out = new URLSearchParams();
    QUERY_ALLOW.forEach(function (key) {
      if (!incoming.has(key)) return;
      var value = acceptValue(key, incoming.get(key));
      if (value) out.append(key, value);
    });
    return out;
  }

  function cleanedUrl(input, base) {
    var url = new URL(String(input), base || "https://www.flexusco.com");
    var kept = allowParams(url.search);
    url.search = kept.toString() ? "?" + kept.toString() : "";
    if (url.hash && !HASH_OK.test(url.hash)) url.hash = "";
    return url;
  }

  function sameOriginTarget(url, currentHref) {
    if (typeof url !== "string") return url;
    var current = new URL(currentHref);
    var next = new URL(url, currentHref);
    if (next.origin !== current.origin) return url;
    var clean = cleanedUrl(next.href, currentHref);
    return clean.pathname + clean.search + clean.hash;
  }

  function attributionFrom(href, referrer) {
    var url = cleanedUrl(href);
    var params = allowParams(url.search);
    var stored = {
      landing_page: url.pathname + (params.toString() ? "?" + params.toString() : "")
    };
    ATTR_KEYS.forEach(function (key) {
      var value = params.get(key);
      if (value) stored[key] = value;
    });
    if (referrer) stored.referrer = cleanedUrl(referrer).toString();
    return stored;
  }

  function enabledEvents(owner) {
    var on = owner || {};
    var events = ["contact_click", "cta_click", "material_select"];
    if (on.forms === true) events.push("form_start", "form_attempt", "form_error");
    if (on.downloads === true) events.push("file_download");
    return events;
  }

  var TOPIC = {
    "spec-support": "spec_support",
    sample: "pavement_sample",
    "materials-quote": "materials_quote"
  };
  var LABEL_INTENT = {
    pavement_card_ap: "series_nav",
    pavement_card_cp: "series_nav",
    compare_ap: "series_nav",
    compare_cp: "series_nav",
    project_card_mary_esther: "project_nav",
    project_card_athens: "project_nav",
    see_pavement: "series_nav",
    spec_support: "spec_support",
    budget_quote: "spec_support"
  };
  var MATERIALS = {
    "rubber-mulch": "rubber_mulch",
    "colored-granules": "colored_granules",
    "rubber-buffings": "rubber_buffings"
  };
  var DOCS = {
    flexus_ap_product_overview: ["ap_product_overview", "AP"],
    "ap-details": ["ap_details", "AP"],
    flexus_cp_product_overview: ["cp_product_overview", "CP"],
    "cp-details": ["cp_details", "CP"],
    "Flexus_32-12-43_AP-Series": ["ap_spec", "AP"],
    "Flexus_32-12-43_CP-Series": ["cp_spec", "CP"],
    "Flexus-AP-CAD": ["ap_cad", "AP"],
    "Flexus-CP-CAD": ["cp_cad", "CP"],
    "Flexus-AP-package": ["ap_package", "AP"],
    "Flexus-CP-package": ["cp_package", "CP"]
  };
  var REQUIRED = {
    contact_click: ["method", "placement"],
    cta_click: ["intent", "placement"],
    material_select: ["material", "selected"],
    file_download: ["document", "series"],
    form_start: ["form_id"],
    form_attempt: ["form_id", "topic"],
    form_error: ["form_id", "topic", "error_code"]
  };
  var ENUMS = {
    method: { phone: true, email: true },
    placement: { header: true, body: true, footer: true, mobile: true },
    cta_placement: { header: true, body: true, mobile: true },
    intent: { spec_support: true, pavement_sample: true, materials_quote: true, series_nav: true, project_nav: true },
    cta_label: {
      pavement_card_ap: true,
      pavement_card_cp: true,
      compare_ap: true,
      compare_cp: true,
      project_card_mary_esther: true,
      project_card_athens: true,
      see_pavement: true,
      spec_support: true,
      budget_quote: true
    },
    material: { rubber_mulch: true, colored_granules: true, rubber_buffings: true },
    document: {
      ap_product_overview: true, ap_details: true, ap_spec: true, ap_cad: true, ap_package: true, cad_detail: true,
      cp_product_overview: true, cp_details: true, cp_spec: true, cp_cad: true, cp_package: true
    },
    series: { AP: true, CP: true },
    form_id: { contact: true },
    topic: { spec_support: true, pavement_sample: true, materials_quote: true },
    error_code: { invalid: true }
  };

  function cookieDomain() {
    if (typeof location === "undefined") return "";
    var host = String(location.hostname || "").toLowerCase();
    if (host === "flexusco.com" || host === "www.flexusco.com") return "; Domain=.flexusco.com";
    return "";
  }

  function readCookie(name) {
    if (typeof document === "undefined") return "";
    var parts = String(document.cookie || "").split(";");
    for (var i = 0; i < parts.length; i++) {
      var row = parts[i].replace(/^\s+/, "");
      if (row.indexOf(name + "=") === 0) return decodeURIComponent(row.slice(name.length + 1));
    }
    return "";
  }

  function writeCookie(name, value, maxAge) {
    if (typeof document === "undefined") return;
    var cookie = name + "=" + encodeURIComponent(value) + "; Path=/; Max-Age=" + String(maxAge) + "; SameSite=Lax" + cookieDomain();
    if (typeof location !== "undefined" && location.protocol === "https:") cookie += "; Secure";
    document.cookie = cookie;
  }

  function readStoredFlag() {
    var local = "";
    try { local = localStorage.getItem(INTERNAL_KEY) || ""; } catch (_err) { local = ""; }
    var cookie = readCookie(INTERNAL_KEY);
    return local === "1" || cookie === "1";
  }

  function persistInternal(on) {
    try {
      if (on) localStorage.setItem(INTERNAL_KEY, "1");
      else localStorage.removeItem(INTERNAL_KEY);
    } catch (_err) {}
    if (on) writeCookie(INTERNAL_KEY, "1", INTERNAL_MAX_AGE);
    else writeCookie(INTERNAL_KEY, "", 0);
  }

  function optedOut() {
    if (typeof localStorage === "undefined" && typeof document === "undefined") return false;
    var on = readStoredFlag();
    if (on) persistInternal(true);
    return on;
  }

  function internalParam(search) {
    var raw = String(search || "");
    if (raw.charAt(0) === "?") raw = raw.slice(1);
    try {
      var value = new URLSearchParams(raw).get("internal");
      if (value === "1" || value === "0") return value;
    } catch (_err) {}
    return "";
  }

  function applyInternalFromUrl(search) {
    var value = internalParam(search != null ? search : (typeof location !== "undefined" ? location.search : ""));
    if (value === "1") persistInternal(true);
    if (value === "0") persistInternal(false);
    return value;
  }

  function showInternalNotice(value) {
    if (!value || typeof document === "undefined") return;
    function paint() {
      if (!document.body) return;
      var wrap = document.querySelector(".toast-wrap");
      if (!wrap) {
        wrap = document.createElement("div");
        wrap.className = "toast-wrap";
        document.body.appendChild(wrap);
      }
      var toast = document.createElement("div");
      toast.className = "toast toast-success";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      var content = document.createElement("div");
      content.className = "toast-content";
      var title = document.createElement("div");
      title.className = "toast-title";
      title.textContent = value === "1" ? "Internal opt-out is on" : "Internal opt-out is off";
      var msg = document.createElement("div");
      msg.className = "toast-msg";
      msg.textContent = value === "1"
        ? "Analytics will not load in this browser."
        : "Analytics can load in this browser again.";
      content.appendChild(title);
      content.appendChild(msg);
      toast.appendChild(content);
      wrap.appendChild(toast);
      setTimeout(function () { toast.classList.add("show"); }, 0);
      setTimeout(function () {
        toast.classList.remove("show");
        setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 220);
      }, 4200);
    }
    if (document.body) paint();
    else document.addEventListener("DOMContentLoaded", paint);
  }

  function joinLeadProduct(values) {
    var seen = {};
    var out = [];
    (values || []).forEach(function (value) {
      var token = String(value || "");
      if (!LEAD_PRODUCTS[token] || seen[token]) return;
      seen[token] = true;
      out.push(token);
    });
    var joined = out.join(",");
    if (joined.length <= 100) return joined;
    var cut = joined.slice(0, 100);
    var last = cut.lastIndexOf(",");
    return last > 0 ? cut.slice(0, last) : cut;
  }

  function leadFromForm(form) {
    if (!form || !form.getAttribute) return null;
    var name = form.getAttribute("name") || form.getAttribute("data-flexus-form") || "";
    if (!LEAD_FORMS[name]) return null;
    var topic = "";
    var products = [];
    if (name === "contact") {
      var topicEl = form.querySelector ? form.querySelector("#topic") : null;
      topic = topicEl ? String(topicEl.value || "") : "";
      if (topic === "materials-quote") {
        var boxes = form.querySelectorAll ? form.querySelectorAll('input[name="Product"]:checked') : [];
        for (var i = 0; i < boxes.length; i++) {
          if (!boxes[i].disabled) products.push(boxes[i].value);
        }
      } else {
        var series = form.querySelector ? form.querySelector('select[name="Series"]:not([disabled])') : null;
        if (series && series.value) products.push(series.value);
      }
    } else {
      var files = form.querySelector ? form.querySelector("#cad-files") : null;
      var cadSeries = form.querySelector ? form.querySelector("#cad-series") : null;
      topic = files ? String(files.value || "") : "";
      if (cadSeries && cadSeries.value) products.push(cadSeries.value);
    }
    return sanitize("generate_lead", {
      lead_form: name,
      lead_topic: topic,
      lead_product: joinLeadProduct(products)
    });
  }

  function stashLead(payload) {
    if (!payload || typeof sessionStorage === "undefined") return false;
    try {
      sessionStorage.setItem(LEAD_STORAGE, JSON.stringify(payload));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function consumeLead() {
    if (typeof sessionStorage === "undefined") return null;
    var raw = "";
    try { raw = sessionStorage.getItem(LEAD_STORAGE) || ""; } catch (_err) { raw = ""; }
    try { sessionStorage.removeItem(LEAD_STORAGE); } catch (_err2) {}
    if (!raw) return null;
    try { return sanitize("generate_lead", JSON.parse(raw)); } catch (_err3) { return null; }
  }

  function cadEvent(href) {
    var path = String(href || "").split("?")[0].split("#")[0];
    var file = path.split("/").pop() || "";
    if (!CAD_FILE.test(file)) return null;
    var series = "";
    if (/\/cad\/cp\//i.test(path) || /^CP[_-]/i.test(file)) series = "CP";
    else if (/\/cad\/ap\//i.test(path) || /^AP[_-]/i.test(file)) series = "AP";
    if (!series) return null;
    return sanitize("cad_download", { cad_file: file, cad_series: series });
  }

  function missingPath(pathname) {
    var path = String(pathname || "/");
    try { path = decodeURIComponent(path); } catch (_err) {}
    path = path.split("?")[0].split("#")[0];
    if (path.charAt(0) !== "/") path = "/" + path;
    path = path.replace(/[^A-Za-z0-9._~\/-]/g, "").slice(0, 120);
    if (!path) path = "/";
    if (!PATH_SAFE.test(path)) return "/";
    return path;
  }

  function topicEnum(value) { return TOPIC[value] || ""; }

  function intentForLabel(label) { return LABEL_INTENT[label] || ""; }

  function valueOk(key, value, eventName) {
    if (key === "selected") return typeof value === "boolean";
    if (key === "placement" && eventName === "cta_click") return !!ENUMS.cta_placement[value];
    if (typeof value !== "string") return false;
    if (/https?:|@/i.test(value)) return false;
    return !!(ENUMS[key] && ENUMS[key][value]);
  }

  function sanitize(name, params) {
    var src = params || {};
    if (name === "generate_lead") {
      if (!LEAD_FORMS[src.lead_form]) return null;
      if (src.lead_topic && !LEAD_TOPICS[src.lead_topic]) return null;
      if (/https?:|@/i.test(String(src.lead_topic || "") + String(src.lead_product || ""))) return null;
      var product = joinLeadProduct(String(src.lead_product || "").split(","));
      if (src.lead_product && product !== String(src.lead_product)) return null;
      return {
        lead_form: src.lead_form,
        lead_topic: src.lead_topic || "",
        lead_product: product
      };
    }
    if (name === "cad_download") {
      if (!CAD_FILE.test(String(src.cad_file || ""))) return null;
      if (src.cad_series !== "AP" && src.cad_series !== "CP") return null;
      return { cad_file: src.cad_file, cad_series: src.cad_series };
    }
    if (name === "estimator_use") return {};
    if (name === "project_video_play" || name === "project_video_complete") {
      if (!VIDEO_NAMES[src.video_name]) return null;
      return { video_name: src.video_name };
    }
    if (name === "page_not_found") {
      var path = missingPath(src.missing_path);
      return { missing_path: path };
    }
    var required = REQUIRED[name];
    if (!required) return null;
    var out = {};
    for (var i = 0; i < required.length; i++) {
      if (!valueOk(required[i], src[required[i]], name)) return null;
      out[required[i]] = src[required[i]];
    }
    if (name === "cta_click" && src.cta_label != null && src.cta_label !== "") {
      if (!valueOk("cta_label", src.cta_label, name)) return null;
      out.cta_label = src.cta_label;
    }
    return out;
  }

  function anchorPlacement(node) {
    var el = node && node.nodeType === 1 ? node : (node && node.parentElement);
    while (el && el.nodeType === 1) {
      if (el.classList) {
        if (el.classList.contains("mobile-action-bar")) return "mobile";
        if (el.classList.contains("sheet")) return "mobile";
        if (el.tagName === "HEADER" && el.classList.contains("nav")) return "header";
        if (el.classList.contains("footer")) return "footer";
      }
      el = el.parentElement;
    }
    return "body";
  }

  function ctaPlacement(node) {
    var place = anchorPlacement(node);
    return ENUMS.cta_placement[place] ? place : "";
  }

  function ctaIntent(href) {
    var raw = String(href || "");
    var query = raw.indexOf("?") === -1 ? "" : raw.slice(raw.indexOf("?") + 1).split("#")[0];
    var topic = "";
    try { topic = new URLSearchParams(query).get("topic") || ""; } catch (_err) { topic = ""; }
    return topicEnum(topic);
  }

  function pdfEvent(href) {
    var path = String(href || "").split("?")[0].split("#")[0];
    var file = path.split("/").pop() || "";
    var lower = file.toLowerCase();
    var dot = lower.lastIndexOf(".");
    if (dot < 0) return null;
    var ext = lower.slice(dot);
    if (ext !== ".pdf" && ext !== ".dxf" && ext !== ".dwg" && ext !== ".docx" && ext !== ".zip") return null;
    var stem = file.slice(0, file.length - ext.length);
    var row = DOCS[stem];
    if (row) return sanitize("file_download", { document: row[0], series: row[1] });
    if (ext !== ".dxf" && ext !== ".dwg") return null;
    var series = stem.toUpperCase().indexOf("CP") === 0 ? "CP" : "AP";
    return sanitize("file_download", { document: "cad_detail", series: series });
  }

  function materialEvent(input, trusted) {
    if (trusted !== true || !input) return null;
    if (input.name !== "Product" || String(input.type).toLowerCase() !== "checkbox") return null;
    var material = MATERIALS[input.value];
    if (!material) return null;
    return sanitize("material_select", { material: material, selected: !!input.checked });
  }

  function gaConfig(href, referrer) {
    var page = cleanedUrl(href || (typeof location !== "undefined" ? location.href : "https://www.flexusco.com/"));
    var out = { page_location: page.toString() };
    if (referrer || (typeof document !== "undefined" && document.referrer)) {
      out.page_referrer = cleanedUrl(referrer || document.referrer).toString();
    }
    return out;
  }

  function installHistoryGuard() {
    if (typeof history === "undefined" || !history.replaceState) return;
    ["pushState", "replaceState"].forEach(function (name) {
      var current = history[name];
      if (!current || current.__flexusClean) return;
      var wrapped = function (state, title, url) {
        var next = url;
        try { next = sameOriginTarget(url, location.href); } catch (_err) { next = url; }
        return current.call(history, state, title, next);
      };
      wrapped.__flexusClean = true;
      history[name] = wrapped;
    });
  }

  function rememberAttribution() {
    if (typeof sessionStorage === "undefined") return;
    var incoming = attributionFrom(location.href, typeof document !== "undefined" ? document.referrer : "");
    var stored = {};
    try { stored = JSON.parse(sessionStorage.getItem(ATTR_STORAGE) || "{}") || {}; } catch (_err) { stored = {}; }
    if (!stored.landing_page) stored.landing_page = incoming.landing_page;
    if (!stored.referrer && incoming.referrer) stored.referrer = incoming.referrer;
    ATTR_KEYS.forEach(function (key) {
      if (!stored[key] && incoming[key]) stored[key] = incoming[key];
    });
    try { sessionStorage.setItem(ATTR_STORAGE, JSON.stringify(stored)); } catch (_err2) {}
  }

  function cleanCurrentEntry() {
    if (typeof location === "undefined" || !history.replaceState) return;
    var target = sameOriginTarget(location.href, location.href);
    var now = location.pathname + location.search + location.hash;
    if (target !== now) history.replaceState(null, "", target);
  }

  function bootProductionTag() {
    if (typeof document === "undefined" || typeof location === "undefined") return;
    if (!productionHost(location.hostname)) return;
    if (optedOut()) return;
    if (window.__FLEXUS_GTAG_BOOTED__) return;
    window.__FLEXUS_GTAG_BOOTED__ = true;
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + MEASUREMENT_ID;
    script.onload = function () { installHistoryGuard(); };
    document.head.appendChild(script);
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", MEASUREMENT_ID, gaConfig());
  }

  function bootClarity() {
    if (typeof document === "undefined" || typeof location === "undefined") return;
    if (!productionHost(location.hostname)) return;
    if (optedOut()) return;
    if (window.__FLEXUS_CLARITY_BOOTED__) return;
    window.__FLEXUS_CLARITY_BOOTED__ = true;
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r);
      t.async = 1;
      t.src = "https://www.clarity.ms/tag/" + i;
      y = l.getElementsByTagName(r)[0];
      y.parentNode.insertBefore(t, y);
    })(window, document, "clarity", "script", CLARITY_ID);
  }

  function boot() {
    var visit = applyInternalFromUrl();
    installHistoryGuard();
    rememberAttribution();
    cleanCurrentEntry();
    if (!optedOut()) {
      bootProductionTag();
      bootClarity();
    }
    if (visit) showInternalNotice(visit);
  }

  var api = {
    MEASUREMENT_ID: MEASUREMENT_ID,
    FORM_SELECTOR: "form[data-flexus-form]",
    productionHost: productionHost,
    allowParams: allowParams,
    cleanedUrl: cleanedUrl,
    sameOriginTarget: sameOriginTarget,
    attributionFrom: attributionFrom,
    enabledEvents: enabledEvents,
    topicEnum: topicEnum,
    sanitize: sanitize,
    anchorPlacement: anchorPlacement,
    ctaPlacement: ctaPlacement,
    ctaIntent: ctaIntent,
    intentForLabel: intentForLabel,
    pdfEvent: pdfEvent,
    materialEvent: materialEvent,
    gaConfig: gaConfig,
    installHistoryGuard: installHistoryGuard,
    optedOut: optedOut,
    applyInternalFromUrl: applyInternalFromUrl,
    leadFromForm: leadFromForm,
    stashLead: stashLead,
    consumeLead: consumeLead,
    cadEvent: cadEvent,
    missingPath: missingPath,
    joinLeadProduct: joinLeadProduct,
    LEAD_STORAGE: LEAD_STORAGE,
    INTERNAL_KEY: INTERNAL_KEY,
    boot: boot
  };
  root.FlexusTrack = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document !== "undefined" && typeof location !== "undefined") boot();
})(typeof window !== "undefined" ? window : globalThis);
