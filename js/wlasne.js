// Własne fiszki ucznia (aplikacja maturalna, migracja 023): własne karty, ukrycie i prywatna edycja naszych.
// Nasze treści się nie zmieniają — na wczytany przedmiot nakładana jest warstwa zmian ucznia.
import * as cloud from './cloud.js';
import { APL } from './aplikacja.js';

export const LIMIT_ZWYKLY = 1000;
export const MAX_PRZOD = 300;
export const MAX_TYL = 1000;
const T = '/rest/v1/wlasne_fiszki';

let wiersze = [];        // wszystkie zmiany ucznia (z bazy)
let wczytane = false;

export const wlaczone = () => APL.tryb !== 'kurs' && cloud.enabled() && !!cloud.account();
// baza odpowiedziała (migracja 023 uruchomiona) — dopiero wtedy pokazujemy przyciski
export const gotowe = () => wlaczone() && wczytane;
export const liczbaWlasnych = () => wiersze.filter((w) => !w.zrodlo_id).length;

// skrót treści oryginału — wykrywa, że poprawiliśmy fiszkę po edycji przez ucznia
export function skrot(f) {
  let h = 5381;
  const s = `${f.przod}\n${f.tyl}`;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export async function pobierz() {
  wiersze = []; wczytane = false;
  if (!wlaczone()) return;
  const token = await cloud.tokenOrNull();
  if (!token) return;
  for (let od = 0; ; od += 1000) {
    const part = await cloud.api(`${T}?select=*&order=created_at`, { token, headers: { 'Range-Unit': 'items', Range: `${od}-${od + 999}` } });
    wiersze.push(...(part || []));
    if (!part || part.length < 1000) break;
  }
  wczytane = true;
}

// Nakłada zmiany ucznia na przedmiot; oryginały zostają w u._oryg (do przywracania i ponownego nałożenia).
export function nakladka(s) {
  if (!wczytane || !s?.dzialy) return s;
  for (const d of s.dzialy) for (const u of d.poddzialy) naloz(s.id, u);
  return s;
}

function naloz(sid, u) {
  if (!u._oryg) u._oryg = u.fiszki;
  const moje = wiersze.filter((w) => w.przedmiot === sid && w.poddzial === u.id);
  const nak = new Map(moje.filter((w) => w.zrodlo_id).map((w) => [w.zrodlo_id, w]));
  u.ukryte = [];
  u.fiszki = [];
  for (const f of u._oryg) {
    const w = nak.get(f.id);
    if (w?.ukryta) { u.ukryte.push({ ...f, _w: w }); continue; }
    if (w) u.fiszki.push({ ...f, przod: w.przod, tyl: w.tyl, zmieniona: true, oryg: f, nowszaWersja: w.oryg_hash && w.oryg_hash !== skrot(f), _w: w });
    else u.fiszki.push(f);
  }
  for (const w of moje) if (!w.zrodlo_id) u.fiszki.push({ id: `w-${w.id}`, przod: w.przod, tyl: w.tyl, wlasna: true, _w: w });
}

async function zapytanie(path, method, body) {
  const token = await cloud.tokenOrNull();
  if (!token) throw new Error('Zaloguj się, aby zapisywać własne fiszki.');
  return cloud.api(path, { method, token, body, headers: { Prefer: 'return=representation' } });
}
const sprawdz = (przod, tyl) => {
  przod = String(przod || '').trim(); tyl = String(tyl || '').trim();
  if (!przod || !tyl) throw new Error('Uzupełnij obie strony fiszki.');
  if (przod.length > MAX_PRZOD || tyl.length > MAX_TYL) throw new Error(`Za długi tekst (przód do ${MAX_PRZOD}, tył do ${MAX_TYL} znaków).`);
  return { przod, tyl };
};

// --- operacje (po każdej zmiana jest od razu nakładana na poddział u) ---
export async function dodaj(sid, u, przod, tyl) {
  const t = sprawdz(przod, tyl);
  const [w] = await zapytanie(T, 'POST', { przedmiot: sid, poddzial: u.id, ...t });
  wiersze.push(w); naloz(sid, u);
}

export async function edytuj(sid, u, f, przod, tyl) {
  const t = sprawdz(przod, tyl);
  if (f.wlasna || f.zmieniona) {
    const [w] = await zapytanie(`${T}?id=eq.${f._w.id}`, 'PATCH', { ...t, ...(f.zmieniona ? { oryg_hash: skrot(f.oryg) } : {}) });
    wiersze = wiersze.map((x) => (x.id === w.id ? w : x));
  } else {
    if (t.przod === f.przod && t.tyl === f.tyl) return;
    const [w] = await zapytanie(T, 'POST', { przedmiot: sid, poddzial: u.id, zrodlo_id: f.id, ...t, oryg_hash: skrot(f) });
    wiersze.push(w);
  }
  naloz(sid, u);
}

export async function ukryj(sid, u, f) {
  if (f.wlasna) throw new Error('Własną fiszkę możesz usunąć.');
  if (f.zmieniona) {
    const [w] = await zapytanie(`${T}?id=eq.${f._w.id}`, 'PATCH', { ukryta: true });
    wiersze = wiersze.map((x) => (x.id === w.id ? w : x));
  } else {
    const [w] = await zapytanie(T, 'POST', { przedmiot: sid, poddzial: u.id, zrodlo_id: f.id, ukryta: true });
    wiersze.push(w);
  }
  naloz(sid, u);
}

// usuwa własną fiszkę albo zmianę ucznia (przywraca naszą wersję / odkrywa ukrytą)
export async function usun(sid, u, f) {
  await zapytanie(`${T}?id=eq.${f._w.id}`, 'DELETE');
  wiersze = wiersze.filter((x) => x.id !== f._w.id);
  naloz(sid, u);
}
