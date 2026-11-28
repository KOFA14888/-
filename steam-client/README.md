# Steam Client (C++ / Win32 + Chromium)

Клон клиента Steam: **нативное C++17-ядро** (аккаунты, каталог, библиотека, корзина,
платежи, сохранения) + **интерфейс на HTML/CSS/JS**, который рендерит встроенный
Chromium через **WebView2** — ровно тот же архитектурный принцип, что и у настоящего
Steam (C++ ядро + CEF для UI).

## Что умеет

- **Регистрация как в Steam** — аккаунт = имя + пароль, никаких лишних полей.
  (Ранее требовались e-mail и подтверждение пароля; **оставлено только имя и пароль**, как в
  оригинальном клиенте. Опциональный `confirmPassword` всё ещё принимается, если передан.)
  Есть проверки на занятость имени и сложность пароля.
- **Вход / выход** — пароли хранятся как `sha256(salt:password:salt)`, у каждого
  аккаунта свой SteamID64.
- **Магазин** — 25 игр, скидки, обзоры, жанры, страницы игр, карусель «featured».
- **Корзина и оплата** — реальный расчёт скидок в C++, чек с номером заказа,
  мгновенная выдача игр в библиотеку.
- **Библиотека** — список игр, часы игры, достижения (зависят от наигранного
  времени), «избранное», Steam Cloud-статус.
- **Вишлист, сообщество, чат с друзьями** (с автоответами), настройки профиля,
  смена пароля, настройки загрузок.
- **Сохранение состояния** — `%APPDATA%\SteamClone\{users.json,state.json}`.

## Архитектура

```
steam-client/
├── src/
│   ├── main.cpp                 вход (WinMain), пути, DI в окно
│   ├── core/
│   │   ├── Json.h               парсер/сериализатор JSON без зависимостей
│   │   ├── Util.h/.cpp          SHA-256, base64, hex, время, UTF-16↔UTF-8, файлы
│   │   ├── Catalog.h/.cpp       каталог игр + встраивание обложек (base64)
│   │   ├── AccountStore.h/.cpp  аккаунты, хеширование паролей, SteamID64
│   │   ├── SteamService.h/.cpp  библиотека, корзина, вишлист, чат, настройки
│   │   └── SteamApp.h/.cpp      фасад: маршрутизация команд UI → C++
│   └── platform/
│       ├── SteamWindow.h/.cpp   окно Win32 + контроллер WebView2, JS↔C++ мост
│       └── WebView2Handlers.h   COM-обработчики событий без ATL/WRL (MinGW-friendly)
├── ui/                          Chromium UI
│   ├── index.html
│   ├── css/style.css            дизайн-система Steam (цвета, типографика, компоненты)
│   └── js/{bridge,mock,ui,auth,store,library,settings,app}.js
├── vendor/webview2/             официальные заголовки WebView2 SDK + загрузчик
├── assets/covers/               исходные обложки (PNG)
├── scripts/build_windows.sh     кросс-сборка x86-64 Windows (zig + MinGW-w64)
└── dist/SteamClient-win64.zip   готовый пакет для Windows
```

### Мост UI ↔ C++

UI никогда не обращается к файлам и «бэкенду» напрямую — только к C++:

```js
const res = await SteamBridge.call('register', { accountName, password });
```

C++ отвечает `window.__steamDeliver(envelope, response)`, ответ всегда JSON.
В браузере (для разработки) тот же протокол обслуживает `ui/js/mock.js`,
поэтому интерфейс можно открыть без сборки: `ui/index.html?demo`.

## Сборка

### Windows (готовая, из Linux)

```bash
pip install ziglang          # приносит MinGW-w64 через zig c++
./scripts/build_windows.sh   # -> build/windows/Steam.exe
```

Скрипт использует `zig c++ -target x86_64-windows-gnu`, официальные заголовки
WebView2 и GNU-импорт-библиотеки из `vendor/webview2/lib/x64`.

### Windows (нативная, MSVC)

```bat
cl /std:c++17 /EHsc /DUNICODE /D_UNICODE /I src /I vendor\webview2\include ^
   src\main.cpp src\core\*.cpp src\platform\*.cpp ^
   /link /SUBSYSTEM:WINDOWS WebView2Loader.dll.lib WebView2Guid.lib ^
   ole32.lib oleaut32.lib user32.lib gdi32.lib shell32.lib shlwapi.lib
```

Требуется **Microsoft Edge WebView2 Runtime** (в Windows 10/11 он уже установлен
вместе с Edge).

## Запуск

Распакуйте `dist/SteamClient-win64.zip` и запустите `Steam.exe`.
Данные аккаунта создаются локально; для быстрой проверки есть демо-аккаунт
`demo / steam123`.

> Клиент не подключается к серверам Valve: это самостоятельная реализация
> клиентского интерфейса и локального «бэкенда», а не модификация Steam.
