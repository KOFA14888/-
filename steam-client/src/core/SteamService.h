// Application state shared by all UI pages: library, wishlist, cart,
// playtime, friends, chat, settings. Persisted to userdata.json.
#pragma once
#include <map>
#include <mutex>
#include <string>
#include <vector>

#include "AccountStore.h"
#include "Catalog.h"
#include "Json.h"

namespace steam {

struct OwnedGame {
    int appid = 0;
    int64_t acquiredAt = 0;
    int minutesPlayed = 0;
    int64_t lastPlayed = 0;
    bool installed = true;
    bool favorite = false;
};

struct ChatMessage {
    std::string from;     // steamId or "me"
    std::string text;
    std::string time;
};

struct Friend {
    std::string name;
    std::string status;   // "online" | "away" | "offline" | "in-game"
    std::string playing;
    std::string color;
    std::vector<ChatMessage> chat;
};

struct Settings {
    bool downloadInBackground = true;
    bool enableCloud = true;
    bool showOffline = false;
    std::string downloadRegion = "Belarus";
    std::string language = "english";
    int downloadLimitMbps = 0; // 0 = unlimited
};

class SteamService {
public:
    SteamService(const std::wstring& dataDir, const std::wstring& assetsDir);

    Catalog& catalog() { return catalog_; }
    const Catalog& catalog() const { return catalog_; }

    // Session
    void setCurrentUser(const User& user);
    const User& currentUser() const { return current_; }
    bool loggedIn() const { return loggedIn_; }
    void setLoggedIn(bool v) { loggedIn_ = v; }

    // Library
    bool owns(int appid) const;
    void addOwned(int appid);
    void setFavorite(int appid, bool value);
    void addPlaytime(int appid, int minutes);
    std::vector<OwnedGame> library() const;

    // Wishlist / cart
    bool inWishlist(int appid) const;
    void toggleWishlist(int appid);
    std::vector<int> wishlist() const;

    bool inCart(int appid) const;
    void addToCart(int appid);
    void removeFromCart(int appid);
    void clearCart();
    std::vector<int> cart() const;
    int64_t cartTotalCents() const;
    Json checkout(); // returns {ok, orderId, items, total}

    void logout();

    // Friends & chat
    std::vector<Friend> friends() const { return friends_; }
    Json chatJson(int friendIndex) const;
    void sendMessage(int friendIndex, const std::string& text);
    std::string autoReply(int friendIndex);

    // Settings
    Settings settings() const { return settings_; }
    void updateSettings(const Settings& s);

    // Bootstrap payload for every UI page.
    Json bootstrapJson() const;

    // Persistence
    void save();
    void load();

    Json libraryJson() const;

private:
    void seedFriends();
    std::wstring statePath_;

    Catalog catalog_;
    User current_;
    bool loggedIn_ = false;

    mutable std::mutex mutex_;
    std::vector<OwnedGame> owned_;
    std::vector<int> wishlist_;
    std::vector<int> cart_;
    std::vector<Friend> friends_;
    Settings settings_;
    std::string orderCounter_ = "1";
};

} // namespace steam
