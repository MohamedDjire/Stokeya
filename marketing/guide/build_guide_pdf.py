# -*- coding: utf-8 -*-
"""Stokeya user guide — bilingual FR / EN, large type & full-page screenshots."""
from __future__ import annotations

from pathlib import Path

from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import (
    CondPageBreak,
    Image,
    ListFlowable,
    ListItem,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parent
IMG = ROOT / 'images' / 'real'
OUT = ROOT / 'Stokeya-Guide-Utilisateur.pdf'
DESKTOPS = [
    Path.home() / 'Desktop' / 'Stokeya-Guide-FR-EN.pdf',
    Path.home() / 'Desktop' / 'Stokeya-Guide-Utilisateur-detaille.pdf',
]

TEAL = colors.HexColor('#0D9488')
NAVY = colors.HexColor('#0B1F3A')
MUTED = colors.HexColor('#64748B')
LIGHT = colors.HexColor('#F0FDFA')
SOFT = colors.HexColor('#F8FAFC')
LINE = colors.HexColor('#E2E8F0')
WHITE = colors.white
PAGE_W, PAGE_H = A4
# Near full content width (narrower margins)
COL = 18.6 * cm
# Default screenshot height — fills most of a page with text above
FIG_H = 14.5 * cm
FIG_H_TALL = 16.5 * cm


def S():
    return {
        'h1': ParagraphStyle('h1', fontName='Helvetica-Bold', fontSize=16, textColor=WHITE, leading=20),
        'h2': ParagraphStyle(
            'h2', fontName='Helvetica-Bold', fontSize=13, textColor=TEAL,
            spaceBefore=10, spaceAfter=5, leading=16,
        ),
        'body': ParagraphStyle(
            'body', fontName='Helvetica', fontSize=11.5, textColor=NAVY,
            alignment=TA_JUSTIFY, leading=15.5, spaceAfter=4,
        ),
        'en': ParagraphStyle(
            'en', fontName='Helvetica-Oblique', fontSize=11, textColor=MUTED,
            alignment=TA_JUSTIFY, leading=14.8, spaceAfter=6,
        ),
        'bullet': ParagraphStyle(
            'bullet', fontName='Helvetica', fontSize=11.2, textColor=NAVY, leading=15,
        ),
        'caption': ParagraphStyle(
            'caption', fontName='Helvetica-Oblique', fontSize=10, textColor=MUTED,
            alignment=TA_CENTER, spaceBefore=4, spaceAfter=8,
        ),
        'tip': ParagraphStyle('tip', fontName='Helvetica', fontSize=11, textColor=NAVY, leading=14.5),
        'toc': ParagraphStyle('toc', fontName='Helvetica', fontSize=12, textColor=NAVY, leading=18),
        'lab': ParagraphStyle('lab', fontName='Helvetica-Bold', fontSize=10.5, textColor=NAVY, leading=14),
        'sm': ParagraphStyle('sm', fontName='Helvetica', fontSize=10.5, textColor=NAVY, leading=14),
        'ct': ParagraphStyle(
            'ct', fontName='Helvetica-Bold', fontSize=36, textColor=WHITE,
            alignment=TA_CENTER, leading=42,
        ),
        'cs': ParagraphStyle(
            'cs', fontName='Helvetica', fontSize=14, textColor=colors.HexColor('#CCFBF1'),
            alignment=TA_CENTER, leading=18,
        ),
    }


def header_footer(canvas, doc):
    canvas.saveState()
    if doc.page > 1:
        canvas.setFillColor(TEAL)
        canvas.rect(0, PAGE_H - 6, PAGE_W, 6, fill=1, stroke=0)
        canvas.setFillColor(MUTED)
        canvas.setFont('Helvetica', 9)
        canvas.drawString(1.2 * cm, 0.7 * cm, 'Stokeya — Guide FR / EN')
        canvas.drawRightString(PAGE_W - 1.2 * cm, 0.7 * cm, str(doc.page))
        canvas.setStrokeColor(LINE)
        canvas.line(1.2 * cm, 1.05 * cm, PAGE_W - 1.2 * cm, 1.05 * cm)
    canvas.restoreState()


def banner(title_fr: str, title_en: str, st):
    t = Table([[Paragraph(
        f'{title_fr}  <font size="11" color="#99F6E4">/ {title_en}</font>', st['h1']
    )]], colWidths=[COL])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), NAVY),
        ('LEFTPADDING', (0, 0), (-1, -1), 12),
        ('RIGHTPADDING', (0, 0), (-1, -1), 12),
        ('TOPPADDING', (0, 0), (-1, -1), 10),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 10),
    ]))
    return [t, Spacer(1, 8)]


def bilingual(fr: str, en: str, st):
    return [
        Paragraph(fr, st['body']),
        Paragraph(en, st['en']),
    ]


def role_access(role_fr, role_en, access_fr, access_en, st):
    data = [[
        Paragraph(
            f'<b>Rôle / Role</b><br/>{role_fr}<br/><font color="#64748B"><i>{role_en}</i></font>',
            st['sm'],
        ),
        Paragraph(
            f'<b>Accès / Access</b><br/>{access_fr}<br/><font color="#64748B"><i>{access_en}</i></font>',
            st['sm'],
        ),
    ]]
    t = Table(data, colWidths=[COL / 2 - 2, COL / 2 - 2])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), SOFT),
        ('BOX', (0, 0), (-1, -1), 0.6, LINE),
        ('INNERGRID', (0, 0), (-1, -1), 0.4, LINE),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 8),
        ('RIGHTPADDING', (0, 0), (-1, -1), 8),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
    ]))
    return [t, Spacer(1, 6)]


def kv(rows, st):
    data = [[
        Paragraph('<b>Élément / Item</b>', st['lab']),
        Paragraph('<b>Description FR · EN</b>', st['lab']),
    ]]
    for fr_l, en_l, fr_d, en_d in rows:
        data.append([
            Paragraph(f'{fr_l}<br/><font color="#64748B"><i>{en_l}</i></font>', st['lab']),
            Paragraph(f'{fr_d}<br/><font color="#64748B"><i>{en_d}</i></font>', st['sm']),
        ])
    t = Table(data, colWidths=[5.2 * cm, COL - 5.2 * cm])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#CCFBF1')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [WHITE, SOFT]),
        ('BOX', (0, 0), (-1, -1), 0.6, LINE),
        ('INNERGRID', (0, 0), (-1, -1), 0.4, LINE),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 6),
        ('RIGHTPADDING', (0, 0), (-1, -1), 6),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
    ]))
    return [t, Spacer(1, 6)]


def steps(items, st):
    lines = [
        f'<b>{i}.</b> {fr} <font color="#64748B">· <i>{en}</i></font>'
        for i, (fr, en) in enumerate(items, 1)
    ]
    return ListFlowable(
        [
            ListItem(
                Paragraph(x, st['bullet']),
                leftIndent=4, bulletColor=TEAL, spaceBefore=1, spaceAfter=2,
            )
            for x in lines
        ],
        bulletType='bullet', start='•', leftIndent=10, bulletFontSize=10,
        spaceBefore=2, spaceAfter=6,
    )


def tip(fr: str, en: str, st):
    t = Table([[Paragraph(
        f'<b>Astuce / Tip —</b> {fr} <font color="#64748B">· <i>{en}</i></font>', st['tip']
    )]], colWidths=[COL])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), LIGHT),
        ('BOX', (0, 0), (-1, -1), 1, TEAL),
        ('LEFTPADDING', (0, 0), (-1, -1), 8),
        ('RIGHTPADDING', (0, 0), (-1, -1), 8),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
    ]))
    return [t, Spacer(1, 6)]


def fig(name: str, caption_fr: str, caption_en: str, st, max_h=FIG_H, new_page=False):
    path = IMG / name
    if not path.exists():
        return [Paragraph(f'<i>[{name}]</i>', st['caption'])]
    with PILImage.open(path) as im:
        w, h = im.size
    ratio = w / float(h)
    # Prefer full column width; only shrink if taller than max_h
    width = COL
    height = width / ratio
    if height > max_h:
        height = max_h
        width = height * ratio
    # Center narrower images
    out = []
    if new_page:
        out.append(PageBreak())
    else:
        out.append(CondPageBreak(height + 1.4 * cm))
    img = Image(str(path), width=width, height=height)
    if width < COL - 0.2 * cm:
        wrap = Table([[img]], colWidths=[COL])
        wrap.setStyle(TableStyle([('ALIGN', (0, 0), (-1, -1), 'CENTER')]))
        out.append(wrap)
    else:
        out.append(img)
    out.append(Paragraph(f'{caption_fr} / <i>{caption_en}</i>', st['caption']))
    return out


def page(
    title_fr, title_en, role_fr, role_en, access_fr, access_en, st,
    intro_fr, intro_en, elements, step_items, image, cap_fr, cap_en,
    tip_fr=None, tip_en=None, max_h=FIG_H, page_break=True,
):
    out = []
    out += banner(title_fr, title_en, st)
    out += role_access(role_fr, role_en, access_fr, access_en, st)
    out += bilingual(intro_fr, intro_en, st)
    if elements:
        out.append(Paragraph('Interface', st['h2']))
        out += kv(elements, st)
    if step_items:
        out.append(Paragraph('Étapes / Steps', st['h2']))
        out.append(steps(step_items, st))
    if tip_fr:
        out += tip(tip_fr, tip_en or '', st)
    if image:
        # Screenshot on its own visual block — large
        out += fig(image, cap_fr, cap_en, st, max_h=max_h, new_page=True)
    if page_break:
        out.append(PageBreak())
    return out


def build():
    st = S()
    story = []

    cover = Table([
        [Paragraph('STOKEYA', st['ct'])],
        [Paragraph('Guide utilisateur · User guide  (FR / EN)', st['cs'])],
        [Paragraph(
            '<font color="#E2E8F0" size="12">Court · clair · bilingue<br/>Short · clear · bilingual</font>',
            ParagraphStyle('cx', alignment=TA_CENTER, leading=16),
        )],
        [Paragraph(
            '<font color="#5EEAD4" size="13"><b>stokeya.com</b></font>',
            ParagraphStyle('cy', alignment=TA_CENTER),
        )],
    ], colWidths=[COL])
    cover.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), NAVY),
        ('TOPPADDING', (0, 0), (-1, -1), 18),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 18),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
    ]))
    story.append(cover)
    story.append(Spacer(1, 14))
    story += bilingual(
        'Ce guide résume chaque écran : rôle, accès, boutons principaux et étapes. '
        'Le texte anglais suit chaque bloc français. Les captures occupent toute la page suivante.',
        'This guide summarizes each screen: purpose, how to open it, key controls, and steps. '
        'English follows each French block. Screenshots fill the following page.',
        st,
    )
    story.append(Paragraph('Sommaire / Contents', st['h2']))
    toc = [
        '1. Connexion / Login',
        '2. Tableau de bord / Dashboard',
        '3. Caisse POS / Checkout',
        '4. Historique ventes / Sales history',
        '5. Commandes boutique / Shop orders',
        '6. Catalogue / Catalog',
        '7. Sites & boutique / Sites & online shop',
        '8. Stock & mouvements / Stock & movements',
        '9. CRM & fournisseurs / CRM & suppliers',
        '10. Achats & dépenses / Purchases & expenses',
        '11. Statistiques / Reports',
        '12. Utilisateurs & préférences / Users & settings',
        '13. Abonnement / Subscription',
        '14. Boutique publique / Public shop',
        '15. Bonnes pratiques / Best practices',
    ]
    for t in toc:
        story.append(Paragraph(f'• {t}', st['toc']))
    story.append(PageBreak())

    story += page(
        '1. Connexion', 'Login',
        'Sécuriser l’accès à votre commerce.',
        'Secure access to your business account.',
        'https://stokeya.com → Connexion',
        'https://stokeya.com → Log in',
        st,
        'Saisissez e-mail et mot de passe puis cliquez sur Se connecter. '
        'Utilisez Mot de passe oublié si besoin, ou Créer un compte pour une nouvelle entreprise.',
        'Enter email and password, then Log in. Use Forgot password if needed, '
        'or Create an account for a new business.',
        [
            ('E-mail', 'Email', 'Identifiant du compte', 'Account login'),
            ('Mot de passe', 'Password', 'Secret du compte (icône œil = afficher)', 'Account secret (eye icon = show)'),
            ('Se souvenir de moi', 'Remember me', 'Garde la session ouverte', 'Keeps you signed in'),
            ('Se connecter', 'Log in', 'Ouvre l’application', 'Opens the app'),
        ],
        [
            ('Saisir e-mail + mot de passe', 'Enter email + password'),
            ('Cliquer Se connecter', 'Click Log in'),
        ],
        'login.jpg', 'Figure 1 — Connexion', 'Login screen',
        'Chrome ou Edge à jour.', 'Use an up-to-date Chrome or Edge.',
        max_h=FIG_H_TALL,
    )

    story += page(
        '2. Tableau de bord', 'Dashboard',
        'Voir l’activité du jour et les alertes en un coup d’œil.',
        'See today’s activity and alerts at a glance.',
        'Menu Principal → Tableau de bord',
        'Main menu → Dashboard',
        st,
        'KPI (CA, ventes, produits), raccourcis Caisse / Stock, résumé des sites. La cloche montre les notifications.',
        'KPIs (sales, products), shortcuts to POS / Stock, site summary. The bell shows notifications.',
        [
            ('CA aujourd’hui / mois', 'Today / month revenue', 'Chiffre d’affaires', 'Sales totals'),
            ('Ventes du jour', 'Sales today', 'Nombre de tickets', 'Ticket count'),
            ('Ouvrir la caisse', 'Open POS', 'Raccourci vente', 'Checkout shortcut'),
            ('Cloche', 'Bell', 'Alertes stock, commandes, abonnement', 'Stock, orders, billing alerts'),
        ],
        [
            ('Lire les indicateurs', 'Check KPIs'),
            ('Traiter les alertes si besoin', 'Handle alerts if any'),
            ('Ouvrir la caisse pour vendre', 'Open POS to sell'),
        ],
        'dashboard.png', 'Figure 2 — Tableau de bord', 'Dashboard',
    )

    story += page(
        '3. Caisse (POS)', 'Point of sale',
        'Encaisser en magasin : scan, panier, paiement.',
        'In-store checkout: scan, cart, payment.',
        'Ventes → Caisse (POS)',
        'Sales → POS',
        st,
        'Ajoutez des articles par scan ou clic. Vérifiez la boutique, le client (si crédit), '
        'le mode de paiement, puis Encaisser. Total et bouton restent visibles.',
        'Add items by scan or tap. Check store, customer (if credit), payment method, then Charge. '
        'Total and button stay visible.',
        [
            ('Recherche / scan', 'Search / scan', 'Code-barres USB, caméra ou nom', 'USB barcode, camera, or name'),
            ('Boutique', 'Store', 'Point de vente de la vente', 'Outlet for this sale'),
            ('Client', 'Customer', 'Optionnel sauf crédit', 'Optional unless credit'),
            ('Mode de paiement', 'Payment method', 'Espèces, Mobile Money, carte, crédit', 'Cash, mobile money, card, credit'),
            ('Encaisser', 'Charge', 'Valide la vente et le stock', 'Confirms sale and stock'),
        ],
        [
            ('Choisir la boutique', 'Select store'),
            ('Ajouter les produits', 'Add products'),
            ('Choisir le paiement', 'Choose payment'),
            ('Appuyer sur Encaisser', 'Tap Charge'),
        ],
        'pos.png', 'Figure 3 — Caisse', 'POS',
        'Mobile : faites défiler le panier vers le haut pour boutique / client / paiement.',
        'Mobile: scroll the cart up for store / customer / payment.',
        max_h=FIG_H_TALL,
    )

    story += page(
        '4. Historique des ventes', 'Sales history',
        'Retrouver et consulter les tickets déjà encaissés.',
        'Find and review past tickets.',
        'Ventes → Historique ventes',
        'Sales → Sales history',
        st,
        'Liste des ventes : référence, date, boutique, client, vendeur, total, statut. Cliquez Détail pour le ticket.',
        'Sales list: reference, date, store, customer, cashier, total, status. Tap Detail for the ticket.',
        [
            ('Recherche', 'Search', 'Par référence de ticket', 'By ticket reference'),
            ('Détail', 'Detail', 'Lignes et paiement', 'Lines and payment'),
        ],
        [
            ('Rechercher ou ouvrir une ligne', 'Search or open a row'),
            ('Consulter / imprimer si autorisé', 'Review / print if allowed'),
        ],
        'sales.png', 'Figure 4 — Historique', 'Sales history',
    )

    story += page(
        '5. Commandes boutique', 'Shop orders',
        'Traiter les commandes de la boutique en ligne (pas une vente caisse directe).',
        'Process online shop orders (not a direct POS sale).',
        'Ventes → Commandes boutique',
        'Sales → Shop orders',
        st,
        'Cycle : reçue → validée → préparation → prête → livrée. Stock réservé à la préparation, '
        'sorti à la livraison. La vente est créée à la livraison — ne pas re-saisir à la caisse.',
        'Flow: received → validated → prep → ready → delivered. Stock reserved on prep, deducted on delivery. '
        'Sale is created on delivery — do not re-enter in POS.',
        [
            ('Statut', 'Status', 'Étape du cycle', 'Stage in the flow'),
            ('N° commande', 'Order no.', 'Référence client', 'Customer reference'),
            ('Paiement', 'Payment', 'Payé / en attente', 'Paid / pending'),
        ],
        [
            ('Ouvrir la commande', 'Open the order'),
            ('Avancer le statut jusqu’à livrée', 'Move status until delivered'),
        ],
        'orders.png', 'Figure 5 — Commandes', 'Shop orders',
    )

    # 6 catalogue
    story += banner('6. Catalogue', 'Categories & labels', st)
    story += role_access(
        'Classer les produits et imprimer des étiquettes.',
        'Organize products and print labels.',
        'Catalogue → Catégories & tags / Étiquettes (Produits pour créer les articles).',
        'Catalog → Categories & tags / Labels (Products to create items).',
        st,
    )
    story += bilingual(
        'Catégories = arborescence (ex. Boissons → Alcools). Étiquettes = file d’impression prix / code-barres.',
        'Categories = tree structure. Labels = print queue for price / barcode stickers.',
        st,
    )
    story += kv([
        ('+ Nouvelle catégorie', 'New category', 'Nom + parent optionnel', 'Name + optional parent'),
        ('Produit / Quantité', 'Product / Qty', 'Prépare l’étiquette', 'Prepares the label'),
        ('Imprimer (n)', 'Print (n)', 'Imprime n étiquettes', 'Prints n labels'),
    ], st)
    story.append(steps([
        ('Créer / classer les produits', 'Create / classify products'),
        ('Ajouter à la file d’étiquettes puis Imprimer', 'Queue labels then Print'),
    ], st))
    story += fig('categories.png', 'Figure 6 — Catégories', 'Categories', st, max_h=FIG_H_TALL, new_page=True)
    story += fig('labels.png', 'Figure 7 — Étiquettes', 'Labels', st, max_h=FIG_H_TALL, new_page=True)
    story.append(PageBreak())

    # 7 sites
    story += banner('7. Sites & boutique en ligne', 'Sites & online shop', st)
    story += role_access(
        'Gérer siège, PDV, entrepôts et publier la boutique.',
        'Manage HQ, outlets, warehouses and publish the shop.',
        'Stock → Sites & boutique',
        'Stock → Sites & shop',
        st,
    )
    story += bilingual(
        'Onglets : Boutique principale, Points de vente, Entrepôts, Boutique en ligne, Emplacements. '
        'Le siège ne se supprime pas ; les commandes en ligne partent de son stock.',
        'Tabs: Main store, Outlets, Warehouses, Online shop, Locations. HQ cannot be deleted; online orders use its stock.',
        st,
    )
    story += kv([
        ('Boutique principale', 'Main store', 'Siège + stock POS', 'HQ + POS stock'),
        ('Lien /shop ou /s/', 'Shop link', 'URL client à partager', 'Customer URL to share'),
        ('Activée / couleurs / contact', 'Enabled / colors / contact', 'Apparence et WhatsApp', 'Look & WhatsApp'),
    ], st)
    story.append(steps([
        ('Configurer le siège', 'Set up HQ'),
        ('Activer la boutique et copier le lien', 'Enable shop and copy the link'),
    ], st))
    story += fig('sites.png', 'Figure 8 — Siège', 'HQ', st, max_h=FIG_H_TALL, new_page=True)
    story += fig('online-shop-config.png', 'Figure 9 — Boutique en ligne', 'Online shop settings', st, max_h=FIG_H_TALL, new_page=True)
    story.append(PageBreak())

    # 8 stock
    story += banner('8. Stock & mouvements', 'Stock & movements', st)
    story += role_access(
        'Quantités, alertes, scan, transferts, lots, demandes d’appro.',
        'Quantities, alerts, scan, transfers, lots, replenishment requests.',
        'Menu Stock',
        'Stock menu',
        st,
    )
    story += bilingual(
        'Stock : entrées/sorties, alertes, valeur. Scan : code-barres rapide. '
        'Transferts : siège/entrepôt ↔ sites (pas PDV↔PDV). Traçabilité : lots. '
        'Demandes : alerte caissier → transfert → réception.',
        'Stock: in/out, alerts, value. Scan: fast barcode. Transfers: HQ/warehouse ↔ sites '
        '(no outlet↔outlet). Traceability: lots. Requests: cashier alert → transfer → receive.',
        st,
    )
    story += kv([
        ('+ Ajouter / − Retirer', 'Add / Remove', 'Entrée ou sortie', 'Stock in or out'),
        ('Alertes', 'Alerts', 'Stock faible / rupture', 'Low / out of stock'),
        ('Nouveau transfert', 'New transfer', 'Réserver → expédier → recevoir', 'Reserve → ship → receive'),
        ('+ Nouvelle demande', 'New request', 'Réassort point de vente', 'Outlet replenishment'),
    ], st)
    story += fig('stock.png', 'Figure 10 — Stock', 'Stock', st, max_h=FIG_H_TALL, new_page=True)
    story += fig('scan.png', 'Figure 11 — Scan', 'Scan', st, max_h=FIG_H_TALL, new_page=True)
    story += fig('transfers.png', 'Figure 12 — Transferts', 'Transfers', st, max_h=FIG_H_TALL, new_page=True)
    story += fig('requests.png', 'Figure 13 — Demandes d’appro', 'Supply requests', st, max_h=FIG_H_TALL, new_page=True)
    story.append(PageBreak())

    # 9 CRM
    story += banner('9. CRM & fournisseurs', 'CRM & suppliers', st)
    story += role_access(
        'Fiches clients (fidélité, crédit) et fournisseurs.',
        'Customer profiles (loyalty, credit) and suppliers.',
        'Relations → CRM Clients / Fournisseurs',
        'Relations → CRM / Suppliers',
        st,
    )
    story += bilingual(
        'KPI clients + liste. Créez le client avant une vente à crédit. Fournisseurs pour rattacher les achats.',
        'Customer KPIs + list. Create the customer before a credit sale. Suppliers link to purchases.',
        st,
    )
    story += kv([
        ('+ Nouveau client', 'New customer', 'Fiche 360°', '360° profile'),
        ('Créances', 'Receivables', 'Dettes clients', 'Customer debts'),
        ('+ Nouveau fournisseur', 'New supplier', 'Contact achats', 'Purchase contact'),
    ], st)
    story += fig('crm.png', 'Figure 14 — CRM', 'CRM', st, max_h=FIG_H_TALL, new_page=True)
    story += fig('suppliers.png', 'Figure 15 — Fournisseurs', 'Suppliers', st, max_h=FIG_H_TALL, new_page=True)
    story.append(PageBreak())

    story += page(
        '10. Achats & dépenses', 'Purchases & expenses',
        'Acheter du stock et noter les charges.',
        'Buy stock and record expenses.',
        'Finance → Achats / Dépenses',
        'Finance → Purchases / Expenses',
        st,
        'Achats = commandes fournisseur (stock + coût). Dépenses = charges (loyer, transport…) pour les stats.',
        'Purchases = supplier orders (stock + cost). Expenses = overhead for reports.',
        [
            ('+ Nouvelle commande', 'New purchase', 'Réception fournisseur', 'Supplier receipt'),
            ('+ Nouvelle dépense', 'New expense', 'Charge hors stock', 'Non-stock cost'),
        ],
        [
            ('Créer l’achat et réceptionner', 'Create purchase and receive'),
            ('Saisir les dépenses régulièrement', 'Log expenses regularly'),
        ],
        'purchases.png', 'Figure 16 — Achats', 'Purchases',
        page_break=False,
    )
    story += fig('expenses.png', 'Figure 17 — Dépenses', 'Expenses', st, max_h=FIG_H_TALL, new_page=True)
    story.append(PageBreak())

    story += page(
        '11. Statistiques', 'Reports',
        'Mesurer CA, ventes, panier moyen, tops produits.',
        'Measure revenue, sales, average basket, top products.',
        'Analyse → Statistiques',
        'Analytics → Reports',
        st,
        'Choisissez 7 / 30 jours / année. Graphiques + export PDF/Excel. Traitez les alertes stock affichées.',
        'Pick 7 / 30 days / year. Charts + PDF/Excel export. Act on stock alerts shown.',
        [
            ('Filtres période', 'Period filters', 'Horizon d’analyse', 'Analysis window'),
            ('PDF / Excel', 'PDF / Excel', 'Export', 'Export'),
            ('Top produits', 'Top products', 'Meilleures ventes', 'Best sellers'),
        ],
        [
            ('Choisir la période', 'Choose period'),
            ('Lire KPI + graphiques', 'Read KPIs + charts'),
            ('Exporter si besoin', 'Export if needed'),
        ],
        'stats.png', 'Figure 18 — Statistiques', 'Reports',
        max_h=FIG_H_TALL,
    )

    story += banner('12. Utilisateurs & préférences', 'Users & settings', st)
    story += role_access(
        'Droits employés et réglages entreprise (langue, devise…).',
        'Staff permissions and business settings (language, currency…).',
        'Administration → Utilisateurs / Préférences',
        'Admin → Users / Preferences',
        st,
    )
    story += bilingual(
        'Rôles + rattachement (siège / PDV / caisse). Les caissiers ne gèrent pas le stock. '
        'Préférences : langue, devise, commercial, documents…',
        'Roles + assignment (HQ / outlet / register). Cashiers do not manage stock. '
        'Preferences: language, currency, commercial, documents…',
        st,
    )
    story += kv([
        ('+ Nouvel utilisateur', 'New user', 'Compte + rôle', 'Account + role'),
        ('Actif', 'Active', 'Activer / désactiver', 'Enable / disable'),
        ('Langue & devise', 'Language & currency', 'FR + FCFA, taux…', 'FR + FCFA, rates…'),
    ], st)
    story += fig('users.png', 'Figure 19 — Utilisateurs', 'Users', st, max_h=FIG_H_TALL, new_page=True)
    story += fig('preferences.png', 'Figure 20 — Préférences', 'Preferences', st, max_h=FIG_H_TALL, new_page=True)
    story.append(PageBreak())

    story += page(
        '13. Abonnement', 'Subscription',
        'Pack actuel, renouvellement 1 mois ou 1 an, historique paiements.',
        'Current plan, renew 1 month or 1 year, payment history.',
        'Administration → Abonnement',
        'Admin → Subscription',
        st,
        'Packs Starter / Business / Enterprise. Remise seulement sur l’annuel (−2 mois). '
        'Choisissez la durée puis Renouveler.',
        'Starter / Business / Enterprise. Discount only on annual (−2 months). Pick duration then Renew.',
        [
            ('Durée', 'Duration', '1 mois ou 1 an', '1 month or 1 year'),
            ('Renouveler', 'Renew', 'Ouvre le paiement', 'Opens payment'),
            ('Paiements', 'Payments', 'Historique + factures', 'History + invoices'),
        ],
        [
            ('Vérifier l’expiration', 'Check expiry'),
            ('Choisir 1 mois / 1 an', 'Choose 1 month / 1 year'),
            ('Payer et contrôler le statut', 'Pay and check status'),
        ],
        'subscription.jpg', 'Figure 21 — Abonnement', 'Subscription',
        max_h=FIG_H_TALL,
    )

    story += banner('14. Boutique publique', 'Public shop', st)
    story += role_access(
        'Les clients commandent sans compte Stokeya.',
        'Customers order without a Stokeya account.',
        'Lien /shop/… ou /s/… (Sites → Boutique en ligne)',
        'Link /shop/… or /s/… (Sites → Online shop)',
        st,
    )
    story += bilingual(
        'Catalogue, filtres, commande rapide (SKU), suivi (n° + téléphone). '
        'Fiche produit : quantité, partager, ajouter au panier.',
        'Catalog, filters, quick order (SKU), tracking (order no. + phone). '
        'Product page: qty, share, add to cart.',
        st,
    )
    story += fig('shop-public.jpg', 'Figure 22 — Catalogue public', 'Public catalog', st, max_h=FIG_H_TALL, new_page=True)
    story += fig('shop-product.jpg', 'Figure 23 — Fiche produit', 'Product page', st, max_h=FIG_H_TALL, new_page=True)
    story.append(PageBreak())

    story += banner('15. Bonnes pratiques', 'Best practices', st)
    story += bilingual(
        'Matin : tableau de bord + alertes. Journée : caisse (bonne boutique) + commandes. '
        'Semaine : stock, CRM, achats/dépenses. Mois : stats + abonnement.',
        'Morning: dashboard + alerts. Day: POS (correct store) + orders. '
        'Week: stock, CRM, purchases/expenses. Month: reports + subscription.',
        st,
    )
    story.append(Paragraph('À éviter / Avoid', st['h2']))
    story.append(steps([
        ('Re-saisir une commande boutique à la caisse', 'Re-entering a shop order in POS'),
        ('Encaisser sur la mauvaise boutique', 'Charging on the wrong store'),
        ('Crédit sans fiche client', 'Credit without a customer profile'),
    ], st))
    story.append(Paragraph('Aide / Help', st['h2']))
    story += bilingual(
        'Site stokeya.com — support en pied de page. Après paiement : vérifier Abonnement ou Historique ventes.',
        'Site stokeya.com — support in the footer. After payment: check Subscription or Sales history.',
        st,
    )
    story.append(Spacer(1, 16))
    end = Table([[Paragraph(
        '<font color="#FFFFFF"><b>Stokeya</b> — Votre commerce, sous contrôle<br/>'
        '<font size="11">Your business, under control — stokeya.com</font></font>',
        ParagraphStyle('end', alignment=TA_CENTER, leading=16),
    )]], colWidths=[COL])
    end.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), TEAL),
        ('TOPPADDING', (0, 0), (-1, -1), 16),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 16),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
    ]))
    story.append(end)

    doc = SimpleDocTemplate(
        str(OUT), pagesize=A4,
        leftMargin=1.2 * cm, rightMargin=1.2 * cm,
        topMargin=1.0 * cm, bottomMargin=1.3 * cm,
        title='Stokeya User Guide FR/EN', author='Stokeya',
    )
    doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer)
    data = OUT.read_bytes()
    for dest in DESKTOPS:
        try:
            dest.write_bytes(data)
            print('COPIED', dest.name)
        except PermissionError:
            alt = dest.with_name(dest.stem + '-new.pdf')
            alt.write_bytes(data)
            print('LOCKED', dest.name, '->', alt.name)
    print('OK', OUT.name, OUT.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    build()
