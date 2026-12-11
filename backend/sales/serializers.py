from rest_framework import serializers

from customers.models import Customer
from products.models import Product
from .models import Payment, Sale, SaleItem


class SaleItemInputSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    quantity = serializers.DecimalField(max_digits=10, decimal_places=3)
    unit_price = serializers.DecimalField(max_digits=12, decimal_places=2, required=False)
    discount = serializers.DecimalField(max_digits=12, decimal_places=2, default=0)


class SaleCreateSerializer(serializers.Serializer):
    branch_id = serializers.IntegerField()
    customer_id = serializers.IntegerField(required=False, allow_null=True)
    cash_register_id = serializers.IntegerField(required=False, allow_null=True)
    warehouse_id = serializers.IntegerField(required=False, allow_null=True)
    payment_method = serializers.ChoiceField(
        choices=['cash', 'mobile_money', 'card', 'credit'],
        default='cash',
    )
    # Mobile Money encaissé au comptoir : opérateur choisi par le caissier (vente payée).
    payment_operator = serializers.CharField(required=False, allow_blank=True, default='', max_length=30)
    discount_amount = serializers.DecimalField(max_digits=12, decimal_places=2, default=0, min_value=0)
    discount_reason = serializers.CharField(required=False, allow_blank=True, default='', max_length=120)
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    is_offline = serializers.BooleanField(required=False, default=False)
    client_reference = serializers.CharField(
        required=False, allow_blank=True, allow_null=True, max_length=64, default='',
    )
    items = SaleItemInputSerializer(many=True)

    def validate(self, data):
        user = self.context['request'].user
        company = user.company

        from accounts.utils import get_user_scope, user_has_flag
        from branches.models import Branch, CashRegister

        scope = get_user_scope(user)
        if not user_has_flag(user, 'can_sell'):
            raise serializers.ValidationError({'detail': 'Vous n\'êtes pas autorisé à effectuer des ventes.'})

        # Forcer le périmètre caissier / responsable PDV
        if scope.get('branch_id') and (scope.get('is_cashier') or scope.get('is_pos_manager')):
            data['branch_id'] = scope['branch_id']
        if scope.get('cash_register_id') and scope.get('is_cashier'):
            data['cash_register_id'] = scope['cash_register_id']

        try:
            data['branch'] = Branch.objects.get(id=data['branch_id'], company=company)
        except Branch.DoesNotExist:
            raise serializers.ValidationError({'branch_id': 'Boutique introuvable.'})

        if scope.get('is_cashier') and scope.get('branch_id') and data['branch'].id != scope['branch_id']:
            raise serializers.ValidationError({'branch_id': 'Vous ne pouvez vendre que sur votre point de vente.'})

        if data.get('customer_id'):
            try:
                data['customer'] = Customer.objects.get(id=data['customer_id'], company=company)
            except Customer.DoesNotExist:
                raise serializers.ValidationError({'customer_id': 'Client introuvable.'})
        else:
            data['customer'] = None

        if data.get('cash_register_id'):
            try:
                data['cash_register'] = CashRegister.objects.get(
                    id=data['cash_register_id'], company=company
                )
            except CashRegister.DoesNotExist:
                raise serializers.ValidationError({'cash_register_id': 'Caisse introuvable.'})
            if scope.get('is_cashier') and scope.get('cash_register_id'):
                if data['cash_register'].id != scope['cash_register_id']:
                    raise serializers.ValidationError({
                        'cash_register_id': 'Vous ne pouvez utiliser que votre caisse assignée.',
                    })
        else:
            data['cash_register'] = None
            if scope.get('is_cashier') and scope.get('cash_register_id'):
                data['cash_register'] = CashRegister.objects.filter(
                    id=scope['cash_register_id'], company=company,
                ).first()

        if data.get('warehouse_id'):
            from warehouses.models import Warehouse
            try:
                data['warehouse'] = Warehouse.objects.get(
                    id=data['warehouse_id'],
                    branch__company=company,
                )
            except Warehouse.DoesNotExist:
                raise serializers.ValidationError({'warehouse_id': 'Entrepôt introuvable.'})
        else:
            data['warehouse'] = None

        # Remise / prix : flags
        discount = data.get('discount_amount') or 0
        if discount and not user_has_flag(user, 'can_discount'):
            raise serializers.ValidationError({
                'discount_amount': 'Vous n\'êtes pas autorisé à accorder une remise.',
            })

        return data


class SaleItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)

    class Meta:
        model = SaleItem
        fields = [
            'id', 'product', 'product_name', 'quantity',
            'unit_price', 'tax_rate', 'discount', 'total',
        ]


class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = ['id', 'method', 'operator', 'amount', 'reference', 'status', 'created_at']


class SaleSerializer(serializers.ModelSerializer):
    items = SaleItemSerializer(many=True, read_only=True)
    payments = PaymentSerializer(many=True, read_only=True)
    branch_name = serializers.CharField(source='branch.name', read_only=True)
    seller_name = serializers.SerializerMethodField()
    customer_name = serializers.SerializerMethodField()
    channel = serializers.SerializerMethodField()
    payment_method = serializers.SerializerMethodField()
    payment_operator = serializers.SerializerMethodField()

    class Meta:
        model = Sale
        fields = [
            'id', 'reference', 'branch', 'branch_name', 'customer', 'customer_name',
            'seller', 'seller_name', 'status', 'payment_status', 'subtotal', 'tax_amount',
            'discount_amount', 'total', 'notes', 'is_offline', 'client_reference',
            'synced_at', 'items', 'payments', 'created_at',
            'channel', 'payment_method', 'payment_operator',
        ]

    def get_channel(self, obj):
        """'shop' : vente issue d'une commande de la boutique en ligne ; 'pos' : caisse."""
        return 'shop' if (obj.notes or '').startswith('Commande boutique') else 'pos'

    def _first_payment(self, obj):
        payments = list(obj.payments.all())
        return payments[0] if payments else None

    def get_payment_method(self, obj):
        p = self._first_payment(obj)
        return p.method if p else ''

    def get_payment_operator(self, obj):
        p = self._first_payment(obj)
        return p.operator if p else ''

    def get_seller_name(self, obj):
        return obj.seller.get_full_name() if obj.seller else ''

    def get_customer_name(self, obj):
        return obj.customer.name if obj.customer else ''
