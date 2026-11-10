from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from django.conf import settings

from common.throttles import PasswordResetRateThrottle

User = get_user_model()


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(min_length=8)
    new_password_confirm = serializers.CharField(min_length=8)

    def validate(self, data):
        if data['new_password'] != data['new_password_confirm']:
            raise serializers.ValidationError({'new_password_confirm': 'Les mots de passe ne correspondent pas.'})
        return data


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetRateThrottle]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email'].lower()
        payload = {'message': 'Si ce compte existe, un lien de réinitialisation a été envoyé.'}

        try:
            user = User.objects.get(email__iexact=email, is_active=True)
        except User.DoesNotExist:
            return Response(payload)

        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        frontend = (getattr(settings, 'FRONTEND_URL', '') or 'https://stokeya.com').rstrip('/')
        link = f'{frontend}/forgot-password?uid={uid}&token={token}'
        if getattr(settings, 'EMAIL_HOST', ''):
            try:
                send_mail(
                    'Réinitialisation du mot de passe Stokeya',
                    (
                        'Cliquez sur ce lien pour choisir un nouveau mot de passe :\n'
                        f'{link}\n\n'
                        'Si vous n\'êtes pas à l\'origine de cette demande, ignorez cet e-mail.'
                    ),
                    settings.DEFAULT_FROM_EMAIL,
                    [user.email],
                    fail_silently=True,
                )
            except Exception:
                pass
        if settings.DEBUG:
            payload['reset'] = {'uid': uid, 'token': token}

        return Response(payload)


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetRateThrottle]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            uid = force_str(urlsafe_base64_decode(data['uid']))
            user = User.objects.get(pk=uid, is_active=True)
        except (User.DoesNotExist, ValueError, TypeError):
            return Response({'detail': 'Lien invalide.'}, status=400)

        if not default_token_generator.check_token(user, data['token']):
            return Response({'detail': 'Lien expiré ou invalide.'}, status=400)

        user.set_password(data['new_password'])
        user.save()
        return Response({'message': 'Mot de passe réinitialisé avec succès.'}, status=status.HTTP_200_OK)
