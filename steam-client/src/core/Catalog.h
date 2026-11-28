// Static game catalog ("store"). Mirrors the shape of Steam's storefront data.
#pragma once
#include <string>
#include <vector>

#include "Json.h"

namespace steam {

struct CatalogGame {
    int appid = 0;
    std::string name;
    std::string developer;
    std::string publisher;
    std::string releaseDate;
    std::string description;
    std::vector<std::string> genres;
    std::vector<std::string> features;
    std::vector<std::string> tags;
    long long priceCents = 0;     // base price in USD cents (0 = free)
    int discountPercent = 0;      // 0..90
    std::string reviewSummary;    // "Very Positive", "Overwhelmingly Positive", ...
    int reviewPercent = 0;        // 0..100
    int reviewCount = 0;
    std::string coverFile;        // cover name inside covers dir
    std::string heroFile;
    bool featured = false;
};

class Catalog {
public:
    Catalog();
    const std::vector<CatalogGame>& games() const { return games_; }
    const CatalogGame* find(int appid) const;

    Json toJson() const;

    // Loads cover/hero art from disk and embeds it as data URIs so the UI
    // works without a local web server (file:// pages cannot fetch files).
    // assetsDir points at ui/assets; covers live in covers/, heroes in heroes/.
    void loadArtwork(const std::wstring& assetsDir);
    const std::string& coverDataUri(int appid) const;
    const std::string& heroDataUri(int appid) const;

private:
    std::vector<CatalogGame> games_;
    struct Art {
        std::string cover;
        std::string hero;
    };
    std::vector<std::pair<int, Art>> art_;
};

} // namespace steam
