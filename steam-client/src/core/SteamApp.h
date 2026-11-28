// Application facade: owns the account store + user state and routes the
// UI bridge commands. Shared by the Windows client and dev tools.
#pragma once
#include <functional>
#include <string>

#include "AccountStore.h"
#include "Json.h"
#include "SteamService.h"

namespace steam {

class SteamApp {
public:
    SteamApp(const std::wstring& dataDir, const std::wstring& assetsDir);

    // Handles one bridge request: {"cmd": "...", "params": {...}}
    // Returns a JSON string (always an object with at least {"ok": bool}).
    std::string handle(const Json& request);

    Json bootstrap();
    const User& currentUser() const { return service_.currentUser(); }
    bool loggedIn() const { return service_.loggedIn(); }

private:
    Json cmdRegister(const Json& p);
    Json cmdLogin(const Json& p);
    Json cmdLogout(const Json& p);
    Json cmdBootstrap(const Json& p);
    Json cmdPurchase(const Json& p);
    Json cmdAddCart(const Json& p);
    Json cmdRemoveCart(const Json& p);
    Json cmdClearCart(const Json& p);
    Json cmdWishlistToggle(const Json& p);
    Json cmdPlay(const Json& p);
    Json cmdFavorite(const Json& p);
    Json cmdSendMessage(const Json& p);
    Json cmdChat(const Json& p);
    Json cmdSaveSettings(const Json& p);
    Json cmdUpdateProfile(const Json& p);
    Json cmdChangePassword(const Json& p);
    Json cmdSession(const Json& p);
    Json cmdQuit(const Json& p);
    Json cmdMinimize(const Json& p);
    Json cmdToggleMaximize(const Json& p);

public:
    // Hooks wired to the platform window.
    void setQuitHandler(std::function<void()> fn) { quitHandler_ = std::move(fn); }
    void setMinimizeHandler(std::function<void()> fn) { minimizeHandler_ = std::move(fn); }
    void setMaximizeHandler(std::function<void()> fn) { maximizeHandler_ = std::move(fn); }

private:

    std::function<void()> quitHandler_;
    std::function<void()> minimizeHandler_;
    std::function<void()> maximizeHandler_;

    std::wstring dataDir_;
    AccountStore accounts_;
    SteamService service_;
};

} // namespace steam
