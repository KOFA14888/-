#include "SteamWindow.h"

#ifdef _WIN32

#include <cstdio>
#include <string>

#include "core/Util.h"
#include "WebView2Handlers.h"

extern "C" {
STDAPI CreateCoreWebView2EnvironmentWithOptions(
    PCWSTR browserExecutableFolder, PCWSTR userDataFolder,
    ICoreWebView2EnvironmentOptions* environmentOptions,
    ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler* environmentCreatedHandler);
}

namespace steam {

namespace {

std::wstring exeDir() {
    wchar_t buf[MAX_PATH];
    GetModuleFileNameW(nullptr, buf, MAX_PATH);
    std::wstring path(buf);
    size_t pos = path.find_last_of(L"\\/");
    return pos == std::wstring::npos ? path : path.substr(0, pos);
}

LRESULT CALLBACK ForwardProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    auto* self = reinterpret_cast<SteamWindow*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
    if (self) return self->dispatch(hwnd, msg, wParam, lParam);
    return DefWindowProcW(hwnd, msg, wParam, lParam);
}

} // namespace

SteamWindow::SteamWindow() = default;

SteamWindow::~SteamWindow() {
    if (controller_) {
        controller_->Close();
        controller_->Release();
        controller_ = nullptr;
    }
    if (webview_) {
        webview_->Release();
        webview_ = nullptr;
    }
}

bool SteamWindow::create(HINSTANCE instance, const std::wstring& uiDir,
                         const std::wstring& dataDir) {
    instance_ = instance;
    uiDir_ = uiDir;
    dataDir_ = dataDir;

    WNDCLASSEXW wc{};
    wc.cbSize = sizeof(wc);
    wc.style = CS_HREDRAW | CS_VREDRAW;
    wc.lpfnWndProc = &ForwardProc;
    wc.hInstance = instance;
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    wc.hbrBackground = CreateSolidBrush(RGB(23, 26, 33));
    wc.lpszClassName = L"SteamClientWindow";
    if (!RegisterClassExW(&wc)) return false;

    hwnd_ = CreateWindowExW(0, wc.lpszClassName, L"Steam", WS_OVERLAPPEDWINDOW,
                            CW_USEDEFAULT, CW_USEDEFAULT, 1280, 800, nullptr, nullptr,
                            instance, nullptr);
    if (!hwnd_) return false;
    SetWindowLongPtrW(hwnd_, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(this));

    std::wstring iconPath = exeDir() + L"\\Steam.ico";
    if (GetFileAttributesW(iconPath.c_str()) != INVALID_FILE_ATTRIBUTES) {
        HICON appIcon = static_cast<HICON>(
            LoadImageW(nullptr, iconPath.c_str(), IMAGE_ICON, 0, 0,
                       LR_LOADFROMFILE | LR_DEFAULTSIZE));
        if (appIcon) {
            SendMessageW(hwnd_, WM_SETICON, ICON_BIG, reinterpret_cast<LPARAM>(appIcon));
            SendMessageW(hwnd_, WM_SETICON, ICON_SMALL, reinterpret_cast<LPARAM>(appIcon));
        }
    }

    ShowWindow(hwnd_, SW_SHOW);
    UpdateWindow(hwnd_);

    auto* envHandler = new EnvironmentHandler(
        [this](HRESULT hr, ICoreWebView2Environment* env) -> HRESULT {
            onEnvironmentCreated(hr, env);
            return S_OK;
        });
    HRESULT hr = CreateCoreWebView2EnvironmentWithOptions(nullptr, dataDir_.c_str(),
                                                          nullptr, envHandler);
    envHandler->Release();
    if (FAILED(hr)) {
        MessageBoxW(hwnd_,
                    L"Microsoft Edge WebView2 Runtime is required.\n\n"
                    L"Install it from Microsoft and run Steam again.",
                    L"Steam", MB_ICONERROR | MB_OK);
        return false;
    }
    return true;
}

LRESULT SteamWindow::dispatch(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {
    case WM_SIZE:
        resizeWebView();
        return 0;
    case WM_DESTROY:
        PostQuitMessage(0);
        return 0;
    case WM_GETMINMAXINFO: {
        auto* mmi = reinterpret_cast<MINMAXINFO*>(lParam);
        mmi->ptMinTrackSize.x = 960;
        mmi->ptMinTrackSize.y = 620;
        return 0;
    }
    case WM_CLOSE:
        DestroyWindow(hwnd);
        return 0;
    default:
        return DefWindowProcW(hwnd, msg, wParam, lParam);
    }
}

void SteamWindow::onEnvironmentCreated(HRESULT result, ICoreWebView2Environment* env) {
    if (FAILED(result) || !env) {
        MessageBoxW(hwnd_, L"Failed to initialize the embedded Chromium engine.",
                    L"Steam", MB_ICONERROR | MB_OK);
        PostQuitMessage(1);
        return;
    }

    auto* controllerHandler = new ControllerHandler(
        [this](HRESULT hr, ICoreWebView2Controller* c) -> HRESULT {
            if (FAILED(hr) || !c) {
                MessageBoxW(hwnd_, L"Failed to create the browser controller.",
                            L"Steam", MB_ICONERROR | MB_OK);
                PostQuitMessage(1);
                return S_OK;
            }
            controller_ = c;
            controller_->AddRef();
            controller_->get_CoreWebView2(&webview_);
            controller_->put_IsVisible(TRUE);
            if (webview_) webview_->AddRef();

            if (webview_) {
                ICoreWebView2Settings* settings = nullptr;
                if (SUCCEEDED(webview_->get_Settings(&settings)) && settings) {
                    settings->put_AreDefaultContextMenusEnabled(FALSE);
                    settings->put_IsStatusBarEnabled(FALSE);
                    settings->put_AreDevToolsEnabled(FALSE);
                    settings->put_IsZoomControlEnabled(FALSE);
                    settings->Release();
                }

                EventRegistrationToken token{};
                auto* messageHandler = new WebMessageHandler(
                    [this](ICoreWebView2* sender,
                           ICoreWebView2WebMessageReceivedEventArgs* args) -> HRESULT {
                        onMessage(sender, args);
                        return S_OK;
                    });
                webview_->add_WebMessageReceived(messageHandler, &token);
                messageHandler->Release();

                auto* navHandler = new NavigationHandler(
                    [this](ICoreWebView2*,
                           ICoreWebView2NavigationCompletedEventArgs* args) -> HRESULT {
                        BOOL success = FALSE;
                        if (args) args->get_IsSuccess(&success);
                        if (success) {
                            pageLoaded_ = true;
                            injectBootstrap();
                        }
                        return S_OK;
                    });
                webview_->add_NavigationCompleted(navHandler, &token);
                navHandler->Release();

                std::wstring indexUrl = L"file:///" + uiDir_ + L"/index.html";
                for (auto& ch : indexUrl) {
                    if (ch == L'\\') ch = L'/';
                }
                webview_->Navigate(indexUrl.c_str());
            }
            resizeWebView();
            return S_OK;
        });
    env->CreateCoreWebView2Controller(hwnd_, controllerHandler);
    controllerHandler->Release();
}

void SteamWindow::injectBootstrap() {
    // Hand the C++ bootstrap payload to the page. The UI calls
    // window.__steamBoot(json) once it is ready.
    if (!webview_ || !bootLoader_) return;
    std::string payload = bootLoader_();
    std::string js = "window.__steamBoot(" + payload + ");";
    ScriptCompletedHandler* done = new ScriptCompletedHandler();
    webview_->ExecuteScript(utf8ToUtf16(js).c_str(), done);
    done->Release();
}

void SteamWindow::resizeWebView() {
    if (!controller_) return;
    RECT bounds;
    GetClientRect(hwnd_, &bounds);
    controller_->put_Bounds(bounds);
}

void SteamWindow::onMessage(ICoreWebView2*,
                            ICoreWebView2WebMessageReceivedEventArgs* args) {
    LPWSTR raw = nullptr;
    if (FAILED(args->get_WebMessageAsJson(&raw)) || !raw) return;
    std::string payload = utf16ToUtf8(raw);
    CoTaskMemFree(raw);

    Json msg;
    try {
        msg = Json::parse(payload);
    } catch (...) {
        return;
    }
    std::string id = msg.get("id").asString();
    std::string cmd = msg.get("cmd").asString();

    std::string response;
    try {
        response = bridge_ ? bridge_(msg) : std::string("{\"ok\":false}");
    } catch (const std::exception& e) {
        response = std::string("{\"ok\":false,\"error\":\"") + e.what() + "\"}";
    }

    Json envelope = Json::object();
    envelope["id"] = Json(id);
    envelope["cmd"] = Json(cmd);
    std::string js = "window.__steamDeliver(" + envelope.dump() + "," + response + ");";
    auto* done = new ScriptCompletedHandler();
    webview_->ExecuteScript(utf8ToUtf16(js).c_str(), done);
    done->Release();
}

void SteamWindow::close() {
    if (hwnd_) PostMessageW(hwnd_, WM_CLOSE, 0, 0);
}

void SteamWindow::minimize() {
    if (hwnd_) ShowWindow(hwnd_, SW_MINIMIZE);
}

void SteamWindow::toggleMaximize() {
    if (!hwnd_) return;
    ShowWindow(hwnd_, IsZoomed(hwnd_) ? SW_RESTORE : SW_MAXIMIZE);
}

void SteamWindow::executeScript(const std::string& js) {
    if (!webview_) return;
    auto* done = new ScriptCompletedHandler();
    webview_->ExecuteScript(utf8ToUtf16(js).c_str(), done);
    done->Release();
}

int SteamWindow::runMessageLoop() {
    MSG msg;
    while (GetMessageW(&msg, nullptr, 0, 0)) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    return 0;
}

} // namespace steam

#endif // _WIN32
