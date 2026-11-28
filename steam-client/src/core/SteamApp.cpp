#include "SteamApp.h"

#include <algorithm>

#include "Util.h"

namespace steam {

namespace {
Json error(const std::string& message, const std::string& field = "") {
    Json o = Json::object();
    o["ok"] = Json(false);
    o["error"] = Json(message);
    if (!field.empty()) o["field"] = Json(field);
    return o;
}

Json ok() {
    Json o = Json::object();
    o["ok"] = Json(true);
    return o;
}

int asInt(const Json& v, int def = 0) {
    return static_cast<int>(v.asInt(def));
}

// Games every new Steam account starts with (like Steam's free-to-play defaults).
const int kStarterGames[] = {206440, 601244, 131311};
} // namespace

SteamApp::SteamApp(const std::wstring& dataDir, const std::wstring& assetsDir)
    : dataDir_(dataDir), accounts_(dataDir), service_(dataDir, assetsDir) {}

std::string SteamApp::handle(const Json& request) {
    std::string cmd = request.get("cmd").asString();
    const Json& p = request.get("params");

    Json result;
    if (cmd == "register") result = cmdRegister(p);
    else if (cmd == "login") result = cmdLogin(p);
    else if (cmd == "logout") result = cmdLogout(p);
    else if (cmd == "bootstrap") result = cmdBootstrap(p);
    else if (cmd == "purchase") result = cmdPurchase(p);
    else if (cmd == "addCart") result = cmdAddCart(p);
    else if (cmd == "removeCart") result = cmdRemoveCart(p);
    else if (cmd == "clearCart") result = cmdClearCart(p);
    else if (cmd == "wishlistToggle") result = cmdWishlistToggle(p);
    else if (cmd == "play") result = cmdPlay(p);
    else if (cmd == "favorite") result = cmdFavorite(p);
    else if (cmd == "sendMessage") result = cmdSendMessage(p);
    else if (cmd == "chat") result = cmdChat(p);
    else if (cmd == "saveSettings") result = cmdSaveSettings(p);
    else if (cmd == "updateProfile") result = cmdUpdateProfile(p);
    else if (cmd == "changePassword") result = cmdChangePassword(p);
    else if (cmd == "session") result = cmdSession(p);
    else if (cmd == "quit") result = cmdQuit(p);
    else if (cmd == "minimize") result = cmdMinimize(p);
    else if (cmd == "toggleMaximize") result = cmdToggleMaximize(p);
    else result = error("Unknown command: " + cmd);
    return result.dump();
}

Json SteamApp::cmdRegister(const Json& p) {
    std::string accountName = p.get("accountName").asString();
    std::string password = p.get("password").asString();
    // Steam-style registration: only an account name and a password are asked for.
    // A confirmation field is honoured if the caller happens to send one.
    std::string confirm = p.get("confirmPassword").asString();
    std::string displayName = p.get("displayName").asString();

    if (accountName.empty()) return error("Please enter an account name.", "accountName");
    if (password.empty()) return error("Please enter a password.", "password");
    if (!confirm.empty() && password != confirm) return error("Passwords do not match.", "confirmPassword");

    std::string err;
    if (!accounts_.registerAccount(accountName, password, "", displayName, &err)) {
        return error(err);
    }
    User user;
    if (!accounts_.login(accountName, password, &err, &user)) return error(err);

    service_.setCurrentUser(user);
    for (int appid : kStarterGames) service_.addOwned(appid);

    Json out = ok();
    out["user"] = userToJson(user);
    out["steamId"] = Json(user.steamId);
    out["accountName"] = Json(user.accountName);
    return out;
}

Json SteamApp::cmdLogin(const Json& p) {
    std::string accountName = p.get("accountName").asString();
    std::string password = p.get("password").asString();
    if (accountName.empty()) return error("Please enter your account name.", "accountName");
    if (password.empty()) return error("Please enter your password.", "password");

    std::string err;
    User user;
    if (!accounts_.login(accountName, password, &err, &user)) {
        return error(err);
    }
    service_.setCurrentUser(user);
    Json out = ok();
    out["user"] = userToJson(user);
    return out;
}

Json SteamApp::cmdLogout(const Json&) {
    service_.logout();
    return ok();
}

Json SteamApp::cmdBootstrap(const Json&) { return bootstrap(); }

Json SteamApp::cmdPurchase(const Json&) {
    Json receipt = service_.checkout();
    if (!receipt.get("ok").asBool()) return receipt;
    receipt["library"] = service_.libraryJson();
    receipt["wishlist"] = Json::array();
    for (int id : service_.wishlist()) receipt["wishlist"].push(Json(id));
    return receipt;
}

Json SteamApp::cmdAddCart(const Json& p) {
    service_.addToCart(asInt(p.get("appid")));
    return cmdBootstrap(p);
}

Json SteamApp::cmdRemoveCart(const Json& p) {
    service_.removeFromCart(asInt(p.get("appid")));
    return cmdBootstrap(p);
}

Json SteamApp::cmdClearCart(const Json& p) {
    service_.clearCart();
    return cmdBootstrap(p);
}

Json SteamApp::cmdWishlistToggle(const Json& p) {
    service_.toggleWishlist(asInt(p.get("appid")));
    return cmdBootstrap(p);
}

Json SteamApp::cmdPlay(const Json& p) {
    int appid = asInt(p.get("appid"));
    if (!service_.owns(appid)) return error("You do not own this game.");
    int minutes = std::max(1, asInt(p.get("minutes"), 1));
    service_.addPlaytime(appid, minutes);
    Json out = ok();
    out["library"] = service_.libraryJson();
    const CatalogGame* g = service_.catalog().find(appid);
    out["game"] = Json(g ? g->name : "");
    return out;
}

Json SteamApp::cmdFavorite(const Json& p) {
    service_.setFavorite(asInt(p.get("appid")), p.get("value").asBool());
    Json out = ok();
    out["library"] = service_.libraryJson();
    return out;
}

Json SteamApp::cmdSendMessage(const Json& p) {
    int idx = asInt(p.get("friendIndex"));
    std::string text = p.get("text").asString();
    if (text.empty()) return error("Empty message.");
    service_.sendMessage(idx, text);
    std::string reply = service_.autoReply(idx);
    Json out = ok();
    out["reply"] = Json(reply);
    return out;
}

Json SteamApp::cmdChat(const Json& p) {
    Json out = ok();
    out["chat"] = service_.chatJson(asInt(p.get("friendIndex")));
    return out;
}

Json SteamApp::cmdSaveSettings(const Json& p) {
    Settings s;
    const Json& in = p.get("settings");
    s.downloadInBackground = in.get("downloadInBackground").asBool(true);
    s.enableCloud = in.get("enableCloud").asBool(true);
    s.showOffline = in.get("showOffline").asBool(false);
    s.downloadRegion = in.get("downloadRegion").asString("Belarus");
    s.language = in.get("language").asString("english");
    s.downloadLimitMbps = asInt(in.get("downloadLimitMbps"), 0);
    service_.updateSettings(s);
    return cmdBootstrap(p);
}

Json SteamApp::cmdUpdateProfile(const Json& p) {
    User user = service_.currentUser();
    std::string displayName = p.get("displayName").asString(user.displayName);
    std::string color = p.get("avatarColor").asString(user.avatarColor);
    if (displayName.empty()) return error("Profile name cannot be empty.", "displayName");
    user.displayName = displayName;
    user.avatarColor = color;
    std::string err;
    if (!accounts_.saveProfile(user, &err)) return error(err);
    service_.setCurrentUser(user);
    Json out = ok();
    out["user"] = userToJson(user);
    return out;
}

Json SteamApp::cmdChangePassword(const Json& p) {
    std::string oldPw = p.get("oldPassword").asString();
    std::string newPw = p.get("newPassword").asString();
    std::string confirm = p.get("confirmPassword").asString();
    if (newPw != confirm) return error("Passwords do not match.", "confirmPassword");
    std::string err;
    if (!accounts_.changePassword(service_.currentUser().accountName, oldPw, newPw, &err)) {
        return error(err);
    }
    return ok();
}

Json SteamApp::cmdSession(const Json&) {
    Json out = ok();
    out["loggedIn"] = Json(service_.loggedIn());
    out["user"] = userToJson(service_.currentUser());
    return out;
}

Json SteamApp::cmdQuit(const Json&) {
    if (quitHandler_) quitHandler_();
    return ok();
}

Json SteamApp::cmdMinimize(const Json&) {
    if (minimizeHandler_) minimizeHandler_();
    return ok();
}

Json SteamApp::cmdToggleMaximize(const Json&) {
    if (maximizeHandler_) maximizeHandler_();
    return ok();
}

Json SteamApp::bootstrap() {
    Json out = service_.bootstrapJson();
    out["ok"] = Json(true);
    out["orders"] = Json::array();
    return out;
}

} // namespace steam
