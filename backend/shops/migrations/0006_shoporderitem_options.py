from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('shops', '0005_shop_payment_and_sale_link'),
    ]

    operations = [
        migrations.AddField(
            model_name='shoporderitem',
            name='options',
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
