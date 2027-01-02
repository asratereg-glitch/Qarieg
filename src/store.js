// store.js — central state (localStorage) with versioning, sessions, streaks
const KEY = 'qari.state.v1';

const DEFAULTS = () => ({
  version: 1,
  settings: { wordSelect: false,
    lang: 'ar', theme: 'sepia', fontSize: 19, lineHeight: 1.9,
    fontFamily: 'auto', flow: 'paginated', ttsVoice: '', ttsVoices: {}, ttsRate: 1,
    goalYear: 24, goalMonth: 2, uiLangToggled: false, gbKey: '', layout: 'auto', findSites: [],
  },
  books: [], readingProgress: {},            // {id,title,author,format,cover,fileKey,source,addedAt,shelf,customShelves:[],progress,location,totalPages,currentPage,rating,review,subjects,isbn,finishedAt}
  customShelves: [],    // ["رف كذا"]
  highlights: [],       // {id,bookId,text,note,cfi,page,color,createdAt}
  sessions: [],         // {bookId,start,end,minutes,pages}
  readingDays: {},      // {"2026-11-25": minutes}
  achievements: {},     // {id: isoDate}
  comments: [],         // {id,bookId,chapter,author,text,createdAt,origin:'me'|'buddy'}
  lists: [],            // {id,name,desc,bookIds:[],createdAt}
  images: [],           // user images inside books {id,bookId,fileKey,cfi|page+at,caption,createdAt}
  metaCache: {},        // olKey -> {ts, meta}
  buddy: { name: '' },
  activity: [],         // {type:'rating'|'review'|'comment'|'finished',bookId,text,createdAt}
});

let state = DEFAULTS();
const listeners = new Set();

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state = Object.assign(DEFAULTS(), parsed);
      state.settings = Object.assign(DEFAULTS().settings, parsed.settings || {});
    }
  } catch (e) { console.warn('state load failed, starting fresh', e); }
  applyReadingProgressToState(state, readingProgressFromState(state));
    if (migrateTranslationsShelf(state.books, true) | migrateFinishedBefore26(state)) { try { try { if (!save._m) { save._m = 1; for (const k of ['qari.sync', 'qari.cloud']) { try { const m = JSON.parse(localStorage.getItem(k) || '{}'); let ch = 0; for (const f of ['hash', 'lastHash']) if (typeof m[f] === 'string' && m[f].length > 80) { m[f] = ''; ch = 1; } if (ch) localStorage.setItem(k, JSON.stringify(m)); } catch (e) {} } } localStorage.setItem(KEY, JSON.stringify(state, (k, v) => (typeof v === 'string' && v.startsWith('data:image') && v.length > 50000) ? null : v)); } catch (e) { try { localStorage.removeItem('qari.covers.v1'); for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('qari.series.')) localStorage.removeItem(k); } localStorage.setItem(KEY, JSON.stringify(state, (k, v) => (typeof v === 'string' && v.startsWith('data:image')) ? null : v)); } catch (e2) { console.warn('qari: could not persist state (storage full)', e2); } } } catch {} }
  return state;
}
export function save() {
  try { if (!save._m) { save._m = 1; for (const k of ['qari.sync', 'qari.cloud']) { try { const m = JSON.parse(localStorage.getItem(k) || '{}'); let ch = 0; for (const f of ['hash', 'lastHash']) if (typeof m[f] === 'string' && m[f].length > 80) { m[f] = ''; ch = 1; } if (ch) localStorage.setItem(k, JSON.stringify(m)); } catch (e) {} } } localStorage.setItem(KEY, JSON.stringify(state, (k, v) => (typeof v === 'string' && v.startsWith('data:image') && v.length > 50000) ? null : v)); } catch (e) { try { localStorage.removeItem('qari.covers.v1'); for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('qari.series.')) localStorage.removeItem(k); } localStorage.setItem(KEY, JSON.stringify(state, (k, v) => (typeof v === 'string' && v.startsWith('data:image')) ? null : v)); } catch (e2) { console.warn('qari: could not persist state (storage full)', e2); } }
  listeners.forEach(fn => fn(state));
}
export function getState(){ return state; }
export function onChange(fn){ listeners.add(fn); }

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const today = () => new Date().toISOString().slice(0, 10);

/* ---- books ---- */

// --- Finished-before-26 archive (v1.6.14) ---
// Archived books keep shelf='finished' (stats/lists totals unchanged) plus
// archivedBefore26=true. state.finishedBefore26MigrationAt is the one-time
// migration marker; book.statusUpdatedAt (ms) makes shelf+archive
// newest-wins in sync merges, so a stale pre-migration device cannot undo
// the migration or a later status move.
export function isArchivedFinished(b) { return !!b && b.shelf === 'finished' && !!b.archivedBefore26; }
function archiveFinishedBooks(books, at) {
  let changed = false;
  for (const b of books || []) {
    // Only unstamped books: a statusUpdatedAt means a post-migration status
    // decision was already made for this book, so never re-archive it.
    if (b && b.shelf === 'finished' && !b.archivedBefore26 && !(Number(b.statusUpdatedAt) > 0)) {
      b.archivedBefore26 = true; b.statusUpdatedAt = at; changed = true;
    }
  }
  return changed;
}
// v1.6.16: translations shelf removed; its books live on reading.
// Any translations book from an old cached version, stale sync, or old
// import/export is converted to reading. Idempotent.
export function normalizeShelfValue(shelf) { return shelf === "translations" ? "reading" : shelf; }
export function migrateTranslationsShelf(books, stamp) {
  let changed = false;
  for (const b of books || []) {
    if (b && b.shelf === "translations") {
      b.shelf = "reading";
      if (stamp) b.statusUpdatedAt = Math.max(Date.now(), Number(b.statusUpdatedAt) || 0);
      changed = true;
    }
  }
  return changed;
}
// Last-read order: newest read first. Read time = max(lastRead,
// progressUpdatedAt). Never-read books follow, by finishedAt then
// addedAt; ties by addedAt, title, id (deterministic).
function ts(v) { const n = typeof v === "number" ? v : Date.parse(v || ""); return Number.isFinite(n) && n > 0 ? n : 0; }
export function lastReadTime(book) { return book ? Math.max(ts(book.lastRead), ts(book.progressUpdatedAt)) : 0; }
export function sortByLastRead(books) {
  return [...(books || [])].sort((a, b) => {
    const ra = lastReadTime(a), rb = lastReadTime(b);
    if ((ra > 0) !== (rb > 0)) return ra > 0 ? -1 : 1;
    if (ra !== rb) return rb - ra;
    if (!ra && ts(a.finishedAt) !== ts(b.finishedAt)) return ts(b.finishedAt) - ts(a.finishedAt);
    if (ts(a.addedAt) !== ts(b.addedAt)) return ts(b.addedAt) - ts(a.addedAt);
    const t = String(a.title || "").localeCompare(String(b.title || ""));
    return t || String(a.id || "").localeCompare(String(b.id || ""));
  });
}
function migrateFinishedBefore26(s) {
  if (!s || !Array.isArray(s.books) || s.finishedBefore26MigrationAt) return false;
  if (!s.books.length) return false; // fresh/empty: wait for sync/import/first add
  const at = Date.now();
  s.finishedBefore26MigrationAt = at;
  archiveFinishedBooks(s.books, at);
  return true;
}
function mergeBookStatus(fromBooks, toBooks) {
  // Copy shelf+archive from fromBooks into matching toBooks when newer.
  const fromById = new Map((fromBooks || []).filter(b => b && b.id).map(b => [b.id, b]));
  let changed = false;
  migrateTranslationsShelf(fromBooks); migrateTranslationsShelf(toBooks);
  for (const tb of toBooks || []) {
    if (!tb || !tb.id) continue;
    const fb = fromById.get(tb.id); if (!fb || fb === tb) continue;
    const ft = Number(fb.statusUpdatedAt) || 0, tt = Number(tb.statusUpdatedAt) || 0;
    if (ft > tt) {
      if (tb.shelf !== fb.shelf || !!tb.archivedBefore26 !== !!fb.archivedBefore26) changed = true;
      tb.shelf = fb.shelf;
      if (fb.archivedBefore26) tb.archivedBefore26 = true; else delete tb.archivedBefore26;
      tb.statusUpdatedAt = ft;
    }
  }
  return changed;
}
export function addBook(book) {
  if (book) book.shelf = normalizeShelfValue(book.shelf);
  const b = Object.assign({
    id: uid(), title: 'بدون عنوان', author: '', format: 'txt', cover: '', fileKey: '',
    source: 'local', addedAt: new Date().toISOString(), shelf: 'want', customShelves: [],
    progress: 0, location: '', totalPages: 0, currentPage: 0, rating: 0, review: '',
    subjects: [], isbn: '', year: '', finishedAt: null, favorite: false, olKey: '',
  }, book);
  if (!state.finishedBefore26MigrationAt) state.finishedBefore26MigrationAt = Date.now();
  if (!(Number(b.statusUpdatedAt) > 0)) b.statusUpdatedAt = Date.now();
  state.books.push(b); save(); return b;
}
export function getBook(id){ return state.books.find(b => b.id === id); }
export function updateBook(id, patch) {
  if (patch && patch.shelf) patch.shelf = normalizeShelfValue(patch.shelf);
  const b = getBook(id); if (!b) return null;
  const prevShelf = b.shelf;
  Object.assign(b, patch);
  if (patch && ('shelf' in patch || 'archivedBefore26' in patch)) {
    // Any explicit status choice leaves the archive (finished = normal list)
    if (!patch.archivedBefore26) delete b.archivedBefore26;
    b.statusUpdatedAt = Date.now();
  }
  if (patch.shelf === 'finished' && prevShelf !== 'finished' && !b.finishedAt) {
    b.finishedAt = new Date().toISOString(); b.progress = 100;
    pushActivity({ type: 'finished', bookId: id, text: b.title });
  }
  if (patch.rating !== undefined || patch.review !== undefined) {
    pushActivity({ type: patch.review !== undefined ? 'review' : 'rating', bookId: id, text: b.title });
  }
  save(); return b;
}
export function removeBook(id) {
  state.books = state.books.filter(b => b.id !== id);
  state.highlights = state.highlights.filter(h => h.bookId !== id);
  state.comments = state.comments.filter(c => c.bookId !== id);
  state.images = (state.images || []).filter(i => i.bookId !== id);
  state.lists.forEach(l => { l.bookIds = l.bookIds.filter(x => x !== id); });
  save();
}

/* ---- images placed inside books ---- */
export function addImage(img) { const o = Object.assign({ id: uid(), caption: '', createdAt: new Date().toISOString() }, img); (state.images = state.images || []).push(o); o.fileKey = o.fileKey || ('img-' + o.id); save(); return o; }
export function removeImage(id) { state.images = (state.images || []).filter(i => i.id !== id); save(); }
export function updateImage(id, patch) { const im = (state.images || []).find(i => i.id === id); if (im) { Object.assign(im, patch); save(); } return im; }
export function bookImages(bookId) { return (state.images || []).filter(i => i.bookId === bookId); }

/* ---- shelves ---- */
export function addCustomShelf(name){ if (name && !state.customShelves.includes(name)) { state.customShelves.push(name); save(); } }
export function removeCustomShelf(name){
  state.customShelves = state.customShelves.filter(s => s !== name);
  state.books.forEach(b => b.customShelves = (b.customShelves || []).filter(s => s !== name));
  save();
}

/* ---- favorites & lists ---- */
export function toggleFavorite(id){ const b = getBook(id); if (!b) return false; b.favorite = !b.favorite; save(); return b.favorite; }
export function createList(name, desc = ''){ const l = { id: uid(), name: name.trim(), desc, bookIds: [], createdAt: new Date().toISOString() }; state.lists.push(l); save(); return l; }
export function getList(id){ return state.lists.find(l => l.id === id); }
export function updateList(id, patch){ const l = getList(id); if (l) { Object.assign(l, patch); save(); } }
export function deleteList(id){ state.lists = state.lists.filter(l => l.id !== id); save(); }
export function listHas(id, bookId){ const l = getList(id); return !!l && l.bookIds.includes(bookId); }
export function listToggleBook(id, bookId){ const l = getList(id); if (!l) return false; const i = l.bookIds.indexOf(bookId); if (i >= 0) l.bookIds.splice(i, 1); else l.bookIds.push(bookId); save(); return i < 0; }
export function listMove(id, bookId, dir){ const l = getList(id); if (!l) return; const i = l.bookIds.indexOf(bookId), j = i + dir; if (i < 0 || j < 0 || j >= l.bookIds.length) return; [l.bookIds[i], l.bookIds[j]] = [l.bookIds[j], l.bookIds[i]]; save(); }
export function listsOfBook(bookId){ return state.lists.filter(l => l.bookIds.includes(bookId)); }
export function findBookByOl(olKey){ return state.books.find(b => b.olKey === olKey); }
export function findBookByPublicId(id){ return state.books.find(b => b.public_book_id === id); }
export function getMeta(olKey, maxAgeMs = 30 * 864e5){ const m = state.metaCache[olKey]; return m && (Date.now() - m.ts < maxAgeMs) ? m.meta : null; }
export function getMetaStale(olKey){ const m = state.metaCache[olKey]; return m ? m.meta : null; }
export function setMeta(olKey, meta){
  state.metaCache[olKey] = { ts: Date.now(), meta };
  const keys = Object.keys(state.metaCache);
  if (keys.length > 60) keys.sort((a, b) => state.metaCache[a].ts - state.metaCache[b].ts).slice(0, keys.length - 60).forEach(k => delete state.metaCache[k]);
  save();
}

/* ---- highlights ---- */
export function addHighlight(h){ const hl = Object.assign({ id: uid(), note: '', color: '#ffd54a', createdAt: new Date().toISOString() }, h); state.highlights.push(hl); save(); return hl; }
export function updateHighlight(id, patch){ const h = state.highlights.find(x => x.id === id); if (h) { Object.assign(h, patch); save(); } }
export function removeHighlight(id){ state.highlights = state.highlights.filter(x => x.id !== id); save(); }
export function bookHighlights(bookId){ return state.highlights.filter(h => h.bookId === bookId).sort((a,b) => a.createdAt.localeCompare(b.createdAt)); }

/* ---- sessions / stats ---- */
export function logSession(bookId, minutes, pages) {
  if (minutes <= 0) return;
  const s = { bookId, start: Date.now() - minutes * 60000, end: Date.now(), minutes: Math.round(minutes), pages: Math.max(0, Math.round(pages)) };
  state.sessions.push(s);
  const d = today();
  state.readingDays[d] = (state.readingDays[d] || 0) + s.minutes;
  checkAchievements();
  save();
}
export function sessionsThisYear(year = new Date().getFullYear()) {
  return state.sessions.filter(s => new Date(s.end).getFullYear() === year);
}
export function finishedThisYear(year = new Date().getFullYear()) {
  return state.books.filter(b => b.finishedAt && new Date(b.finishedAt).getFullYear() === year);
}
export function finishedThisMonth() {
  const n = new Date();
  return state.books.filter(b => { if (!b.finishedAt) return false; const d = new Date(b.finishedAt); return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth(); });
}
export function currentStreak() {
  let streak = 0;
  const d = new Date();
  if (!state.readingDays[today()]) d.setDate(d.getDate() - 1); // today not yet read: count from yesterday
  while (state.readingDays[d.toISOString().slice(0, 10)] > 0) { streak++; d.setDate(d.getDate() - 1); }
  return streak;
}

/* ---- achievements ---- */
const BADGES = [
  { id: 'first_book', icon: '📕', name: { ar: 'أول كتاب', en: 'First book' } },
  { id: 'five_books', icon: '📚', name: { ar: '٥ كتب', en: '5 books' } },
  { id: 'streak_3', icon: '🔥', name: { ar: '٣ أيام متواصلة', en: '3-day streak' } },
  { id: 'streak_7', icon: '⚡', name: { ar: 'أسبوع كامل', en: '7-day streak' } },
  { id: 'highlight_10', icon: '🖊', name: { ar: '١٠ هايلايتس', en: '10 highlights' } },
  { id: 'hour_10', icon: '⏰', name: { ar: '١٠ ساعات قراءة', en: '10 hours' } },
  { id: 'goal_year', icon: '🏆', name: { ar: 'هدف السنة', en: 'Yearly goal' } },
  { id: 'reviewer', icon: '✍️', name: { ar: 'ناقد', en: 'Reviewer' } },
];
export function badgeList(){ return BADGES.map(b => ({ ...b, unlocked: !!state.achievements[b.id], unlockedAt: state.achievements[b.id] })); }
function unlock(id){ if (!state.achievements[id]) state.achievements[id] = new Date().toISOString(); }
function checkAchievements() {
  const done = state.books.filter(b => b.finishedAt).length;
  if (done >= 1) unlock('first_book');
  if (done >= 5) unlock('five_books');
  const st = currentStreak();
  if (st >= 3) unlock('streak_3');
  if (st >= 7) unlock('streak_7');
  if (state.highlights.length >= 10) unlock('highlight_10');
  const mins = state.sessions.reduce((a, s) => a + s.minutes, 0);
  if (mins >= 600) unlock('hour_10');
  if (state.books.some(b => (b.review || '').trim().length > 10)) unlock('reviewer');
  if (state.settings.goalYear > 0 && finishedThisYear().length >= state.settings.goalYear) unlock('goal_year');
}
export function recheckAchievements(){ checkAchievements(); save(); }

/* ---- comments / activity ---- */
export function updateComment(id, patch){ const c = state.comments.find(x => x.id === id); if (c) { Object.assign(c, patch, { editedAt: new Date().toISOString() }); save(); } }
export function removeComment(id){ state.comments = state.comments.filter(x => x.id !== id); save(); }
export function addComment(c){ const cm = Object.assign({ id: uid(), createdAt: new Date().toISOString(), origin: 'me' }, c); state.comments.push(cm); pushActivity({ type: 'comment', bookId: c.bookId, text: c.text }, false); save(); return cm; }
export function bookComments(bookId){ return state.comments.filter(c => c.bookId === bookId).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); }
function pushActivity(a, doSave = true){
  state.activity.unshift(Object.assign({ createdAt: new Date().toISOString() }, a));
  if (state.activity.length > 200) state.activity.length = 200;
  if (doSave) save();
}

/* ---- export / import ---- */
export function exportJSON() {
  return JSON.stringify({ app: 'qari', version: 1, exportedAt: new Date().toISOString(), data: state }, null, 2);
}
export function importJSON(jsonText) {
  const incoming = JSON.parse(jsonText);
  const data = incoming.data || incoming;
  if (!data || !Array.isArray(data.books)) throw new Error('not a qari export');
  const mergeById = (cur, inc) => {
    const map = new Map(cur.map(x => [x.id, x]));
    inc.forEach(x => { if (x && x.id && !map.has(x.id)) { map.set(x.id, x); cur.push(x); } });
  };
  const beforeIds = new Set(state.books.map(b => b && b.id));
  const localMarker = Number(state.finishedBefore26MigrationAt) || 0;
  const incomingMarker = Number(data.finishedBefore26MigrationAt) || 0;
  mergeById(state.books, data.books || []);
  migrateTranslationsShelf(data.books); mergeBookStatus(data.books, state.books);
  if (!incomingMarker) {
    // Pre-migration export: newly arriving finished books go to the archive;
    // books already here keep their current status (merge above).
    archiveFinishedBooks(state.books.filter(b => b && !beforeIds.has(b.id)), localMarker || Date.now());
  }
  if (!localMarker) archiveFinishedBooks(state.books, incomingMarker || Date.now());
  state.finishedBefore26MigrationAt = Math.max(localMarker, incomingMarker) || Date.now();
  applyReadingProgressToState(state, mergeReadingProgress(readingProgressFromState(state), readingProgressFromState(data)));
  mergeById(state.highlights, data.highlights || []);
  mergeById(state.sessions, data.sessions || []);
  mergeById(state.comments, data.comments || []);
  (data.lists || []).forEach(l => {
    const mine = state.lists.find(x => x.id === l.id);
    if (!mine) state.lists.push(l);
    else (l.bookIds || []).forEach(b => { if (!mine.bookIds.includes(b)) mine.bookIds.push(b); });
  });
  (data.books || []).forEach(b => { const mine = getBook(b.id); if (mine && b.favorite) mine.favorite = true; });
  (data.customShelves || []).forEach(s => { if (!state.customShelves.includes(s)) state.customShelves.push(s); });
  Object.entries(data.readingDays || {}).forEach(([d, m]) => { state.readingDays[d] = Math.max(state.readingDays[d] || 0, m); });
  Object.assign(state.achievements, data.achievements || {});
  state.activity = (data.activity || []).concat(state.activity).slice(0, 200);
  if (data.buddy && data.buddy.name && !state.buddy.name) state.buddy = data.buddy;
  recheckAchievements();
  save();
}


/* Reading progress also lives in state.readingProgress, keyed by private
   book id and 'pub:<public_book_id>'. Public books read directly are
   transient (not in state.books), so progress on the book object alone
   was lost. Entries carry updatedAt for per-book newest-wins merge. */
export function progressKeys(book) {
  const keys = []; if (!book) return keys;
  const id = String(book.id || '');
  if (id.startsWith('pub-')) keys.push('pub:' + id.slice(4));
  else if (id) keys.push(id);
  if (book.public_book_id) keys.push('pub:' + book.public_book_id);
  return [...new Set(keys)];
}
function progressEntry(book, updatedAt) {
  if (!book || (!book.progress && !book.location && !book.currentPage)) return null;
  return { progress: book.progress || 0, location: book.location || '',
    currentPage: book.currentPage || 0, currentChapter: book.currentChapter || 0,
    lastRead: book.lastRead || '', updatedAt: updatedAt || 0 };
}
export const CONFLICT_KEY='qari.progressConflicts';
export function deviceInfo(){try{let id=localStorage.getItem('qari.deviceId');if(!id){id='d'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);localStorage.setItem('qari.deviceId',id);}return{id,label:/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent||'')?'موبايل':'كمبيوتر'};}catch{return{id:'',label:'جهاز'};}}
function queueProgressConflict(kept,other){try{const l=JSON.parse(localStorage.getItem(CONFLICT_KEY)||'[]');const i=l.findIndex(c=>c.bookId===kept.bookId);const it={bookId:kept.bookId,kept,other,at:Date.now()};if(i>=0)l[i]=it;else l.push(it);localStorage.setItem(CONFLICT_KEY,JSON.stringify(l));window.dispatchEvent(new CustomEvent('qari-progress-conflict'));}catch{}}
export function getProgressConflicts(){try{return JSON.parse(localStorage.getItem(CONFLICT_KEY)||'[]');}catch{return[];}}
export function resolveProgressConflict(bookId,useOther){const l=getProgressConflicts();const c=l.find(x=>x.bookId===bookId);if(!c)return false;const e=useOther?c.other:c.kept;const b=(state.books||[]).find(x=>x.id===bookId);if(b&&e){b.progress=e.progress;b.currentPage=e.currentPage;b.location=e.location;b.currentChapter=e.currentChapter;b.progressUpdatedAt=Date.now();const d=deviceInfo();b.progressDeviceId=d.id;b.progressDeviceLabel=d.label;save();}localStorage.setItem(CONFLICT_KEY,JSON.stringify(l.filter(x=>x.bookId!==bookId)));return true;}
export function mergeReadingProgress(a,b){const n=mergeReadingProgressNewest(a,b);const out={};for(const id of Object.keys(n)){const x=a&&a[id],y=b&&b[id];if(x&&y){const hi=(x.progress||0)>=(y.progress||0)?x:y,lo=hi===x?y:x;if((hi.progress||0)-(lo.progress||0)>0.01&&(lo.updatedAt||0)>(hi.updatedAt||0)){out[id]={...hi,bookId:id,updatedAt:lo.updatedAt};queueProgressConflict(out[id],{...lo,bookId:id});continue;}}out[id]=n[id];}return out;}

export function mergeReadingProgressNewest(a, b) {
  const out = {};
  for (const src of [a, b]) {
    if (!src || typeof src !== 'object') continue;
    for (const [k, v] of Object.entries(src)) {
      if (!v || typeof v !== 'object') continue;
      if (!out[k] || (v.updatedAt || 0) >= (out[k].updatedAt || 0)) out[k] = { ...v };
    }
  }
  return out;
}
export function readingProgressFromState(s) {
  let map = mergeReadingProgress(s && s.readingProgress, null);
  for (const b of (s && s.books) || []) {
    const ts = b.progressUpdatedAt || Date.parse(b.lastRead || '') || 0;
    const e = progressEntry(b, ts); if (!e) continue;
    const add = {}; for (const k of progressKeys(b)) add[k] = e;
    map = mergeReadingProgress(map, add);
  }
  return map;
}
function newestEntry(map, book) {
  let best = null;
  for (const k of progressKeys(book)) { const e = map && map[k];
    if (e && (!best || (e.updatedAt || 0) >= (best.updatedAt || 0))) best = e; }
  return best;
}
function applyEntry(book, e) {
  book.progress = e.progress || 0; book.location = e.location || '';
  book.currentPage = e.currentPage || 0; book.currentChapter = e.currentChapter || 0;
  if (e.lastRead) book.lastRead = e.lastRead;
  book.progressUpdatedAt = e.updatedAt || 0; if(e.deviceId){book.progressDeviceId=e.deviceId;book.progressDeviceLabel=e.deviceLabel||'';}
}
export function applyReadingProgressToState(s, map) {
  if (!s) return s; s.readingProgress = map || {};
  for (const b of s.books || []) { const e = newestEntry(s.readingProgress, b);
    if (e && (e.updatedAt || 0) >= (b.progressUpdatedAt || 0)) applyEntry(b, e); }
  return s;
}
export function applyReadingProgressToBook(book) {
  const e = newestEntry(state.readingProgress, book);
  if (e && (e.updatedAt || 0) >= (book.progressUpdatedAt || 0)) applyEntry(book, e);
  return book;
}
export function sameReadingPosition(a,b){if(!a||!b)return false;const la=a.location||'',lb=b.location||'';const dp=Math.abs((a.progress||0)-(b.progress||0));if(la&&lb)return la===lb&&dp<0.5;return dp<0.5&&(a.currentPage||0)===(b.currentPage||0)&&(a.currentChapter||0)===(b.currentChapter||0);}export function shouldStampProgress(existing,patch,opts){if(!existing)return true;if(sameReadingPosition(existing,patch))return false;if(opts&&opts.explicit===false&&(patch.progress||0)<(existing.progress||0)-1)return false;return true;}
export function saveReadingProgress(book, patch, opts) { const existing=newestEntry(state.readingProgress,book); if(!shouldStampProgress(existing,patch,opts)) return existing;
  const entry = { progress: patch.progress || 0, location: patch.location || '',
    currentPage: patch.currentPage || 0, currentChapter: patch.currentChapter || 0,
    lastRead: patch.lastRead || new Date().toISOString(), updatedAt: Date.now(), deviceId: deviceInfo().id, deviceLabel: deviceInfo().label }; book.progressDeviceId=entry.deviceId; book.progressDeviceLabel=entry.deviceLabel;
  if (!state.readingProgress || typeof state.readingProgress !== 'object') state.readingProgress = {};
  for (const k of progressKeys(book)) state.readingProgress[k] = entry;
  Object.assign(book, patch, { progressUpdatedAt: entry.updatedAt });
  const saved = (state.books || []).find(b => b.id === book.id)
    || (book.public_book_id ? (state.books || []).find(b => b.public_book_id === book.public_book_id) : null);
  if (saved && saved !== book) Object.assign(saved, patch, { progressUpdatedAt: entry.updatedAt });
  save(); return entry;
}

/* ---- full snapshot / restore (database file) ---- */
export function mergeRemoteProgress(data) { const m = mergeReadingProgress(readingProgressFromState(state), readingProgressFromState(data || {})); applyReadingProgressToState(state, m); save(); return m; }
export function snapshot() { return JSON.parse(JSON.stringify(state)); }
const _ts = (o) => Math.max(0, ...["updatedAt","statusUpdatedAt","progressUpdatedAt","addedAt","createdAt","finishedAt"].map((k) => +((o || {})[k]) || 0));
function unionById(local, remote) { const m = new Map(); const key = (x) => x && (x.id || (x.bookId ? x.bookId + "|" + (x.start || x.createdAt || "") : null)); for (const x of remote || []) { const k = key(x); if (k) m.set(k, x); } for (const x of local || []) { const k = key(x); if (!k) continue; const r = m.get(k); if (!r || _ts(x) > _ts(r)) m.set(k, x); } return [...m.values()]; }
// Union merge: a stale remote must never delete local books/items or revert newer settings. Deletions propagate only via deletedBooks tombstones.
export function mergeStates(local, remote) {
  const next = { ...DEFAULTS(), ...local, ...remote };
  const tomb = { ...(local.deletedBooks || {}) };
  for (const [id, t] of Object.entries(remote.deletedBooks || {})) tomb[id] = Math.max(+tomb[id] || 0, +t || 0);
  next.deletedBooks = tomb;
  next.books = unionById(local.books, remote.books).filter((b) => !(tomb[b.id] > _ts(b)));
  for (const k of ["lists","highlights","comments","images","sessions"]) next[k] = unionById(local[k], remote[k]);
  next.customShelves = [...new Set([...(Array.isArray(remote.customShelves)?remote.customShelves:[]), ...(Array.isArray(local.customShelves)?local.customShelves:[])])];
  next.achievements = (Array.isArray(remote.achievements)||Array.isArray(local.achievements)) ? [...new Set([...(Array.isArray(remote.achievements)?remote.achievements:[]), ...(Array.isArray(local.achievements)?local.achievements:[])])] : { ...(local.achievements||{}), ...(remote.achievements||{}) };
  const rd = { ...(remote.readingDays || {}) }; for (const [d, v] of Object.entries(local.readingDays || {})) rd[d] = Math.max(+rd[d] || 0, +v || 0); next.readingDays = rd;
  const lt = +local.settingsUpdatedAt || 0, rt = +remote.settingsUpdatedAt || 0;
  if (lt > rt) { next.settings = local.settings; next.settingsUpdatedAt = lt; }
  return next;
}

export function replaceState(data) {
  const mergedProgress = mergeReadingProgress(readingProgressFromState(state), readingProgressFromState(data || {}));
  if (!data || !Array.isArray(data.books)) throw new Error('not a qari database');
  const localMarker = Number(state.finishedBefore26MigrationAt) || 0;
  const remoteMarker = Number(data.finishedBefore26MigrationAt) || 0;
  const mergedStatus = migrateTranslationsShelf(data.books); mergeBookStatus(state.books, data.books);
  let archivedRemote = false;
  if (!remoteMarker) {
    // Remote predates the migration (stale device / old backup): its unstamped
    // finished books go to the archive; matching local books merged above.
    archivedRemote = archiveFinishedBooks(data.books, localMarker || Date.now());
  }
  data = mergeStates(state, data); data.finishedBefore26MigrationAt = Math.max(localMarker, remoteMarker) || Date.now();
  state = Object.assign(DEFAULTS(), data);
  state.settings = Object.assign(DEFAULTS().settings, data.settings || {});
  applyReadingProgressToState(state, mergedProgress);
  save();
}
