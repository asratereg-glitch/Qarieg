// Dialogs + progress-fresh helper (admin cover change, delete confirm).
import * as auth from "./auth.js";
import * as publicLib from "./public.js";
import * as cloudsync from "./cloudsync.js";
import * as sync from "./sync.js";
function toast(msg) { const el = document.querySelector('#toast'); if (!el) return; el.textContent = msg; el.classList.remove('hidden'); clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.add('hidden'), 2600); }

// Pull newest reading progress (Supabase account sync + GitHub qari-data
// sync) before opening a book, so mobile/another PC opens on the last
// page read elsewhere. Bounded: a slow network never blocks opening.
let _freshInFlight = null;
export async function ensureProgressFresh() {
  if (_freshInFlight) return _freshInFlight;
  _freshInFlight = (async () => {
    try {
      await Promise.race([
        Promise.allSettled([cloudsync.ensureFresh(), sync.ensureFresh()]),
        new Promise(r => setTimeout(r, 5000)),
      ]);
    } catch (e) { /* offline / signed out: use local progress */ }
  })();
  try { await _freshInFlight; } finally { _freshInFlight = null; }
}

// In-app confirmation: native confirm() can be suppressed in installed
// PWAs/webviews, which made the trash icon look dead. Resolves true only
// on explicit confirm; cancel / backdrop / Escape resolve false.
export function confirmDialog(message, confirmLabel) {
  return new Promise(resolve => {
    const overlay = document.createElement("div");
    overlay.className = "qari-dialog-overlay";
    overlay.innerHTML =
      "<div class=\"qari-dialog\" role=\"alertdialog\" aria-modal=\"true\">" +
      "<p class=\"qari-dialog-msg\"></p>" +
      "<div class=\"qari-dialog-actions\">" +
      "<button type=\"button\" class=\"btn ghost qari-dialog-cancel\">إلغاء</button>" +
      "<button type=\"button\" class=\"btn danger qari-dialog-ok\"></button>" +
      "</div></div>";
    overlay.querySelector(".qari-dialog-msg").textContent = message;
    const ok = overlay.querySelector(".qari-dialog-ok");
    ok.textContent = confirmLabel || "تأكيد";
    const done = v => { overlay.remove(); document.removeEventListener("keydown", onKey); resolve(v); };
    const onKey = e => { if (e.key === "Escape") done(false); };
    overlay.querySelector(".qari-dialog-cancel").addEventListener("click", () => done(false));
    ok.addEventListener("click", () => done(true));
    overlay.addEventListener("click", e => { if (e.target === overlay) done(false); });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(overlay);
    ok.focus();
  });
}

// Downscale/compress a picked cover image (max 400px, JPEG), mirroring
// the publish-flow cover step in app.js.
function downscaleCover(file, cb) {
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    try {
      const scale = Math.min(1, 400 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      cb(c.toDataURL("image/jpeg", 0.72));
    } catch (e) { URL.revokeObjectURL(url); cb(null); }
  };
  img.onerror = () => { URL.revokeObjectURL(url); cb(null); };
  img.src = url;
}

// Admin: change a public-library cover from the homepage. Uploaded images
// are stored as a file in qari-public (covers/) and only that book cover
// field is updated via the guarded merge-by-id catalog write. A cover URL
// can be used instead. Preview is shown before saving. Only an admin
// (Supabase profile role admin, auth.isAdmin) may use this; the catalog
// write itself also needs the owner GitHub token already used for
// publish/delete, and failures are shown in the dialog.
export function openCoverDialog(pb, onSaved) {
  if (!auth.isAdmin()) { toast("تغيير الغلاف متاح للأدمن بس"); return; }
  const overlay = document.createElement("div");
  overlay.className = "qari-dialog-overlay";
  overlay.innerHTML =
    "<div class=\"qari-dialog qari-cover-dialog\" role=\"dialog\" aria-modal=\"true\">" +
    "<h3 class=\"qari-dialog-title\">تغيير غلاف «<span class=\"qari-cover-title\"></span>»</h3>" +
    "<img class=\"qari-cover-preview\" alt=\"معاينة الغلاف\">" +
    "<label class=\"qari-cover-label\">ارفع صورة غلاف<input type=\"file\" accept=\"image/*\" class=\"qari-cover-file\"></label>" +
    "<label class=\"qari-cover-label\">أو رابط صورة<input type=\"url\" class=\"qari-cover-url\" placeholder=\"https://…\" dir=\"ltr\"></label>" +
    "<p class=\"qari-cover-status\" role=\"status\"></p>" +
    "<div class=\"qari-dialog-actions\">" +
    "<button type=\"button\" class=\"btn ghost qari-cover-cancel\">إلغاء</button>" +
    "<button type=\"button\" class=\"btn qari-cover-save\">حفظ الغلاف</button>" +
    "</div></div>";

  overlay.querySelector(".qari-cover-title").textContent = pb.title || "";
  const preview = overlay.querySelector(".qari-cover-preview");
  const fileInput = overlay.querySelector(".qari-cover-file");
  const urlInput = overlay.querySelector(".qari-cover-url");
  const status = overlay.querySelector(".qari-cover-status");
  const saveBtn = overlay.querySelector(".qari-cover-save");
  let pickedDataUrl = "";
  if (pb.cover) preview.src = pb.cover; else preview.style.display = "none";
  const close = () => overlay.remove();
  overlay.querySelector(".qari-cover-cancel").addEventListener("click", close);
  overlay.addEventListener("click", e => { if (e.target === overlay) close(); });
  fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    status.textContent = "بيجهّز الصورة…";
    downscaleCover(file, dataUrl => {
      if (!dataUrl) { status.textContent = "معرفناش نقرا الصورة دي، جرّب صورة تانية."; return; }
      pickedDataUrl = dataUrl; urlInput.value = "";
      preview.src = dataUrl; preview.style.display = "";
      status.textContent = "دي المعاينة — اضغط حفظ الغلاف للتأكيد.";
    });
  });
  urlInput.addEventListener("input", () => {
    const u = urlInput.value.trim();
    if (u) { pickedDataUrl = ""; fileInput.value = ""; preview.src = u; preview.style.display = ""; }
  });
  saveBtn.addEventListener("click", async () => {
    if (!auth.isAdmin()) { status.textContent = "تغيير الغلاف متاح للأدمن بس."; return; }
    const url = urlInput.value.trim();
    if (!pickedDataUrl && !url) { status.textContent = "اختار صورة أو حط رابط الأول."; return; }
    if (url && !url.startsWith("https://") && !url.startsWith("http://")) { status.textContent = "الرابط لازم يبدأ بـ https://"; return; }
    saveBtn.disabled = true; status.textContent = "بيحفظ الغلاف…";
    try {
      const cover = pickedDataUrl ? await publicLib.uploadPublicCover(pb.id, pickedDataUrl) : url;
      await publicLib.updatePublicBookCover(pb.id, cover);
      pb.cover = cover;
      close();
      toast("اتغيّر الغلاف ✓");
      try { if (onSaved) onSaved(); } catch (e) { /* cover already saved; a refresh error must not report save failure */ }
    } catch (err) {
      saveBtn.disabled = false;
      status.textContent = "معرفناش نحفظ الغلاف: " + ((err && err.message) || err);
      toast("معرفناش نحفظ الغلاف");
    }
  });
  document.body.appendChild(overlay);
}

