from decimal import Decimal, InvalidOperation

from django.db import models
from common.models import CompanyScopedModel


class Product(CompanyScopedModel):
    name = models.CharField(max_length=300)
    sku = models.CharField(max_length=100, blank=True)
    description = models.TextField(blank=True)
    category = models.ForeignKey(
        'categories.Category',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='products',
    )
    brand = models.ForeignKey(
        'brands.Brand',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='products',
    )
    unit = models.ForeignKey(
        'units.Unit',
        on_delete=models.PROTECT,
        related_name='products',
    )
    purchase_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    sale_price = models.DecimalField(max_digits=12, decimal_places=2)
    wholesale_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    wholesale_min_qty = models.DecimalField(
        max_digits=10, decimal_places=3, default=10,
        help_text='Quantité à partir de laquelle le prix de gros s’applique.',
    )

    class WholesaleDiscountType(models.TextChoices):
        PRICE = 'price', 'Prix unitaire gros'
        PERCENT = 'percent', 'Réduction en %'
        AMOUNT = 'amount', 'Réduction en francs'

    wholesale_discount_type = models.CharField(
        max_length=16, choices=WholesaleDiscountType.choices,
        default=WholesaleDiscountType.PRICE,
    )
    wholesale_discount_value = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True,
        help_text='Pourcentage ou montant de réduction (selon le type).',
    )
    wholesale_tiers = models.JSONField(
        default=list,
        blank=True,
        help_text=(
            'Paliers de prix de gros (5 max), ex. '
            '[{"min_qty":"2","type":"percent","value":"5"},'
            '{"min_qty":"10","type":"price","value":"850"}]'
        ),
    )
    packaging = models.CharField(
        max_length=50, blank=True, default='unité',
        help_text='Conditionnement : unité, carton, sac, caisse…',
    )
    attributes = models.JSONField(
        default=list,
        blank=True,
        help_text=(
            'Options boutique flexibles, ex. '
            '[{"name":"Couleurs","values":["Rouge","Noir"]},'
            '{"name":"Tailles","values":["S","M","L"]}]'
        ),
    )
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    min_stock = models.DecimalField(max_digits=10, decimal_places=3, default=0)
    max_stock = models.DecimalField(max_digits=10, decimal_places=3, null=True, blank=True)
    image = models.ImageField(upload_to='products/', blank=True, null=True)
    track_batches = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ['name']
        indexes = [
            models.Index(fields=['company', 'sku']),
            models.Index(fields=['company', 'name']),
        ]

    def resolved_wholesale_unit_price(self):
        """Prix unitaire du premier palier de gros (compatibilité)."""
        tiers = self.wholesale_tier_list()
        return tiers[0]['unit_price'] if tiers else None

    def wholesale_tier_list(self):
        """Paliers triés par quantité : [{min_qty, type, value, unit_price}].

        Sans paliers enregistrés, on retombe sur l'ancien prix de gros unique.
        """
        sale = self.sale_price or Decimal('0')
        tiers = []
        raw = self.wholesale_tiers if isinstance(self.wholesale_tiers, list) else []
        if raw:
            for item in raw:
                tier = build_wholesale_tier(sale, item)
                if tier:
                    tiers.append(tier)
        else:
            dtype = self.wholesale_discount_type or self.WholesaleDiscountType.PRICE
            value = (
                self.wholesale_price if dtype == self.WholesaleDiscountType.PRICE
                else self.wholesale_discount_value
            )
            tier = build_wholesale_tier(sale, {
                'min_qty': self.wholesale_min_qty if self.wholesale_min_qty is not None else 10,
                'type': dtype,
                'value': value,
            })
            if tier is None and self.wholesale_price:
                tier = build_wholesale_tier(sale, {
                    'min_qty': self.wholesale_min_qty if self.wholesale_min_qty is not None else 10,
                    'type': 'price',
                    'value': self.wholesale_price,
                })
            if tier:
                tiers.append(tier)
        tiers.sort(key=lambda t: t['min_qty'])
        return tiers

    def unit_price_for_qty(self, quantity):
        qty = Decimal(str(quantity))
        price = self.sale_price
        for tier in self.wholesale_tier_list():
            if qty >= tier['min_qty'] and (price is None or tier['unit_price'] < price):
                price = tier['unit_price']
        return price

    def __str__(self):
        return self.name


MAX_PRODUCT_IMAGES = 10
MAX_WHOLESALE_TIERS = 5


def _to_decimal(value):
    if value in (None, ''):
        return None
    try:
        return Decimal(str(value).replace(',', '.').replace(' ', ''))
    except (InvalidOperation, ValueError):
        return None


def wholesale_tier_price(sale, dtype, value):
    """Prix unitaire résultant d'un palier, ou None s'il est invalide."""
    sale = sale or Decimal('0')
    value = _to_decimal(value)
    if value is None or value <= 0:
        return None
    if dtype == 'percent':
        if value >= 100:
            return None
        price = sale * (Decimal('100') - value) / Decimal('100')
    elif dtype == 'amount':
        price = sale - value
    else:
        price = value
    if price <= 0:
        return None
    return price.quantize(Decimal('0.01'))


def build_wholesale_tier(sale, item):
    if not isinstance(item, dict):
        return None
    min_qty = _to_decimal(item.get('min_qty'))
    if min_qty is None or min_qty <= 0:
        return None
    dtype = item.get('type') if item.get('type') in ('price', 'percent', 'amount') else 'price'
    value = _to_decimal(item.get('value'))
    unit_price = wholesale_tier_price(sale, dtype, value)
    if unit_price is None:
        return None
    return {'min_qty': min_qty, 'type': dtype, 'value': value, 'unit_price': unit_price}


class ProductImage(models.Model):
    """Photos boutique : position 0 = image principale, jusqu'à 10 au total."""

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='gallery')
    image = models.ImageField(upload_to='products/gallery/')
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ['position', 'id']

    def __str__(self):
        return f'{self.product_id} #{self.position}'


class Barcode(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='barcodes')
    code = models.CharField(max_length=100, db_index=True)
    is_primary = models.BooleanField(default=False)

    class Meta:
        unique_together = ['product', 'code']

    def __str__(self):
        return self.code


class ProductBatch(CompanyScopedModel):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='batches')
    batch_number = models.CharField(max_length=100)
    manufactured_at = models.DateField(null=True, blank=True)
    expiry_date = models.DateField(null=True, blank=True)
    quantity = models.DecimalField(max_digits=10, decimal_places=3, default=0)
    supplier = models.ForeignKey(
        'suppliers.Supplier',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='batches',
    )
    location = models.ForeignKey(
        'warehouses.WarehouseLocation',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='batches',
    )
    warehouse = models.ForeignKey(
        'warehouses.Warehouse',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='batches',
    )

    class Meta:
        verbose_name_plural = 'product batches'
        unique_together = ['product', 'batch_number']

    def __str__(self):
        return f'{self.product.name} — {self.batch_number}'


class ProductImportBatch(CompanyScopedModel):
    """Historique d'un import produits (wizard + annulation 30 min)."""

    class Status(models.TextChoices):
        DRAFT = 'draft', 'Brouillon'
        ANALYZED = 'analyzed', 'Analysé'
        VALIDATED = 'validated', 'Validé'
        COMPLETED = 'completed', 'Terminé'
        CANCELLED = 'cancelled', 'Annulé'

    class DuplicatePolicy(models.TextChoices):
        IGNORE = 'ignore', 'Ignorer'
        UPDATE = 'update', 'Mettre à jour'
        ASK = 'ask', 'Demander'

    created_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='product_imports',
    )
    filename = models.CharField(max_length=255)
    file = models.FileField(upload_to='product_imports/', blank=True)
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.DRAFT,
    )
    headers = models.JSONField(default=list, blank=True)
    column_mapping = models.JSONField(default=dict, blank=True)
    duplicate_policy = models.CharField(
        max_length=20, choices=DuplicatePolicy.choices, default=DuplicatePolicy.IGNORE,
    )
    auto_create_related = models.BooleanField(default=True)
    total_rows = models.PositiveIntegerField(default=0)
    created_count = models.PositiveIntegerField(default=0)
    updated_count = models.PositiveIntegerField(default=0)
    skipped_count = models.PositiveIntegerField(default=0)
    errors = models.JSONField(default=list, blank=True)
    created_product_ids = models.JSONField(default=list, blank=True)
    updated_product_ids = models.JSONField(default=list, blank=True)
    can_undo_until = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'Import {self.filename} ({self.status})'
