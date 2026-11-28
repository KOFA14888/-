#include "SteamService.h"

#include <algorithm>
#include <fstream>
#include <sstream>

#include "Util.h"

namespace steam {

namespace {

std::string genOrderId() {
    return "STEAM-" + randomHex(4);
}

} // namespace

SteamService::SteamService(const std::wstring& dataDir, const std::wstring& assetsDir)
    : statePath_(dataDir + L"/state.json") {
    catalog_.loadArtwork(assetsDir);
    seedFriends();
    load();
}

void SteamService::seedFriends() {
    Friend a;
    a.name = "NeonRider";
    a.status = "online";
    a.color = "#66c0f4";
    a.chat.push_back({"NeonRider", "yo, you got Shadow Protocol yet?", "20:14"});
    Friend b;
    b.name = "Kitsune";
    b.status = "in-game";
    b.playing = "Crimson Lotus";
    b.color = "#d47bad";
    b.chat.push_back({"Kitsune", "this boss is impossible lol", "19:52"});
    Friend c;
    c.name = "Volt";
    c.status = "away";
    c.color = "#beee11";
    Friend d;
    d.name = "Mira_88";
    d.status = "online";
    d.color = "#8f6bd6";
    Friend e;
    e.name = "Ghostbyte";
    e.status = "offline";
    e.color = "#a3a3a3";
    friends_ = {a, b, c, d, e};
}

bool SteamService::owns(int appid) const {
    std::lock_guard<std::mutex> lock(mutex_);
    for (const auto& g : owned_) {
        if (g.appid == appid) return true;
    }
    return false;
}

void SteamService::addOwned(int appid) {
    std::lock_guard<std::mutex> lock(mutex_);
    for (auto& g : owned_) {
        if (g.appid == appid) return;
    }
    OwnedGame og;
    og.appid = appid;
    og.acquiredAt = nowSeconds();
    owned_.push_back(og);
    save();
}

void SteamService::setFavorite(int appid, bool value) {
    std::lock_guard<std::mutex> lock(mutex_);
    for (auto& g : owned_) {
        if (g.appid == appid) {
            g.favorite = value;
            save();
            return;
        }
    }
}

void SteamService::addPlaytime(int appid, int minutes) {
    std::lock_guard<std::mutex> lock(mutex_);
    for (auto& g : owned_) {
        if (g.appid == appid) {
            g.minutesPlayed += minutes;
            g.lastPlayed = nowSeconds();
            save();
            return;
        }
    }
}

std::vector<OwnedGame> SteamService::library() const {
    std::lock_guard<std::mutex> lock(mutex_);
    return owned_;
}

bool SteamService::inWishlist(int appid) const {
    std::lock_guard<std::mutex> lock(mutex_);
    return std::find(wishlist_.begin(), wishlist_.end(), appid) != wishlist_.end();
}

void SteamService::toggleWishlist(int appid) {
    std::lock_guard<std::mutex> lock(mutex_);
    auto it = std::find(wishlist_.begin(), wishlist_.end(), appid);
    if (it != wishlist_.end()) {
        wishlist_.erase(it);
    } else {
        wishlist_.push_back(appid);
    }
    save();
}

std::vector<int> SteamService::wishlist() const {
    std::lock_guard<std::mutex> lock(mutex_);
    return wishlist_;
}

bool SteamService::inCart(int appid) const {
    std::lock_guard<std::mutex> lock(mutex_);
    return std::find(cart_.begin(), cart_.end(), appid) != cart_.end();
}

void SteamService::addToCart(int appid) {
    std::lock_guard<std::mutex> lock(mutex_);
    if (std::find(cart_.begin(), cart_.end(), appid) == cart_.end()) {
        cart_.push_back(appid);
        save();
    }
}

void SteamService::removeFromCart(int appid) {
    std::lock_guard<std::mutex> lock(mutex_);
    cart_.erase(std::remove(cart_.begin(), cart_.end(), appid), cart_.end());
    save();
}

void SteamService::clearCart() {
    std::lock_guard<std::mutex> lock(mutex_);
    cart_.clear();
    save();
}

std::vector<int> SteamService::cart() const {
    std::lock_guard<std::mutex> lock(mutex_);
    return cart_;
}

int64_t SteamService::cartTotalCents() const {
    std::lock_guard<std::mutex> lock(mutex_);
    int64_t total = 0;
    for (int appid : cart_) {
        const CatalogGame* g = catalog_.find(appid);
        if (!g) continue;
        total += g->priceCents - (g->priceCents * g->discountPercent) / 100;
    }
    return total;
}

Json SteamService::checkout() {
    Json result = Json::object();
    std::vector<int> items;
    {
        std::lock_guard<std::mutex> lock(mutex_);
        if (cart_.empty()) {
            result["ok"] = Json(false);
            result["error"] = Json("Your cart is empty.");
            return result;
        }
        items = cart_;
        int64_t total = 0;
        Json purchased = Json::array();
        for (int appid : items) {
            const CatalogGame* g = catalog_.find(appid);
            if (!g) continue;
            total += g->priceCents - (g->priceCents * g->discountPercent) / 100;
            Json line = Json::object();
            line["appid"] = Json(appid);
            line["name"] = Json(g->name);
            line["priceCents"] = Json(static_cast<long long>(
                g->priceCents - (g->priceCents * g->discountPercent) / 100));
            purchased.push(line);
        }
        cart_.clear();
        wishlist_.erase(
            std::remove_if(wishlist_.begin(), wishlist_.end(),
                           [&](int a) { return std::find(items.begin(), items.end(), a) != items.end(); }),
            wishlist_.end());
        result["ok"] = Json(true);
        result["orderId"] = Json(genOrderId());
        result["items"] = purchased;
        result["totalCents"] = Json(static_cast<long long>(total));
        result["date"] = Json(formatTime(nowSeconds(), "%d %b, %Y"));
        // Purchases are delivered immediately, like Steam's instant library grant.
        for (int appid : items) {
            bool already = false;
            for (const auto& g : owned_) {
                if (g.appid == appid) already = true;
            }
            if (!already) {
                OwnedGame og;
                og.appid = appid;
                og.acquiredAt = nowSeconds();
                owned_.push_back(og);
            }
        }
    }
    save();
    return result;
}

void SteamService::setCurrentUser(const User& user) {
    std::lock_guard<std::mutex> lock(mutex_);
    current_ = user;
    loggedIn_ = true;
}

void SteamService::logout() {
    std::lock_guard<std::mutex> lock(mutex_);
    loggedIn_ = false;
    current_ = User{};
}

Json SteamService::chatJson(int friendIndex) const {
    Json arr = Json::array();
    std::lock_guard<std::mutex> lock(mutex_);
    if (friendIndex < 0 || friendIndex >= static_cast<int>(friends_.size())) return arr;
    for (const auto& m : friends_[friendIndex].chat) {
        Json o = Json::object();
        o["from"] = Json(m.from);
        o["text"] = Json(m.text);
        o["time"] = Json(m.time);
        o["mine"] = Json(m.from == "me");
        arr.push(o);
    }
    return arr;
}

void SteamService::sendMessage(int friendIndex, const std::string& text) {
    std::lock_guard<std::mutex> lock(mutex_);
    if (friendIndex < 0 || friendIndex >= static_cast<int>(friends_.size())) return;
    ChatMessage m;
    m.from = "me";
    m.text = text;
    m.time = formatTime(nowSeconds(), "%H:%M");
    friends_[friendIndex].chat.push_back(m);
    save();
}

std::string SteamService::autoReply(int friendIndex) {
    static const std::vector<std::string> replies = {
        "lol true", "sure, let's play later", "did you see the new sale?",
        "gg", "brb 5 min", "adding it to my wishlist", "nice!!", "haha ok"};
    static size_t idx = 0;
    std::lock_guard<std::mutex> lock(mutex_);
    if (friendIndex < 0 || friendIndex >= static_cast<int>(friends_.size())) return "";
    std::string text = replies[idx++ % replies.size()];
    ChatMessage m;
    m.from = friends_[friendIndex].name;
    m.text = text;
    m.time = formatTime(nowSeconds(), "%H:%M");
    friends_[friendIndex].chat.push_back(m);
    save();
    return text;
}

void SteamService::updateSettings(const Settings& s) {
    std::lock_guard<std::mutex> lock(mutex_);
    settings_ = s;
    save();
}

Json SteamService::libraryJson() const {
    Json arr = Json::array();
    std::lock_guard<std::mutex> lock(mutex_);
    for (const auto& og : owned_) {
        const CatalogGame* g = catalog_.find(og.appid);
        if (!g) continue;
        Json o = Json::object();
        o["appid"] = Json(og.appid);
        o["name"] = Json(g->name);
        o["minutesPlayed"] = Json(og.minutesPlayed);
        o["hoursPlayed"] = Json(static_cast<double>(og.minutesPlayed) / 60.0);
        o["lastPlayed"] = Json(static_cast<long long>(og.lastPlayed));
        o["installed"] = Json(og.installed);
        o["favorite"] = Json(og.favorite);
        o["cover"] = Json(catalog_.coverDataUri(og.appid));
        o["genre"] = Json(g->genres.empty() ? "" : g->genres.front());
        arr.push(o);
    }
    return arr;
}

Json SteamService::bootstrapJson() const {
    Json root = Json::object();
    root["user"] = userToJson(current_);
    root["loggedIn"] = Json(loggedIn_);
    root["games"] = catalog_.toJson();
    root["library"] = libraryJson();

    Json w = Json::array();
    for (int id : wishlist()) w.push(Json(id));
    root["wishlist"] = w;

    Json c = Json::array();
    for (int id : cart()) c.push(Json(id));
    root["cart"] = c;
    root["cartTotalCents"] = Json(static_cast<long long>(cartTotalCents()));

    Json fr = Json::array();
    for (const auto& f : friends_) {
        Json o = Json::object();
        o["name"] = Json(f.name);
        o["status"] = Json(f.status);
        o["playing"] = Json(f.playing);
        o["color"] = Json(f.color);
        fr.push(o);
    }
    root["friends"] = fr;

    Json s = Json::object();
    s["downloadInBackground"] = Json(settings_.downloadInBackground);
    s["enableCloud"] = Json(settings_.enableCloud);
    s["showOffline"] = Json(settings_.showOffline);
    s["downloadRegion"] = Json(settings_.downloadRegion);
    s["language"] = Json(settings_.language);
    s["downloadLimitMbps"] = Json(settings_.downloadLimitMbps);
    root["settings"] = s;

    root["clientVersion"] = Json("26.11.28.01");
    root["walletCents"] = Json(static_cast<long long>(128450));
    return root;
}

void SteamService::save() {
    Json root = Json::object();
    Json arr = Json::array();
    for (const auto& g : owned_) {
        Json o = Json::object();
        o["appid"] = Json(g.appid);
        o["acquiredAt"] = Json(static_cast<long long>(g.acquiredAt));
        o["minutesPlayed"] = Json(g.minutesPlayed);
        o["lastPlayed"] = Json(static_cast<long long>(g.lastPlayed));
        o["installed"] = Json(g.installed);
        o["favorite"] = Json(g.favorite);
        arr.push(o);
    }
    root["owned"] = arr;

    Json w = Json::array();
    for (int id : wishlist_) w.push(Json(id));
    root["wishlist"] = w;

    Json c = Json::array();
    for (int id : cart_) c.push(Json(id));
    root["cart"] = c;

    Json s = Json::object();
    s["downloadInBackground"] = Json(settings_.downloadInBackground);
    s["enableCloud"] = Json(settings_.enableCloud);
    s["showOffline"] = Json(settings_.showOffline);
    s["downloadRegion"] = Json(settings_.downloadRegion);
    s["language"] = Json(settings_.language);
    s["downloadLimitMbps"] = Json(settings_.downloadLimitMbps);
    root["settings"] = s;

    root["accountName"] = Json(current_.accountName);

    writeFileText(statePath_, root.dump());
}

void SteamService::load() {
    std::string text = readFileBytes(statePath_);
    if (text.empty()) return;
    try {
        Json root = Json::parse(text);
        const Json& arr = root.get("owned");
        for (size_t i = 0; i < arr.size(); ++i) {
            OwnedGame g;
            g.appid = static_cast<int>(arr[i].get("appid").asInt());
            g.acquiredAt = arr[i].get("acquiredAt").asInt();
            g.minutesPlayed = static_cast<int>(arr[i].get("minutesPlayed").asInt());
            g.lastPlayed = arr[i].get("lastPlayed").asInt();
            g.installed = arr[i].get("installed").asBool(true);
            g.favorite = arr[i].get("favorite").asBool(false);
            if (g.appid) owned_.push_back(g);
        }
        const Json& w = root.get("wishlist");
        for (size_t i = 0; i < w.size(); ++i) wishlist_.push_back(static_cast<int>(w[i].asInt()));
        const Json& c = root.get("cart");
        for (size_t i = 0; i < c.size(); ++i) cart_.push_back(static_cast<int>(c[i].asInt()));
        const Json& s = root.get("settings");
        settings_.downloadInBackground = s.get("downloadInBackground").asBool(true);
        settings_.enableCloud = s.get("enableCloud").asBool(true);
        settings_.showOffline = s.get("showOffline").asBool(false);
        settings_.downloadRegion = s.get("downloadRegion").asString("Belarus");
        settings_.language = s.get("language").asString("english");
        settings_.downloadLimitMbps = static_cast<int>(s.get("downloadLimitMbps").asInt(0));
    } catch (...) {
        // ignore corrupt state
    }
}

} // namespace steam
