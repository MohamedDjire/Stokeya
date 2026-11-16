"""Galerie produit : 1 image principale + jusqu'à 9 secondaires (10 max)."""

from .models import MAX_PRODUCT_IMAGES, ProductImage


def gallery_items(product):
    return list(product.gallery.all())


def gallery_urls(product):
    urls = [item.image.url for item in gallery_items(product) if item.image]
    if urls:
        return urls[:MAX_PRODUCT_IMAGES]
    if product.image:
        return [product.image.url]
    return []


def ensure_legacy_gallery(product):
    """Recopie l'ancienne photo unique dans la galerie si besoin."""
    if product.gallery.exists():
        return
    if product.image:
        ProductImage.objects.create(product=product, image=product.image.name, position=0)


def reindex_gallery(product):
    for index, item in enumerate(product.gallery.order_by('position', 'id')):
        if item.position != index:
            item.position = index
            item.save(update_fields=['position'])


def sync_main_image(product):
    first = product.gallery.order_by('position', 'id').first()
    new_name = first.image.name if first and first.image else ''
    current = product.image.name if product.image else ''
    if current == new_name:
        return
    product.image = first.image if first else None
    product.save(update_fields=['image'])


def add_gallery_image(product, image_file):
    ensure_legacy_gallery(product)
    count = product.gallery.count()
    if count >= MAX_PRODUCT_IMAGES:
        raise ValueError(
            f'Vous pouvez ajouter au plus {MAX_PRODUCT_IMAGES} images par produit.'
        )
    item = ProductImage.objects.create(
        product=product, image=image_file, position=count,
    )
    if count == 0:
        sync_main_image(product)
    return item


def replace_main_image(product, image_file):
    ensure_legacy_gallery(product)
    main = product.gallery.order_by('position', 'id').first()
    if main:
        main.image = image_file
        main.position = 0
        main.save()
    else:
        main = ProductImage.objects.create(
            product=product, image=image_file, position=0,
        )
    sync_main_image(product)
    return main


def delete_gallery_image(product, image_id):
    product.gallery.filter(pk=image_id).delete()
    reindex_gallery(product)
    sync_main_image(product)


def reorder_gallery(product, ids):
    seen = []
    for pk in ids:
        try:
            pk = int(pk)
        except (TypeError, ValueError):
            continue
        if pk in seen:
            continue
        seen.append(pk)
    keep = {item.id: item for item in product.gallery.filter(id__in=seen)}
    position = 0
    for pk in seen:
        item = keep.get(pk)
        if not item:
            continue
        if item.position != position:
            item.position = position
            item.save(update_fields=['position'])
        position += 1
    for item in product.gallery.exclude(id__in=seen).order_by('position', 'id'):
        if item.position != position:
            item.position = position
            item.save(update_fields=['position'])
        position += 1
    sync_main_image(product)
