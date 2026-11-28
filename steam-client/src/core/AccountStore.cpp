#include "AccountStore.h"

#include <algorithm>
#include <cctype>
#include <fstream>
#include <regex>
#include <sstream>

#ifdef _WIN32
#include <windows.h>
#endif

#include "Util.h"

namespace steam {

namespace {

std::string lower(const std::string& s) {
    std::string out = s;
    std::transform(out.begin(), out.end(), out.begin(),
                   [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
    return out;
}

std::string makeSteamId64() {
    // SteamID64 individual accounts start with 7656119...
    uint64_t base = 76561197960265728ULL;
    uint64_t offset = 0;
    for (char c : randomHex(8)) {
        offset = offset * 16 + static_cast<uint64_t>(c <= '9' ? c - '0' : c - 'a' + 10);
    }
    offset %= 100000000000ULL;
    return std::to_string(base + offset);
}

std::string pickAvatarColor(const std::string& seed) {
    static const char* palette[] = {"#66c0f4", "#4c6b22", "#beee11", "#f0a04b", "#c94f4f",
                                    "#8f6bd6", "#3f9e8f", "#d47bad", "#5b9bd5", "#a3a3a3"};
    size_t h = 0;
    for (unsigned char c : seed) h = h * 131 + c;
    return palette[h % (sizeof(palette) / sizeof(palette[0]))];
}

} // namespace

AccountStore::AccountStore(const std::wstring& dataDir) : dataDir_(dataDir) {
#ifdef _WIN32
    dbPath_ = dataDir + L"\\users.json";
#else
    dbPath_ = dataDir + L"/users.json";
#endif
    load();
    if (users_.empty()) seedDemoAccount();
}

void AccountStore::load() {
    std::string text = readFileBytes(dbPath_);
    if (text.empty()) return;
    try {
        Json root = Json::parse(text);
        const Json& arr = root.get("users");
        for (size_t i = 0; i < arr.size(); ++i) {
            const Json& o = arr[i];
            User u;
            u.accountName = o.get("accountName").asString();
            u.displayName = o.get("displayName").asString(u.accountName);
            u.email = o.get("email").asString();
            u.steamId = o.get("steamId").asString();
            u.salt = o.get("salt").asString();
            u.passwordHash = o.get("passwordHash").asString();
            u.avatarColor = o.get("avatarColor").asString("#66c0f4");
            u.createdAt = o.get("createdAt").asString();
            u.lastLogin = o.get("lastLogin").asString();
            if (!u.accountName.empty()) users_.push_back(u);
        }
    } catch (...) {
        // Corrupt database: keep a backup, start fresh.
#ifdef _WIN32
        MoveFileExW(dbPath_.c_str(), (dbPath_ + L".bak").c_str(), MOVEFILE_REPLACE_EXISTING);
#else
        std::rename(utf16ToUtf8(dbPath_).c_str(), utf16ToUtf8(dbPath_ + L".bak").c_str());
#endif
    }
}

bool AccountStore::save() {
    Json root = Json::object();
    Json arr = Json::array();
    for (const auto& u : users_) {
        Json o = Json::object();
        o["accountName"] = Json(u.accountName);
        o["displayName"] = Json(u.displayName);
        o["email"] = Json(u.email);
        o["steamId"] = Json(u.steamId);
        o["salt"] = Json(u.salt);
        o["passwordHash"] = Json(u.passwordHash);
        o["avatarColor"] = Json(u.avatarColor);
        o["createdAt"] = Json(u.createdAt);
        o["lastLogin"] = Json(u.lastLogin);
        arr.push(o);
    }
    root["users"] = arr;
    root["version"] = Json(1);
    return writeFileText(dbPath_, root.dump());
}

void AccountStore::seedDemoAccount() {
    User u;
    u.accountName = "demo";
    u.displayName = "SteamDemo";
    u.email = "";
    u.salt = randomHex(16);
    u.passwordHash = hashPassword("steam123", u.salt);
    u.steamId = makeSteamId64();
    u.avatarColor = "#66c0f4";
    u.createdAt = "2026-01-01 12:00:00";
    users_.push_back(u);
    save();
}

bool AccountStore::exists(const std::string& accountName) const {
    std::lock_guard<std::mutex> lock(mutex_);
    std::string key = lower(accountName);
    for (const auto& u : users_) {
        if (lower(u.accountName) == key) return true;
    }
    return false;
}

bool AccountStore::findBySteamId(const std::string& steamId, User* out) const {
    std::lock_guard<std::mutex> lock(mutex_);
    for (const auto& u : users_) {
        if (u.steamId == steamId) {
            if (out) *out = u;
            return true;
        }
    }
    return false;
}

bool AccountStore::validateAccountName(const std::string& name, std::string* error) {
    auto fail = [&](const char* msg) {
        if (error) *error = msg;
        return false;
    };
    if (name.size() < 2) return fail("Account name must be at least 2 characters long.");
    if (name.size() > 32) return fail("Account name must be shorter than 32 characters.");
    static const std::regex re("^[A-Za-z0-9._-]+$");
    if (!std::regex_match(name, re)) {
        return fail("Only letters, digits, '.', '_' and '-' are allowed in your account name.");
    }
    if (std::isdigit(static_cast<unsigned char>(name[0]))) {
        return fail("Your account name must start with a letter.");
    }
    return true;
}

bool AccountStore::validatePassword(const std::string& pw, std::string* error) {
    auto fail = [&](const char* msg) {
        if (error) *error = msg;
        return false;
    };
    if (pw.size() < 8) return fail("Password must be at least 8 characters long.");
    if (pw.size() > 64) return fail("Password must be 64 characters or fewer.");
    bool hasLetter = false, hasDigit = false;
    for (char c : pw) {
        if (std::isalpha(static_cast<unsigned char>(c))) hasLetter = true;
        if (std::isdigit(static_cast<unsigned char>(c))) hasDigit = true;
    }
    if (!hasLetter || !hasDigit) {
        return fail("Password must contain both letters and numbers.");
    }
    return true;
}

bool AccountStore::validateEmail(const std::string& email, std::string* error) {
    static const std::regex re(R"(^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$)");
    if (!std::regex_match(email, re)) {
        if (error) *error = "Please enter a valid email address.";
        return false;
    }
    return true;
}

bool AccountStore::registerAccount(const std::string& accountName, const std::string& password,
                                   const std::string& email, const std::string& displayName,
                                   std::string* error) {
    if (!validateAccountName(accountName, error)) return false;
    if (!validatePassword(password, error)) return false;
    // Email is optional: Steam's own sign-up only asks for a name and password.
    if (!email.empty() && !validateEmail(email, error)) return false;

    std::lock_guard<std::mutex> lock(mutex_);
    std::string key = lower(accountName);
    for (const auto& u : users_) {
        if (lower(u.accountName) == key) {
            if (error) *error = "This account name is already taken. Try another one.";
            return false;
        }
        if (!email.empty() && lower(u.email) == lower(email)) {
            if (error) *error = "An account with this email already exists.";
            return false;
        }
    }

    User u;
    u.accountName = accountName;
    u.displayName = displayName.empty() ? accountName : displayName;
    u.email = email;
    u.salt = randomHex(16);
    u.passwordHash = hashPassword(password, u.salt);
    u.steamId = makeSteamId64();
    u.avatarColor = pickAvatarColor(accountName + email);
    u.createdAt = formatTime(nowSeconds(), "%Y-%m-%d %H:%M:%S");
    u.lastLogin = u.createdAt;
    users_.push_back(u);
    if (!save()) {
        users_.pop_back();
        if (error) *error = "Could not write account database.";
        return false;
    }
    return true;
}

bool AccountStore::login(const std::string& accountName, const std::string& password,
                         std::string* error, User* outUser) {
    std::lock_guard<std::mutex> lock(mutex_);
    std::string key = lower(accountName);
    for (auto& u : users_) {
        if (lower(u.accountName) == key) {
            if (hashPassword(password, u.salt) != u.passwordHash) {
                if (error) *error = "Invalid password. Please check your password and try again.";
                return false;
            }
            u.lastLogin = formatTime(nowSeconds(), "%Y-%m-%d %H:%M:%S");
            if (outUser) *outUser = u;
            save();
            return true;
        }
    }
    if (error) *error = "No account found with that name. Please check your account name.";
    return false;
}

bool AccountStore::changePassword(const std::string& accountName, const std::string& oldPassword,
                                  const std::string& newPassword, std::string* error) {
    if (!validatePassword(newPassword, error)) return false;
    std::lock_guard<std::mutex> lock(mutex_);
    for (auto& u : users_) {
        if (lower(u.accountName) == lower(accountName)) {
            if (hashPassword(oldPassword, u.salt) != u.passwordHash) {
                if (error) *error = "Current password is incorrect.";
                return false;
            }
            u.salt = randomHex(16);
            u.passwordHash = hashPassword(newPassword, u.salt);
            if (!save()) {
                if (error) *error = "Could not write account database.";
                return false;
            }
            return true;
        }
    }
    if (error) *error = "Account not found.";
    return false;
}

bool AccountStore::saveProfile(const User& user, std::string* error) {
    std::lock_guard<std::mutex> lock(mutex_);
    for (auto& u : users_) {
        if (u.steamId == user.steamId) {
            u.displayName = user.displayName;
            u.avatarColor = user.avatarColor;
            if (!save()) {
                if (error) *error = "Could not write account database.";
                return false;
            }
            return true;
        }
    }
    if (error) *error = "Account not found.";
    return false;
}

Json userToJson(const User& u) {
    Json o = Json::object();
    o["accountName"] = Json(u.accountName);
    o["displayName"] = Json(u.displayName);
    o["email"] = Json(u.email);
    o["steamId"] = Json(u.steamId);
    o["avatarColor"] = Json(u.avatarColor);
    o["createdAt"] = Json(u.createdAt);
    o["lastLogin"] = Json(u.lastLogin);
    return o;
}

} // namespace steam
