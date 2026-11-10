MAX_IMAGE_BYTES = 2 * 1024 * 1024
ALLOWED_IMAGE_CONTENT_TYPES = {
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
}
ALLOWED_IMAGE_SUFFIXES = ('.jpg', '.jpeg', '.png', '.webp', '.gif')


def validate_uploaded_image(uploaded):
    if not uploaded:
        raise ValueError('Aucune image fournie.')
    size = getattr(uploaded, 'size', 0) or 0
    if size > MAX_IMAGE_BYTES:
        raise ValueError('Image trop lourde (2 Mo maximum).')
    name = (getattr(uploaded, 'name', '') or '').lower()
    content_type = (getattr(uploaded, 'content_type', '') or '').lower()
    if name.endswith('.svg') or content_type == 'image/svg+xml':
        raise ValueError('Les fichiers SVG ne sont pas acceptés.')
    type_ok = content_type in ALLOWED_IMAGE_CONTENT_TYPES if content_type else False
    name_ok = name.endswith(ALLOWED_IMAGE_SUFFIXES)
    if content_type and not type_ok and not name_ok:
        raise ValueError('Formats acceptés : JPG, PNG ou WEBP.')
    if not content_type and not name_ok:
        raise ValueError('Formats acceptés : JPG, PNG ou WEBP.')
    return uploaded
