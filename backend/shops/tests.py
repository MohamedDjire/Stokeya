from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APITestCase

from shops.models import ShopOrder


class ShopOrderStatusTests(APITestCase):
    """Valider une commande depuis la liste (sans ouvrir le détail)."""

    def setUp(self):
        cache.clear()
        res = self.client.post(reverse('auth-register'), {
            'company_name': 'Boutique Test',
            'email': 'shop@example.com',
            'password': 'Motdepasse123!',
            'password_confirm': 'Motdepasse123!',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        self.user = get_user_model().objects.get(email='shop@example.com')
        self.client.force_authenticate(self.user)
        from branches.models import Branch
        branch = Branch.objects.filter(company=self.user.company).first()
        self.order = ShopOrder.objects.create(
            company=self.user.company, branch=branch, reference='CMD-TEST-1', first_name='Awa', phone='0700000000',
        )
        patcher = mock.patch('companies.limits.company_has_feature', return_value=True)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_validate_from_list(self):
        res = self.client.post(f'/api/v1/shop-orders/{self.order.id}/update-status/', {'status': 'validated'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'validated')
