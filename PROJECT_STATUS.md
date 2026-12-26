# PROJECT_STATUS.md — состояние проекта Fishoria

_Обновлено: 2026-12-26. Правила для агентов — в `AGENTS.md` (обновлять этот файл после каждой задачи)._

## Что уже сделано

Репозиторий подготовлен к локальному и комьюнити-запуску без облачных сервисов:

- **Игровая логика не тронута**: `server/src/game/`, `inventory/`, `shop/`, `player/`, `quest/`,
  `achievements/`, `news/` и схема статистики (`fish_catches`, `lake_statistics` в
  `server/prisma/schema.prisma`) — без изменений (проверено `git status`).
- **Почта удалена**: модуль `server/src/mail/` (Nodemailer/Gmail SMTP) удалён, вызовы при
  регистрации, бане и разбане убраны. `POST /auth/register` сразу создаёт активированного
  пользователя (`isActivated: true`); клиент после регистрации ведёт на форму логина.
- **Google OAuth удалён**: `passport-google-oauth20`, стратегия, guard, DTO и роуты
  `/auth/google*` удалены из `server/`; на клиенте убраны Google-кнопка и `googleLogin`.
  Колонка `users.googleId` в схеме БД оставлена (легаси, без миграции).
- **Redis заменён на in-memory**: `common/redis/redis.service.ts` — чистый `Map` с ленивым
  TTL, без `@upstash/redis` и без `ping()` при старте. API совместим (`get/set/del`,
  `getCached/setCached`), поэтому игровые модули менять не пришлось. Ограничение:
  кэш живёт в памяти одного процесса.
- **Supabase Storage стал optional**: клиент создаётся только при заданных
  `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`; без них сервер стартует, загрузки аватаров
  возвращают `null` (эндпоинт аватара ответит ошибкой, остальное работает).
- **Postgres**: `POOLER_DATABASE_URL` больше не обязателен — Prisma падает обратно на
  `DATABASE_URL`, достаточно одного локального Postgres. Схема БД читается из параметра
  `?schema=` в `DATABASE_URL` (дефолт `public`) и передаётся в `PrismaPg` явно — иначе
  рантайм-адаптер игнорирует URL и ищет таблицы в `public` (фикс для сидера и сервиса).
  Дополнительно пулу `pg` задаётся `search_path` через startup-`options`
  (`-c search_path="<schema>",public`), иначе сырой SQL (`$executeRaw`/`$queryRaw`,
  лок `SELECT ... FROM player_profiles FOR UPDATE`) падал с `42P01` в `public`.
- **Куки**: `COOKIE_DOMAIN=.example.com` (старый плейсхолдер из `.env.example`) в схеме
  окружения превращается в «домен не задавать»; для localhost куки host-only.
- **Язык при регистрации**: `language` в `register.dto.ts` — любая строка, дефолт `'en'`.
- **Клиент**: удалены `@vercel/analytics` и `@vercel/speed-insights` (из `main.tsx` и `package.json`).
- **`online_server/` не тронут** и пока не удалён — решение «отдельно или влить в `server/`»
  отложено (в нём свои Upstash/Redis-окружения, это отдельный шаг).

## Модули проекта

| Часть | Состояние |
|---|---|
| `server/src/game|inventory|shop|player|quest|achievements|news` | Игровая механика, без изменений |
| `server/src/auth` | Email+пароль, JWT/refresh, локальный вход; без Google и почты. Сброс пароля: токен создаётся, ссылка пишется только в лог при `NODE_ENV != production`; `resend-activation` — no-op для совместимости API |
| `server/src/admin` | Бан/разбан без писем |
| `server/src/common/redis` | In-memory `Map` |
| `server/src/common/supabase` | Optional Storage для аватаров |
| `client/` | React 19 + PixiJS 8; без Vercel-аналитики и без Google-кнопки |
| `online_server/` | Заморожен как есть (чат/статус по Socket.IO), решение по нему — позже |

## Внешние сервисы: удалены / заменены / остались

| Сервис | Было | Стало |
|---|---|---|
| Gmail SMTP + Nodemailer | Обязателен | **Удалён** (модуль `mail/` вырезан) |
| Google OAuth | Вход через Google | **Удалён** |
| Upstash Redis | Обязательный внешний Redis | **Заменён** на in-memory `Map` |
| Vercel Analytics / Speed Insights | На клиенте | **Удалены** |
| Supabase Storage | Требовался при старте | **Optional**: без ключей сервер работает, аватары отключены |
| PostgreSQL (Supabase в примерах) | Нужны обе URL | Остался любой Postgres; нужна только `DATABASE_URL` |

## Минимальный список `.env` (`server/.env`)

Обязательны только две переменные:

```env
DATABASE_URL=postgres://<username>:<password>@localhost:5432/fishoria
JWT_SECRET=<strong-secret>
```

Остальное — optional (дефолты localhost уже встроены в `env.schema.ts`):
`PORT=5000`, `CLIENT_URL=http://localhost:5173`, `API_URL=http://localhost:5000`,
`COOKIE_DOMAIN=` (пустой для localhost), `POOLER_DATABASE_URL`, сроки JWT
(`JWT_ACCESS_TOKEN_EXPIRATION=15m`, `JWT_REFRESH_TOKEN_EXPIRATION=7d`,
`JWT_RESET_TOKEN_EXPIRATION=15m`), `NODE_ENV=development`.
Опционально для аватаров: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
Переменные `UPSTASH_*`, `GOOGLE_*`, `SMTP_*` больше не нужны и игнорируются, если остались в старом `.env`.

## Локальный старт (кратко)

1. Поднять PostgreSQL, создать БД, задать `server/.env` (минимум — две строки выше).
2. `server/`: `yarn install`, `yarn prisma generate`, `yarn prisma:migrate` (или `prisma:push`), `yarn dev`.
3. `client/`: `yarn install`, `yarn dev`.

## Что осталось / известные ограничения

- Решение по `online_server/`: поднимать отдельно или вливать в `server/` (чат у озера).
- Сброс пароля без почты: для продакшена нужен свой канал доставки ссылки (сейчас — лог в non-production).
- In-memory Redis не шарится между инстансами; для горизонтального масштабирования вернуть внешний Redis осознанным шагом.
- README в подпапках (`server/README.md` и др.) местами описывают удалённые сервисы — подчистить при случае.
- Публичная статистика на основном сайте из `fish_catches`/`lake_statistics` — отдельная задача (нужен публичный агрегатный эндпоинт).

## Журнал изменений

- **2026-12-25** — Созданы `AGENTS.md` и этот `PROJECT_STATUS.md` в корне репозитория.
- **2026-12-25** — `server/`: удалены почта (Nodemailer/Gmail, модуль `mail/`), Google OAuth
  (`passport-google-oauth20`, стратегия/guard/DTO/роуты) и письма при бане/разбане в `admin/`;
  регистрация сразу активирует пользователя; `resend-activation` — no-op; ссылка сброса пароля
  пишется в лог только вне production.
- **2026-12-25** — `server/`: Redis на Upstash заменён на in-memory `Map` (без `ping()` при старте);
  Supabase Storage — безопасная инициализация при отсутствии ключей; Prisma использует
  `DATABASE_URL`, если не задан pooler; в `register.dto.ts` `language` — любая строка с дефолтом `'en'`;
  `COOKIE_DOMAIN=.example.com` нормализуется в отсутствие домена. `env.schema.ts`: обязательны только
  `DATABASE_URL` и `JWT_SECRET`, `UPSTASH_*`/`GOOGLE_*`/`SMTP_*` удалены; обновлены `server/.env.example`
  и `server/package.json` (минус `@upstash/redis`, `nodemailer`, `passport-google-oauth20`).
- **2026-12-25** — `client/`: удалены `@vercel/analytics` и `@vercel/speed-insights`
  (`main.tsx`, `package.json`); убраны мёртвая Google-кнопка после удаления OAuth-роутов;
  форма регистрации после успеха ведёт на логин (нет экрана «проверьте почту»); `online_server/` не тронут.
- **2026-12-25** — Проверка: `yarn install` в `server/` и `client/`; `yarn prisma generate`;
  тесты сервера — 7 сьютов / 33 теста ✅ (по ходу исправлен баг TTL=0 в in-memory Redis);
  клиент — 474 теста ✅ (обновлён тест лендинга под новый флоу регистрации);
  `yarn build` в `server/` ✅ и в `client/` ✅; минимальное окружение проверено на собранном коде:
  стартовая схема принимает только `DATABASE_URL` + `JWT_SECRET`, `.example.com` в куках срезается,
  легаси-переменные игнорируются; запрещённые модули (`game/`, `inventory/`, `shop/`, `player/`, `quest/`,
  `achievements/`, `news/`, схема `fish_catches`/`lake_statistics`, `online_server/`) — без изменений.
- **2026-12-26** — Схема БД из `DATABASE_URL`: добавлен `server/src/common/utils/database-url.util.ts`
  (`getDatabaseSchema`, параметр `schema`, дефолт `'public'`); `new PrismaPg(pool, { schema })` теперь
  в обоих местах создания адаптера — `server/src/common/prisma/prisma.service.ts` и
  `server/src/common/seeding/seed.ts`. Причина: `prisma db push` создаёт таблицы в схеме из
  `?schema=fishing`, а `PrismaPg` игнорировал этот параметр URL и искал таблицы в `public`
  (`The table public.news does not exist` при сиде). Проверка: `yarn prisma:seed` ✅ (news, quests,
  achievements), тесты сервера — 7 сьютов / 36 тестов ✅ (добавлены тесты парсера схемы),
  `yarn build` в `server/` ✅.
- **2026-12-26** — `search_path` для сырого SQL: `getPoolSearchPathOptions` /
  `buildSearchPath` в `database-url.util.ts`; пулы `pg` в `prisma.service.ts` и `seed.ts`
  создаются с `options: '-c search_path="<schema>",public'` (startup-параметр применяется
  до первого запроса, без гонок на connect). Причина: `$executeRaw`-локи
  `SELECT 1 FROM player_profiles ... FOR UPDATE` (10 мест в game/inventory/shop/player/quest —
  жёсткого `public.` нигде нет, SQL менять не пришлось) падали `42P01 relation
  "player_profiles" does not exist`, т.к. без `search_path` таблицы искались в `public`.
  Проверка: `yarn build` ✅, тесты — 38 ✅; живая проверка собранного `PrismaService` против
  Supabase: `SHOW search_path` → `"fishing",public`, тот же lock-запрос в транзакции ✅.
- **2026-12-26** — Продакшн-фиксы консоли браузера (Cloudflare Workers + Heroku):
  (1) куки — общий `getCookieOptions` (`server/src/common/utils/cookie.util.ts`): в production
  `SameSite=None; Secure; Partitioned; Path=/` для `Authentication`, `Refresh` и `XSRF-TOKEN`
  (`httpOnly: false` сохранён — читает клиентский JS), те же атрибуты у `clearCookie` при logout;
  вне production прежние `Lax` host-only куки. (2) клиентский перехватчик 401: явная проверка
  `!url.includes('/auth/refresh')` рядом с существующим `_retry` — рефреш максимум один раз на запрос.
  (3) роутер: `HydrateFallback` на корневом роуте — лёгкий спиннер на тёмном фоне (`#020617`),
  предупреждение React Router убрано. Проверка: `yarn build` в `server/` ✅ и в `client/` ✅,
  тесты сервера — 41 ✅, клиента — 474 ✅; `server/Procfile`, `start:prod` и build-скрипт не тронуты.
- **2026-12-26** — Консоль клиента, оставшиеся 2 ошибки: (1) PixiJS краш в `Game` —
  `preference: 'webgl'` уже был задан, добавлен `autoStart: false` с ручным `ticker.start()`
  только после завершения `app.init()`; `destroy()` сделан идемпотентным и разрушает приложение
  максимум один раз и только после инициализации (размонтирование во время init обрабатывает
  сам `init()`), упавший `init()` также чистит полусобранный `app`; `loadScene` не трогает
  stage до завершения init. (2) React Router: `HydrateFallback` (тёмный спиннер) теперь на всех
  роутах `client/src/router/router.tsx`, включая lazy-страницы и вложенные layout-роуты —
  одного корневого было недостаточно. Проверка: `yarn build` в `client/` ✅, тесты клиента — 474 ✅;
  `server/` не тронут.
- **2026-12-26** — PixiJS краш остался на проде: по исходникам `node_modules/pixi.js` установлено, что
  `autoDetectRenderer` при провале WebGL-пробы идёт в WebGPU (`requestAdapter` → `No available adapters`),
  а WebGPU-рендерер несовместим с GlProgram-эффектами игры (краш батчера `reading 'push'`).
  Поэтому `Game` больше не использует `app.init()`/autoDetect: `WebGLRenderer` создаётся и
  инициализируется напрямую, проверяется `renderer.type === RendererType.WEBGL`, затем вручную
  инициализируются те же плагины, что в `Application.init` (`ResizePlugin`, `TickerPlugin` с
  `autoStart: false`), тикер стартует только после полной инициализации. Socket.IO: без явно
  заданного `VITE_ONLINE_SERVER_URL` сокеты не подключаются вообще (убрана дефолтная
  `localhost:5001` и бесконечные реконнекты в проде; гарды в `connectStatus`/`connectChat`/
  `connectGame`/`reconnectSocketsWithFreshAuth`). Проверка: `yarn build` в `client/` ✅,
  тесты клиента — 474 ✅; `server/` не тронут.
- **2026-12-26** — Понятная ошибка инициализации PixiJS на клиенте: в `useGameScene` catch
  (`Failed to load the lake`) теперь сохраняет `renderError: 'webgl' | 'generic' | null`
  (классификация по подстрокам `WebGL`/`adapter`/`context` в имени/тексте ошибки) и текст ошибки,
  гасит лоадер и не уходит в меню циклично. `GameCanvas` показывает `RenderErrorOverlay`
  (тёмная карточка поверх вьюпорта): для `'webgl'` — заголовок «Не удалось запустить графику
  (WebGL недоступен)», объяснение про аппаратное ускорение и 3 шага починки, кнопка
  «Попробовать снова» (`location.reload()`); для `'generic'` — «Не удалось загрузить озеро»
  с текстом ошибки и кнопкой «Обновить страницу». Проверка: `yarn build` в `client/` ✅,
  тесты клиента — 477 ✅ (добавлен тест оверлея); `server/` не тронут.
- **2026-12-26** — CSRF 403 на кросс-доменном проде (`POST /game/catch`): причина — кука
  `XSRF-TOKEN` принадлежит домену API (Heroku), JS фронтенда на Workers не видит её в
  `document.cookie`, заголовок `x-xsrf-token` не отправлялся, и `CsrfGuard` резал каждый POST
  (в самом `game/` `ForbiddenException` нет). Фикс: `GET /auth/csrf` возвращает токен в теле
  (middleware при генерации кладёт его ещё и в `req.cookies`, чтобы хэндлер мог его отдать);
  клиентский `xsrf.interceptor` для мутирующих не-auth запросов сначала читает куку (same-origin),
  иначе один раз запрашивает токен с эндпоинта, кэширует в памяти и ставит заголовок
  (параллельные запросы дедупятся одним промисом). Проверка: `yarn build` в `server/` ✅ и
  `client/` ✅, тесты сервера — 43 ✅, клиента — 477 ✅.
