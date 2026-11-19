from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsCompanyMember

from .models import Notification, PushDevice
from .serializers import NotificationSerializer


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAuthenticated, IsCompanyMember]
    serializer_class = NotificationSerializer

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user)

    @action(detail=False, methods=['get'], url_path='unread-count')
    def unread_count(self, request):
        count = self.get_queryset().filter(is_read=False).count()
        return Response({'count': count})

    @action(detail=True, methods=['post'], url_path='mark-read')
    def mark_read(self, request, pk=None):
        notif = self.get_object()
        if not notif.is_read:
            notif.is_read = True
            notif.save(update_fields=['is_read', 'updated_at'])
        return Response(NotificationSerializer(notif).data)

    @action(detail=False, methods=['post'], url_path='mark-all-read')
    def mark_all_read(self, request):
        updated = self.get_queryset().filter(is_read=False).update(is_read=True)
        return Response({'updated': updated})


class PushDeviceView(APIView):
    """Inscription / désinscription d'un téléphone aux notifications push."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        token = str(request.data.get('token', '')).strip()
        if not token or len(token) > 255:
            return Response({'detail': 'Jeton manquant.'}, status=status.HTTP_400_BAD_REQUEST)
        platform = str(request.data.get('platform', ''))[:20]
        device, _ = PushDevice.objects.update_or_create(
            token=token,
            defaults={'user': request.user, 'platform': platform, 'is_active': True},
        )
        return Response({'id': device.id}, status=status.HTTP_201_CREATED)

    def delete(self, request):
        token = str(request.data.get('token', '') or request.query_params.get('token', '')).strip()
        if token:
            PushDevice.objects.filter(token=token, user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
