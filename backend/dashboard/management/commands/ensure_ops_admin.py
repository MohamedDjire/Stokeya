"""Create or update the dedicated Stokeya ops console superuser."""
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from decouple import config

User = get_user_model()


class Command(BaseCommand):
    help = 'Ensure a dedicated is_superuser account for /ops console'

    def add_arguments(self, parser):
        parser.add_argument('--email', default=None)
        parser.add_argument('--password', default=None)

    def handle(self, *args, **options):
        email = (
            options.get('email')
            or config('OPS_ADMIN_EMAIL', default='ops@stokeya.com')
        ).strip().lower()
        password = options.get('password') or config('OPS_ADMIN_PASSWORD', default='')
        if not password:
            self.stderr.write('OPS_ADMIN_PASSWORD (or --password) is required.')
            return

        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                'username': email,
                'is_superuser': True,
                'is_staff': True,
                'is_active': True,
                'is_company_admin': False,
                'company': None,
                'first_name': 'Ops',
                'last_name': 'Stokeya',
            },
        )
        user.username = email
        user.is_superuser = True
        user.is_staff = True
        user.is_active = True
        user.company = None
        user.set_password(password)
        user.save()
        self.stdout.write(self.style.SUCCESS(
            f"{'Created' if created else 'Updated'} ops admin: {email}"
        ))
