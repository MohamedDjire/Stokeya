from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0005_product_wholesale_promo'),
    ]

    operations = [
        migrations.AddField(
            model_name='product',
            name='attributes',
            field=models.JSONField(
                blank=True,
                default=list,
                help_text=(
                    'Options boutique flexibles, ex. '
                    '[{"name":"Couleurs","values":["Rouge","Noir"]},'
                    '{"name":"Tailles","values":["S","M","L"]}]'
                ),
            ),
        ),
    ]
