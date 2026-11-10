from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from common.mixins import CompanyQuerysetMixin
from common.permissions import IsCompanyMember
from .models import Unit
from .serializers import UnitSerializer


class UnitViewSet(CompanyQuerysetMixin, viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, IsCompanyMember]
    serializer_class = UnitSerializer
    queryset = Unit.objects.all()
    search_fields = ['name', 'abbreviation']
    ordering_fields = ['name']

    def list(self, request, *args, **kwargs):
        company = getattr(request.user, 'company', None)
        if company and not self.get_queryset().exists():
            from common.catalog_seed import seed_company_units
            seed_company_units(company)
        return super().list(request, *args, **kwargs)
