// Local account database. Behaves like Steam's account system: unique account
// name + email, salted password hash, SteamID64, session tokens.
#pragma once
#include <mutex>
#include <string>
#include <vector>

#include "Json.h"

namespace steam {

struct User {
    std::string accountName;
    std::string displayName;
    std::string email;
    std::string steamId;
    std::string salt;
    std::string passwordHash;
    std::string avatarColor;   // hex used by UI for generated avatar
    std::string createdAt;     // ISO-ish
    std::string lastLogin;
};

class AccountStore {
public:
    explicit AccountStore(const std::wstring& dataDir);

    // Steam-like registration: account name + password only. Email stays empty.
    bool registerAccount(const std::string& accountName, const std::string& password,
                         const std::string& email, const std::string& displayName,
                         std::string* error);
    bool login(const std::string& accountName, const std::string& password, std::string* error,
               User* outUser);
    bool changePassword(const std::string& accountName, const std::string& oldPassword,
                        const std::string& newPassword, std::string* error);
    bool saveProfile(const User& user, std::string* error);

    bool exists(const std::string& accountName) const;
    bool findBySteamId(const std::string& steamId, User* out) const;

    static bool validateAccountName(const std::string& name, std::string* error);
    static bool validatePassword(const std::string& pw, std::string* error);
    static bool validateEmail(const std::string& email, std::string* error);

    std::wstring dataDir() const { return dataDir_; }

private:
    void load();
    bool save();
    void seedDemoAccount();

    std::wstring dataDir_;
    std::wstring dbPath_;
    mutable std::mutex mutex_;
    std::vector<User> users_;
};

Json userToJson(const User& u);

} // namespace steam
