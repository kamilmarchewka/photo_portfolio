# Portfolio fotograficzne

Next.js 16 · Neon Postgres (Drizzle) · Cloudflare R2 · hosting na Vercelu.
Strona publiczna jest statyczna. Po każdej zmianie w panelu `/admin` odświeża się sama (`revalidatePath`).

## Jak to działa

- **Strona publiczna** (`src/app/page.tsx`, `src/components/Portfolio.tsx`) odwzorowuje zaakceptowany prototyp: nagłówek z 9 zdjęciami i paralaksą, nieregularną galerię, animowany kursor, efekty scrolla i lightbox w formie taśmy (←/→/Esc, kółko, przeciąganie, sąsiednie zdjęcia po bokach). Gdy system ma włączone ograniczenie animacji (`prefers-reduced-motion`), animacje się wyłączają.
- **Sesje** (`/sesja/<adres>`): zdjęcie przypisane do sesji prowadzi do jej podstrony. Kliknięte zdjęcie rośnie ze swojego miejsca i staje się pierwszym kadrem, a „wstecz” odtwarza ruch w drugą stronę. Przejście (technika FLIP) jest w `src/lib/photo-flight.ts`, a przełączanie widoków w `src/components/Portfolio.tsx`. Sesja jest szkicem, dopóki nie ma co najmniej 2 zdjęć. Tworzy się ją w `/admin/sesje`.
- **Panel** (`/admin`): biblioteka zdjęć z podziałem na Start, Galerię i Ukryte (kolejność zmienia się przeciąganiem, pola otwierają się po kliknięciu zdjęcia), dodawanie wielu zdjęć ze wspólnymi ustawieniami, sesje oraz ustawienia strony (imię, podpis, e-mail, Instagram). Zmiany czekają na przycisk „Opublikuj” i można je cofać (`use-draft.ts`); nowe zdjęcia, sesje i usunięcia zapisują się od razu.
- **Upload**: przeglądarka zmniejsza zdjęcie do 3 rozmiarów WebP (800, 1600 i 2560 px na dłuższym boku) i usuwa EXIF, w tym GPS. Aparat, obiektyw i rok odczytuje wcześniej. Pliki trafiają prosto do R2 przez podpisane linki ważne 5 minut, z podpisanym typem pliku i rozmiarem. Serwer sprawdza, czy pliki dotarły, zanim zapisze zdjęcie w bazie.
- **Logowanie**: jeden administrator. Login i hash Argon2id (parametry OWASP) są zapisane w zmiennych środowiskowych. Sesja to szyfrowane ciasteczko (iron-session: httpOnly, Secure, SameSite=Lax, ważne 7 dni). Po 5 nieudanych próbach w ciągu 15 minut logowanie z danego IP jest blokowane. `src/proxy.ts` tylko przekierowuje, a właściwe sprawdzenie (`requireAdmin()`) odbywa się w każdej stronie panelu i każdej Server Action.

## Pierwsze uruchomienie lokalnie

```bash
npm install
cp .env.example .env.local      # i uzupełnij wartości (patrz niżej)
npm run db:migrate              # tworzy tabele w Neon
npm run dev                     # http://localhost:3000, panel: /admin
```

### 1. Baza: Neon

Załóż projekt na neon.com albo w Vercel → Storage → Neon (darmowy plan). Skopiuj connection string w wersji _pooled_ do `DATABASE_URL`.

### 2. Zdjęcia: Cloudflare R2

1. Cloudflare → R2 → utwórz bucket, np. `portfolio`.
2. W ustawieniach bucketu: **Public access**. Na czas pracy włącz `r2.dev`, a na produkcji podłącz **Custom domain** (np. `img.twojadomena.pl`; domena musi mieć DNS w Cloudflare). Ten adres wpisz w `NEXT_PUBLIC_R2_PUBLIC_URL`.
3. W ustawieniach bucketu, w sekcji **CORS policy**, wklej zawartość `r2-cors.json` i zamień `twojadomena.pl` na swoją domenę.
4. R2 → **Manage API tokens** → utwórz token z uprawnieniem _Object Read & Write_ tylko do tego bucketu. Uzupełnij `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` i `R2_SECRET_ACCESS_KEY`.

### 3. Logowanie

```bash
npm run hash-password -- "dlugie-i-unikalne-haslo"   # wklej wypisaną linijkę do .env.local
npm run gen-secret                                    # wynik wpisz jako SESSION_SECRET
```

Hash jest zakodowany w base64, bo Next.js zamienia znaki `$` w plikach `.env`. Hasło zmieniasz, generując nowy hash i podmieniając zmienną.

## Wdrożenie na Vercel

1. Wypchnij repo na GitHuba i zaimportuj je w Vercelu.
2. W Settings → Environment Variables ustaw wszystkie zmienne z `.env.example`.
3. Deploy. Migracje bazy uruchamiasz lokalnie (`npm run db:migrate`) z `DATABASE_URL` produkcji.
4. Podłącz domenę: rekord DNS w Cloudflare wskazuje na Vercel (bez proxy, „DNS only”), a `img.` wskazuje na bucket R2.

> Plan Hobby na Vercelu jest przeznaczony do użytku niekomercyjnego.

## Skrypty

|                                   |                                             |
| --------------------------------- | ------------------------------------------- |
| `npm run dev` / `build` / `start` | Next.js                                     |
| `npm run lint`                    | ESLint                                      |
| `npm run db:generate`             | nowa migracja po zmianie `src/db/schema.ts` |
| `npm run db:migrate`              | wykonuje migracje                           |
| `npm run hash-password -- "…"`    | hash hasła admina                           |
| `npm run gen-secret`              | losowy `SESSION_SECRET`                     |

## Struktura

```
src/
  app/page.tsx                 strona publiczna (statyczna)
  app/sesja/[slug]/page.tsx    podstrona sesji (statyczna; linki, odświeżenie strony, wyszukiwarki)
  app/admin/login/             logowanie + akcje login/logout
  app/admin/(panel)/           panel (zdjęcia, sesje, ustawienia), chroniony requireAdmin()
  app/admin/actions.ts         Server Actions panelu (upload, kolejność, usuwanie, ustawienia)
  components/Portfolio.tsx     animacje, kursor, przełączanie widoków (strona główna i sesje)
  db/schema.ts                 tabele: photos, sessions, settings, login_attempts
  lib/                         sesja, DAL, R2, rate limit, układ galerii, przejście zdjęcia, resize w przeglądarce
  proxy.ts                     szybkie przekierowanie /admin → /admin/login
drizzle/                       migracje SQL
```
