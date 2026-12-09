(function (root) {
  var PER_SF = {
    AP: {
      "1.5": { low: 8, high: 10.75 },
      "2": { low: 9.75, high: 13.25 },
      "2.5": { low: 11.5, high: 15.5 }
    },
    CP: {
      "1.5": { low: 6.25, high: 8.25 },
      "2": { low: 7.5, high: 10 },
      "2.5": { low: 8.5, high: 11.75 }
    }
  };

  function bandFor(series, lift) {
    return PER_SF[series] && PER_SF[series][String(lift)];
  }

  function formatRate(rate) {
    return "$" + Number(rate).toFixed(2);
  }

  function formatDollars(rate, area) {
    var cents = Math.round(Number(rate) * 100) * area;
    var dollars = Math.round(cents / 100);
    return "$" + dollars.toLocaleString("en-US", { maximumFractionDigits: 0 });
  }

  function perSf(series, lift) {
    var band = bandFor(series, lift);
    if (!band) return "";
    return formatRate(band.low) + " to " + formatRate(band.high) + " per SF";
  }

  function total(series, lift, sf) {
    var band = bandFor(series, lift);
    var area = Number(sf);
    if (!band || !(area > 0)) return "";
    return formatDollars(band.low, area) + " to " + formatDollars(band.high, area);
  }

  root.FlexusBudget = { total: total };

  if (typeof document === "undefined") return;
  var box = document.getElementById("budget-estimate");
  if (!box) return;
  var out = document.getElementById("budget-total");
  var area = document.getElementById("budget-sf");
  var quote = document.getElementById("budget-quote");

  var recap = document.getElementById("budget-recap");
  var LIFT_CODE = { "1.5": "150", "2": "200", "2.5": "250" };
  var reduceMotion = false;
  try {
    reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (_err) {
    reduceMotion = false;
  }

  function digitsOf(value) {
    return String(value || "").replace(/\D/g, "").replace(/^0+/, "").slice(0, 7);
  }

  function formatSf(digits) {
    return digits ? Number(digits).toLocaleString("en-US") : "";
  }

  function writeArea() {
    var raw = area.value;
    var caret = area.selectionStart;
    var before = raw.slice(0, caret == null ? raw.length : caret).replace(/\D/g, "").length;
    var digits = digitsOf(raw);
    var formatted = formatSf(digits);
    if (raw === formatted) return digits;
    area.value = formatted;
    var seen = 0;
    var pos = 0;
    if (before > 0) {
      pos = formatted.length;
      for (var i = 0; i < formatted.length; i++) {
        if (formatted.charAt(i) >= "0" && formatted.charAt(i) <= "9") seen++;
        if (seen >= before) { pos = i + 1; break; }
      }
    }
    if (area === document.activeElement && area.setSelectionRange) area.setSelectionRange(pos, pos);
    return digits;
  }

  function quoteHref(series, lift, sf) {
    var href = "/contact?topic=spec-support";
    if (!series || !lift || !sf) return href;
    return href
      + "&series=" + encodeURIComponent(series)
      + "&lift=" + encodeURIComponent(String(lift))
      + "&sf=" + encodeURIComponent(sf);
  }

  var paintToken = 0;
  function paintTotal(next) {
    if (out.textContent === next && !out.classList.contains("is-changing")) return;
    paintToken += 1;
    var token = paintToken;
    if (!reduceMotion && out.textContent && next) {
      out.classList.add("is-changing");
      window.setTimeout(function () {
        if (token !== paintToken) return;
        out.textContent = next;
        out.classList.remove("is-changing");
      }, 90);
      return;
    }
    out.classList.remove("is-changing");
    out.textContent = next;
  }

  function read() {
    var series = box.querySelector('input[name="budget-series"]:checked');
    var lift = box.querySelector('input[name="budget-lift"]:checked');
    var seriesValue = series && series.value;
    var liftValue = lift && lift.value;
    var sf = writeArea();
    var amount = total(seriesValue, liftValue, sf);
    paintTotal(amount);
    if (recap) {
      var code = LIFT_CODE[String(liftValue)];
      var rates = perSf(seriesValue, liftValue);
      recap.textContent = amount && seriesValue && code && rates
        ? seriesValue + "-" + code + " \u00b7 " + formatSf(sf) + " SF \u00b7 " + rates
        : "";
    }
    if (quote) quote.setAttribute("href", quoteHref(seriesValue, liftValue, sf));
  }

  box.addEventListener("input", read);
  box.addEventListener("change", read);
  read();
})(typeof globalThis !== "undefined" ? globalThis : this);
