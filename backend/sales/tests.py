from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APITestCase

from branches.models import Branch
from inventory.models import StockLevel
from products.models import Product
from sales.models import Sale
from warehouses.models import Warehouse


class PosCheckoutTests(APITestCase):
    """Caisse : Mobile Money encaissé au comptoir et remise manuelle."""

    def setUp(self):
        cache.clear()
        res = self.client.post(reverse('auth-register'), {
            'company_name': 'Boutique Caisse',
            'email': 'caisse@example.com',
            'password': 'Motdepasse123!',
            'password_confirm': 'Motdepasse123!',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        self.user = get_user_model().objects.get(email='caisse@example.com')
        self.client.force_authenticate(self.user)
        company = self.user.company
        self.branch = Branch.objects.filter(company=company).first()
        self.warehouse = Warehouse.objects.filter(branch__company=company).first()
        from units.models import Unit
        unit = Unit.objects.filter(company=company).first() or Unit.objects.create(company=company, name='Pièce', abbreviation='pc')
        self.product = Product.objects.create(company=company, name='Savon', unit=unit, sale_price=Decimal('1000'))
        StockLevel.objects.update_or_create(
            product=self.product, warehouse=self.warehouse, defaults={'quantity': Decimal('10')},
        )

    def _checkout(self, **extra):
        return self.client.post('/api/v1/sales/checkout/', {
            'branch_id': self.branch.id,
            'warehouse_id': self.warehouse.id,
            'items': [{'product_id': self.product.id, 'quantity': '2', 'unit_price': '1000'}],
            **extra,
        }, format='json')

    def test_mobile_money_at_counter_is_paid_with_operator(self):
        res = self._checkout(payment_method='mobile_money', payment_operator='orange_money')
        self.assertEqual(res.status_code, 201, res.content)
        sale = Sale.objects.get(id=res.data['id'])
        self.assertEqual(sale.payment_status, 'paid')
        payment = sale.payments.get()
        self.assertEqual(payment.status, 'completed')
        self.assertEqual(payment.operator, 'orange_money')
        self.assertEqual(res.data['payment_operator'], 'orange_money')
        self.assertEqual(res.data['channel'], 'pos')

    def test_manual_discount_is_recorded(self):
        res = self._checkout(payment_method='cash', discount_amount='300', discount_reason='Client fidèle')
        self.assertEqual(res.status_code, 201, res.content)
        sale = Sale.objects.get(id=res.data['id'])
        self.assertEqual(sale.total, Decimal('1700'))
        self.assertEqual(sale.discount_amount, Decimal('300'))
        self.assertIn('Remise caisse : 300 F (Client fidèle)', sale.notes)

    def test_discount_cannot_exceed_total(self):
        res = self._checkout(payment_method='cash', discount_amount='5000')
        self.assertEqual(res.status_code, 400)

    def test_sales_history_filters_by_channel(self):
        self._checkout(payment_method='cash')
        res = self.client.get('/api/v1/sales/', {'channel': 'pos'})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data['results']), 1)
        res = self.client.get('/api/v1/sales/', {'channel': 'shop'})
        self.assertEqual(len(res.data['results']), 0)


class InventoryIncludesAllProductsTests(PosCheckoutTests):
    """Un produit jamais stocké doit apparaître dans l'inventaire (avant : « 0 produit »)."""

    def test_session_lists_products_without_stock_line(self):
        unit = self.product.unit
        Product.objects.create(company=self.user.company, name='Sans stock', unit=unit, sale_price=Decimal('500'))
        res = self.client.post('/api/v1/inventory-sessions/', {'warehouse_id': self.warehouse.id}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        names = {it['product_name'] for it in res.data['items']}
        self.assertEqual(names, {'Savon', 'Sans stock'})
        session_id = res.data['id']
        target = next(it for it in res.data['items'] if it['product_name'] == 'Sans stock')
        res = self.client.post(f'/api/v1/inventory-sessions/{session_id}/count-item/', {
            'product_id': target['product'], 'counted_quantity': '4',
        }, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        res = self.client.post(f'/api/v1/inventory-sessions/{session_id}/validate/')
        self.assertEqual(res.status_code, 200, res.content)
        level = StockLevel.objects.get(product_id=target['product'], warehouse=self.warehouse)
        self.assertEqual(level.quantity, Decimal('4'))
