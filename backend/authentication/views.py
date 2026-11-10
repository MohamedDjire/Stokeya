from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from common.throttles import LoginRateThrottle, RegisterRateThrottle
from common.uploads import validate_uploaded_image
from .serializers import ProfileUpdateSerializer, RegisterSerializer, UserSerializer
from .tokens import EmailTokenObtainPairSerializer


class RegisterView(generics.CreateAPIView):
    permission_classes = [AllowAny]
    throttle_classes = [RegisterRateThrottle]
    serializer_class = RegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        try:
            from dashboard.models import PlatformEvent
            from dashboard.platform import record_event
            record_event(
                kind=PlatformEvent.Kind.REGISTER,
                path='/register',
                user=user,
                company=user.company,
                meta={'source': 'api'},
            )
        except Exception:
            pass
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                'message': 'Compte créé avec succès.',
                'user': UserSerializer(user, context={'request': request}).data,
                'access': str(refresh.access_token),
                'refresh': str(refresh),
            },
            status=status.HTTP_201_CREATED,
        )


class MeView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]

    def get_object(self):
        from django.contrib.auth import get_user_model
        User = get_user_model()
        return User.objects.select_related(
            'company', 'assigned_branch', 'assigned_cash_register',
        ).get(pk=self.request.user.pk)

    def get_serializer_class(self):
        if self.request.method in ('PUT', 'PATCH'):
            return ProfileUpdateSerializer
        return UserSerializer

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx['request'] = self.request
        return ctx

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        return Response(UserSerializer(instance, context={'request': request}).data)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(UserSerializer(instance, context={'request': request}).data)


class AvatarUploadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        avatar = request.FILES.get('avatar') or request.FILES.get('photo')
        if not avatar:
            return Response({'detail': 'Fichier avatar requis.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_uploaded_image(avatar)
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        from django.contrib.auth import get_user_model
        User = get_user_model()
        user = User.objects.select_related('company').get(pk=request.user.pk)
        user.avatar = avatar
        user.save(update_fields=['avatar'])
        return Response(UserSerializer(user, context={'request': request}).data)


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        token = request.data.get('refresh') if isinstance(request.data, dict) else None
        if token:
            try:
                RefreshToken(token).blacklist()
            except Exception:
                pass
        return Response({'message': 'Déconnexion réussie.'}, status=status.HTTP_200_OK)


class LoginView(TokenObtainPairView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]
    serializer_class = EmailTokenObtainPairSerializer

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == 200:
            try:
                from django.contrib.auth import get_user_model
                from dashboard.models import PlatformEvent
                from dashboard.platform import record_event
                User = get_user_model()
                email = (request.data.get('email') or request.data.get('username') or '').strip()
                user = User.objects.filter(email__iexact=email).select_related('company').first()
                if user:
                    record_event(
                        kind=PlatformEvent.Kind.LOGIN,
                        path='/login',
                        user=user,
                        company=user.company,
                        meta={'source': 'api'},
                    )
            except Exception:
                pass
        return response


class RefreshView(TokenRefreshView):
    permission_classes = [AllowAny]
