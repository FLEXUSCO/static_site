const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const track = require("../tracking.js");

const root = path.join(__dirname, "..");

test("cad_download accepts dwg and dxf and ignores other files", function () {
  assert.deepEqual(track.cadEvent("/assets/cad/ap/AP_OC.dwg"), { cad_file: "AP_OC.dwg", cad_series: "AP" });
  assert.deepEqual(track.cadEvent("/assets/cad/cp/CP_STD.dxf"), { cad_file: "CP_STD.dxf", cad_series: "CP" });
  assert.equal(track.cadEvent("/assets/pdfs/ap/ap-details.pdf"), null);
  assert.equal(track.cadEvent("/assets/downloads/Flexus-AP-CAD.zip"), null);
  assert.equal(track.sanitize("cad_download", { cad_file: "AP_OC.dwg", cad_series: "AP" }).cad_file, "AP_OC.dwg");
  assert.equal(track.sanitize("file_download", { document: "cad_detail", series: "AP" }).document, "cad_detail");
});

test("generate_lead keeps enum topic and product values and drops junk", function () {
  assert.deepEqual(
    track.sanitize("generate_lead", { lead_form: "contact", lead_topic: "materials-quote", lead_product: "rubber-mulch,colored-granules" }),
    { lead_form: "contact", lead_topic: "materials-quote", lead_product: "rubber-mulch,colored-granules" }
  );
  assert.equal(track.sanitize("generate_lead", { lead_form: "contact", lead_topic: "Ada Lovelace", lead_product: "AP" }), null);
  assert.equal(track.sanitize("generate_lead", { lead_form: "newsletter", lead_topic: "sample", lead_product: "AP" }), null);
  assert.equal(track.joinLeadProduct(["AP", "AP", "nope", "CP"]).length <= 100, true);
  assert.equal(track.joinLeadProduct(["rubber-mulch", "colored-granules", "rubber-buffings"]), "rubber-mulch,colored-granules,rubber-buffings");
});

test("page_not_found path is sanitized and video names stay on the Mary Esther film", function () {
  assert.equal(track.missingPath("/missing/page?email=person@example.com"), "/missing/page");
  assert.equal(track.missingPath("/foo bar/<script>"), "/foobar/script");
  assert.deepEqual(track.sanitize("page_not_found", { missing_path: "/nope?x=1" }), { missing_path: "/nope" });
  assert.deepEqual(track.sanitize("project_video_play", { video_name: "mary_esther" }), { video_name: "mary_esther" });
  assert.equal(track.sanitize("project_video_complete", { video_name: "hero" }), null);
  assert.deepEqual(track.sanitize("estimator_use", {}), {});
});

test("404 page loads tracking, keeps site chrome, and new events stay out of HTML", function () {
  const html = fs.readFileSync(path.join(root, "404.html"), "utf8");
  assert.match(html, /src="\/tracking\.js"/);
  assert.match(html, /src="\/analytics\.js"/);
  assert.match(html, /data-flexus-page="not-found"/);
  assert.match(html, /href="\/materials#granules"/);
  const analytics = fs.readFileSync(path.join(root, "analytics.js"), "utf8");
  assert.match(analytics, /forms:\s*false/);
  assert.match(analytics, /downloads:\s*false/);
  assert.match(analytics, /clarityCall\("event", name\)/);
  assert.match(analytics, /clarityCall\("upgrade", "generate_lead"\)/);
});
