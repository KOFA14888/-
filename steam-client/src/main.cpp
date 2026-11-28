// Steam client entry point (Windows / Win32 + WebView2).
// The C++ core owns accounts, catalog, library and persistence; the UI layer
// is HTML/CSS/JS rendered by the embedded Chromium engine, mirroring how the
// real Steam client is built (C++ core + CEF-rendered web UI).
#include <windows.h>

#include <string>

#include "core/SteamApp.h"
#include "core/Util.h"
#include "platform/SteamWindow.h"

namespace {

std::wstring exeDirectory() {
    wchar_t buf[MAX_PATH];
    GetModuleFileNameW(nullptr, buf, MAX_PATH);
    std::wstring path(buf);
    size_t pos = path.find_last_of(L"\\/");
    return pos == std::wstring::npos ? path : path.substr(0, pos);
}

bool ensureDirectory(const std::wstring& path) {
    if (GetFileAttributesW(path.c_str()) != INVALID_FILE_ATTRIBUTES) return true;
    return CreateDirectoryW(path.c_str(), nullptr) == TRUE;
}

} // namespace

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, LPWSTR, int) {
    using SetDpiFn = BOOL(WINAPI*)(HANDLE);
    if (HMODULE user32 = GetModuleHandleW(L"user32.dll")) {
        auto setDpi = reinterpret_cast<SetDpiFn>(
            GetProcAddress(user32, "SetProcessDpiAwarenessContext"));
        if (setDpi) setDpi(reinterpret_cast<HANDLE>(-4)); // PER_MONITOR_AWARE_V2
    }
    CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);

    const std::wstring exeDir = exeDirectory();
    const std::wstring uiDir = exeDir + L"\\ui";
    const std::wstring assetsDir = exeDir + L"\\ui\\assets";

    wchar_t appData[MAX_PATH] = L".";
    GetEnvironmentVariableW(L"APPDATA", appData, MAX_PATH);
    const std::wstring dataDir = std::wstring(appData) + L"\\SteamClone";
    ensureDirectory(dataDir);
    const std::wstring webviewData = dataDir + L"\\WebView2";
    ensureDirectory(webviewData);

    steam::SteamApp app(dataDir, assetsDir);

    steam::SteamWindow window;
    window.setBridgeHandler([&app](const steam::Json& request) { return app.handle(request); });
    window.setBootLoader([&app]() { return app.bootstrap().dump(); });

    // Window controls reachable from the HTML titlebar.
    app.setQuitHandler([&window]() { window.close(); });
    app.setMinimizeHandler([&window]() { window.minimize(); });
    app.setMaximizeHandler([&window]() { window.toggleMaximize(); });

    if (!window.create(instance, uiDir, webviewData)) {
        CoUninitialize();
        return 1;
    }

    int code = window.runMessageLoop();
    CoUninitialize();
    return code;
}
