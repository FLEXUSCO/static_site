// Client events that enhanced measurement does not already own.
// Observed 2026-11-06 on property 537730101, stream G-5T6ESYM3SB:
// Form interactions ON, File downloads ON, Outbound clicks ON.
// forms and downloads stay false until that Admin toggle is confirmed off
// and a later deploy changes only the matching flag below.
// Renaming form_start or file_download does not dedupe the enhanced event.
// Do not use debug_mode as an exclusion switch.
(function () {
  "use strict";
  if (window.__FLEXUS_ANALYTICS_BOUND__) return;
  window.__FLEXUS_ANALYTICS_BOUND__ = true;
  var track = window.FlexusTrack;
  if (!track) return;

  var OWNER = { forms: false, downloads: false };
  var enabled = track.enabledEvents(OWNER);
  var seen = {};

  function optedOut() {
    return !!(track.optedOut && track.optedOut());
  }

  function clarityCall() {
    try {
      if (typeof clarity !== "function") return;
      clarity.apply(null, arguments);
    } catch (_err) {}
  }

  function emit(name, params) {
    if (optedOut()) return;
    var safe = track.sanitize ? track.sanitize(name, params) : params;
    if (!safe) return;
    if (typeof gtag === "function") gtag("event", name, safe);
    clarityCall("event", name);
    if (name === "generate_lead") {
      if (safe.lead_topic) clarityCall("set", "lead_topic", safe.lead_topic);
      if (safe.lead_product) clarityCall("set", "lead_product", safe.lead_product);
      clarityCall("upgrade", "generate_lead");
    }
  }

  function emitLegacy(name, params) {
    if (enabled.indexOf(name) === -1) return;
    emit(name, params);
  }

  function topicEnum(form) {
    var select = form && form.querySelector ? form.querySelector("#topic") : null;
    return track.topicEnum ? track.topicEnum(select ? select.value : "") : "";
  }

  function once(key) {
    if (seen[key]) return false;
    seen[key] = true;
    return true;
  }

  document.addEventListener("click", function (event) {
    if (!event.isTrusted) return;
    var el = event.target && event.target.nodeType === 1 ? event.target : (event.target && event.target.parentElement);
    if (!el || !el.closest) return;
    var link = el.closest("a[href]");
    if (!link) return;
    var href = link.getAttribute("href") || "";
    if (href.indexOf("tel:") === 0 || href.indexOf("mailto:") === 0) {
      emitLegacy("contact_click", {
        method: href.indexOf("tel:") === 0 ? "phone" : "email",
        placement: track.anchorPlacement(link)
      });
      return;
    }
    var label = link.getAttribute("data-cta-label") || "";
    var intent = track.ctaIntent(href);
    if (!intent && track.intentForLabel) intent = track.intentForLabel(label);
    var placement = track.ctaPlacement(link);
    if (intent && placement) {
      var params = { intent: intent, placement: placement };
      if (label) params.cta_label = label;
      emitLegacy("cta_click", params);
    }
    if (enabled.indexOf("file_download") !== -1 && track.pdfEvent) {
      var pdf = track.pdfEvent(href);
      if (pdf) emitLegacy("file_download", pdf);
    }
    if (track.cadEvent) {
      var cad = track.cadEvent(href);
      if (cad) emit("cad_download", cad);
    }
  }, true);

  if (enabled.indexOf("material_select") !== -1 && track.materialEvent) {
    document.addEventListener("change", function (event) {
      var params = track.materialEvent(event.target, event.isTrusted);
      if (params) emitLegacy("material_select", params);
    }, true);
  }

  document.addEventListener("submit", function (event) {
    if (!event.isTrusted) return;
    var form = event.target;
    if (!form || !form.matches || !form.matches(track.FORM_SELECTOR)) return;
    if (typeof form.checkValidity === "function" && !form.checkValidity()) return;
    var payload = track.leadFromForm ? track.leadFromForm(form) : null;
    if (payload && track.stashLead) track.stashLead(payload);
  }, true);

  function consumeThanksLead() {
    var path = (location.pathname || "/").replace(/\.html$/, "").replace(/\/+$/, "") || "/";
    if (path !== "/thanks") return;
    var payload = track.consumeLead ? track.consumeLead() : null;
    if (payload) emit("generate_lead", payload);
  }

  function bindEstimator() {
    var box = document.getElementById("budget-estimate");
    if (!box) return;
    function onUse(event) {
      if (event && event.isTrusted === false) return;
      if (!once("estimator_use")) return;
      emit("estimator_use", {});
    }
    ["pointerdown", "keydown", "input", "change"].forEach(function (type) {
      box.addEventListener(type, onUse, true);
    });
  }

  function bindProjectVideo() {
    var video = document.getElementById("azalea-film");
    if (!video) return;
    video.addEventListener("play", function () {
      if (!once("project_video_play")) return;
      emit("project_video_play", { video_name: "mary_esther" });
    });
    video.addEventListener("ended", function () {
      if (!once("project_video_complete")) return;
      emit("project_video_complete", { video_name: "mary_esther" });
    });
  }

  function emitNotFound() {
    if (!document.body || document.body.getAttribute("data-flexus-page") !== "not-found") return;
    if (!once("page_not_found")) return;
    emit("page_not_found", { missing_path: track.missingPath ? track.missingPath(location.pathname) : location.pathname });
  }

  consumeThanksLead();
  bindEstimator();
  bindProjectVideo();
  emitNotFound();

  if (enabled.indexOf("form_start") !== -1) {
    var started = false;
    document.addEventListener("focusin", function (event) {
      if (!event.isTrusted || started) return;
      var form = event.target && event.target.form;
      if (!form || !form.matches || !form.matches(track.FORM_SELECTOR)) return;
      started = true;
      emitLegacy("form_start", { form_id: "contact" });
    }, true);
    document.addEventListener("submit", function (event) {
      if (!event.isTrusted) return;
      var form = event.target;
      if (!form || !form.matches || !form.matches(track.FORM_SELECTOR)) return;
      var topic = topicEnum(form);
      if (!topic) return;
      if (event.defaultPrevented) {
        emitLegacy("form_error", { form_id: "contact", topic: topic, error_code: "invalid" });
        return;
      }
      emitLegacy("form_attempt", { form_id: "contact", topic: topic });
    }, false);
  }
})();
