"""Optional local filter for the Windows protection layers.

The manual policy remains independent, including overlapping domains.
Includes the Android baseline and the ranked or leak-related portion of its
expanded list. Sources: ShadowWhisperer/BlockLists (Adult), Block List Project
(porn-nl), OISD NSFW for cross-checking and Tranco for priority, 2026-12-19.
Extended the same day from the Android list (adds HaGeZi NSFW): every entry in
the Tranco top 1M plus celebrity, leak and "famosas" sites. User reports first.
Manual sites come first so the browser policy caps cannot displace them.
The extension blocks the entire desktop set (bundled at build time). The hosts layer gets
it too only while the installed extension lacks it: Windows takes minutes to load that much.
"""

from pathlib import Path

from pydantic import BaseModel


WEB_FILTER_KEY = "web_filter"


class WebFilter(BaseModel):
    enabled: bool = False


# High-priority adult communities selected from cygnusx-1-org/subreddit-lists.
# Firefox paths are case sensitive. Include canonical and lowercase names.
COMMUNITIES = """
nsfw gonewild RealGirls porn rule34 hentai
NSFW_GIF gonewildstories Amateur MILFs pussy ass
boobs Blowjobs porn_gifs nsfwcelebs nsfwcosplay NSFW411
nsfwhardcore Nudes OnlyfansgirlS OnlyFans101 deepthroat BustyPetite
tits holdthemoan facedownassup gifsgonewild GirlsFinishingTheJob StraightGirlsPlaying
Lesbian_gifs lesbians anal anal_gifs WatchItForThePlot nsfw_gifs
cumsluts cumfetish Nsfw_Amateurs PornStars bdsm nsfwasmr
NSFW_Japan jav gonewild30plus GoneWildPlus GaybrosGoneWild gayporn
ladybonersgw dykesgonewild gonewildaudio DirtyConfession lewdgames AmateurPorn
NSFWart nsfwoutfits amateur_milfs NSFWgaming ecchi naughtychicks
GoneWildTube Sexsells nsfwgif realmoms NSFWCostumes HENTAI_GIF
HentaiGifs NSFWskyrim gaymersgonewild NSFW_HTML5 sex_comics pornID
Rule_34 CartoonPorn GoneWildSmiles NSFW_Plowcam LatinasGW MexicanPorn
Publicsex Lewd hentaif HentaiM NSFW_21 nsfw_bw
nudespv HentaiAl NSFW_DIY nsfw_fav NSFW_PRN Nudes_UK
NudeSelf Hentai_Tv Hentai_VR hentaibro HentaiCBS hentaicnc
hentaifix Hentaimas hentaimov HentaiPRN nsfw_ai_x nsfw_gays
NSFW_GIF_ NSFW_love nsfw_meme NSFW_Sims NSFW_Utah rule34_AI
Rule34FMK rule34gay Rule34LoL rule34tpp Gonewild18 GoneWildCD
gonewilddk GonewildEU GonewildVT Hentai_DPs Hentai_Elf hentai_irl
HentaiAnal hentaibush HentaiGang hentaiGFTJ HentaiHall nsfw__sexy
Nsfw_ai_hp NSFW_China nsfw_dndrp NSFW_GMing NSFW_OcArt NSFW_Poses
nudeshoots NudeSports NudessNSFW OnlyFansSE PornstarBJ rule34bdsm
Rule34Fans rule34feet GoneWild_BC gonewild_uk Hentai_Bang Hentai_BNWO
HENTAI_BRBR Hentai_Goth hentai_hell hentai_ptbr Hentai_Ward HentaiAIArt
HentaiAlley HentaiAnaru HentaiBeast HentaiCages HentaiFangs HentaiFilth
hentaigamer hentaigoons HentaiMini2 HentaiOween HentaiPixxx hentaiposts
hentaipower hentairoshi HentaiRuins HentaiVerse NSFW_Crafts Nsfw_Dnd_RP
nsfw_durban nsfw_pajama NSFW_Polska nsfw_sandra nsfw_waifus nudesfortal
onlyfansalt pornstarHUB pornstars05 rule34aiart Rule34AIGen rule34shuvi
Rule34Sluts gonewild18pl gonewildbath gonewildcebu GonewildCOMO GoneWildDACH
GoneWildFTMs GoneWildGapo GonewildGBUK Gonewildpale gonewildwild hentai_birth
Hentai_Dream hentai_only_ Hentai_Venus hentaidreams HentaiedPro_ HentaiFandom
hentaifemdom HentaiFilter
celebnsfw CelebNSFW celebnsfws celebnudedebut celebsfullynude celebsnudeandsexy
celebsnudensfw celebnlnudes celebrinudes nudecelebsonly nudedcelebsonly
nudecelebhub nudecelebrityarchive nostalgiacelebsnudes true_celebnsfw
""".split()
SUBREDDITS = tuple(dict.fromkeys(name for sub in COMMUNITIES for name in (sub, sub.lower())))

# Any community whose name contains one of these. Firefox matches "contains";
# Chromium policies only match URL prefixes, so there it means "starts with".
# Paths are case sensitive: list the spellings people actually use.
# Not "porn": r/EarthPorn-style communities are SFW and r/pornfree is recovery.
COMMUNITY_WORDS = (
    "nsfw", "Nsfw", "NSFW", "nude", "Nude", "NUDE",
    "gonewild", "Gonewild", "GoneWild", "GONEWILD", "hentai", "Hentai", "HENTAI",
    "rule34", "Rule34", "RULE34", "onlyfans", "Onlyfans", "OnlyFans", "ONLYFANS",
)

DOMAINS = Path(__file__).with_name("web_filter_domains.txt").read_text(encoding="ascii").splitlines()
# How many of them `hosts` keeps when the extension carries them all (ranked: first is worst).
HOSTS_DOMAINS = 4000

# Searches only go through Google and DuckDuckGo, whose SafeSearch is locked (see
# `safe_search`). Everything else is blocked, plus the front ends that skip the lock.
# Same list as the Android app.
SEARCH_ENGINES = (
    "bing.com", "search.yahoo.com", "search.yahoo.co.jp", "yandex.com", "yandex.ru",
    "yandex.net", "yandex.by", "yandex.kz", "yandex.ua", "yandex.eu", "yandex.com.tr", "ya.ru",
    "ecosia.org", "startpage.com", "startpage.nl", "search.brave.com", "qwant.com",
    "baidu.com", "sogou.com", "so.com", "search.naver.com", "search.seznam.cz",
    "obrazky.seznam.cz", "kagi.com", "mojeek.com", "swisscows.com", "ask.com",
    "search.aol.com", "dogpile.com", "webcrawler.com", "metacrawler.com", "info.com",
    "search.lycos.com", "excite.com", "yep.com", "presearch.com", "you.com", "metager.org",
    "metager.de", "gibiru.com", "ekoru.org", "lilo.org", "leta.mullvad.net", "4get.ca",
    "searx.be", "petalsearch.com", "oscobo.com", "givewater.com", "search.marginalia.nu",
    "ipv4.google.com", "ipv6.google.com", "encrypted.google.com",
    "html.duckduckgo.com", "lite.duckduckgo.com",
)

# Every Google search domain (google.com/supported_domains, 2026-12-19), bare and www.
GOOGLE_SEARCH_DOMAINS = tuple(
    Path(__file__).with_name("google_search_domains.txt").read_text(encoding="ascii").split()
)
