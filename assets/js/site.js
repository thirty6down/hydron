/* Hydron site scripts. Small, dependency-free, and free of device storage.
 *
 * This file must not set cookies or use any browser storage: that needs consent under PECR, and the site is built
 * to need none. Attribution (utm_source, utm_medium, utm_campaign) travels in the URL: every internal link on a
 * page is given the visitor's UTM tags when the page loads, and the enquiry form reads them from the address bar
 * when it is sent. `npm run check` fails the build if this file starts using storage.
 *
 * Features (each is optional: the page works without JavaScript):
 *   1. UTM tags carried across internal links
 *   2. Enquiry form: sent with fetch when possible, a normal form post otherwise; honest status messages
 *   3. Preview mode when no enquiry endpoint is configured: nothing is sent, and the page says so
 *   4. Phone and email click beacons to the enquiry service
 *   5. Case-study library filter
 *   6. Click-to-load YouTube videos: nothing is requested from YouTube until the visitor chooses to play
 *   7. How-it-works animation (home and technology pages): head crosses the steel, coating comes off in pieces; Induce, Heat, Disbond, Lift in step with the list
 */
(function () {
  "use strict";

  var UTM = ["utm_source", "utm_medium", "utm_campaign"];
  var params = new URLSearchParams(location.search);

  // ---- helpers -------------------------------------------------------------------------------------------------
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }

  function currentUtm() {
    var p = new URLSearchParams(location.search), out = {};
    UTM.forEach(function (k) { var v = p.get(k); if (v) out[k] = v.slice(0, 150); });
    return out;
  }

  // The visitor's referrer, only when it is another site. Internal navigation is not a referrer.
  function externalReferrer() {
    if (!document.referrer) return "";
    try {
      var r = new URL(document.referrer);
      if (r.host === location.host) return "";
      return r.origin + r.pathname; // no query string: it can carry personal data
    } catch (e) { return ""; }
  }

  function endpoint() {
    var meta = document.querySelector('meta[name="enquiry-endpoint"]');
    var v = meta && meta.getAttribute("content");
    if (v) return v;
    var f = document.querySelector("form[data-enquiry]");
    return (f && f.getAttribute("action")) || "";
  }

  function eventUrl() {
    var ep = endpoint();
    if (!ep) return "";
    var u = ep.replace(/\/enquiry\/?$/, "/event");
    return u !== ep ? u : ep.replace(/\/?$/, "/") + "event";
  }

  // ---- 1. carry UTM tags across internal links ------------------------------------------------------------------
  function decorateLinks() {
    var utm = currentUtm();
    if (!Object.keys(utm).length) return;
    each(document.querySelectorAll("a[href]"), function (a) {
      var raw = a.getAttribute("href");
      if (!raw || raw.charAt(0) === "#" || /^(mailto:|tel:|javascript:)/i.test(raw) || a.hasAttribute("download")) return;
      var u;
      try { u = new URL(a.href, location.href); } catch (e) { return; }
      if (u.origin !== location.origin || !/^https?:$/.test(u.protocol)) return;
      if (/\.[a-z0-9]{2,5}$/i.test(u.pathname) && !/\.html?$/i.test(u.pathname)) return; // PDFs and other files keep their URLs
      if (u.pathname === location.pathname && u.hash) return; // same-page anchors
      var changed = false;
      Object.keys(utm).forEach(function (k) { if (!u.searchParams.has(k)) { u.searchParams.set(k, utm[k]); changed = true; } });
      if (changed) a.setAttribute("href", u.pathname + u.search + u.hash);
    });
  }

  // ---- 2 and 3. enquiry forms -----------------------------------------------------------------------------------
  function fillAttribution(form) {
    var utm = currentUtm();
    // The address bar wins. A page that carries its own campaign tag (data-campaign on the form, set from the
    // page's front matter) supplies utm_campaign when the visitor arrived without one.
    if (!utm.utm_campaign && form.getAttribute("data-campaign")) utm.utm_campaign = form.getAttribute("data-campaign").slice(0, 150);
    UTM.forEach(function (k) { var el = form.querySelector('[name="' + k + '"]'); if (el) el.value = utm[k] || ""; });
    var r = form.querySelector('[name="referrer"]');
    if (r) r.value = externalReferrer();
    var p = form.querySelector('[name="page"]');
    if (p && !p.value) p.value = location.pathname;
  }

  function ensureHoneypot(form) {
    if (form.querySelector('[name="website"]')) return;
    var wrap = document.createElement("div");
    wrap.setAttribute("aria-hidden", "true");
    wrap.style.cssText = "position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden";
    var input = document.createElement("input");
    input.type = "text"; input.name = "website"; input.tabIndex = -1; input.autocomplete = "off";
    wrap.appendChild(input);
    form.appendChild(wrap);
  }

  function statusEl(form) {
    var s = form.querySelector("[data-enquiry-status]");
    if (!s) {
      s = document.createElement("small");
      s.setAttribute("data-enquiry-status", "");
      form.appendChild(s);
    }
    s.setAttribute("role", "status");
    s.setAttribute("aria-live", "polite");
    s.tabIndex = -1;
    return s;
  }

  function fallbackLinks() {
    var out = [];
    var tel = document.querySelector('a[href^="tel:"]');
    if (tel) out.push({ href: tel.getAttribute("href"), text: tel.textContent.trim() });
    var mail = document.querySelector('a[href^="mailto:"]');
    if (mail) out.push({ href: mail.getAttribute("href"), text: mail.textContent.trim() });
    return out;
  }

  // Writes a message into the status element using text nodes only (never HTML), then adds phone/email links.
  function say(form, state, message, opts) {
    opts = opts || {};
    var s = statusEl(form);
    s.setAttribute("data-state", state);
    s.textContent = "";
    var p = document.createElement("span");
    p.textContent = message;
    s.appendChild(p);
    if (opts.details && opts.details.length) {
      opts.details.forEach(function (d) {
        s.appendChild(document.createElement("br"));
        var line = document.createElement("span");
        line.textContent = d;
        s.appendChild(line);
      });
    }
    if (opts.fallback) {
      var links = fallbackLinks();
      if (links.length) {
        s.appendChild(document.createTextNode(" Please contact us directly: "));
        links.forEach(function (l, i) {
          if (i) s.appendChild(document.createTextNode(" or "));
          var a = document.createElement("a");
          a.href = l.href; a.textContent = l.text;
          s.appendChild(a);
        });
        s.appendChild(document.createTextNode("."));
      }
    }
    if (opts.focus) s.focus();
  }

  var FIELD_LABELS = { name: "Name", contact: "Email or phone", what: "What needs removing", asset: "Asset", coating: "Coating", steel: "Steel thickness", constraint: "Constraint", area: "Area", timeline: "Timeline", photos: "Photos" };

  function submitWithFetch(form, ep) {
    var button = form.querySelector('button[type="submit"], input[type="submit"]');
    var original = button ? button.textContent : "";
    fillAttribution(form);
    each(form.querySelectorAll("[aria-invalid]"), function (el) { el.removeAttribute("aria-invalid"); });
    if (form.getAttribute("aria-busy") === "true") return;
    form.setAttribute("aria-busy", "true");
    if (button) { button.disabled = true; if (button.tagName === "BUTTON") button.textContent = "Sending…"; }
    say(form, "sending", "Sending your enquiry…");

    // Photos need a multipart body (the browser sets the boundary, so no Content-Type header). Without photos the
    // enquiry stays a small urlencoded post, as before.
    var fd = new FormData(form);
    var hasPhotos = fd.getAll("photos").some(function (f) { return f && f.size > 0; });
    if (!hasPhotos) fd.delete("photos");
    var body = hasPhotos ? fd : new URLSearchParams(fd).toString();
    var ctl = "AbortController" in window ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, hasPhotos ? 90000 : 20000) : null;

    function done() {
      if (timer) clearTimeout(timer);
      form.removeAttribute("aria-busy");
    }
    function failed(message, details) {
      done();
      if (button) { button.disabled = false; if (button.tagName === "BUTTON") button.textContent = original; }
      say(form, "error", message, { fallback: true, focus: true, details: details });
    }

    fetch(ep, {
      method: "POST",
      headers: hasPhotos ? { "Accept": "application/json" } : { "Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json" },
      body: body,
      signal: ctl ? ctl.signal : undefined
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) { return { res: res, data: data }; });
    }).then(function (r) {
      // Success only when the server says so, in its own words.
      if (r.res.ok && r.data && r.data.ok === true) {
        done();
        form.reset();
        fillAttribution(form);
        if (button) { button.disabled = true; if (button.tagName === "BUTTON") button.textContent = "Enquiry sent"; }
        say(form, "success", "Thank you, we have your enquiry. An engineer will read it and reply." + (r.data.id ? " Reference: " + r.data.id + "." : ""), { focus: true });
        return;
      }
      if (r.res.status === 422 && r.data && r.data.fields) {
        var details = [];
        Object.keys(r.data.fields).forEach(function (k) {
          var el = form.querySelector('[name="' + k + '"]');
          if (el) el.setAttribute("aria-invalid", "true");
          details.push((FIELD_LABELS[k] || k) + ": " + r.data.fields[k]);
        });
        done();
        if (button) { button.disabled = false; if (button.tagName === "BUTTON") button.textContent = original; }
        say(form, "error", "Your enquiry has not been sent yet. Please check these details.", { details: details, focus: true });
        var first = form.querySelector("[aria-invalid]"); if (first) first.focus();
        return;
      }
      if (r.res.status === 429) return failed("Your enquiry has not been sent: there have been a lot of enquiries from your connection just now.");
      failed("Your enquiry has not been sent: the form service did not confirm it.");
    }).catch(function () {
      failed("Your enquiry has not been sent: we could not reach the form service.");
    });
  }

  // Deep links such as /contact/?route=hire preselect the "What is this about?" select.
  function preselectRoute(form) {
    var sel = form.querySelector('select[name="route"]');
    var want = params.get("route");
    if (!sel || !want) return;
    each(sel.options, function (o) { if (o.value === want) sel.value = want; });
  }

  // Deep links such as /contact/?coating=Lead-based preselect the Coating select and open the optional detail.
  function preselectCoating(form) {
    var sel = form.querySelector('select[name="coating"]');
    var want = params.get("coating");
    if (!sel || !want) return;
    each(sel.options, function (o) {
      if (o.value === want || o.text === want) {
        sel.value = o.value || o.text;
        var d = sel.closest("details");
        if (d) d.open = true;
      }
    });
  }

  // Comparison animation: reveal and wire the Pause button (the animation itself is CSS and runs without JavaScript).
  function setUpCompare() {
    var fig = document.getElementById("cmp");
    var btn = fig && fig.querySelector("[data-cmp-toggle]");
    if (!btn) return;
    // Keep the three lanes in step: restart every animation together each time the figure scrolls into view,
    // and hold them while it is off screen (animations that run unseen drift apart and waste effort).
    function restart() {
      if (!fig.getAnimations) return;
      fig.getAnimations({ subtree: true }).forEach(function (a) { try { a.currentTime = 0; } catch (e) {} });
    }
    if (window.IntersectionObserver) {
      fig.classList.add("is-offscreen");
      new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { restart(); fig.classList.remove("is-offscreen"); }
          else fig.classList.add("is-offscreen");
        });
      }, { threshold: 0.25 }).observe(fig);
    }
    btn.hidden = false;
    btn.addEventListener("click", function () {
      var paused = fig.classList.toggle("is-paused");
      btn.setAttribute("aria-pressed", paused ? "true" : "false");
      btn.textContent = paused ? "Play animation" : "Pause animation";
    });
  }

  // Photo attachments. The visitor can add photos in several goes, see them listed, and remove any one. Limits come from
  // data-max-files and data-max-mb on the field (set in site.yml). Anything rejected is named, never silently dropped.
  var PHOTO_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;
  function formatSize(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function setUpPhotos(form) {
    var box = form.querySelector("[data-photos]");
    var input = box && box.querySelector("[data-photos-input]");
    if (!input) return;
    var list = box.querySelector("[data-photos-list]");
    var err = box.querySelector("[data-photos-error]");
    var maxFiles = parseInt(box.getAttribute("data-max-files"), 10) || 5;
    var maxBytes = (parseFloat(box.getAttribute("data-max-mb")) || 10) * 1048576;
    var kept = [];
    var canSet = true;
    try { new DataTransfer(); } catch (e) { canSet = false; }

    function sync() {
      if (canSet) {
        var dt = new DataTransfer();
        kept.forEach(function (f) { dt.items.add(f); });
        input.files = dt.files;
      }
      list.textContent = "";
      kept.forEach(function (f, i) {
        var li = document.createElement("li");
        var name = document.createElement("span");
        name.textContent = f.name + " (" + formatSize(f.size) + ")";
        li.appendChild(name);
        var rm = document.createElement("button");
        rm.type = "button";
        rm.className = "photos-remove";
        rm.textContent = "Remove";
        rm.setAttribute("aria-label", "Remove " + f.name);
        rm.addEventListener("click", function () { kept.splice(i, 1); sync(); showPhotoError(""); input.focus(); });
        li.appendChild(rm);
        list.appendChild(li);
      });
      list.hidden = !kept.length;
    }
    function showPhotoError(msg) { err.textContent = msg; err.hidden = !msg; }

    input.addEventListener("change", function () {
      var problems = [];
      var picked = Array.prototype.slice.call(input.files || []);
      if (!canSet) kept = []; // without DataTransfer a new choice replaces the old one
      picked.forEach(function (f) {
        var isImage = /^image\//.test(f.type) || PHOTO_EXT.test(f.name); // HEIC often arrives with no type
        if (!isImage) problems.push(f.name + " is not a photo (use JPEG, PNG, WebP or HEIC).");
        else if (f.size > maxBytes) problems.push(f.name + " is " + formatSize(f.size) + ", over the " + (maxBytes / 1048576) + " MB limit.");
        else if (kept.some(function (k) { return k.name === f.name && k.size === f.size && k.lastModified === f.lastModified; })) return;
        else if (kept.length >= maxFiles) problems.push(f.name + " was not added: the limit is " + maxFiles + " photos.");
        else kept.push(f);
      });
      if (canSet) sync();
      else { // cannot rewrite the selection: if anything was rejected, clear it so nothing unchecked is sent
        if (problems.length) { input.value = ""; kept = []; }
        else kept = picked;
        list.hidden = true;
      }
      showPhotoError(problems.join(" "));
    });
    form.addEventListener("reset", function () { kept = []; list.textContent = ""; list.hidden = true; showPhotoError(""); });
  }

  function setUpForm(form) {
    fillAttribution(form);
    preselectRoute(form);
    preselectCoating(form);
    // Without an endpoint the submit button is rendered disabled (a no-JavaScript visitor would otherwise post to
    // this page). With JavaScript it is live, and says honestly that this is a preview.
    var pb = form.querySelector("button[data-preview]");
    if (pb && !form.getAttribute("action")) pb.disabled = false;
    ensureHoneypot(form);
    statusEl(form);
    setUpPhotos(form);
    form.addEventListener("submit", function (e) {
      var ep = form.getAttribute("action") || "";
      if (!ep) {
        // Preview mode: nothing is collected, and the page says so.
        e.preventDefault();
        say(form, "preview", "Preview only: enquiries are not being collected yet, so nothing was sent.", { fallback: true });
        return;
      }
      if (!window.fetch || !window.FormData || !window.URLSearchParams) { fillAttribution(form); return; } // ordinary form post
      if (!form.checkValidity()) { return; } // let the browser show its own messages
      e.preventDefault();
      submitWithFetch(form, ep);
    });
  }

  // ---- 4. phone and email click beacons -------------------------------------------------------------------------
  function sendEvent(name) {
    var url = eventUrl();
    if (!url) return; // preview mode: nothing is sent
    var payload = Object.assign({ event: name, page: location.pathname }, currentUtm());
    var data = JSON.stringify(payload);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(url, data)) return;
    } catch (e) { /* fall through */ }
    try { fetch(url, { method: "POST", body: data, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(function () {}); } catch (e) { /* ignore */ }
  }

  function setUpBeacons() {
    each(document.querySelectorAll('a[href^="tel:"]'), function (a) { a.addEventListener("click", function () { sendEvent("phone-click"); }); });
    each(document.querySelectorAll('a[href^="mailto:"]'), function (a) { a.addEventListener("click", function () { sendEvent("email-click"); }); });
  }

  // ---- 5. case-study library filter -----------------------------------------------------------------------------
  function setUpFilter() {
    var chips = document.querySelectorAll(".chip[data-filter]");
    var rows = document.querySelectorAll("table.lib tbody tr");
    if (!chips.length) return;
    function apply(k) {
      each(chips, function (c) { var on = c.dataset.filter === k; c.classList.toggle("on", on); c.setAttribute("aria-pressed", on ? "true" : "false"); });
      each(rows, function (r) { r.hidden = !(k === "all" || r.dataset.sector === k); });
    }
    each(chips, function (c) { c.addEventListener("click", function () { apply(c.dataset.filter); }); });
    if (params.get("sector")) apply(params.get("sector"));
  }

  // ---- 6. click-to-load YouTube ---------------------------------------------------------------------------------
  // Markup: <div data-youtube="VIDEO_ID" data-title="..."><a href="https://www.youtube.com/watch?v=VIDEO_ID">Watch on YouTube</a></div>
  // Without JavaScript the link goes to YouTube. With it, the first click swaps in the player. Until then the
  // page makes no request to YouTube.
  function setUpVideos() {
    each(document.querySelectorAll("[data-youtube]"), function (box) {
      var id = box.getAttribute("data-youtube") || "";
      if (!/^[A-Za-z0-9_-]{6,20}$/.test(id)) return;
      box.addEventListener("click", function (e) {
        var t = e.target;
        if (!(t instanceof Element) || !t.closest("a, button")) return;
        e.preventDefault();
        var f = document.createElement("iframe");
        f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(id) + "?autoplay=1&rel=0";
        f.title = box.getAttribute("data-title") || "Video";
        f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
        f.setAttribute("allowfullscreen", "");
        f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
        f.setAttribute("loading", "lazy");
        f.style.cssText = "width:100%;aspect-ratio:16/9;border:0;display:block";
        box.textContent = "";
        box.appendChild(f);
        f.focus();
      });
    });
  }

  // ---- 7. how-it-works animation ---------------------------------------------------------------------------------
  // "Version F" (the restyle of Version E): the camera is still, the head crosses the steel, and the coating leaves in
  // pieces that peel, are carried over the scraper and drop into a container travelling with the head, which collects them for disposal (see pose() below). One function of time draws every frame, so the four
  // stages cannot drift from the picture. The stage label is fixed bottom left and a thin marker on the steel shows where
  // the current stage happens. The stage buttons (and the step list beside the picture) jump to that part of the pass.
  // Cost control: the loop runs only while the animation is playing AND on screen AND the tab is visible
  // (IntersectionObserver and the Page Visibility API); when paused it draws once per interaction.
  // prefers-reduced-motion starts on the still frame in the markup and moves only if the visitor presses Play or a stage
  // button. Without JavaScript the markup is a still frame plus the four steps as text. No storage is used.
  // If you change the geometry or timing here, recompute the still frame in partials/how-it-works.njk (t = 0.40, stage 4).
  function setUpHowItWorks() {
    var root = document.getElementById("hiw");
    if (!root) return;
    var grid = root.closest(".howgrid");
    var ctrl = document.getElementById("hiw-ctrl"), cap = document.getElementById("hiw-cap");
    var tog = document.getElementById("hiw-toggle");
    var pills = root.querySelectorAll(".hiw-pill");
    var items = grid ? grid.querySelectorAll(".hsteps li") : [];
    var chunkEls = root.querySelectorAll(".hiw-chunk");
    if (!ctrl || !tog || !chunkEls.length) return;
    var $ = function (id) { return document.getElementById(id); };
    var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

    var TT = 48000, H0 = 235, H1 = 1060, BAGOFF = 290, STILL = 0.4;
    var clamp = function (x) { return Math.min(1, Math.max(0, x)); };
    var ss = function (x) { return x * x * (3 - 2 * x); };
    var el = {
      scene: $("hiw-scene"), head: $("hiw-head"), heat: $("hiw-heat"), scr: $("hiw-scr"), bagb: $("hiw-bagb"), bagf: $("hiw-bagf"),
      w1: $("hiw-w1"), w2: $("hiw-w2"), heap: $("hiw-heap"), zone: $("hiw-zone"),
      tagr: $("hiw-tagr"), tagl: $("hiw-tagl"), bdg: $("hiw-bdg"), num: $("hiw-num"), ttl: $("hiw-ttl"), s1: $("hiw-s1"), s2: $("hiw-s2"), capT: $("hiw-cap-label"), capP: $("hiw-cap-p")
    };
    var CH = Array.prototype.map.call(chunkEls, function (g) {
      // on: the markup's still frame bakes a transform into some pieces; the first draw must clear it from any piece that should start flat
      return { g: g, cx: parseFloat(g.getAttribute("data-cx")), w: parseFloat(g.getAttribute("data-w")), gone: g.style.display === "none", on: g.hasAttribute("transform") };
    });
    // Stage names and text come from the page's own step list, so the copy lives in one place (front matter).
    var steps = [];
    Array.prototype.forEach.call(items, function (li) {
      steps.push({ t: li.querySelector("h3").textContent, p: li.querySelector("p").textContent });
    });
    // c: badge colour; z: colour of the marker on the steel.
    var FOC = {
      1: { c: "#0c6a8a", z: "#5fb7d4", s: ["high-frequency magnetic field", "passes through the coating"] },
      2: { c: "#b45f06", z: "#e8a13a", s: ["induced heating in the top", "fraction of a millimetre of steel"] },
      3: { c: "#0c6a8a", z: "#5fb7d4", s: ["the bond between steel", "and coating breaks"] },
      4: { c: "#0c6a8a", z: "#5fb7d4", s: ["scraper lifts the coating off", "and collects it for disposal"] }
    };
    var et = STILL, focus = 4, pinned = 4, playing = false, visible = true, raf = 0, last = 0, lastT = 0, first = true;
    var cur = { cx: 0, rx: 90 };

    function setFocus(k) {
      focus = k;
      var f = FOC[k], st = steps[k - 1];
      el.bdg.setAttribute("fill", f.c);
      el.zone.setAttribute("fill", f.z);
      el.num.textContent = k;
      el.ttl.textContent = st ? st.t : "";
      el.s1.textContent = f.s[0]; el.s2.textContent = f.s[1];
      if (el.capT && st) { el.capT.textContent = k + " " + st.t; el.capP.textContent = st.p; }
      Array.prototype.forEach.call(pills, function (b) { b.setAttribute("aria-pressed", String(+b.getAttribute("data-n") === k)); });
      Array.prototype.forEach.call(items, function (li, i) { li.classList.toggle("is-active", i + 1 === k); });
    }
    // The pass is split into four stages so the label is a function of time as well.
    // Stage 4 is the long steady part of the pass (the lift repeats along the steel), so it gets the rest of the loop.
    function autoFocus(t) { return t < 0.2 ? 1 : t < 0.34 ? 2 : t < 0.48 ? 3 : 4; }
    function stageTime(k) { return [0.14, 0.27, 0.41, 0.58][k - 1]; }   // a moment when stage k is clearly on screen
    function heapPath(n) {   // n counts pieces in the bag, fractional while one lands, so the heap rises smoothly
      var h = Math.min(20, 2 + n * 2.4);
      return "M-38 242 L-32 " + (238 - h * 0.5).toFixed(1) + " L-20 " + (233 - h * 0.9).toFixed(1) + " L-8 " + (236 - h).toFixed(1) +
        " L6 " + (231 - h * 0.95).toFixed(1) + " L19 " + (235 - h * 0.8).toFixed(1) + " L30 " + (238 - h * 0.5).toFixed(1) + " L38 242 Z";
    }
    // ---- the pieces ----------------------------------------------------------------------------------------------
    // Each piece goes through four phases, all functions of how far the head has travelled past it (dx, in drawing units):
    //   loosen  the cracks open a hair                      (dx 20 to 60)
    //   peel    hinged on its right end, the left end lifts as the scraper gets under it (about p0 to p1)
    //   carry   slides clear up and back over the scraper to above the bag mouth, slowing as it clears (p1 to c1)
    //   drop    free fall into the bag, accelerating, tumbling flat; it lands behind the bag's front wall (c1 to g1)
    // PV varies each piece (index = piece, left to right) so no two move alike. Angles in degrees, clockwise positive.
    var DEG = Math.PI / 180;
    var PV = {
      dl:   [0, -4, 3, -2, 5, -5, 2, -3, 1],                     // timing offset
      thp:  [30, 34, 28, 36, 31, 33, 27, 35, 32],                // peel angle at release
      thc:  [58, 68, 50, 72, 60, 54, 70, 62, 56],                 // angle at the top of the carry
      rot:  [8, -10, 12, -6, 4, -12, 10, -4, 6],                 // landing angle, around 180 (flat, turned over)
      aoff: [4, 10, -4, 14, 0, 8, -8, 16, 2],                    // where over the bag the carry tops out
      ay:   [208, 202, 214, 198, 210, 204, 216, 200, 206],       // how high
      fd:   [36, 32, 40, 34, 38, 32, 41, 35, 37],                // how long the drop takes
      land: [-4, 3, -2, 5, 0, -5, 3, -4, 2]                      // where it lands in the bag
    };
    function pieceTimes(c, i) {
      var p1 = 98 + c.w / 2 + PV.dl[i], c1 = p1 + 66;
      return { p0: 92 - c.w / 2 + PV.dl[i], p1: p1, c1: c1, g1: c1 + PV.fd[i] };
    }
    // Returns 1 (landed, out of sight), 0 (still flat on the steel), or the pose {x, y, a} of the piece's centre.
    function pose(c, i, hx, bx) {
      var dx = hx - c.cx, T = pieceTimes(c, i);
      if (dx >= T.g1) return 1;
      var D = ss(clamp((dx - 20) / 40));
      if (D <= 0) return 0;
      var Pf = ss(clamp((dx - T.p0) / (T.p1 - T.p0)));
      var a = 1.2 * D + (PV.thp[i] - 1.2) * Pf;
      var xr = c.cx + c.w / 2, ux = c.cx - xr, uy = 287 - 300;          // the centre, relative to the hinge (bottom right corner)
      var cs = Math.cos(a * DEG), sn = Math.sin(a * DEG);
      var x = xr + ux * cs - uy * sn, y = 300 + ux * sn + uy * cs, L = 0;
      if (dx > T.p1) {
        var Q = clamp((dx - T.p1) / (T.c1 - T.p1));
        var ax = bx + PV.aoff[i], ay = PV.ay[i];
        x += (ax - x) * (1 - Math.pow(1 - Q, 1.5));
        y += (ay - y) * (1 - Math.pow(1 - Q, 2.2));                    // rises faster than it travels: an arc
        a = PV.thp[i] + (PV.thc[i] - PV.thp[i]) * ss(Q);
        if (dx > T.c1) {
          var G = clamp((dx - T.c1) / PV.fd[i]);
          x = bx + PV.aoff[i] + (PV.land[i] - PV.aoff[i]) * G;
          y = ay + (272 - ay) * G * G;                                 // gravity: distance grows with the square of time
          a = PV.thc[i] + (180 + PV.rot[i] - PV.thc[i]) * ss(clamp(G / 0.75));   // flat before it lands
          L = ss(clamp((G - 0.6) / 0.4));
        }
      }
      return { x: x, y: y, a: a, L: L };
    }

    // The two callouts ("Induction field", "Heated steel") ride beside the head, to its right while there is room and to its
    // left once the head is past the middle. Returns their opacities [right set, left set].
    function tagOpacity(hx) {
      var sw = ss(clamp((hx - 540) / 40));
      return [1 - sw, sw * (1 - ss(clamp((hx - 900) / 80)))];
    }
    function render(t, dt) {
      if (t < lastT - 0.5) first = true;   // the loop restarted: do not glide the marker back across the picture
      lastT = t;
      var af = pinned || autoFocus(t);
      if (af !== focus) setFocus(af);
      // The head eases in and out a little (60% steady travel, 40% smoothstep), as a person starts and stops a pass.
      var u = clamp((t - 0.06) / 0.78), hx = H0 + (H1 - H0) * (0.6 * u + 0.4 * ss(u)), bx = hx - BAGOFF;
      var op = Math.min(ss(clamp(t / 0.04)), 1 - ss(clamp((t - 0.95) / 0.05)));
      el.scene.setAttribute("opacity", op.toFixed(3));
      var hxs = hx.toFixed(2), wa = (hx / 9 * 57.2958).toFixed(1);
      el.head.setAttribute("transform", "translate(" + hxs + " 0)");
      if (el.w1) el.w1.setAttribute("transform", "rotate(" + wa + ")"); if (el.w2) el.w2.setAttribute("transform", "rotate(" + wa + ")");
      el.heat.setAttribute("transform", "translate(" + hxs + " 0)");
      el.tagr.setAttribute("transform", "translate(" + hxs + " 0)"); el.tagl.setAttribute("transform", "translate(" + hxs + " 0)");
      var tg = tagOpacity(hx);
      el.tagr.setAttribute("opacity", tg[0].toFixed(3)); el.tagl.setAttribute("opacity", tg[1].toFixed(3));
      var n = 0, sh = 0;
      CH.forEach(function (c, i) {
        var tau = hx - c.cx - pieceTimes(c, i).p1;
        if (tau > 0 && tau < 28) sh += 1.1 * (1 - tau / 28) * Math.sin(tau * 0.75);   // the scraper shudders as a piece comes free
        var P = pose(c, i, hx, bx);
        if (P === 1) { n++; if (!c.gone) { c.g.style.display = "none"; c.gone = true; } return; }
        if (c.gone) { c.g.style.display = ""; c.gone = false; }
        if (P === 0) { if (c.on) { c.g.removeAttribute("transform"); c.on = false; } return; }
        c.on = true;
        n += P.L;
        c.g.setAttribute("transform", "translate(" + P.x.toFixed(2) + " " + P.y.toFixed(2) + ") rotate(" + P.a.toFixed(2) + ") translate(" + (-c.cx) + " -287)");
      });
      el.scr.setAttribute("transform", "translate(" + (hx - 150).toFixed(2) + " " + sh.toFixed(2) + ")");
      el.bagb.setAttribute("transform", "translate(" + bx.toFixed(2) + " 0)");
      el.bagf.setAttribute("transform", "translate(" + bx.toFixed(2) + " 0)");
      el.heap.setAttribute("d", heapPath(n));
      // The marker on the steel shows where the current stage happens, relative to the head.
      var Z = { 1: [hx + 30, 100], 2: [hx, 70], 3: [hx - 92, 46], 4: [hx - 200, 90] }[focus];
      var k = first ? 1 : 1 - Math.pow(0.02, dt / 1000);
      first = false;
      cur.cx += (Z[0] - cur.cx) * k; cur.rx += (Z[1] - cur.rx) * k;
      el.zone.setAttribute("x", (cur.cx - cur.rx).toFixed(1)); el.zone.setAttribute("width", (cur.rx * 2).toFixed(1));
    }
    function running() { return playing && visible && !document.hidden; }
    function frame(now) {
      raf = 0;
      var dt = Math.min(100, now - last);
      last = now;
      if (running()) et = (et + dt / TT) % 1;
      render(et, dt);
      if (running()) raf = window.requestAnimationFrame(frame);
    }
    function kick() { if (!raf) { last = performance.now(); raf = window.requestAnimationFrame(frame); } }
    function sync() {
      root.classList.toggle("is-paused", !running());
      tog.textContent = playing ? "Pause" : "Play";
      tog.setAttribute("aria-label", playing ? "Pause animation" : "Play animation");
      if (running()) kick();
    }
    function still() { if (!raf) { first = true; render(et, 33); } }   // one draw after a change while paused
    // Jump to the middle of a stage and hold there (directors, 4 Dec 2026): choosing a stage pauses; Play resumes from it.
    function seek(k) { pinned = 0; et = stageTime(k); first = true; setFocus(k); playing = false; sync(); still(); }

    Array.prototype.forEach.call(pills, function (b) { b.addEventListener("click", function () { seek(+b.getAttribute("data-n")); }); });
    Array.prototype.forEach.call(items, function (li, i) { li.addEventListener("click", function () { seek(i + 1); }); });
    tog.addEventListener("click", function () {
      playing = !playing;
      if (playing) pinned = 0;   // the stillness was only the reduced-motion default: let the stages follow the pass
      sync();
      if (!playing) still();
    });
    document.addEventListener("visibilitychange", sync);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; sync(); }, { threshold: 0.15 }).observe(root);
    }
    if (reduce.addEventListener) reduce.addEventListener("change", function () { if (reduce.matches) { playing = false; sync(); } });

    if (grid) grid.setAttribute("data-live", "");
    cap.hidden = false; ctrl.hidden = false;
    if (reduce.matches) {
      playing = false; et = STILL; pinned = 4;     // the still frame already in the markup
    } else {
      playing = true; et = 0; pinned = 0;          // start at the very beginning of a pass (the scene fades in from nothing)
    }
    first = true; setFocus(pinned || autoFocus(et)); sync();
    // Draw the first frame NOW, then lift the CSS cover that hid the markup's still frame until this point, so the
    // visitor never sees the still frame jump to a half-faded start frame.
    render(et, 33);
    root.classList.add("is-ready");
  }


  // ---- 7. quick fit check ---------------------------------------------------------------------------------------
  // Markup: <form data-fitcheck> with selects named surface, thickness, job, coating, hazard, and an output <div data-fitcheck-out>.
  // Rules come only from the stated limits on the site (steel only, 5 mm or thicker, existing coatings only, the epoxy and
  // thermoplastic notes, hazardous coatings). It reads the answers in the page and sends and stores nothing.
  function setUpFitCheck() {
    var form = document.querySelector("form[data-fitcheck]");
    var out = document.querySelector("[data-fitcheck-out]");
    if (!form || !out) return;
    function v(n) { return (form.elements[n] && form.elements[n].value) || ""; }
    function el(tag, text, cls) { var e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
    function link(href, text) { var a = el("a", text); a.href = href; return a; }
    function run() {
      var verdict = "fits", head = "", notes = [], more = [];
      if (v("surface") === "other") { verdict = "wrong"; head = "Probably the wrong tool."; notes.push("RPR heats steel by induction, so other substrates are not suitable."); }
      else if (v("job") === "new") { verdict = "wrong"; head = "Probably the wrong tool."; notes.push("RPR removes coatings and does not apply them. Work that only installs new protection gives it nothing to remove."); }
      else {
        if (v("thickness") === "thin") { verdict = "trial"; head = "Needs a trial first."; notes.push("We recommend steel 5 mm or thicker. Backside coatings or insulation can be affected on thinner steel, so a trial comes first."); }
        else if (v("thickness") === "unknown") { verdict = "ask"; head = "Looks promising. We need the steel thickness."; notes.push("We recommend steel 5 mm or thicker. If you can find the thickness, or send a photo of an edge with a tape beside it, we can say more."); }
        else if (v("surface") === "unknown") { verdict = "ask"; head = "Looks promising. First, is it steel?"; notes.push("RPR works on steel only. Send a photo and we will tell you what we see."); }
        else { head = "Looks like a fit."; notes.push("Steel, 5 mm or thicker, with an existing coating to remove is the ground RPR works on."); }
        var c = v("coating");
        if (c === "rubber") more.push("Rubber and ebonite linings are on file at Ineos Runcorn and Shell Moerdijk. Thermoplastic linings such as chlorinated rubber can melt back slightly and take a wash before recoating.");
        if (c === "epoxy") more.push("Tell us the cure type. For amine- and amide-cured epoxies the Norwegian thermal report says exposure to harmful degradation products cannot be excluded, so we advise on fume controls before work starts.");
        if (c === "pfp") more.push("Fireproofing is on file at the FPSO blast wall (Thermolag, 4 to 32 mm) and a gas well head (Chartek). Corners and hard-to-reach areas were chiselled, and a sweep blast followed before re-protection.");
        if (c === "antiskid") more.push("Anti-skid is on file at Marston Green, a Norwegian-sector deck and the M/T Sahara. Brackets and tight geometry were slower.");
        if (c === "pipe") more.push("Pipe coatings are on file at a Caspian pipe yard and Eupec. Pipe-mill rates come from a fixed head and a rotating pipe, not from site work.");
        if (c === "thin") more.push("On thin paint over open steel, blasting can keep pace on speed. The case for RPR there is the grit, the containment and the exposure.");
        var h = v("hazard");
        if (h === "lead") more.push("Lead: the Eiffel Tower job measured operator samples well below 10% of the occupational exposure limit, and the occupational-health authority authorised the method. The coating and its waste stay hazardous.");
        if (h === "chromate") more.push("Chromate: RPR has been used on a UK steel structure. Tell us about the coating and we will say what we can stand behind.");
        if (h === "pcb") more.push("PCB: RPR stripped a coating containing some levels of PCB and lead on the Kanmon Bridge in Japan, where sand and UHP were banned.");
        if (h === "asbestos") more.push("If you suspect asbestos, tell us before you sample. Do not take samples without the right controls in place.");
        if (h === "unsure") more.push("If the coating is old, tell us its age and system. If you suspect lead, chromate, PCB or asbestos, say so before anyone samples it.");
      }
      out.textContent = "";
      out.className = "fitout " + verdict;
      out.appendChild(el("p", head, "fithead"));
      notes.concat(more).forEach(function (t) { out.appendChild(el("p", t)); });
      var row = el("p", "", "fitcta");
      var a = link("/hydron/contact/", "Send this to an engineer"); a.className = "btn"; row.appendChild(a);
      out.appendChild(row);
      out.hidden = false;
    }
    form.addEventListener("change", run);
    form.addEventListener("submit", function (e) { e.preventDefault(); run(); });
  }

  // ---- start ----------------------------------------------------------------------------------------------------
  decorateLinks();
  each(document.querySelectorAll("form[data-enquiry]"), setUpForm);
  setUpBeacons();
  setUpFilter();
  setUpVideos();
  setUpHowItWorks();
  setUpCompare();
  setUpFitCheck();
})();
