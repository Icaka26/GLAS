# SignalBG (СигналБГ)

Мобилно приложение за подаване на **неаварийни** сигнали за инфраструктурни проблеми в България. Изградено е като разпределена система: Expo/React Native клиент, FastAPI API, Gemini Vision, Nominatim, PostGIS/PostgreSQL и Redis/RQ email worker.

## Как компонентите комуникират

```text
Expo mobile (camera + GPS)
  ├─ multipart POST /api/v1/reports/analyze
  │    ├─ Gemini Vision: категоризация, тежест, описание, emergency guardrail
  │    ├─ OpenStreetMap Nominatim: координати -> адрес/община/област
  │    └─ geo_router_service: детерминистичен избор на ВиК/електроразпределител/община
  │         └─ подписан, краткотраен analysis token (защита от подмяна на AI резултата)
  └─ multipart POST /api/v1/reports (след изрично потвърждение от гражданина)
       ├─ проверка на токена и emergency блокировка
       ├─ Supabase Storage: снимка
       ├─ PostGIS: отчет, координатна точка и статуси
       └─ Redis queue -> RQ worker -> SMTP: официален сигнал + потвърждение до подателя
```

`GET /api/v1/reports/mine` валидира Supabase access token през Supabase Auth и връща историята за съответния потребител. Гостите посочват имейл само при изпращането. Оторизиран оператор може да регистрира потвърждение от институция през `POST /api/v1/internal/reports/{id}/acknowledge` с `X-Dispatch-Admin-Token`.

## Как протича имейл изпращането

След потвърждение от гражданина API записва сигнала и снимката, след което поставя `dispatch_email` в Redis/RQ. Worker-ът изтегля снимката от Supabase Storage, изпраща я като прикачен файл до проверения адрес на институцията и изпраща отделно потвърждение до подателя. Типът на прикачения файл остава JPEG/PNG/WebP според качената снимка.

Отговор `status: "queued"` означава, че задачата е поставена на опашка — не че SMTP вече е приел имейла. `status: "saved"` означава, че сигналът е записан, но няма потвърден имейл за автоматично изпращане. В базата статусът остава `ai_analyzed`, докато worker-ът не изпрати двете съобщения и запише `dispatched`. Това потвърждава приемане от SMTP, а не отговор от институцията; `acknowledged` се записва отделно след реално потвърждение от оператор.

SMTP и базата данни не поддържат обща атомарна транзакция. Ако SMTP приеме съобщение, но worker-ът спре преди да запише статуса, повторен опит може да изпрати съобщението отново. За production е необходима стратегия за идемпотентност/outbox или доставчик с ключове за дедупликация; SMTP сам по себе си не гарантира точно едно изпращане.

## Структура

```text
mobile/                 Expo SDK 52 + TypeScript client
  App.tsx                Navigation stack
  src/screens/           Camera, review/route, authenticated history
  src/components/        Email OTP modal
  src/services/          API, Supabase Auth, complaints, offline drafts
backend/                 FastAPI API and RQ worker code
  main.py                OpenAPI REST endpoints
  ai_vision_service.py   Gemini Vision and emergency prompt
  geo_service.py         Rate-limited Nominatim reverse geocoding
  geo_router_service.py  Deterministic Bulgarian provider routing
  email_dispatcher.py    SMTP email job and status transitions
database/schema.sql      PostGIS schema and seeded utility oblast catalog
docker-compose.yml       PostGIS, Redis, API, worker
```

## Конфигурация и стартиране (Windows PowerShell)

1. Копирайте `.env.example` в `.env` и `mobile/.env.example` в `mobile/.env`.
2. Задайте уникални стойности за `POSTGRES_PASSWORD`, `REPORT_SIGNING_SECRET` и `DISPATCH_ADMIN_TOKEN` (последните две — поне 32 случайни знака). Настройте `GEMINI_API_KEY`, Supabase URL/ключове, SMTP credentials и валиден контакт в `NOMINATIM_USER_AGENT`.
3. Създайте private Supabase Storage bucket с име `report-photos`. Сървърният ключ `SUPABASE_SERVICE_ROLE_KEY` остава само в backend средата; никога не го поставяйте в Expo.
4. Стартирайте инфраструктурата от корена:

   ```powershell
   docker compose up --build
   ```

   API документация: `http://localhost:8000/docs`; health check: `http://localhost:8000/health`.
5. В `mobile/.env` задайте `EXPO_PUBLIC_API_URL`. На физически телефон използвайте LAN IPv4 адреса на компютъра (не `localhost`); Android емулаторът обичайно използва `http://10.0.2.2:8000`.
6. Стартирайте клиента:

   ```powershell
   Set-Location mobile
   npm install
   npx expo start
   ```

Root `.env` се използва от Compose; Expo зарежда само `mobile/.env`. Ключовете в `EXPO_PUBLIC_*` са клиентски, публични Supabase anon credentials — никога service-role keys.

## Routing и безопасност

- Електроразпределение: Запад → ЕРМ Запад; Югоизток → ЕВН; Североизток (включително Габрово) → ЕНЕРГО-ПРО. Регионалното разпределение е в `backend/geo_router_service.py` и е дублирано в seed каталога за справка.
- Вода: Копривщица/Софийска област → ВиК София област; София-град → Софийска вода; за останалите области е зададен регионален оператор.
- Общинските проблеми се насочват към общината. Автоматичен имейл е конфигуриран само за Копривщица; за други общини не се измислят непроверени адреси. Те остават записани като `ai_analyzed`, докато не бъде конфигуриран проверен канал.
- Изрично изключени са полиция, линейка/болница и пожарна. При разпознат пожар, дим, взрив, медицинска травма, катастрофа с ранени или престъпление API не връща маршрут и блокира подаването; клиентът показва червен екран и `tel:112`. AI класификацията не замества преценка от човек — потребителят не трябва да се приближава до опасността.
- Адресът е получен от Nominatim; обществената услуга е ограничена до най-много една заявка в секунда на API процес и изисква идентифициращ User-Agent. За по-голям трафик е необходима друга геокодинг услуга/инстанция.

## Ограничения за production

Ключовете и услугите трябва да бъдат настроени преди използване; без тях endpoint-ите връщат ясна грешка, вместо фалшив успех. Потвърдени официални имейли за ВиК оператори и повечето общини, SMTP доставчик, Supabase bucket policies и Gemini free-tier наличност трябва да се проверят преди реално изпращане. Свободните планове и квотите се променят и не гарантират постоянна нулева цена. Статус `acknowledged` се записва само през защитения операторски endpoint след реално потвърждение; автоматични интеграции с общински системи все още не съществуват.
