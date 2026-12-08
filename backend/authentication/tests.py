from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APITestCase

from shops.models import OnlineShop


class RegisterMobileMoneyTests(APITestCase):
    def setUp(self):
        # L'inscription est limitée en fréquence : on repart d'un compteur vide.
        cache.clear()

    def _register(self, **extra):
        payload = {
            'company_name': 'Boutique Test',
            'email': 'test@example.com',
            'password': 'Motdepasse123!',
            'password_confirm': 'Motdepasse123!',
            'wave_number': '771234567',
            **extra,
        }
        return self.client.post(reverse('auth-register'), payload, format='json')

    def test_other_operator_is_saved_on_shop(self):
        res = self._register(mobile_money_operator='mtn_money', mobile_money_number='0700000000')
        self.assertEqual(res.status_code, 201, res.content)
        shop = OnlineShop.objects.get()
        self.assertEqual(shop.wave_number, '771234567')
        self.assertEqual(shop.mobile_money_operator, 'mtn_money')
        self.assertEqual(shop.mobile_money_number, '0700000000')
        self.assertEqual(shop.orange_money_number, '')

    def test_orange_operator_fills_legacy_orange_field(self):
        res = self._register(mobile_money_operator='orange_money', mobile_money_number='781112233')
        self.assertEqual(res.status_code, 201, res.content)
        shop = OnlineShop.objects.get()
        self.assertEqual(shop.orange_money_number, '781112233')

    def test_unknown_operator_is_rejected(self):
        res = self._register(mobile_money_operator='inconnu', mobile_money_number='1')
        self.assertEqual(res.status_code, 400)

    def test_detected_country_is_saved_on_company(self):
        res = self._register(country='ci')
        self.assertEqual(res.status_code, 201, res.content)
        shop = OnlineShop.objects.get()
        self.assertEqual(shop.company.country, 'CI')

    def test_missing_country_keeps_default(self):
        res = self._register()
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(OnlineShop.objects.get().company.country, 'SN')
