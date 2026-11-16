from decimal import Decimal, InvalidOperation

from rest_framework import serializers

from categories.models import ProductTag, Tag
from inventory.models import StockLevel
from inventory.services import (
    StockError,
    average_positive_quantity,
    classify_stock,
    ensure_product_stock,
)
from warehouses.models import Warehouse
from .models import (
    MAX_WHOLESALE_TIERS,
    Barcode,
    Product,
    ProductBatch,
    build_wholesale_tier,
)

_LEGACY_WHOLESALE_KEYS = (
    'wholesale_price', 'wholesale_min_qty',
    'wholesale_discount_type', 'wholesale_discount_value',
)


def _fmt_qty(value):
    return format(value.normalize(), 'f')


def _tier_to_json(tier):
    return {
        'min_qty': _fmt_qty(tier['min_qty']),
        'type': tier['type'],
        'value': format(tier['value'], 'f'),
    }


class BarcodeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Barcode
        fields = ['id', 'code', 'is_primary']


class ProductBatchSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_sku = serializers.CharField(source='product.sku', read_only=True)
    supplier_name = serializers.CharField(source='supplier.name', read_only=True, default=None)
    location_code = serializers.CharField(source='location.code', read_only=True, default=None)
    warehouse_name = serializers.CharField(source='warehouse.name', read_only=True, default=None)

    class Meta:
        model = ProductBatch
        fields = [
            'id', 'product', 'product_name', 'product_sku', 'batch_number',
            'manufactured_at', 'expiry_date', 'quantity', 'supplier', 'supplier_name',
            'location', 'location_code', 'warehouse', 'warehouse_name',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_product(self, product):
        request = self.context['request']
        if product.company_id != request.user.company_id:
            raise serializers.ValidationError('Produit invalide.')
        return product

    def validate_supplier(self, supplier):
        if supplier is None:
            return supplier
        request = self.context['request']
        if supplier.company_id != request.user.company_id:
            raise serializers.ValidationError('Fournisseur invalide.')
        return supplier

    def validate_warehouse(self, warehouse):
        if warehouse is None:
            return warehouse
        request = self.context['request']
        if warehouse.branch.company_id != request.user.company_id:
            raise serializers.ValidationError('Entrepôt invalide.')
        return warehouse

    def validate_location(self, location):
        if location is None:
            return location
        request = self.context['request']
        if location.warehouse.branch.company_id != request.user.company_id:
            raise serializers.ValidationError('Emplacement invalide.')
        return location


class ProductSerializer(serializers.ModelSerializer):
    barcodes = BarcodeSerializer(many=True, required=False)
    category_name = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    brand_name = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    unit_name = serializers.CharField(required=False, allow_blank=True)
    total_stock = serializers.SerializerMethodField()
    stock_status = serializers.SerializerMethodField()
    initial_stock = serializers.DecimalField(
        max_digits=12, decimal_places=3, required=False, allow_null=True, write_only=True,
    )
    stock_quantity = serializers.DecimalField(
        max_digits=12, decimal_places=3, required=False, allow_null=True, write_only=True,
    )
    warehouse = serializers.PrimaryKeyRelatedField(
        queryset=Warehouse.objects.all(), required=False, allow_null=True, write_only=True,
    )
    tag_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False, write_only=True,
    )
    tags = serializers.SerializerMethodField()
    images = serializers.SerializerMethodField()
    wholesale_tiers = serializers.ListField(
        child=serializers.DictField(), required=False, allow_empty=True,
    )

    class Meta:
        model = Product
        fields = [
            'id', 'name', 'sku', 'description', 'category', 'category_name',
            'brand', 'brand_name', 'unit', 'unit_name', 'purchase_price',
            'sale_price', 'wholesale_price', 'wholesale_min_qty',
            'wholesale_discount_type', 'wholesale_discount_value', 'wholesale_tiers',
            'packaging', 'attributes',
            'tax_rate', 'min_stock', 'max_stock', 'image', 'images',
            'track_batches', 'is_active', 'barcodes', 'total_stock', 'stock_status',
            'initial_stock', 'stock_quantity', 'warehouse',
            'tag_ids', 'tags', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'images']
        extra_kwargs = {
            'unit': {'required': False, 'allow_null': True},
            'brand': {'required': False, 'allow_null': True},
            'category': {'required': False, 'allow_null': True},
        }

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['unit_name'] = instance.unit.name if instance.unit_id else ''
        data['brand_name'] = instance.brand.name if instance.brand_id else ''
        data['category_name'] = instance.category.name if instance.category_id else ''
        data['wholesale_tiers'] = [
            {**_tier_to_json(tier), 'unit_price': str(tier['unit_price'])}
            for tier in instance.wholesale_tier_list()
        ]
        return data

    def get_total_stock(self, obj):
        total = sum(
            (level.quantity for level in obj.stock_levels.all()),
            Decimal('0'),
        )
        return float(total)

    def _avg_stock(self):
        if 'avg_stock' not in self.context:
            request = self.context.get('request')
            company = getattr(getattr(request, 'user', None), 'company', None)
            if company is None:
                self.context['avg_stock'] = 0
            else:
                qtys = StockLevel.objects.filter(
                    product__company=company, product__is_active=True,
                ).values_list('quantity', flat=True)
                self.context['avg_stock'] = average_positive_quantity(qtys)
        return self.context['avg_stock']

    def get_stock_status(self, obj):
        total = sum(
            (level.quantity for level in obj.stock_levels.all()),
            Decimal('0'),
        )
        return classify_stock(total, obj.min_stock, self._avg_stock())

    def get_images(self, obj):
        request = self.context.get('request')

        def abs_url(file_field):
            if not file_field:
                return None
            url = file_field.url
            if request:
                return request.build_absolute_uri(url)
            return url

        items = []
        gallery = getattr(obj, '_prefetched_objects_cache', {}).get('gallery')
        iterable = gallery if gallery is not None else obj.gallery.all()
        for item in iterable:
            url = abs_url(item.image)
            if url:
                items.append({'id': item.id, 'url': url, 'position': item.position})
        if items:
            return items
        url = abs_url(obj.image)
        if url:
            return [{'id': None, 'url': url, 'position': 0}]
        return []

    def get_tags(self, obj):
        tags = getattr(obj, '_prefetched_objects_cache', {}).get('product_tags')
        iterable = tags if tags is not None else obj.product_tags.all()
        return [
            {'id': pt.tag_id, 'name': pt.tag.name, 'color': pt.tag.color}
            for pt in iterable
        ]

    def validate_attributes(self, value):
        if value in (None, ''):
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError('Format d’attributs invalide.')
        cleaned = []
        for item in value:
            if not isinstance(item, dict):
                continue
            name = str(item.get('name') or '').strip()[:80]
            values_raw = item.get('values') or []
            if not name:
                continue
            if not isinstance(values_raw, (list, tuple)):
                raise serializers.ValidationError(
                    f'Les valeurs de « {name} » doivent être une liste.'
                )
            values = []
            seen = set()
            for raw in values_raw:
                text = str(raw or '').strip()[:80]
                if not text:
                    continue
                key = text.casefold()
                if key in seen:
                    continue
                seen.add(key)
                values.append(text)
            if values:
                cleaned.append({'name': name, 'values': values})
        return cleaned

    def validate(self, attrs):
        attrs = super().validate(attrs)
        inst = self.instance
        sale = Decimal(str(attrs.get('sale_price', inst.sale_price if inst else 0)))
        if 'wholesale_tiers' in attrs:
            tiers = self._clean_tiers(attrs['wholesale_tiers'], sale)
        elif any(key in attrs for key in _LEGACY_WHOLESALE_KEYS):
            tiers = self._tiers_from_legacy(attrs, inst, sale)
        elif inst is not None:
            tiers = self._clean_tiers(inst.wholesale_tier_list(), sale, strict=False)
        else:
            tiers = []
        self._apply_tiers(attrs, tiers)
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        unit_name = attrs.pop('unit_name', None)
        if not attrs.get('unit') and (unit_name or self.instance is None):
            from common.catalog_seed import resolve_product_unit
            attrs['unit'] = resolve_product_unit(company, unit_name)
        brand_name = attrs.pop('brand_name', None)
        if not attrs.get('brand') and brand_name:
            from common.catalog_seed import resolve_product_brand
            attrs['brand'] = resolve_product_brand(company, brand_name)
        category_name = attrs.pop('category_name', None)
        if not attrs.get('category') and category_name:
            from common.catalog_seed import resolve_product_category
            attrs['category'] = resolve_product_category(company, category_name)
        return attrs

    def _clean_tiers(self, raw, sale, strict=True):
        """Valide et ordonne les paliers de gros (5 max, prix décroissant avec la quantité)."""
        if raw in (None, ''):
            return []
        if not isinstance(raw, (list, tuple)):
            raise serializers.ValidationError({'wholesale_tiers': 'Format des prix de gros invalide.'})
        tiers = []
        for item in raw:
            if not isinstance(item, dict):
                continue
            if str(item.get('min_qty') or '').strip() == '' and str(item.get('value') or '').strip() == '':
                continue  # ligne laissée vide
            tier = build_wholesale_tier(sale, item)
            if tier is None or tier['min_qty'] < 2 or tier['unit_price'] >= sale:
                if not strict:
                    continue
                qty = str(item.get('min_qty') or '?')
                if tier is None:
                    msg = f'Palier « dès {qty} » : quantité ou réduction invalide.'
                elif tier['min_qty'] < 2:
                    msg = 'Un prix de gros commence à partir de 2 pièces minimum.'
                else:
                    msg = f'Palier « dès {qty} » : le prix de gros doit être inférieur au prix de vente.'
                raise serializers.ValidationError({'wholesale_tiers': msg})
            tiers.append(tier)
        tiers.sort(key=lambda t: t['min_qty'])
        cleaned = []
        for tier in tiers:
            prev = cleaned[-1] if cleaned else None
            if prev and tier['min_qty'] == prev['min_qty']:
                if strict:
                    raise serializers.ValidationError({
                        'wholesale_tiers': f"Deux paliers ont la même quantité ({_fmt_qty(tier['min_qty'])}).",
                    })
                continue
            if prev and tier['unit_price'] >= prev['unit_price']:
                if strict:
                    raise serializers.ValidationError({
                        'wholesale_tiers': (
                            f"Le prix dès {_fmt_qty(tier['min_qty'])} pièces doit être plus bas "
                            f"que celui dès {_fmt_qty(prev['min_qty'])} pièces."
                        ),
                    })
                continue
            cleaned.append(tier)
        if len(cleaned) > MAX_WHOLESALE_TIERS:
            if strict:
                raise serializers.ValidationError({
                    'wholesale_tiers': f'Au plus {MAX_WHOLESALE_TIERS} prix de gros par produit.',
                })
            cleaned = cleaned[:MAX_WHOLESALE_TIERS]
        return cleaned

    def _tiers_from_legacy(self, attrs, inst, sale):
        """Ancien format (un seul prix de gros, ex. appli mobile) : remplace le premier palier."""
        def pick(key, default=None):
            if key in attrs:
                return attrs[key]
            return getattr(inst, key) if inst is not None else default

        dtype = pick('wholesale_discount_type', Product.WholesaleDiscountType.PRICE) or 'price'
        value = pick('wholesale_price') if dtype == 'price' else pick('wholesale_discount_value')
        first = build_wholesale_tier(sale, {
            'min_qty': pick('wholesale_min_qty', Decimal('10')) or Decimal('10'),
            'type': dtype,
            'value': value,
        })
        if first is None:
            return []
        others = inst.wholesale_tier_list()[1:] if inst is not None else []
        others = [t for t in others if t['min_qty'] > first['min_qty']]
        return self._clean_tiers([first, *others], sale, strict=False)

    def _apply_tiers(self, attrs, tiers):
        """Enregistre les paliers et recopie le premier dans les anciens champs (mobile, imports)."""
        attrs['wholesale_tiers'] = [_tier_to_json(t) for t in tiers]
        if tiers:
            first = tiers[0]
            attrs['wholesale_min_qty'] = first['min_qty']
            attrs['wholesale_discount_type'] = first['type']
            attrs['wholesale_discount_value'] = first['value'] if first['type'] != 'price' else None
            attrs['wholesale_price'] = first['unit_price']
        else:
            attrs['wholesale_price'] = None
            attrs['wholesale_discount_value'] = None

    def validate_warehouse(self, warehouse):
        if warehouse is None:
            return warehouse
        request = self.context['request']
        if warehouse.branch.company_id != request.user.company_id:
            raise serializers.ValidationError('Entrepôt invalide.')
        return warehouse

    def _sync_tags(self, product, tag_ids):
        if tag_ids is None:
            return
        tags = Tag.objects.filter(company=product.company, id__in=tag_ids)
        ProductTag.objects.filter(product=product).exclude(
            tag_id__in=tags.values_list('id', flat=True)
        ).delete()
        for tag in tags:
            ProductTag.objects.get_or_create(product=product, tag=tag)

    def _apply_stock(self, product, *, quantity, warehouse, user, notes):
        if quantity is None:
            ensure_product_stock(product, warehouse=warehouse, user=user, notes=notes)
            return
        try:
            qty = Decimal(str(quantity))
        except (InvalidOperation, TypeError):
            raise serializers.ValidationError({'stock_quantity': 'Quantité invalide.'}) from None
        try:
            ensure_product_stock(
                product, warehouse=warehouse, quantity=qty, user=user, notes=notes,
            )
        except StockError as exc:
            raise serializers.ValidationError({'stock_quantity': str(exc)}) from exc

    def create(self, validated_data):
        barcodes_data = validated_data.pop('barcodes', [])
        tag_ids = validated_data.pop('tag_ids', None)
        initial_stock = validated_data.pop('initial_stock', None)
        validated_data.pop('stock_quantity', None)
        warehouse = validated_data.pop('warehouse', None)
        product = Product.objects.create(**validated_data)
        for barcode_data in barcodes_data:
            Barcode.objects.create(product=product, **barcode_data)
        self._sync_tags(product, tag_ids)
        request = self.context.get('request')
        user = request.user if request else None
        qty = initial_stock if initial_stock is not None else Decimal('0')
        self._apply_stock(
            product, quantity=qty, warehouse=warehouse, user=user, notes='Stock initial',
        )
        return product

    def update(self, instance, validated_data):
        barcodes_data = validated_data.pop('barcodes', None)
        tag_ids = validated_data.pop('tag_ids', None)
        stock_quantity = validated_data.pop('stock_quantity', None)
        validated_data.pop('initial_stock', None)
        warehouse = validated_data.pop('warehouse', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if barcodes_data is not None:
            instance.barcodes.all().delete()
            for barcode_data in barcodes_data:
                Barcode.objects.create(product=instance, **barcode_data)
        self._sync_tags(instance, tag_ids)

        request = self.context.get('request')
        user = request.user if request else None
        if stock_quantity is not None:
            self._apply_stock(
                instance,
                quantity=stock_quantity,
                warehouse=warehouse,
                user=user,
                notes='Mise à jour stock produit',
            )
        else:
            ensure_product_stock(instance, warehouse=warehouse, user=user)
        return instance
