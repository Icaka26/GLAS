from app.models import Category, LocationDetails, RoadContext, RouteDetails


def _norm(value: str) -> str:
    return " ".join(value.strip().casefold().replace("област", "").replace("-", " ").split())

ELECTRICITY_REGIONS: dict[str, tuple[str, str]] = {}
for _oblast in (
    "София-град", "София", "Софийска област", "Перник", "Кюстендил",
    "Благоевград", "Видин", "Враца", "Монтана", "Плевен", "Ловеч",
):
    ELECTRICITY_REGIONS[_norm(_oblast)] = ("ЕРМ Запад (Електрохолд)", "averii@ermzapad.bg")
for _oblast in ("Пловдив", "Пазарджик", "Смолян", "Кърджали", "Хасково", "Стара Загора", "Бургас", "Ямбол", "Сливен"):
    ELECTRICITY_REGIONS[_norm(_oblast)] = ("ЕВН България Електроразпределение", "info@evn.bg")
for _oblast in ("Варна", "Добрич", "Шумен", "Търговище", "Русе", "Разград", "Силистра", "Велико Търново", "Габрово"):
    ELECTRICITY_REGIONS[_norm(_oblast)] = ("ЕНЕРГО-ПРО Мрежи", "service@energo-pro.bg")

KOPRIVSHTITSA = ("Копривщица", "Община Копривщица", "obshtina@koprivshtitsa-bg.com")


def _is_national_ref(ref: str) -> bool:
    normalized = ref.strip().upper()
    return normalized.startswith(("I-", "II-", "III-", "A"))


def resolve_route(
    category: Category,
    location: LocationDetails,
    road_context: RoadContext = "other",
) -> RouteDetails:
    municipality = location.municipality
    combined = " ".join((municipality, location.settlement, location.region)).casefold()
    national_road = road_context == "national_road" or _is_national_ref(location.road_ref)
    if category == "municipal" and national_road:
        if location.country_code != "bg":
            return _unavailable(municipality, "АПИ може да бъде избрана само за местоположение в България.")
        return RouteDetails(
            institution="Агенция „Пътна инфраструктура“",
            email="signali@api.bg",
            municipality=municipality,
            verified=True,
            available=True,
            note="Получателят е потвърден от официалната страница на АПИ за предложения и сигнали.",
            template_type="ROAD_API",
        )

    if "копри" in combined:
        municipality = KOPRIVSHTITSA[0]
        if category == "electricity":
            return RouteDetails(
                institution="ЕРМ Запад (Електрохолд) — Копривщица",
                email="averii@ermzapad.bg",
                municipality=municipality,
                verified=True,
                available=True,
                template_type="ELECTRICITY",
            )
        if category == "water":
            return RouteDetails(
                institution="ВиК София област — Копривщица",
                email="office@viksofia.com",
                municipality=municipality,
                verified=True,
                available=True,
                template_type="VIK",
            )
        if category == "municipal":
            return RouteDetails(
                institution=KOPRIVSHTITSA[1],
                email=KOPRIVSHTITSA[2],
                municipality=municipality,
                verified=True,
                available=True,
                template_type="MUNICIPALITY_APK",
            )

    if category == "electricity":
        region = _norm(location.region or municipality)
        operator = ELECTRICITY_REGIONS.get(region)
        if operator:
            return RouteDetails(
                institution=operator[0],
                email=operator[1],
                municipality=municipality,
                verified=True,
                available=True,
                template_type="ELECTRICITY",
            )
        return _unavailable(municipality, "Електроразпределителят за тази област не е потвърден.")

    if category == "water":
        combined = " ".join((location.region, municipality)).casefold()
        if "софия-град" in combined or "столична" in combined:
            return RouteDetails(
                institution="Софийска вода",
                email="customerservice@sofiyskavoda.bg",
                municipality=municipality,
                verified=True,
                available=True,
                template_type="VIK",
            )
        return _unavailable(municipality, "За тази ВиК област няма потвърден официален контакт в локалния справочник.")

    if category == "municipal":
        return _unavailable(municipality, "Добавете потвърден контакт на съответната община преди изпращане.")

    return _unavailable(municipality, "Не е определена отговорна институция.")


def _unavailable(municipality: str, note: str) -> RouteDetails:
    return RouteDetails(
        institution="Няма потвърден маршрут",
        email="",
        municipality=municipality,
        verified=False,
        available=False,
        note=note,
    )
