// Small helpers: hex, base64, hashing, time, string conversion.
#pragma once
#include <cstdint>
#include <string>
#include <vector>

namespace steam {

std::string toHex(const std::vector<uint8_t>& data);
std::vector<uint8_t> fromHex(const std::string& hex);
std::string base64Encode(const std::vector<uint8_t>& data);
std::string sha256Hex(const std::string& text);
std::string randomHex(size_t bytes);
int64_t nowMillis();
int64_t nowSeconds();
std::string formatTime(int64_t unixSeconds, const char* fmt);
std::string utf16ToUtf8(const std::wstring& w);
std::wstring utf8ToUtf16(const std::string& s);

// Simple salted password hash: hex(sha256(salt + ":" + password + ":" + salt))
std::string hashPassword(const std::string& password, const std::string& salt);

// File helpers that accept wide paths on every platform (Windows needs W APIs).
std::string readFileBytes(const std::wstring& path);
bool writeFileText(const std::wstring& path, const std::string& text);
bool fileExists(const std::wstring& path);
void ensureDir(const std::wstring& path);

} // namespace steam
