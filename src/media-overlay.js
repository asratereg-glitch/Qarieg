// media-overlay.js — EPUB 3 Media Overlays (SMIL read-along) engine for Qari.
// Parses the OPF manifest (media-overlay attributes) + the SMIL files straight
// from the EPUB zip, drives one <audio> element, and highlights the XHTML
// element whose id matches the current SMIL <par>'s <text src> fragment with
// the standard class `-epub-media-overlay-active`.
// The reader (reader.js) owns the UI: it creates one player per EPUB, feeds it
// the currently displayed section (setChapter) and attaches each rendered
// document (attachDocument) so taps on a sentence can seek the audio.
// No-ops when the book has no media overlays: loadFromBlob returns false and
// every other method guards on empty state, so plain EPUBs are unaffected.

export const MO_ACTIVE_CLASS = '-epub-media-overlay-active';
export const MO_SEEKABLE_CLASS = 'mo-seekable';

/* ---- SMIL clock values: "0:00:03.200", "00:03.200", "3.2s", "3.2", "npt=3.2s" ---- */
export function parseClockValue(v) {
  if (v == null) return null;
  let s = String(v).trim();
  if (!s) return null;
  if (s.toLowerCase().startsWith('npt=')) s = s.slice(4);
  let m = /^([0-9]+):([0-9]{1,2}):([0-9]{1,2}(?:\.[0-9]+)?)$/.exec(s);
  if (m) return (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]);
  m = /^([0-9]{1,2}):([0-9]{1,2}(?:\.[0-9]+)?)$/.exec(s);
  if (m) return (+m[1]) * 60 + parseFloat(m[2]);
  m = /^([0-9]+(?:\.[0-9]+)?)s?$/.exec(s);
  if (m) return parseFloat(m[1]);
  return null;
}

/* "1:02:03" / "12:34" / "0:45" for the player UI. */
export function formatMoTime(sec) {
  if (sec == null || !isFinite(sec) || sec < 0) sec = 0;
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return (h ? h + ':' : '') + mm + ':' + String(r).padStart(2, '0');
}

function safeDecode(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}
function dirOf(p) {
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : p.slice(0, i + 1);
}
/* Resolve a relative href against a base directory inside the zip and
   normalize it ("OEBPS/Text/../ch1.xhtml" -> "OEBPS/ch1.xhtml"). OPF/SMIL
   hrefs are URL-encoded; the zip entries and epub.js spine hrefs are the
   decoded paths, so the result is decoded for matching on both sides. */
export function resolveZipPath(baseDir, href) {
  let rel = String(href || '').split('#')[0].split('?')[0];
  if (!rel) return '';
  if (rel.startsWith('/')) rel = rel.slice(1);
  else if (baseDir) rel = baseDir + rel;
  const out = [];
  for (const seg of rel.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') { out.pop(); continue; }
    out.push(safeDecode(seg));
  }
  return out.join('/');
}
export function normalizeZipPath(p) {
  return resolveZipPath('', p);
}
function splitFragment(src) {
  const i = String(src || '').indexOf('#');
  return i < 0 ? [src || '', ''] : [src.slice(0, i), safeDecode(src.slice(i + 1))];
}

const AUDIO_MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac' };

/* ---- OPF parsing ----
   Returns { overlaysByXhtml: Map<normalized xhtml href, { smilPath, smilDir, itemId, duration }>,
             totalDuration }.
   Total duration comes from <meta property="media:duration"> in <metadata>;
   a per-overlay duration from the same property with refines="#<smil item id>". */
export function parseOpf(opfText, opfDir) {
  const doc = new DOMParser().parseFromString(opfText, 'application/xml');
  const items = new Map();
  for (const it of doc.getElementsByTagName('item')) {
    const id = it.getAttribute('id');
    const href = it.getAttribute('href') || '';
    if (!id || !href) continue;
    items.set(id, {
      id,
      href: resolveZipPath(opfDir, href),
      mediaOverlay: it.getAttribute('media-overlay') || '',
      mediaType: it.getAttribute('media-type') || '',
    });
  }
  let totalDuration = null;
  const durationsByItem = new Map();
  for (const meta of doc.getElementsByTagName('meta')) {
    if ((meta.getAttribute('property') || '') !== 'media:duration') continue;
    const d = parseClockValue((meta.textContent || '').trim());
    if (d == null) continue;
    const refines = (meta.getAttribute('refines') || '').replace(/^#/, '');
    if (refines) durationsByItem.set(refines, d);
    else totalDuration = d;
  }
  const overlaysByXhtml = new Map();
  for (const it of items.values()) {
    if (!it.mediaOverlay) continue;
    // Per the EPUB 3 spec the media-overlay attribute is an IDREF: it names
    // the manifest item of the SMIL document. (Some producers write a path
    // instead, so fall back to resolving the value as a relative href.)
    const smilItem = items.get(it.mediaOverlay);
    const smilPath = smilItem ? smilItem.href : resolveZipPath(opfDir, it.mediaOverlay);
    const smilItemId = smilItem ? smilItem.id : '';
    overlaysByXhtml.set(it.href, {
      smilPath,
      smilDir: dirOf(smilPath),
      itemId: it.id,
      duration: durationsByItem.get(smilItemId) || null,
    });
  }
  return { overlaysByXhtml, totalDuration };
}

/* ---- SMIL parsing ----
   Returns { pars: [{ textHref, textId, audioPath, begin, end }], duration }.
   <text src> is resolved against the SMIL file's folder; the fragment is the
   XHTML element id. <audio src> is resolved the same way; clipBegin/clipEnd
   are SMIL clock values (a "#t=start,end" fragment on the audio src is also
   accepted as a fallback). A par without clipEnd runs until the next par on
   the same audio file starts. */
export function parseSmil(smilText, smilDir) {
  const doc = new DOMParser().parseFromString(smilText, 'application/xml');
  const pars = [];
  for (const parEl of doc.getElementsByTagName('par')) {
    const textEl = parEl.getElementsByTagName('text')[0];
    const audioEl = parEl.getElementsByTagName('audio')[0];
    if (!textEl || !audioEl) continue;
    const [textPath, textFrag] = splitFragment(textEl.getAttribute('src') || '');
    const [audioPathRaw, audioFrag] = splitFragment(audioEl.getAttribute('src') || '');
    let begin = parseClockValue(audioEl.getAttribute('clipBegin'));
    let end = parseClockValue(audioEl.getAttribute('clipEnd'));
    if (begin == null && audioFrag) {
      // The first group must not swallow the comma: "7.5,10.0" is start,end.
      const m = /^t=([0-9:.]+)(?:,([0-9:.]+))?$/.exec(audioFrag);
      if (m) {
        begin = parseClockValue(m[1]);
        if (end == null && m[2]) end = parseClockValue(m[2]);
      }
    }
    if (begin == null) begin = 0;
    pars.push({
      textHref: resolveZipPath(smilDir, textPath),
      textId: textFrag || '',
      audioPath: resolveZipPath(smilDir, audioPathRaw),
      begin,
      end,
    });
  }
  for (let i = 0; i < pars.length; i++) {
    if (pars[i].end == null) {
      const next = pars.slice(i + 1).find(p => p.audioPath === pars[i].audioPath);
      if (next) pars[i].end = next.begin;
    }
  }
  const duration = pars.reduce((m, p) => Math.max(m, p.end || 0), 0) || null;
  return { pars, duration };
}

export class MediaOverlayPlayer {
  /* opts: { onState(state), onTime(currentSec, durationSec), onNavigate(cfi),
     onChapterEnd() — the narration finished the current chapter while playing } */
  constructor(opts) {
    this.opts = opts || {};
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.addEventListener('timeupdate', () => this._onTimeUpdate());
    this.audio.addEventListener('ended', () => this._onAudioEnded());
    this.audio.addEventListener('loadedmetadata', () => this._applyPendingSeek());
    this.audio.addEventListener('error', () => { if (this._currentAudioUrl) console.warn('media overlay: audio error', this._currentAudioUrl); });
    this.zip = null;
    this.overlaysByXhtml = new Map();
    this._opfDir = '';
    this.totalDuration = null;
    this.pars = [];
    this._parById = new Map();
    this.currentXhtml = '';
    this.currentDoc = null;
    this.currentContents = null;
    this.currentPar = null;
    this.activeEl = null;
    this.chapterDuration = null;
    this.playing = false;
    this._currentAudioUrl = null;
    this._pendingSeek = null;
    this._chapterToken = 0;
    this._autoContinue = false; // reader asked the next chapter to resume playing
    this._smilCache = new Map();
    this._audioUrlCache = new Map();
    this._attachedDocs = new Set();
  }

  /* ---- book load ---- */
  async loadFromBlob(blob) {
    if (typeof JSZip === 'undefined') { console.warn('media overlay: JSZip not available'); return false; }
    try {
      this.zip = await JSZip.loadAsync(await blob.arrayBuffer());
      const container = await this.zip.file('META-INF/container.xml').async('text');
      const m = /full-path="([^"]+)"/.exec(container);
      const opfPath = m ? m[1] : 'OEBPS/content.opf';
      const opfFile = this.zip.file(opfPath);
      if (!opfFile) return false;
      const opfText = await opfFile.async('text');
      const opfDir = dirOf(opfPath);
      const parsed = parseOpf(opfText, opfDir);
      this.overlaysByXhtml = parsed.overlaysByXhtml;
      this.totalDuration = parsed.totalDuration;
      this._opfDir = opfDir;
      return this.overlaysByXhtml.size > 0;
    } catch (e) {
      console.warn('media overlay: OPF parse failed', e);
      this.overlaysByXhtml = new Map();
      return false;
    }
  }

  get hasOverlays() { return this.overlaysByXhtml.size > 0; }

  /* epub.js reports chapter hrefs as the bare OPF manifest href
     ("prologue.xhtml"), while the overlay map is keyed by full zip paths
     ("OEBPS/prologue.xhtml"). Resolve the reader href to the map key:
     exact match first, then resolved against the OPF folder, then a
     suffix match. Without this the lookup misses and the narration
     button stays hidden even though the book has overlays. */
  _overlayKeyFor(href) {
    if (!href) return '';
    if (this.overlaysByXhtml.has(href)) return href;
    const resolved = resolveZipPath(this._opfDir || '', href);
    if (this.overlaysByXhtml.has(resolved)) return resolved;
    for (const k of this.overlaysByXhtml.keys()) {
      if (k.endsWith('/' + href)) return k;
    }
    return href;
  }

  /* ---- chapter handling (called by reader.js on 'rendered' / 'relocated') ---- */
  async setChapter(xhtmlHref, doc, contents) {
    const href = normalizeZipPath(xhtmlHref || '');
    const token = ++this._chapterToken;
    const sameChapter = !!href && href === this.currentXhtml;
    this.currentDoc = doc || null;
    this.currentContents = contents || null;
    if (doc) this.attachDocument(doc);
    const key = this._overlayKeyFor(href);
    if (!href || !this.overlaysByXhtml.has(key)) {
      // Chapter with no overlay: stop cleanly (audio, highlight, state).
      this._stopAudio();
      this.currentXhtml = href;
      this.pars = [];
      this._parById = new Map();
      this.chapterDuration = null;
      this._emitState({ hasOverlay: false, playing: false });
      return;
    }
    if (sameChapter) {
      // Page turn / re-render inside the same chapter: keep playing, just
      // re-attach the (possibly new) document and re-apply the highlight.
      this._markSeekable();
      this._applyHighlightForTime(this.audio.currentTime || 0);
      return;
    }
    const wasPlaying = this.playing || this._autoContinue;
    this._autoContinue = false;
    this._stopAudio();
    this.currentXhtml = href;
    const info = this.overlaysByXhtml.get(key);
    let smil = this._smilCache.get(key);
    if (!smil) {
      try {
        const entry = this.zip && this.zip.file(info.smilPath);
        if (!entry) throw new Error('SMIL missing in zip: ' + info.smilPath);
        smil = parseSmil(await entry.async('text'), info.smilDir);
      } catch (e) {
        console.warn('media overlay: SMIL load failed', e);
        smil = { pars: [], duration: null };
      }
      this._smilCache.set(key, smil);
    }
    if (token !== this._chapterToken) return; // the user already moved on
    this.pars = smil.pars || [];
    this._parById = new Map();
    for (const p of this.pars) if (p.textId) this._parById.set(p.textId, p);
    this.chapterDuration = info.duration || smil.duration || this._parsEnd();
    this._markSeekable();
    this._emitState({ hasOverlay: this.pars.length > 0, playing: false, chapterDuration: this.chapterDuration });
    if (wasPlaying && this.pars.length) this.play();
  }

  /* ---- per-document wiring (called by reader.js from wireContents) ---- */
  attachDocument(doc) {
    if (!doc || doc.__moWired) return;
    doc.__moWired = 1;
    doc.addEventListener('click', ev => this._onDocClick(ev, doc));
    this._attachedDocs.add(doc);
    this._markSeekable(doc);
  }

  _onDocClick(ev, doc) {
    if (!this.pars.length || !this.currentDoc || doc !== this.currentDoc) return;
    if (ev.target && ev.target.closest && ev.target.closest('a,button,input,img,figure')) return;
    try {
      const sel = doc.getSelection && doc.getSelection();
      if (sel && sel.toString().trim()) return; // a text selection, not a tap
    } catch {}
    let el = ev.target;
    while (el && el !== doc.body && el !== doc.documentElement) {
      if (el.id && this._parById.has(el.id)) {
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        ev.preventDefault();
        this.seekToPar(this._parById.get(el.id));
        return;
      }
      el = el.parentElement;
    }
  }

  /* ---- playback ---- */
  async play() {
    if (!this.pars.length) return false;
    if (this.playing && !this.audio.paused) return true;
    this.playing = true;
    this._emitState({ playing: true });
    const par = this.currentPar || this._parAt(this.audio.currentTime || 0) || this.pars[0];
    await this._playPar(par);
    return true;
  }

  pause() {
    if (!this.playing && this.audio.paused) return;
    this.playing = false;
    try { this.audio.pause(); } catch {}
    this._emitState({ playing: false });
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  /* Tapping a sentence: jump the audio to that par's clipBegin and resume. */
  async seekToPar(par) {
    if (!par) return;
    this.playing = true;
    this._emitState({ playing: true });
    await this._playPar(par);
  }

  stop() {
    this._stopAudio();
    this._emitState({ playing: false });
  }

  /* The reader calls this when it moves to the next chapter because the
     narration finished the previous one: the new chapter resumes playing. */
  resumeNextChapter() { this._autoContinue = true; }

  destroy() {
    this._chapterToken++;
    this.playing = false;
    try { this.audio.pause(); } catch {}
    try { this.audio.removeAttribute('src'); this.audio.load(); } catch {}
    this._clearHighlight();
    for (const doc of this._attachedDocs) {
      try { doc.querySelectorAll('.' + MO_SEEKABLE_CLASS).forEach(el => el.classList.remove(MO_SEEKABLE_CLASS)); } catch {}
    }
    this._attachedDocs.clear();
    for (const url of this._audioUrlCache.values()) { try { URL.revokeObjectURL(url); } catch {} }
    this._audioUrlCache.clear();
    this.pars = [];
    this._parById = new Map();
    this.currentDoc = null;
    this.currentContents = null;
    this.currentPar = null;
  }

  /* ---- internals ---- */
  _stopAudio() {
    this.playing = false;
    try { this.audio.pause(); } catch {}
    this._clearHighlight();
    this.currentPar = null;
  }

  _parsEnd() {
    const end = this.pars.reduce((m, p) => Math.max(m, p.end || 0), 0);
    return end || null;
  }

  _parAt(t) {
    for (const p of this.pars) {
      const end = p.end == null ? Infinity : p.end;
      if (t >= p.begin && t < end) return p;
    }
    return null;
  }

  _nextPar(par) {
    const i = this.pars.indexOf(par);
    return i >= 0 && i + 1 < this.pars.length ? this.pars[i + 1] : null;
  }

  async _audioUrlFor(par) {
    if (this._audioUrlCache.has(par.audioPath)) return this._audioUrlCache.get(par.audioPath);
    const entry = this.zip && this.zip.file(par.audioPath);
    if (!entry) throw new Error('audio missing in zip: ' + par.audioPath);
    let blob = await entry.async('blob');
    const ext = (par.audioPath.split('.').pop() || '').toLowerCase();
    if (AUDIO_MIME[ext] && blob.type !== AUDIO_MIME[ext]) blob = new Blob([blob], { type: AUDIO_MIME[ext] });
    const url = URL.createObjectURL(blob);
    this._audioUrlCache.set(par.audioPath, url);
    return url;
  }

  async _playPar(par) {
    // Walk forward over pars whose audio file is missing instead of stopping
    // the read-along on the first broken clip (the next par may live in
    // another file).
    let cur = par;
    while (cur) {
      this.currentPar = cur;
      try {
        const url = await this._audioUrlFor(cur);
        if (url !== this._currentAudioUrl) {
          this._currentAudioUrl = url;
          // Set the pending seek BEFORE assigning src: some engines fire
          // 'loadedmetadata' synchronously on assignment.
          this._pendingSeek = cur.begin;
          this.audio.src = url;
        } else {
          this.audio.currentTime = cur.begin;
        }
        break;
      } catch (e) {
        console.warn('media overlay: audio load failed', e);
        cur = this._nextPar(cur);
      }
    }
    if (!cur) { // no playable par left in this chapter
      this.playing = false;
      this._emitState({ playing: false });
      return;
    }
    this._setActiveElement(cur);
    this._emitTime(cur.begin);
    if (this.playing) {
      try { await this.audio.play(); } catch (e) { console.warn('media overlay: play rejected', e); }
    }
  }

  _applyPendingSeek() {
    if (this._pendingSeek == null) return;
    try { this.audio.currentTime = this._pendingSeek; } catch {}
    this._pendingSeek = null;
    if (this.playing) this.audio.play().catch(() => {});
  }

  _onTimeUpdate() {
    const t = this.audio.currentTime || 0;
    this._emitTime(t);
    this._syncToTime(t);
  }

  _syncToTime(t) {
    if (!this.pars.length) return;
    const par = this._parAt(t);
    if (par) {
      if (par !== this.currentPar) this._activatePar(par);
      else this._ensureHighlight(par);
      return;
    }
    const cur = this.currentPar;
    if (cur && cur.end != null && t >= cur.end) {
      // Past the current clip (gap between sentences, or clipEnd reached):
      // jump to the next par, or stop at the end of the chapter.
      const next = this._nextPar(cur);
      if (next && this.playing) this._playPar(next);
      else if (next) this._activatePar(next);
      else this._finishChapter();
    }
  }

  /* The active par changed while the audio keeps playing in the same file:
     only the highlight moves (no seek). A different file is handled by
     _playPar when the time crosses into it. */
  _activatePar(par) {
    const prevPath = this.currentPar ? this.currentPar.audioPath : null;
    if (par.audioPath && prevPath !== null && par.audioPath !== prevPath) {
      // The clip lives in another audio file: switch to it at the par's begin.
      if (this.playing) this._playPar(par);
      else this._setActiveElement(par);
      return;
    }
    this._setActiveElement(par);
  }

  _ensureHighlight(par) {
    if (this.currentPar === par && this.activeEl && this.activeEl.isConnected) return;
    this._setActiveElement(par);
  }

  _applyHighlightForTime(t) {
    const par = this._parAt(t);
    if (par) this._setActiveElement(par);
    else this._clearHighlight();
  }

  _setActiveElement(par) {
    this._clearHighlight();
    this.currentPar = par;
    const doc = this.currentDoc;
    if (!doc || !par.textId) return;
    const el = doc.getElementById(par.textId);
    this.activeEl = el || null;
    if (el) {
      el.classList.add(MO_ACTIVE_CLASS);
      this._ensureVisible(el);
    }
  }

  _clearHighlight() {
    if (this.activeEl) {
      try { this.activeEl.classList.remove(MO_ACTIVE_CLASS); } catch {}
      this.activeEl = null;
    }
  }

  _ensureVisible(el) {
    try {
      const doc = this.currentDoc;
      if (!doc) return;
      const r = el.getBoundingClientRect();
      const vw = doc.documentElement.clientWidth, vh = doc.documentElement.clientHeight;
      if (r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw) return;
      // The sentence is on another page of this chapter: ask the reader to
      // turn to it (via CFI); fall back to scrolling the iframe document.
      if (this.currentContents && typeof this.currentContents.cfiFromNode === 'function' && this.opts.onNavigate) {
        const cfi = this.currentContents.cfiFromNode(el);
        if (cfi) { this.opts.onNavigate(cfi); return; }
      }
      el.scrollIntoView({ block: 'nearest' });
    } catch {}
  }

  _onAudioEnded() {
    if (!this.pars.length) return;
    const next = this.currentPar ? this._nextPar(this.currentPar) : this.pars[0];
    if (next && this.playing) this._playPar(next);
    else this._finishChapter();
  }

  _finishChapter() {
    const wasPlaying = this.playing;
    this.playing = false;
    this._clearHighlight();
    this.currentPar = null;
    this._emitState({ playing: false });
    this._emitTime(this.audio.currentTime || 0);
    // The narration reached the end of this chapter while playing: let the
    // reader turn to the next chapter (it resumes there). A finish reached
    // while paused (e.g. a manual seek to the end) does not advance.
    if (wasPlaying && this.opts.onChapterEnd) {
      try { this.opts.onChapterEnd(); } catch {}
    }
  }

  _markSeekable(doc) {
    const d = doc || this.currentDoc;
    if (!d) return;
    try {
      d.querySelectorAll('.' + MO_SEEKABLE_CLASS).forEach(el => el.classList.remove(MO_SEEKABLE_CLASS));
      for (const p of this.pars) {
        if (!p.textId) continue;
        const el = d.getElementById(p.textId);
        if (el) el.classList.add(MO_SEEKABLE_CLASS);
      }
    } catch {}
  }

  _emitState(patch) {
    if (!this.opts.onState) return;
    try {
      this.opts.onState({
        hasOverlay: this.pars.length > 0,
        playing: this.playing,
        chapterDuration: this.chapterDuration,
        totalDuration: this.totalDuration,
        ...(patch || {}),
      });
    } catch {}
  }

  _emitTime(current) {
    if (!this.opts.onTime) return;
    try {
      const dur = this.chapterDuration || (isFinite(this.audio.duration) ? this.audio.duration : 0) || 0;
      this.opts.onTime(current || 0, dur);
    } catch {}
  }
}
