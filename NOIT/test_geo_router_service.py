import unittest
from models import Address
from geo_router_service import route

class RoutingTests(unittest.TestCase):
    def test_koprivshtitsa_routes_exact_providers(self):
        address = Address(municipality="Копривщица", settlement="Копривщица", oblast="Софийска област")
        electricity = route("electricity", address)
        water = route("water", address)
        municipal = route("road", address)
        self.assertEqual((electricity.institution, electricity.recipient_email), ("ЕРМ Запад (Електрохолд)", "averii@ermzapad.bg"))
        self.assertEqual((water.institution, water.recipient_email), ("ВиК София област", "office@viksofia.com"))
        self.assertEqual((municipal.institution, municipal.recipient_email), ("Община Копривщица", "obshtina@koprivshtitsa-bg.com"))

    def test_sofia_city_and_province_are_not_confused(self):
        city = route("water", Address(municipality="София", oblast="София-град"))
        province = route("water", Address(municipality="Копривщица", oblast="София област"))
        self.assertEqual(city.recipient_email, "customerservice@sofiyskavoda.bg")
        self.assertEqual(province.recipient_email, "office@viksofia.com")

    def test_electricity_regions_cover_all_oblasts(self):
        expected = {
            "Благоевград": "averii@ermzapad.bg",
            "Варна": "service@energo-pro.bg",
            "Габрово": "service@energo-pro.bg",
            "Пловдив": "info@evn.bg",
        }
        for oblast, email in expected.items():
            with self.subTest(oblast=oblast):
                result = route("electricity", Address(oblast=oblast))
                self.assertEqual(result.recipient_email, email)

if __name__ == "__main__":
    unittest.main()
