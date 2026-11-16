from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0007_productimage'),
    ]

    operations = [
        migrations.AddField(
            model_name='product',
            name='wholesale_tiers',
            field=models.JSONField(
                blank=True,
                default=list,
                help_text=(
                    'Paliers de prix de gros (5 max), ex. '
                    '[{"min_qty":"2","type":"percent","value":"5"},'
                    '{"min_qty":"10","type":"price","value":"850"}]'
                ),
            ),
        ),
    ]
