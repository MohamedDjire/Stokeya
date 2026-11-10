"""Unités et catégories par défaut pour chaque entreprise."""

from categories.models import Category
from units.models import Unit

DEFAULT_UNITS = [
    ('Unité', 'U'),
    ('Pièce', 'pce'),
    ('Carton', 'ctn'),
    ('Paquet', 'pqt'),
    ('Sac', 'sac'),
    ('Bouteille', 'btl'),
    ('Bidon', 'bdn'),
    ('Pot', 'pot'),
    ('Boîte', 'bte'),
    ('Palette', 'pal'),
    ('Pack', 'pack'),
    ('Lot', 'lot'),
    ('Rouleau', 'rll'),
    ('Tube', 'tube'),
    ('Flacon', 'flc'),
    ('Canette', 'can'),
    ('Caisse', 'cai'),
    ('Ballot', 'bal'),
    ('Fût', 'fut'),
    ('Bobine', 'bob'),
]

# Arbre : nom parent -> liste d'enfants
DEFAULT_CATEGORY_TREE = {
    'Alimentation': ['Riz', 'Huile', 'Farine', 'Sucre', 'Conserves'],
    'Boissons': ['Eau', 'Jus', 'Boissons gazeuses', 'Énergisants', 'Alcools'],
    'Hygiène': ['Savons', 'Dentifrices', 'Shampoings', 'Déodorants'],
    'Cosmétiques': ['Maquillage', 'Parfums', 'Crèmes'],
    'Électronique': ['Téléphones', 'Accessoires', 'Ordinateurs', 'Télévisions'],
    'Quincaillerie': ['Outils', 'Peinture', 'Électricité'],
    'Bureautique': ['Papier', 'Stylos', 'Imprimantes'],
    'Textile': ['Hommes', 'Femmes', 'Enfants'],
    'Mode & chaussures': [
        'Vêtements', 'Sandales', 'Baskets', 'Chaussures',
        'T-shirts', 'Pagnes', 'Jeans', 'Sacs', 'Casquettes', 'Tongs',
    ],
    'Médicaments': ['Analgésiques', 'Antibiotiques', 'Vitamines'],
    'Pièces automobiles': ['Moteur', 'Pneus', 'Batteries'],
}

DEFAULT_BRANDS = [
    'Nike', 'Adidas', 'Puma', 'Reebok', 'New Balance', 'Lacoste',
    'Samsung', 'Apple', 'Tecno', 'Infinix', 'Xiaomi', 'Huawei',
    'LG', 'Sony', 'Hisense',
    'Nestlé', 'Coca-Cola', 'Pepsi',
    'Nivea', 'Dove', "L'Oréal",
]


def seed_company_units(company):
    created = 0
    for name, abbreviation in DEFAULT_UNITS:
        _, was_created = Unit.objects.get_or_create(
            company=company,
            name=name,
            defaults={'abbreviation': abbreviation},
        )
        if was_created:
            created += 1
    return created


def _ensure_named_category(company, name, parent=None):
    existing = Category.objects.filter(company=company, name__iexact=name).first()
    if existing:
        if not existing.is_active:
            existing.is_active = True
            existing.save(update_fields=['is_active'])
        return existing, False
    return Category.objects.create(
        company=company, name=name[:200], parent=parent, is_active=True,
    ), True


def seed_company_categories(company):
    created = 0
    for parent_name, children in DEFAULT_CATEGORY_TREE.items():
        parent, parent_created = _ensure_named_category(company, parent_name, parent=None)
        if parent_created:
            created += 1
        for child_name in children:
            _, child_created = _ensure_named_category(company, child_name, parent=parent)
            if child_created:
                created += 1
    return created


def seed_company_brands(company):
    from brands.models import Brand
    created = 0
    for name in DEFAULT_BRANDS:
        existing = Brand.objects.filter(company=company, name__iexact=name).first()
        if existing:
            if not existing.is_active:
                existing.is_active = True
                existing.save(update_fields=['is_active'])
            continue
        Brand.objects.create(company=company, name=name, is_active=True)
        created += 1
    return created


def seed_company_catalog(company):
    """Crée les unités, catégories et marques catalogue pour une entreprise (idempotent)."""
    return {
        'units': seed_company_units(company),
        'categories': seed_company_categories(company),
        'brands': seed_company_brands(company),
    }


def resolve_product_category(company, name=None):
    """Crée ou réutilise une catégorie saisie par le commerçant."""
    label = (name or '').strip()
    if not company or not label:
        return None
    existing = Category.objects.filter(company=company, name__iexact=label).first()
    if existing:
        if not existing.is_active:
            existing.is_active = True
            existing.save(update_fields=['is_active'])
        return existing
    return Category.objects.create(company=company, name=label[:200], is_active=True)


def resolve_product_brand(company, name=None):
    """Crée ou réutilise une marque saisie par le commerçant."""
    label = (name or '').strip()
    if not company or not label:
        return None
    from brands.models import Brand
    existing = Brand.objects.filter(company=company, name__iexact=label).first()
    if existing:
        if not existing.is_active:
            existing.is_active = True
            existing.save(update_fields=['is_active'])
        return existing
    return Brand.objects.create(company=company, name=label[:200], is_active=True)


def resolve_product_unit(company, name=None):
    """Unité saisie, dernière connue, ou Pièce par défaut."""
    if company is None:
        raise ValueError('Entreprise requise pour l’unité.')
    seed_company_units(company)
    label = (name or '').strip()
    if label:
        unit = Unit.objects.filter(company=company, name__iexact=label).first()
        if unit:
            return unit
        return Unit.objects.create(
            company=company,
            name=label[:50],
            abbreviation=label[:10],
        )
    return (
        Unit.objects.filter(company=company, name__iexact='Pièce').first()
        or Unit.objects.filter(company=company, name__iexact='Unité').first()
        or Unit.objects.filter(company=company).order_by('id').first()
    )
