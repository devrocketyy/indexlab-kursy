// IndexLab — konfiguracja kont w chmurze.
// Aby włączyć logowanie i zapis postępów na koncie, utwórz bezpłatny projekt w Supabase
// i wpisz tu jego adres oraz klucz publiczny „anon” (instrukcja w README, sekcja „Konta użytkowników”).
// Klucz „anon” jest publiczny z założenia — dostęp do danych chronią reguły RLS w bazie.
export const CLOUD = {
  url: 'https://fepprnkhuotbeyuqpqid.supabase.co',
  anonKey: 'sb_publishable_zX2SXqBqfBmfkFMVOlrm_A_YTUTm-t-', // klucz publiczny (publishable) — może być w kodzie
  table: 'postepy',
};

// Płatny dostęp (subskrypcja). Gdy wylaczone — wszystkie treści są wczytywane z plików i nic nie jest zablokowane.
// Po włączeniu treści pochodzą z tabeli „tresci” w Supabase (RLS: demo dla wszystkich, reszta z aktywnym dostępem),
// a płatności obsługują funkcje supabase/functions (Stripe). Instrukcja: README → „Płatny dostęp”.
export const PREMIUM = {
  wlaczone: true,
  // Ceny tylko do wyświetlenia — kwoty pobiera Stripe (sekrety STRIPE_PRICE_MATURA_1/2/3 i STRIPE_PRICE_MIESIAC_1/2/3).
  // Klucz = liczba przedmiotów w pakiecie; od 3 przedmiotów obowiązuje cena „wszystko” (próg 3).
  cennik: {
    matura: { 1: '129 zł', 2: '199 zł', 3: '249 zł', 4: '249 zł', 5: '249 zł' },
    miesiac: { 1: '35 zł', 2: '55 zł', 3: '70 zł', 4: '70 zł', 5: '70 zł' },
  },
  maturaDo: '31 maja 2027 (bez terminu poprawkowego)',
  sklepKodow: '', // np. adres strony kursu na Naffy, gdzie można kupić kod dostępu
};

// Tryb prywatny (przed premierą): strona pokazuje „Wkrótce”, a aplikację widzi tylko ten, kto raz otworzy
// adres z kluczem: https://app.indexlab.pl/?klucz=TWÓJ_KLUCZ (przeglądarka zapamięta dostęp).
// Aby opublikować aplikację dla wszystkich: zmień wlaczone na false (oraz usuń „noindex” — instrukcja w docs/06).
export const PRYWATNE = {
  wlaczone: false,
  kluczSha256: 'f01574ecedb5fe413c156a2f05e4787484061f7d1b76ec43460f253ce4001fa1',
};

// Nowy wygląd (kolory przedmiotów, kolorowe dobre/złe odpowiedzi, animacja nagrody). Style w css/nowy.css.
// Aby wrócić do starego, czarno-białego wyglądu: zmień nowy na false.
export const WYGLAD = {
  nowy: true,
};

// Ocenianie odpowiedzi otwartych przez AI (funkcja Edge „ocen” w Supabase, klucz API tylko w sekretach Supabase).
// Aby ukryć przycisk „Oceń moją odpowiedź (AI)”: zmień ocena na false.
export const AI = {
  ocena: true,
};
