import unittest

from app.geo_router_service import resolve_route
from app.models import LocationDetails


class RoutingTests(unittest.TestCase):
    def test_koprivshtitsa_uses_seeded_verified_contacts(self):
        location = LocationDetails(municipality="Копривщица", settlement="Копривщица")

        electricity = resolve_route("electricity", location)
        water = resolve_route("water", location)
        municipal = resolve_route("municipal", location)

        self.assertEqual(electricity.email, "averii@ermzapad.bg")
        self.assertEqual(water.email, "office@viksofia.com")
        self.assertEqual(municipal.email, "obshtina@koprivshtitsa-bg.com")
        self.assertTrue(all(route.available and route.verified for route in (electricity, water, municipal)))

    def test_oblast_names_normalize_before_electricity_routing(self):
        route = resolve_route(
            "electricity",
            LocationDetails(municipality="Средец", settlement="Средец", region="Софийска област"),
        )

        self.assertEqual(route.institution, "ЕРМ Запад (Електрохолд)")
        self.assertTrue(route.available)

    def test_unverified_water_and_municipality_contacts_fail_closed(self):
        location = LocationDetails(municipality="Плевен", settlement="Плевен", region="Плевен")

        self.assertFalse(resolve_route("water", location).available)
        self.assertFalse(resolve_route("municipal", location).available)

    def test_confirmed_national_road_routes_to_api_official_signals_email(self):
        location = LocationDetails(
            municipality="Средец",
            settlement="Средец",
            region="Бургаска област",
            country_code="bg",
        )

        route = resolve_route("municipal", location, "national_road")

        self.assertEqual(route.institution, "Агенция „Пътна инфраструктура“")
        self.assertEqual(route.email, "signali@api.bg")
        self.assertTrue(route.available and route.verified)

    def test_national_road_route_fails_closed_outside_bulgaria(self):
        location = LocationDetails(municipality="Kyiv", country_code="ua")

        route = resolve_route("municipal", location, "national_road")

        self.assertFalse(route.available)


if __name__ == "__main__":
    unittest.main()
