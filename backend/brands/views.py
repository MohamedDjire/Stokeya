from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.catalog_seed import resolve_product_brand, seed_company_brands
from common.mixins import CompanyQuerysetMixin
from common.permissions import IsCompanyMember
from .models import Brand
from .serializers import BrandSerializer


class BrandViewSet(CompanyQuerysetMixin, viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, IsCompanyMember]
    serializer_class = BrandSerializer
    queryset = Brand.objects.all()
    search_fields = ['name']
    filterset_fields = ['is_active']
    ordering_fields = ['name', 'created_at']

    def list(self, request, *args, **kwargs):
        company = getattr(request.user, 'company', None)
        if company:
            seed_company_brands(company)
        return super().list(request, *args, **kwargs)

    def create(self, request, *args, **kwargs):
        brand = resolve_product_brand(
            getattr(request.user, 'company', None),
            request.data.get('name') if hasattr(request.data, 'get') else None,
        )
        if brand is None:
            return Response({'name': ['Indiquez une marque.']}, status=status.HTTP_400_BAD_REQUEST)
        serializer = self.get_serializer(brand)
        return Response(serializer.data, status=status.HTTP_201_CREATED)
