from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from common.catalog_seed import resolve_product_category, seed_company_categories
from common.mixins import CompanyQuerysetMixin
from common.permissions import IsCompanyMember
from .models import Category, Tag
from .serializers import CategorySerializer, TagSerializer


class CategoryViewSet(CompanyQuerysetMixin, viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, IsCompanyMember]
    serializer_class = CategorySerializer
    queryset = Category.objects.select_related('parent').all()
    search_fields = ['name', 'parent__name']
    filterset_fields = ['is_active', 'parent']
    ordering_fields = ['name', 'created_at']

    def list(self, request, *args, **kwargs):
        company = getattr(request.user, 'company', None)
        if company:
            seed_company_categories(company)
        return super().list(request, *args, **kwargs)

    def create(self, request, *args, **kwargs):
        category = resolve_product_category(
            getattr(request.user, 'company', None),
            request.data.get('name') if hasattr(request.data, 'get') else None,
        )
        if category is None:
            return Response({'name': ['Indiquez une catégorie.']}, status=status.HTTP_400_BAD_REQUEST)
        serializer = self.get_serializer(category)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class TagViewSet(CompanyQuerysetMixin, viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, IsCompanyMember]
    serializer_class = TagSerializer
    queryset = Tag.objects.all()
    search_fields = ['name']
    filterset_fields = ['is_active']
    ordering_fields = ['name', 'created_at']
