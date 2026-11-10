from django.db import migrations, models
import django.db.models.deletion


def copy_legacy_images(apps, schema_editor):
    Product = apps.get_model('products', 'Product')
    ProductImage = apps.get_model('products', 'ProductImage')
    for product in Product.objects.exclude(image='').exclude(image__isnull=True).iterator():
        if ProductImage.objects.filter(product_id=product.id).exists():
            continue
        ProductImage.objects.create(product=product, image=product.image, position=0)


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0006_product_attributes'),
    ]

    operations = [
        migrations.CreateModel(
            name='ProductImage',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('image', models.ImageField(upload_to='products/gallery/')),
                ('position', models.PositiveSmallIntegerField(default=0)),
                ('product', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='gallery',
                    to='products.product',
                )),
            ],
            options={
                'ordering': ['position', 'id'],
            },
        ),
        migrations.RunPython(copy_legacy_images, migrations.RunPython.noop),
    ]
