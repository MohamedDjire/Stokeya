from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('payments', '0005_saspay_provider'),
    ]

    operations = [
        migrations.AlterField(
            model_name='wavecheckout',
            name='wave_launch_url',
            field=models.URLField(blank=True, max_length=2048),
        ),
        migrations.AlterField(
            model_name='subscriptionwavecheckout',
            name='wave_launch_url',
            field=models.URLField(blank=True, max_length=2048),
        ),
    ]
