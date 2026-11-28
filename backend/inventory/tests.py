from decimal import Decimal

from django.core.cache import cache
from rest_framework.test import APITestCase

from inventory.models import StockRequest
from warehouses.models import Warehouse


class AutoReplenishmentTests(APITestCase):
    """Demandes de réapprovisionnement automatiques après une vente."""

    def setUp(self):
        cache.clear()  # throttling
        res = self.client.post('/api/v1/auth/register/', {
            'company_name': 'Boutique Test', 'email': 'test@example.com',
            'password': 'Motdepasse1!', 'password_confirm': 'Motdepasse1!',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        login = self.client.post('/api/v1/auth/login/', {'email': 'test@example.com', 'password': 'Motdepasse1!'}, format='json')
        token = login.data.get('access') or login.data['tokens']['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        self.branch = self._items(self.client.get('/api/v1/branches/'))[0]
        self.wh = Warehouse.objects.get(id=self._items(self.client.get('/api/v1/warehouses/'))[0]['id'])
        res = self.client.post('/api/v1/products/', {
            'name': 'Lait 400 g', 'purchase_price': '2600', 'sale_price': '3200',
            'min_stock': '10', 'initial_stock': '12',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.product_id = res.data['id']

    @staticmethod
    def _items(res):
        return res.data['results'] if isinstance(res.data, dict) and 'results' in res.data else res.data

    def _sell(self, qty):
        res = self.client.post('/api/v1/sales/checkout/', {
            'branch_id': self.branch['id'], 'warehouse_id': self.wh.id, 'payment_method': 'cash',
            'items': [{'product_id': self.product_id, 'quantity': str(qty)}],
        }, format='json')
        self.assertIn(res.status_code, (200, 201), res.data)

    def test_single_warehouse_creates_no_self_request(self):
        # Une seule réserve : aucune demande « Stock boutique → Stock boutique ».
        self._sell(5)  # 12 → 7, sous le minimum de 10
        self.assertFalse(StockRequest.objects.filter(to_warehouse=self.wh).exists())
        self.assertFalse(StockRequest.objects.filter(from_warehouse_id=self.wh.id, to_warehouse=self.wh).exists())

    def test_second_warehouse_supplies_the_request(self):
        depot = Warehouse.objects.create(branch=self.wh.branch, name='Dépôt', is_default=True, is_pos_stock=False)
        self._sell(5)
        req = StockRequest.objects.get(to_warehouse=self.wh)
        self.assertEqual(req.from_warehouse_id, depot.id)
        self.assertEqual(req.items.get().product_id, self.product_id)
        self.assertGreater(req.items.get().quantity, Decimal('0'))
