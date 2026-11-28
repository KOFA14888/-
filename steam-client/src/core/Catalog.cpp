#include "Catalog.h"

#include <fstream>
#include <sstream>

#include "Util.h"

namespace steam {

namespace {

CatalogGame make(int appid, const char* name, const char* dev, const char* pub,
                 const char* date, const char* desc, std::vector<std::string> genres,
                 std::vector<std::string> features, std::vector<std::string> tags,
                 long long price, int discount, const char* summary, int pct, int count,
                 const char* cover) {
    CatalogGame g;
    g.appid = appid;
    g.name = name;
    g.developer = dev;
    g.publisher = pub;
    g.releaseDate = date;
    g.description = desc;
    g.genres = std::move(genres);
    g.features = std::move(features);
    g.tags = std::move(tags);
    g.priceCents = price;
    g.discountPercent = discount;
    g.reviewSummary = summary;
    g.reviewPercent = pct;
    g.reviewCount = count;
    g.coverFile = cover;   // e.g. "starfall.png"; artwork lookup swaps the extension
    g.heroFile = cover;
    return g;
}

Json stringArray(const std::vector<std::string>& v) {
    Json a = Json::array();
    for (const auto& s : v) a.push(Json(s));
    return a;
}

} // namespace

Catalog::Catalog() {
    using V = std::vector<std::string>;
    games_.push_back(make(
        1716740, "Starfall: Odyssey", "Nova Forge Studios", "Nova Forge Studios", "21 Oct, 2026",
        "A vast open-universe RPG. Chart unknown star systems, retrofit your cruiser, and decide "
        "the fate of a dying colony. Every choice rewrites the star map.",
        V{"RPG", "Adventure", "Space"}, V{"Single-player", "Steam Achievements", "Controller Support"},
        V{"Space", "Sci-fi", "Exploration", "Story Rich"}, 5999, 25, "Very Positive", 91, 148213,
        "starfall.png"));
    games_.push_back(make(
        1543490, "Shadow Protocol", "Blackline Interactive", "Blackline Interactive", "3 Sep, 2026",
        "A stealth action thriller set in a rain-soaked megacity. Hack, hide and vanish into the "
        "crowd — or go loud and own the night.",
        V{"Action", "Stealth", "Adventure"}, V{"Single-player", "Steam Cloud", "Full controller support"},
        V{"Stealth", "Cyberpunk", "Atmospheric", "Great Soundtrack"}, 3999, 40, "Overwhelmingly Positive",
        96, 492310, "shadow.png"));
    games_.push_back(make(
        206440, "Neon Arena", "Pulseworks", "Pulseworks", "12 Jun, 2025",
        "Fast, fluid arena FPS with grapple movement and neon-drenched maps. Ranked seasons, "
        "custom lobbies and a map editor that never sleeps.",
        V{"Action", "Free to Play", "FPS"}, V{"Multiplayer", "PvP", "Cross-Platform Multiplayer"},
        V{"Arena Shooter", "Fast-Paced", "Competitive", "eSports"}, 0, 0, "Very Positive", 88, 1204552,
        "neon.png"));
    games_.push_back(make(
        1032350, "Mystic Realms: Ascension", "Silverleaf Games", "Silverleaf Games", "17 Nov, 2026",
        "Classic party-based RPG reborn. Forge alliances, tame dragons and climb the Sunken Spire. "
        "80+ hours of handcrafted adventure.",
        V{"RPG", "Fantasy", "Strategy"}, V{"Single-player", "Steam Workshop", "Steam Achievements"},
        V{"Fantasy", "Party-Based RPG", "Dragons", "Turn-Based"}, 4499, 20, "Very Positive", 89, 76432,
        "mystic.png"));
    games_.push_back(make(
        2240220, "Hyperdrive: Circuit", "Velocity Nine", "Velocity Nine", "29 Aug, 2026",
        "Arcade racing on sky-high neon highways. Drift, boost, and build your perfect machine "
        "from 400+ custom parts.",
        V{"Racing", "Sports", "Arcade"}, V{"Multiplayer", "PvP", "Split Screen", "Controller Support"},
        V{"Racing", "Driving", "Neon", "Arcade"}, 2999, 30, "Very Positive", 90, 218773, "hyper.png"));
    games_.push_back(make(
        1882210, "Crimson Lotus", "Ashfall Studio", "Ashfall Studio", "2 Apr, 2026",
        "A souls-like odyssey through a dying empire of cursed blossoms. Master the blade, "
        "break the cycle, become the last samurai of the red field.",
        V{"Action", "RPG", "Souls-like"}, V{"Single-player", "Steam Achievements", "Full controller support"},
        V{"Souls-like", "Samurai", "Dark Fantasy", "Difficult"}, 4999, 15, "Overwhelmingly Positive",
        95, 233109, "crimson.png"));

    // Additional catalog entries (same art family, variety of genres/prices).
    games_.push_back(make(
        730901, "Starfall: Artemis DLC", "Nova Forge Studios", "Nova Forge Studios", "5 Dec, 2026",
        "Expand the Odyssey: a new sector, three factions, and the Artemis, the most advanced "
        "cruiser class yet.",
        V{"RPG", "Adventure"}, V{"Single-player", "DLC"}, V{"Space", "Sci-fi", "Expansion"}, 1499,
        10, "Very Positive", 92, 18933, "starfall.png"));
    games_.push_back(make(
        730902, "Shadow Protocol: Nightfall", "Blackline Interactive", "Blackline Interactive",
        "19 Jan, 2027", "Standalone expansion. Three new cities, co-op infiltration and the "
        "infamous NIGHTHAWK campaign.", V{"Action", "Stealth"}, V{"Co-op", "Single-player"},
        V{"Stealth", "Co-op", "Cyberpunk"}, 2999, 0, "Very Positive", 87, 40221, "shadow.png"));
    games_.push_back(make(
        730903, "Neon Arena — Founders Pack", "Pulseworks", "Pulseworks", "12 Jun, 2025",
        "Founders bundle: 12 legendary skins, 30 boosters, and permanent 2x XP.",
        V{"Action", "Free to Play"}, V{"Multiplayer"}, V{"Arena Shooter", "Cosmetics"}, 1999, 50,
        "Mixed", 65, 8844, "neon.png"));
    games_.push_back(make(
        730904, "Mystic Realms: Sunken Spire", "Silverleaf Games", "Silverleaf Games", "14 Feb, 2027",
        "Delve beneath the ocean into the sunken spire. 20+ hours of new quests and an all-new "
        "class: the Tidespeaker.",
        V{"RPG", "Fantasy"}, V{"Single-player", "DLC"}, V{"Fantasy", "Dungeon Crawler"}, 2499, 0,
        "Very Positive", 93, 15612, "mystic.png"));
    games_.push_back(make(
        730905, "Hyperdrive: Night Shift", "Velocity Nine", "Velocity Nine", "20 Sep, 2026",
        "Night-time city circuits, 18 new cars, and a synthwave-heavy soundtrack by 12 artists.",
        V{"Racing", "Arcade"}, V{"Multiplayer", "Single-player"}, V{"Racing", "Synthwave", "Night"},
        999, 25, "Very Positive", 89, 33210, "hyper.png"));
    games_.push_back(make(
        730906, "Crimson Lotus: Blossom Trials", "Ashfall Studio", "Ashfall Studio", "8 Mar, 2027",
        "A roguelite trial mode: 50 floors, endless builds, and the Crimson Blossom boss rush.",
        V{"Action", "Roguelite"}, V{"Single-player", "DLC"}, V{"Roguelite", "Souls-like", "Hard"},
        1299, 0, "Very Positive", 90, 22014, "crimson.png"));
    games_.push_back(make(
        412340, "Deep Space Salvage", "Driftlight", "Driftlight", "11 Mar, 2026",
        "Co-op space salvage sim. Cut apart derelicts, dodge scavengers, and keep your crew "
        "(and your oxygen) alive.",
        V{"Simulation", "Co-op", "Space"}, V{"Co-op", "Online Co-Op", "Cross-Platform Multiplayer"},
        V{"Space", "Co-op", "Simulation", "Physics", "Immersive Sim"}, 2499, 35, "Very Positive", 92,
        88554, "starfall.png"));
    games_.push_back(make(
        501230, "Midnight Alley", "Paper Fox", "Paper Fox", "26 Oct, 2026",
        "A story-driven mystery in a neon alley where every shadow remembers. Choices echo "
        "across six endings.",
        V{"Adventure", "Indie", "Story"}, V{"Single-player", "Steam Achievements"},
        V{"Story Rich", "Mystery", "Noir", "Choices Matter"}, 1999, 20, "Very Positive", 94, 41230,
        "shadow.png"));
    games_.push_back(make(
        601244, "Micro Racers", "Bitcafe", "Bitcafe", "9 May, 2026",
        "Tiny cars, huge tracks. Four-player local couch racing with a track editor. 100% free.",
        V{"Racing", "Indie", "Free to Play"}, V{"Local Multiplayer", "Split Screen", "Level Editor"},
        V{"Racing", "Local Multiplayer", "Pixel Graphics", "Funny"}, 0, 0, "Very Positive", 91, 33002,
        "hyper.png"));
    games_.push_back(make(
        701255, "Elderwood Saga", "Mossy Rock", "Mossy Rock", "1 Jul, 2026",
        "A cozy hand-drawn RPG about rebuilding a village at the edge of an enchanted forest.",
        V{"RPG", "Indie", "Cozy"}, V{"Single-player", "Steam Cloud"}, V{"Cozy", "Hand-drawn", "Crafting"},
        1499, 0, "Overwhelmingly Positive", 97, 91234, "mystic.png"));
    games_.push_back(make(
        801266, "Warfront Tactics", "Iron Delta", "Iron Delta", "13 Nov, 2026",
        "Squad-level turn-based tactics with a living battlefield. Terrain, weather, and "
        "morale all matter.",
        V{"Strategy", "Turn-Based", "Tactics"}, V{"Multiplayer", "PvP", "Steam Workshop"},
        V{"Turn-Based Tactics", "Military", "Strategy", "Moddable"}, 3499, 25, "Very Positive", 88,
        55120, "crimson.png"));
    games_.push_back(make(
        901277, "Static Noise", "Ghost Loop", "Ghost Loop", "22 Aug, 2026",
        "An atmospheric horror walking sim inside a corrupted broadcast station. Headphones "
        "recommended.",
        V{"Horror", "Indie", "Adventure"}, V{"Single-player"}, V{"Horror", "Psychological", "Atmospheric"},
        999, 55, "Very Positive", 86, 12880, "shadow.png"));
    games_.push_back(make(
        101288, "Stardust Kitchen", "Sunday Pixel", "Sunday Pixel", "18 Apr, 2026",
        "Run a space diner with friends. Cook, serve, argue over the last tomato.",
        V{"Simulation", "Indie", "Cozy"}, V{"Co-op", "Online Co-Op", "Local Co-Op"},
        V{"Cozy", "Cooking", "Multiplayer", "Party"}, 1199, 0, "Very Positive", 93, 28733, "starfall.png"));
    games_.push_back(make(
        111299, "Orbital Commander", "Helios Works", "Helios Works", "7 Dec, 2026",
        "Grand-strategy in a single star system. Build fleets, broker treaties, and time the "
        "perfect orbital strike.",
        V{"Strategy", "Space", "4X"}, V{"Multiplayer", "Single-player", "Cross-Platform Multiplayer"},
        V{"Grand Strategy", "Space", "4X", "Sci-fi"}, 3999, 30, "Mixed", 72, 18744, "starfall.png"));
    games_.push_back(make(
        121300, "Iron Harbor", "Tideworks", "Tideworks", "25 Feb, 2027",
        "Build a trading empire across a stormy archipelago. Sail, smuggle, negotiate — the "
        "harbor never sleeps.",
        V{"Simulation", "Strategy", "Indie"}, V{"Single-player", "Steam Workshop"},
        V{"Economy", "Sailing", "Simulation", "Trading"}, 2799, 0, "Very Positive", 87, 9982,
        "hyper.png"));
    games_.push_back(make(
        131311, "Chrome & Steel", "Piston Labs", "Piston Labs", "16 Sep, 2026",
        "Mech arena combat with deep loadout customization and a persistent career mode.",
        V{"Action", "Mech", "Free to Play"}, V{"Multiplayer", "PvP", "PvE"},
        V{"Mechs", "Arena", "Customization", "Free to Play"}, 0, 0, "Very Positive", 85, 61120,
        "neon.png"));
    games_.push_back(make(
        141322, "Fable of the Fifth Moon", "Inklight", "Inklight", "10 Jan, 2027",
        "A poetic puzzle-adventure about a moon that fell in love with the sea.",
        V{"Adventure", "Indie", "Puzzle"}, V{"Single-player", "Steam Achievements"},
        V{"Puzzle", "Atmospheric", "Fantasy", "Short"}, 999, 20, "Overwhelmingly Positive", 98, 7761,
        "mystic.png"));
    games_.push_back(make(
        151333, "Rogue Signal", "Nullpoint", "Nullpoint", "4 Jun, 2026",
        "A roguelike deckbuilder broadcast from a broken satellite. Every run rewrites the "
        "station's fate.",
        V{"Roguelike", "Indie", "Card Game"}, V{"Single-player", "Steam Cloud"},
        V{"Roguelike Deckbuilder", "Sci-fi", "Replayable"}, 1799, 40, "Very Positive", 94, 35214,
        "shadow.png"));
    games_.push_back(make(
        161344, "Titanfall: Deep Ocean", "Abyss Nine", "Abyss Nine", "23 Oct, 2026",
        "Survival horror 4,000 meters down. Pressure is the enemy. Your submarine is the level.",
        V{"Horror", "Survival", "Indie"}, V{"Single-player", "Co-op"},
        V{"Survival Horror", "Underwater", "Atmospheric", "Difficult"}, 2499, 0, "Very Positive", 90,
        20154, "starfall.png"));

    // Stand-out flagships for the store carousel.
    for (auto& g : games_) {
        if (g.appid == 1716740 || g.appid == 1543490 || g.appid == 206440 ||
            g.appid == 1032350 || g.appid == 2240220 || g.appid == 1882210) {
            g.featured = true;
        }
    }
}

const CatalogGame* Catalog::find(int appid) const {
    for (const auto& g : games_) {
        if (g.appid == appid) return &g;
    }
    return nullptr;
}

Json Catalog::toJson() const {
    Json arr = Json::array();
    for (const auto& g : games_) {
        Json o = Json::object();
        o["appid"] = Json(g.appid);
        o["name"] = Json(g.name);
        o["developer"] = Json(g.developer);
        o["publisher"] = Json(g.publisher);
        o["releaseDate"] = Json(g.releaseDate);
        o["description"] = Json(g.description);
        o["genres"] = stringArray(g.genres);
        o["features"] = stringArray(g.features);
        o["tags"] = stringArray(g.tags);
        o["priceCents"] = Json(static_cast<long long>(g.priceCents));
        o["discountPercent"] = Json(g.discountPercent);
        o["finalPriceCents"] = Json(static_cast<long long>(
            g.priceCents - (g.priceCents * g.discountPercent) / 100));
        o["reviewSummary"] = Json(g.reviewSummary);
        o["reviewPercent"] = Json(g.reviewPercent);
        o["reviewCount"] = Json(g.reviewCount);
        o["cover"] = Json(coverDataUri(g.appid));
        o["hero"] = Json(heroDataUri(g.appid));
        o["featured"] = Json(g.featured);
        arr.push(o);
    }
    return arr;
}

void Catalog::loadArtwork(const std::wstring& assetsDir) {
    art_.clear();
    for (const auto& g : games_) {
        std::string stem = g.coverFile.substr(0, g.coverFile.find_last_of('.'));
        std::string coverName = stem + ".jpg";
#ifdef _WIN32
        const wchar_t sep = L'\\';
#else
        const wchar_t sep = L'/';
#endif
        std::wstring coverPath = assetsDir + sep + L"covers" + sep + utf8ToUtf16(coverName);
        std::wstring heroPath = assetsDir + sep + L"heroes" + sep + utf8ToUtf16(stem + ".jpg");

        std::string bytes = readFileBytes(coverPath);
#ifdef _DEBUG_ART
        std::fprintf(stderr, "[catalog] cover %s -> %zu bytes\n", coverName.c_str(), bytes.size());
#endif
        if (bytes.empty()) continue;
        Art art;
        art.cover = "data:image/jpeg;base64," +
                    base64Encode(std::vector<uint8_t>(bytes.begin(), bytes.end()));

        std::string hbytes = readFileBytes(heroPath);
        if (!hbytes.empty()) {
            art.hero = "data:image/jpeg;base64," +
                       base64Encode(std::vector<uint8_t>(hbytes.begin(), hbytes.end()));
        } else {
            art.hero = art.cover;
        }
        art_.emplace_back(g.appid, art);
    }
#ifdef _DEBUG_ART
    std::fprintf(stderr, "[catalog] loaded artwork for %zu of %zu games\n", art_.size(), games_.size());
#endif
}

const std::string& Catalog::coverDataUri(int appid) const {
    static const std::string empty;
    for (const auto& a : art_) {
        if (a.first == appid) return a.second.cover;
    }
    return empty;
}

const std::string& Catalog::heroDataUri(int appid) const {
    static const std::string empty;
    for (const auto& a : art_) {
        if (a.first == appid) return a.second.hero;
    }
    return empty;
}

} // namespace steam
