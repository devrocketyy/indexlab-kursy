// IndexLab — płatny dostęp: stan subskrypcji, zakup (Stripe Checkout), panel klienta i kody dostępu.
// Działa tylko, gdy w js/config.js PREMIUM.wlaczone = true i skonfigurowano Supabase (CLOUD).
import * as cloud from './cloud.js';
import { PREMIUM } from './config.js';
import { APL } from './aplikacja.js';

const KURS = APL.tryb === 'kurs';

// Prezentacje kursu: funkcja „kurs-plik” daje link (10 min) do imiennej kopii ze znakiem wodnym (Cloudflare R2, docs/29).
// Gdy kopia jeszcze się robi — błąd z polem przygotowujemy. Bez wdrożonej funkcji: jak dawniej, z kubła „kursy” w Supabase.
export async function linkDoPliku(sciezka) {
  const token = await cloud.tokenOrNull();
  if (!token) throw new Error('Zaloguj się, aby otworzyć moduł.');
  try {
    const d = await cloud.api('/functions/v1/kurs-plik', { method: 'POST', token, body: { plik: sciezka }, limit: 30000 });
    if (d?.url) return d.url;
    if (d?.przygotowujemy) {
      const e = new Error('Przygotowujemy Twoją imienną kopię materiałów — zwykle trwa to kilka minut. W tym czasie ucz się z fiszek i pytań.');
      e.przygotowujemy = true;
      throw e;
    }
    throw new Error(d?.error || 'Nie udało się otworzyć pliku.');
  } catch (e) {
    if (e.status !== 404) throw e; // 404 = funkcja jeszcze niewdrożona → stara ścieżka
  }
  const d = await cloud.api(`/storage/v1/object/sign/kursy/${sciezka.split('/').map(encodeURIComponent).join('/')}`, { method: 'POST', token, body: { expiresIn: 600 } });
  const u = d?.signedURL || d?.signedUrl;
  if (!u) throw new Error('Nie udało się otworzyć pliku.');
  return `${cloud.baseUrl()}/storage/v1${u.startsWith('/') ? '' : '/'}${u}`;
}

// Stan imiennej kopii PDF-ów kursu: 'oczekuje' | 'w_toku' | 'gotowe' | 'blad' | null (brak licencji / brak tabeli).
export async function stanKopii(kurs) {
  const token = await cloud.tokenOrNull();
  const c = cloud.account();
  if (!token || !c) return null;
  const r = await cloud.api(`/rest/v1/kurs_licencje?select=stan&user_id=eq.${c.uid}&kurs=eq.${encodeURIComponent(kurs)}`, { token }).catch(() => null);
  return r?.[0]?.stan || null;
}

export const wlaczone = () => !!PREMIUM.wlaczone && cloud.enabled();
export const sklepKodow = () => PREMIUM.sklepKodow || '';

let stan = null;   // pełny dostęp do wszystkiego: { plan, zrodlo, status, wazne_do } albo null
let przedm = [];   // dostęp do pojedynczych przedmiotów: [{ przedmiot, plan, zrodlo, status, wazne_do }]
let kursy = [];   // aplikacja kursowa: wykupione kursy [{ kurs, plan, zrodlo, status, wazne_do }]

// Zliczanie urządzeń na konto (panel właściciela, migracja 022): losowy identyfikator w przeglądarce + ogólny opis,
// najwyżej raz na 6 h. Bez IP i bez odcisku przeglądarki; nic nie blokuje.
function opisUrzadzenia() {
  const ua = navigator.userAgent || '';
  const sys = /iPad|Macintosh.*Mobile/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad'
    : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'inne';
  const prz = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /SamsungBrowser/.test(ua) ? 'Samsung' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'inna';
  const pwa = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone;
  return `${sys} · ${prz}${pwa ? ' · aplikacja' : ''}`;
}
function zglosUrzadzenie(c, token) {
  try {
    let id = localStorage.getItem('ixl-urzadzenie');
    if (!id) { id = (crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`); localStorage.setItem('ixl-urzadzenie', id); }
    const klucz = `ixl-urzadzenie-zgl-${c?.uid}`;
    if (!c?.uid || Date.now() - Number(localStorage.getItem(klucz) || 0) < 6 * 3600 * 1000) return;
    cloud.api('/rest/v1/rpc/zglos_urzadzenie', { method: 'POST', token, body: { p_id: id, p_opis: opisUrzadzenia(), p_apl: APL.id } })
      .then(() => localStorage.setItem(klucz, String(Date.now()))).catch(() => {}); // brak migracji 022 = cicho pomijamy
  } catch { /* brak localStorage */ }
}

export async function odswiez() {
  stan = null; przedm = []; kursy = [];
  const c = cloud.account();
  const token = await cloud.tokenOrNull();
  if (!token) return null;
  zglosUrzadzenie(c, token);
  if (KURS) {
    // w aplikacji kursowej liczy się tylko dostęp do kursów (dostęp maturalny go nie obejmuje)
    kursy = (await cloud.api(`/rest/v1/dostep_kurs?select=kurs,plan,zrodlo,status,wazne_do&user_id=eq.${c.uid}`, { token }).catch(() => [])) || [];
    return null;
  }
  const [rows, rowsP] = await Promise.all([
    cloud.api(`/rest/v1/dostep?select=plan,zrodlo,status,wazne_do&user_id=eq.${c.uid}`, { token }),
    cloud.api(`/rest/v1/dostep_przedmiot?select=przedmiot,plan,zrodlo,status,wazne_do&user_id=eq.${c.uid}`, { token }).catch(() => []),
  ]);
  stan = rows?.[0] || null;
  przedm = rowsP || [];
  return stan;
}

const wazny = (r) => !!(r?.wazne_do && new Date(r.wazne_do) > new Date());
export const biezacy = () => stan;
// Czy jest dostęp do przedmiotu sid (bez argumentu: do czegokolwiek płatnego).
export const pelny = () => !KURS && wazny(stan);
export const aktywny = (sid) => (KURS
  ? (sid ? kursy.some((r) => r.kurs === sid && wazny(r)) : kursy.some(wazny))
  : pelny() || (sid ? przedm.some((r) => r.przedmiot === sid && wazny(r)) : przedm.some(wazny)));
// Aktywne kursy (aplikacja kursowa).
export const mojeKursy = () => kursy.filter(wazny);
// Aktywne wpisy przedmiotów (do ekranu planów).
export const mojePrzedmioty = () => przedm.filter(wazny);
export const cennik = () => PREMIUM.cennik || {};
export const cenaPakietu = (plan, n) => (PREMIUM.cennik?.[plan] || {})[n] || '';

async function funkcja(nazwa, body) {
  const token = await cloud.tokenOrNull();
  if (!token) throw new Error('Najpierw zaloguj się e-mailem — dostęp przypisujemy do konta.');
  const d = await cloud.api(`/functions/v1/${nazwa}`, { method: 'POST', token, body: body || {} });
  if (d?.error) throw new Error(d.error);
  return d;
}

// Ocena odpowiedzi otwartej przez AI (funkcja Edge „ocen”, klucz API tylko na serwerze).
export const ocen = (body) => funkcja('ocen', body);

export async function kup(plan, przedmioty) {
  const { url } = await funkcja('checkout', { plan, przedmioty });
  location.href = url;
}

// Zakup kursu olimpijskiego (jednorazowo, dostęp do końca edycji).
export async function kupKurs(kurs) {
  const body = Array.isArray(kurs) ? { produkt: 'kurs', kursy: kurs } : { produkt: 'kurs', kurs };
  const { url } = await funkcja('checkout', body);
  location.href = url;
}

export async function panelKlienta() {
  const { url } = await funkcja('portal');
  location.href = url;
}

export async function wykorzystajKod(kod) {
  const token = await cloud.tokenOrNull();
  if (!token) throw new Error('Najpierw zaloguj się e-mailem — kod przypiszemy do konta.');
  await cloud.api('/rest/v1/rpc/wykorzystaj_kod', { method: 'POST', token, body: { kod } });
  return odswiez();
}

// Wszystkie treści dostępne dla tego konta (RLS w bazie: demo albo aktywny dostęp) — jedno zapytanie.
// Ostatnia pobrana wersja trafia do pamięci podręcznej przeglądarki, żeby kurs działał bez internetu.
const CACHE = `ixl-${APL.tabelaTresci}`; // inna nazwa niż pamięć sw.js (tę czyści każda aktualizacja)
export async function pobierzTresci() {
  const token = await cloud.tokenOrNull();
  const key = new Request(`${location.origin}/__tresci/${cloud.account()?.uid || 'demo'}.json`);
  try {
    const rows = await cloud.api(`/rest/v1/${APL.tabelaTresci}?select=plik,dane`, { token });
    const map = new Map(rows.map((r) => [r.plik, r.dane]));
    try { const c = await caches.open(CACHE); await c.put(key, new Response(JSON.stringify(rows))); } catch { /* brak Cache API */ }
    return map;
  } catch (e) {
    try {
      const hit = await (await caches.open(CACHE)).match(key);
      if (hit) return new Map((await hit.json()).map((r) => [r.plik, r.dane]));
    } catch { /* brak kopii */ }
    throw e;
  }
}

// Program poleceń
export async function mojePolecenia() {
  const token = await cloud.tokenOrNull();
  if (!token) return null;
  return cloud.api('/rest/v1/rpc/moj_kod_polecajacy', { method: 'POST', token, body: {} });
}
export async function dodajPolecenie(kod) {
  const token = await cloud.tokenOrNull();
  if (!token) throw new Error('Najpierw zaloguj się.');
  await cloud.api('/rest/v1/rpc/uzyj_polecenia', { method: 'POST', token, body: { kod } });
}
// Kod z linku polecającego (?ref=KOD) czeka w przeglądarce, aż uczeń założy konto.
const REF = 'ixl-ref';
export function zapamietajRef() {
  const m = location.search.match(/[?&]ref=([A-Za-z0-9]{4,12})/);
  if (m) { try { localStorage.setItem(REF, m[1].toUpperCase()); } catch { /* brak pamięci */ } history.replaceState(null, '', location.pathname + location.hash); }
}
export const czekajacyRef = () => { try { return localStorage.getItem(REF) || ''; } catch { return ''; } };
export async function wykorzystajRef(kod = czekajacyRef()) {
  if (!kod || !cloud.account()) return null;
  try { await dodajPolecenie(kod); localStorage.removeItem(REF); return 'ok'; }
  catch (e) { if (!/połączenia|fetch/i.test(e.message)) try { localStorage.removeItem(REF); } catch { /* */ } return e.message; }
}
