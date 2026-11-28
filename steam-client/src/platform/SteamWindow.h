// Native Windows window + WebView2 controller (the C++ "engine" of the client).
#pragma once

#ifdef _WIN32

#include <windows.h>
#include <objbase.h>

#include <functional>
#include <string>

#include "core/Json.h"

struct ICoreWebView2;
struct ICoreWebView2Controller;
struct ICoreWebView2Environment;
struct ICoreWebView2WebMessageReceivedEventArgs;

namespace steam {

class SteamWindow {
public:
    SteamWindow();
    ~SteamWindow();

    bool create(HINSTANCE instance, const std::wstring& uiDir, const std::wstring& dataDir);
    int runMessageLoop();

    // JS -> C++ bridge.
    using BridgeHandler = std::function<std::string(const Json&)>;
    void setBridgeHandler(BridgeHandler handler) { bridge_ = std::move(handler); }

    // Provides the JSON payload injected into the page on load.
    using BootLoader = std::function<std::string()>;
    void setBootLoader(BootLoader loader) { bootLoader_ = std::move(loader); }

    void executeScript(const std::string& js);
    void minimize();
    void close();
    void toggleMaximize();

    // Message handling used by WndProc.
    LRESULT dispatch(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam);

private:
    void onEnvironmentCreated(HRESULT result, ICoreWebView2Environment* env);
    void onMessage(ICoreWebView2* sender, ICoreWebView2WebMessageReceivedEventArgs* args);
    void injectBootstrap();
    void resizeWebView();

    HWND hwnd_ = nullptr;
    HINSTANCE instance_ = nullptr;
    std::wstring uiDir_;
    std::wstring dataDir_;

    ICoreWebView2Controller* controller_ = nullptr;
    ICoreWebView2* webview_ = nullptr;

    BridgeHandler bridge_;
    BootLoader bootLoader_;
    bool pageLoaded_ = false;
};

} // namespace steam

#endif // _WIN32
