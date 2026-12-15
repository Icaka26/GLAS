import re
from models import Address, Category, RoutingResult

WESTERN = {
    "Благоевград", "Видин", "Враца", "Кюстендил", "Ловеч", "Монтана",
    "Перник", "Плевен", "София-град", "София-област", "София", "Софийска",
    "Копривщица",
}
NORTHEASTERN = {
    "Варна", "Велико Търново", "Габрово", "Добрич", "Разград", "Русе", "Силистра",
    "Търговище", "Шумен",
}
SOUTHEASTERN = {
    "Бургас", "Кърджали", "Пазарджик", "Пловдив", "Сливен", "Смолян",
    "Стара Загора", "Хасково", "Ямбол",
}

# All 28 oblasts are explicitly accounted for. Water contact addresses are
# intentionally omitted where they could not be verified reliably.
WATER_PROVIDERS = {
    "Благоевград": "ВиК Благоевград",
    "Бургас": "ВиК Бургас",
    "Варна": "ВиК Варна",
    "Велико Търново": "ВиК Йовковци",
    "Видин": "ВиК Видин",
    "Враца": "ВиК Враца",
    "Габрово": "ВиК Габрово",
    "Добрич": "ВиК Добрич",
    "Кърджали": "ВиК Кърджали",
    "Кюстендил": "Кюстендилска вода",
    "Ловеч": "ВиК Ловеч",
    "Монтана": "ВиК Монтана",
    "Пазарджик": "ВиК Пазарджик",
    "Перник": "ВиК Перник",
    "Плевен": "ВиК Плевен",
    "Пловдив": "ВиК Пловдив",
    "Разград": "ВиК Разград",
    "Русе": "ВиК Русе",
    "Силистра": "ВиК Силистра",
    "Сливен": "ВиК Сливен",
    "Смолян": "ВиК Смолян",
    "София-град": "Софийска вода",
    "София-област": "ВиК София област",
    "Стара Загора": "ВиК Стара Загора",
    "Търговище": "ВиК Търговище",
    "Хасково": "ВиК Хасково",
    "Шумен": "ВиК Шумен",
    "Ямбол": "ВиК Ямбол",
}

MUNICIPALITIES = {
    "Копривщица": ("Община Копривщица", "obshtina@koprivshtitsa-bg.com"),
    "София": ("Столична община", None),
    "Пловдив": ("Община Пловдив", None),
    "Варна": ("Община Варна", None),
    "Бургас": ("Община Бургас", None),
    "Русе": ("Община Русе", None),
    "Стара Загора": ("Община Стара Загора", None),
    "Плевен": ("Община Плевен", None),
    "Перник": ("Община Перник", None),
    "Благоевград": ("Община Благоевград", None),
    "Кюстендил": ("Община Кюстендил", None),
    "Велико Търново": ("Община Велико Търново", None),
}

ELECTRICITY = {
    "western": ("ЕРМ Запад (Електрохолд)", "averii@ermzapad.bg"),
    "southeastern": ("ЕВН България Електроразпределение", "info@evn.bg"),
    "northeastern": ("ЕНЕРГО-ПРО Мрежи", "service@energo-pro.bg"),
}

def _norm(value: str | None) -> str:
    return re.sub(r"\s+", " ", (value or "").strip().casefold())

def _match_region(address: Address) -> str | None:
    candidates = [_norm(address.oblast), _norm(address.settlement), _norm(address.municipality)]
    aliases = {
        "софия": "София-град",
        "софия град": "София-град",
        "софия-град": "София-град",
        "софия област": "София-област",
        "софия-област": "София-област",
        "софийска област": "София-област",
        "софийска": "София-област",
        "велико търново": "Велико Търново",
        "стара загора": "Стара Загора",
        "копривщица": "Копривщица",
    }
    all_names = set(WESTERN | NORTHEASTERN | SOUTHEASTERN) | set(WATER_PROVIDERS)
    for candidate in candidates:
        if not candidate:
            continue
        if candidate in aliases:
            return aliases[candidate]
        for name in all_names:
            if _norm(name) == candidate:
                return name
    return None

def route(category: Category, address: Address) -> RoutingResult:
    municipality = address.municipality or address.settlement
    oblast = _match_region(address)

    if category == "electricity":
        if oblast in WESTERN:
            provider = ELECTRICITY["western"]
        elif oblast in NORTHEASTERN:
            provider = ELECTRICITY["northeastern"]
        elif oblast in SOUTHEASTERN:
            provider = ELECTRICITY["southeastern"]
        else:
            return RoutingResult(institution="Електроразпределителното дружество за района", municipality=municipality, oblast=address.oblast)
        return RoutingResult(institution=provider[0], recipient_email=provider[1], municipality=municipality, oblast=oblast)

    if category == "water":
        is_sofia_city = oblast == "София-град" or _norm(municipality) == "софия"
        is_sofia_region = oblast in {"София-област", "Копривщица"} or _norm(municipality) == "копривщица"
        if is_sofia_region:
            return RoutingResult(institution="ВиК София област", recipient_email="office@viksofia.com", municipality=municipality, oblast="София-област")
        if is_sofia_city:
            return RoutingResult(institution="Софийска вода", recipient_email="customerservice@sofiyskavoda.bg", municipality=municipality, oblast="София-град")
        return RoutingResult(institution=WATER_PROVIDERS.get(oblast or "", "Регионалният ВиК оператор"), municipality=municipality, oblast=oblast)

    if category in {"road", "streetlight", "waste", "public_space", "other"}:
        key = municipality or ""
        if _norm(key) == "копривщица":
            key = "Копривщица"
        name, email = MUNICIPALITIES.get(key, (f"Община {key}" if key else "Местната община", None))
        return RoutingResult(institution=name, recipient_email=email, municipality=municipality, oblast=oblast)

    return RoutingResult(institution="Местната община или компетентният оператор", municipality=municipality, oblast=oblast)
