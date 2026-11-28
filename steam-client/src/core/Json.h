// Minimal dependency-free JSON parser / serializer.
// Used by the C++ backend to talk to the UI layer and to persist users.json.
#pragma once
#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>
#include <cstdio>
#include <cmath>

namespace steam {

class Json {
public:
    enum class Type { Null, Bool, Number, String, Array, Object };

    Json() : type_(Type::Null) {}
    Json(std::nullptr_t) : type_(Type::Null) {}
    Json(bool v) : type_(Type::Bool), bool_(v) {}
    Json(double v) : type_(Type::Number), num_(v) {}
    Json(int v) : type_(Type::Number), num_(static_cast<double>(v)) {}
    Json(long long v) : type_(Type::Number), num_(static_cast<double>(v)) {}
    Json(const char* v) : type_(Type::String), str_(v ? v : "") {}
    Json(std::string v) : type_(Type::String), str_(std::move(v)) {}

    static Json array() { Json j; j.type_ = Type::Array; return j; }
    static Json object() { Json j; j.type_ = Type::Object; return j; }

    Type type() const { return type_; }
    bool isNull()   const { return type_ == Type::Null; }
    bool isBool()   const { return type_ == Type::Bool; }
    bool isNumber() const { return type_ == Type::Number; }
    bool isString() const { return type_ == Type::String; }
    bool isArray()  const { return type_ == Type::Array; }
    bool isObject() const { return type_ == Type::Object; }

    bool asBool(bool def = false) const { return isBool() ? bool_ : def; }
    double asNumber(double def = 0.0) const { return isNumber() ? num_ : def; }
    long long asInt(long long def = 0) const {
        return isNumber() ? static_cast<long long>(std::llround(num_)) : def;
    }
    const std::string& asString() const { return str_; }
    std::string asString(const std::string& def) const { return isString() ? str_ : def; }

    // Array access (bounds-checked, throws).
    const Json& at(size_t i) const {
        if (!isArray() || i >= arr_.size()) throw std::out_of_range("json array index");
        return *arr_[i];
    }
    Json& at(size_t i) {
        if (!isArray() || i >= arr_.size()) throw std::out_of_range("json array index");
        return *arr_[i];
    }
    size_t size() const {
        if (type_ == Type::Array) return arr_.size();
        if (type_ == Type::Object) return obj_.size();
        return 0;
    }
    void push(Json v) {
        type_ = Type::Array;
        arr_.push_back(std::make_shared<Json>(std::move(v)));
    }
    Json& operator[](size_t i) { return at(i); }
    const Json& operator[](size_t i) const { return at(i); }

    // Object access.
    bool has(const std::string& k) const {
        return type_ == Type::Object && obj_.find(k) != obj_.end();
    }
    const Json& get(const std::string& k) const {
        static const Json nullJson;
        if (type_ != Type::Object) return nullJson;
        auto it = obj_.find(k);
        return it == obj_.end() ? nullJson : *it->second;
    }
    Json& operator[](const std::string& k) {
        type_ = Type::Object;
        auto it = obj_.find(k);
        if (it == obj_.end()) {
            it = obj_.emplace(k, std::make_shared<Json>()).first;
        }
        return *it->second;
    }
    const Json& operator[](const std::string& k) const { return get(k); }
    const std::map<std::string, std::shared_ptr<Json>>& items() const { return obj_; }

    // Serialization.
    std::string dump() const {
        std::string out;
        dumpTo(out);
        return out;
    }

    static Json parse(const std::string& text) {
        size_t i = 0;
        Json v = parseValue(text, i);
        skipWs(text, i);
        return v;
    }

private:
    Type type_;
    bool bool_ = false;
    double num_ = 0.0;
    std::string str_;
    std::vector<std::shared_ptr<Json>> arr_;
    std::map<std::string, std::shared_ptr<Json>> obj_;

    void dumpTo(std::string& out) const {
        switch (type_) {
        case Type::Null: out += "null"; break;
        case Type::Bool: out += bool_ ? "true" : "false"; break;
        case Type::Number: {
            char buf[64];
            if (num_ == std::floor(num_) && std::fabs(num_) < 1e15) {
                std::snprintf(buf, sizeof(buf), "%lld", static_cast<long long>(num_));
            } else {
                std::snprintf(buf, sizeof(buf), "%.17g", num_);
            }
            out += buf;
            break;
        }
        case Type::String: dumpString(out, str_); break;
        case Type::Array:
            out += '[';
            for (size_t i = 0; i < arr_.size(); ++i) {
                if (i) out += ',';
                arr_[i]->dumpTo(out);
            }
            out += ']';
            break;
        case Type::Object:
            out += '{';
            {
                bool first = true;
                for (const auto& kv : obj_) {
                    if (!first) out += ',';
                    first = false;
                    dumpString(out, kv.first);
                    out += ':';
                    kv.second->dumpTo(out);
                }
            }
            out += '}';
            break;
        }
    }

    static void dumpString(std::string& out, const std::string& s) {
        out += '"';
        for (unsigned char c : s) {
            switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\b': out += "\\b"; break;
            case '\f': out += "\\f"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default:
                if (c < 0x20) {
                    char buf[8];
                    std::snprintf(buf, sizeof(buf), "\\u%04x", c);
                    out += buf;
                } else {
                    out += static_cast<char>(c);
                }
            }
        }
        out += '"';
    }

    static void skipWs(const std::string& s, size_t& i) {
        while (i < s.size() && (s[i] == ' ' || s[i] == '\t' || s[i] == '\n' || s[i] == '\r')) ++i;
    }

    static Json parseValue(const std::string& s, size_t& i) {
        skipWs(s, i);
        if (i >= s.size()) return Json();
        char c = s[i];
        if (c == '{') return parseObject(s, i);
        if (c == '[') return parseArray(s, i);
        if (c == '"') return Json(parseString(s, i));
        if (c == 't') { expect(s, i, "true"); return Json(true); }
        if (c == 'f') { expect(s, i, "false"); return Json(false); }
        if (c == 'n') { expect(s, i, "null"); return Json(); }
        return parseNumber(s, i);
    }

    static void expect(const std::string& s, size_t& i, const char* lit) {
        size_t n = std::string(lit).size();
        if (s.compare(i, n, lit) != 0) throw std::runtime_error("json parse error");
        i += n;
    }

    static Json parseNumber(const std::string& s, size_t& i) {
        size_t start = i;
        while (i < s.size() && (std::isdigit(static_cast<unsigned char>(s[i])) || s[i] == '-' ||
                                s[i] == '+' || s[i] == '.' || s[i] == 'e' || s[i] == 'E')) ++i;
        if (start == i) throw std::runtime_error("json number error");
        return Json(std::stod(s.substr(start, i - start)));
    }

    static std::string parseString(const std::string& s, size_t& i) {
        if (s[i] != '"') throw std::runtime_error("json string error");
        ++i;
        std::string out;
        while (i < s.size() && s[i] != '"') {
            char c = s[i++];
            if (c == '\\' && i < s.size()) {
                char e = s[i++];
                switch (e) {
                case '"': out += '"'; break;
                case '\\': out += '\\'; break;
                case '/': out += '/'; break;
                case 'b': out += '\b'; break;
                case 'f': out += '\f'; break;
                case 'n': out += '\n'; break;
                case 'r': out += '\r'; break;
                case 't': out += '\t'; break;
                case 'u': {
                    if (i + 4 <= s.size()) {
                        unsigned code = 0;
                        for (int k = 0; k < 4; ++k) {
                            char h = s[i + k];
                            code <<= 4;
                            if (h >= '0' && h <= '9') code |= static_cast<unsigned>(h - '0');
                            else if (h >= 'a' && h <= 'f') code |= static_cast<unsigned>(h - 'a' + 10);
                            else if (h >= 'A' && h <= 'F') code |= static_cast<unsigned>(h - 'A' + 10);
                        }
                        i += 4;
                        // Encode as UTF-8 (surrogate pairs handled coarsely).
                        if (code < 0x80) {
                            out += static_cast<char>(code);
                        } else if (code < 0x800) {
                            out += static_cast<char>(0xC0 | (code >> 6));
                            out += static_cast<char>(0x80 | (code & 0x3F));
                        } else {
                            out += static_cast<char>(0xE0 | (code >> 12));
                            out += static_cast<char>(0x80 | ((code >> 6) & 0x3F));
                            out += static_cast<char>(0x80 | (code & 0x3F));
                        }
                    }
                    break;
                }
                default: out += e;
                }
            } else {
                out += c;
            }
        }
        if (i < s.size()) ++i; // closing quote
        return out;
    }

    static Json parseArray(const std::string& s, size_t& i) {
        Json arr = Json::array();
        ++i; // '['
        skipWs(s, i);
        if (i < s.size() && s[i] == ']') { ++i; return arr; }
        while (i < s.size()) {
            arr.push(parseValue(s, i));
            skipWs(s, i);
            if (i < s.size() && s[i] == ',') { ++i; continue; }
            if (i < s.size() && s[i] == ']') { ++i; break; }
            break;
        }
        return arr;
    }

    static Json parseObject(const std::string& s, size_t& i) {
        Json obj = Json::object();
        ++i; // '{'
        skipWs(s, i);
        if (i < s.size() && s[i] == '}') { ++i; return obj; }
        while (i < s.size()) {
            skipWs(s, i);
            std::string key = parseString(s, i);
            skipWs(s, i);
            if (i < s.size() && s[i] == ':') ++i;
            obj[key] = parseValue(s, i);
            skipWs(s, i);
            if (i < s.size() && s[i] == ',') { ++i; continue; }
            if (i < s.size() && s[i] == '}') { ++i; break; }
            break;
        }
        return obj;
    }
};

} // namespace steam
