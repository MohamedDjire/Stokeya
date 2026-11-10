"""Monte la vidéo de présentation Stokeya à partir de voix-audio.txt.

Audio : si un fichier voix-perso.(mp3|wav|m4a) existe dans ce dossier, il est
utilisé et les scènes sont réparties au prorata du texte. Sinon la voix Henri
(edge-tts), à défaut Paul puis Hortense (Windows), est générée phrase par phrase (synchro exacte).

Le texte est dessiné par GDI+ (render_text.ps1) : sur ce poste, Pillow plante
sur tout caractère non ASCII.
"""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
import wave
from pathlib import Path

import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
SHOTS = ROOT.parent / 'guide' / 'images' / 'real'
WORK = ROOT / '_build'
TEXTS = WORK / 'texts'
OUT = ROOT / 'stokeya-presentation-v2.mp4'
FF = imageio_ffmpeg.get_ffmpeg_exe()
W, H, FPS = 1920, 1080, 30
NAVY = (11, 31, 58)
TEAL = (13, 148, 136)
MINT = (94, 234, 212)

# (texte prononcé, [visuels]) — visuel = ('slide', fichier) | ('shot', fichier, légende) | ('packs',)
SEGMENTS = [
    ("Vous gérez encore votre commerce avec un cahier, WhatsApp, et un peu d’Excel ? "
     "Vous vendez, mais vous ne savez jamais vraiment ce qu’il reste en stock, combien vous avez "
     "réellement gagné aujourd’hui, ni où en sont les commandes clients. "
     "Il est temps de passer à autre chose.",
     [('slide', 'slide-01.jpg')]),
    ("Stokeya, c’est la caisse, le stock, les clients et la boutique en ligne, dans une seule application. "
     "Pensée pour les commerçants d’Afrique de l’Ouest. Sur téléphone, tablette ou ordinateur. "
     "Simple à prendre en main dès le premier jour.",
     [('slide', 'slide-02.jpg')]),
    ("Imaginez Aïssatou, commerçante à Abidjan. Le matin, elle ouvre Stokeya. "
     "Son tableau de bord lui montre le chiffre d’affaires, les ventes, et les alertes stock.",
     [('shot', 'dashboard.png', 'Le matin — chiffre d’affaires, ventes, alertes')]),
    ("À la caisse, elle scanne, ajoute au panier, et encaisse. Espèces, Wave, ou Orange Money. "
     "Le stock descend tout seul. Plus d’erreur de cahier.",
     [('shot', 'pos.png', 'À la caisse — scanner, encaisser : espèces, Wave, Orange Money')]),
    ("L’après-midi, un client commande depuis le lien de sa boutique en ligne. "
     "Aïssatou reçoit la commande, la prépare, et la livre, sans tout retaper à la caisse.",
     [('shot', 'shop-public.jpg', 'Boutique en ligne — le client commande depuis votre lien', (0, 0, 1, 0.42)),
      ('shot', 'orders.png', 'Commandes — préparer, livrer, sans retaper')]),
    ("Le soir, elle regarde ses statistiques. Ce qui se vend, ce qui manque, ce qui rapporte.",
     [('shot', 'stats.png', 'Le soir — des chiffres clairs', (0.21, 0.03, 1, 0.53))]),
    ("Avec Stokeya, vous encaissez rapidement. Vous suivez votre stock en temps réel. "
     "Vous gérez vos clients, vos crédits, et vos fournisseurs. "
     "Vous vendez aussi en ligne, avec un lien à partager. Et vous gardez le contrôle de votre équipe.",
     [('shot', 'stock.png', 'Stock en temps réel'),
      ('shot', 'crm.png', 'Clients, crédits, fournisseurs', (0.205, 0.04, 1, 0.46)),
      ('shot', 'users.png', 'Votre équipe, vos accès')]),
    ("Trois packs simples. Starter, à trois mille francs par mois, pour démarrer. "
     "Business, à cinq mille francs par mois, pour multi-sites, boutique en ligne, et équipe. "
     "Enterprise, à dix mille francs par mois, pour grandir sans limite. "
     "Vous choisissez un mois, ou un an. Et sur l’annuel, vous économisez deux mois.",
     [('packs',)]),
    ("Essai gratuit, sept jours, sans engagement.",
     [('shot', 'subscription.jpg', 'Essai gratuit 7 jours — sans engagement', (0.205, 0.04, 1, 0.6))]),
    ("Rejoignez Stokeya dès aujourd’hui. Allez sur stokeya.com, créez votre compte, "
     "et mettez votre commerce sous contrôle. Stokeya. Votre commerce, sous contrôle.",
     [('slide', 'slide-05.jpg')]),
]

GAP_S = 0.35  # silence entre deux phrases (voix temporaire)


def run(cmd: list[str]) -> None:
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        print(proc.stderr[-1500:], file=sys.stderr)
        raise SystemExit('ffmpeg failed')


# ── texte (GDI+) ────────────────────────────────────────────────────────────

def _hex(color: tuple[int, int, int]) -> str:
    return '#%02x%02x%02x' % color


def _text_key(text: str, size: int, bold: bool, color) -> Path:
    h = hashlib.md5(f'{text}|{size}|{bold}|{color}'.encode('utf-8')).hexdigest()[:16]
    return TEXTS / f'{h}.png'


def prerender_texts(items: list[tuple[str, int, bool, tuple]]) -> None:
    TEXTS.mkdir(parents=True, exist_ok=True)
    jobs = []
    for text, size, bold, color in items:
        out = _text_key(text, size, bold, color)
        if not out.exists():
            jobs.append({'text': text, 'size': size, 'bold': bold, 'color': _hex(color), 'out': str(out)})
    if not jobs:
        return
    job_file = WORK / 'text-jobs.json'
    job_file.write_text(json.dumps(jobs, ensure_ascii=False), encoding='utf-8')
    subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
                    str(ROOT / 'render_text.ps1'), str(job_file)], check=True)


def text_img(text: str, size: int, bold: bool = True, color=(255, 255, 255)) -> Image.Image:
    return Image.open(_text_key(text, size, bold, color)).convert('RGBA')


def paste_text(img: Image.Image, text: str, size: int, xy, bold=True, color=(255, 255, 255),
               center: bool = False) -> Image.Image:
    t = text_img(text, size, bold, color)
    x, y = xy
    if center:
        x = int(x - t.width / 2)
    img.paste(t, (int(x), int(y)), t)
    return t


# ── visuels ─────────────────────────────────────────────────────────────────

PACKS = [
    ('Starter', '3 000 F', 'Pour démarrer'),
    ('Business', '5 000 F', 'Multi-sites · boutique · équipe'),
    ('Enterprise', '10 000 F', 'Pour grandir sans limite'),
]
PACKS_TITLE = 'Trois packs simples'
PACKS_NOTE = '1 mois ou 1 an  ·  Annuel : 2 mois offerts'
WHITE = (255, 255, 255)
SUB_LIGHT = (204, 251, 241)
SUB_DARK = (71, 85, 105)


def text_jobs() -> list[tuple[str, int, bool, tuple]]:
    jobs = [('Stokeya', 38, True, WHITE), (PACKS_TITLE, 72, True, WHITE), (PACKS_NOTE, 44, True, MINT)]
    for _, visuals in SEGMENTS:
        for spec in visuals:
            if spec[0] == 'shot':
                jobs.append((spec[2], 46, True, WHITE))
    for i, (name, price, desc) in enumerate(PACKS):
        hl = i == 1
        sub = SUB_DARK if hl else SUB_LIGHT
        jobs += [(name, 50, True, TEAL if hl else MINT), (price, 80, True, NAVY if hl else WHITE),
                 ('par mois', 34, False, sub), (desc, 32, False, sub)]
    return jobs


def background() -> Image.Image:
    grad = Image.linear_gradient('L').resize((W, H))
    return Image.composite(Image.new('RGB', (W, H), (15, 90, 90)), Image.new('RGB', (W, H), NAVY), grad)


def brand(img: Image.Image) -> None:
    paste_text(img, 'Stokeya', 38, (60, 30))
    ImageDraw.Draw(img).rectangle((62, 88, 142, 92), fill=MINT)


def shot_frame(file: str, caption: str, crop=None) -> Image.Image:
    img = background()
    brand(img)
    shot = Image.open(SHOTS / file).convert('RGB')
    if crop:
        l, t, r, b = crop
        shot = shot.crop((int(l * shot.width), int(t * shot.height), int(r * shot.width), int(b * shot.height)))
    box_w, box_h, top = 1720, 780, 120
    ratio = min(box_w / shot.width, box_h / shot.height)
    sw, sh = int(shot.width * ratio), int(shot.height * ratio)
    shot = shot.resize((sw, sh), Image.LANCZOS)
    x, y = (W - sw) // 2, top + (box_h - sh) // 2
    shadow = Image.new('RGBA', (sw + 60, sh + 60), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((30, 30, sw + 30, sh + 30), 18, fill=(0, 0, 0, 150))
    shadow = shadow.filter(ImageFilter.GaussianBlur(18))
    img.paste(shadow, (x - 30, y - 18), shadow)
    mask = Image.new('L', (sw, sh), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, sw, sh), 16, fill=255)
    img.paste(shot, (x, y), mask)
    t = text_img(caption, 46)
    bar_y = 930
    ImageDraw.Draw(img).rounded_rectangle(
        ((W - t.width) / 2 - 40, bar_y, (W + t.width) / 2 + 40, bar_y + t.height + 20), 40, fill=TEAL)
    img.paste(t, ((W - t.width) // 2, bar_y + 8), t)
    return img


def slide_frame(file: str) -> Image.Image:
    return Image.open(ROOT / file).convert('RGB').resize((W, H), Image.LANCZOS)


def packs_frame() -> Image.Image:
    img = background()
    brand(img)
    draw = ImageDraw.Draw(img)
    paste_text(img, PACKS_TITLE, 72, (W / 2, 120), center=True)
    cw, ch, gap, top = 500, 470, 60, 290
    x0 = (W - (3 * cw + 2 * gap)) // 2
    for i, (name, price, desc) in enumerate(PACKS):
        x = x0 + i * (cw + gap)
        hl = i == 1
        draw.rounded_rectangle((x, top, x + cw, top + ch), 28,
                               fill=WHITE if hl else (22, 52, 84), outline=MINT, width=4 if hl else 2)
        sub = SUB_DARK if hl else SUB_LIGHT
        cx = x + cw / 2
        paste_text(img, name, 50, (cx, top + 45), color=TEAL if hl else MINT, center=True)
        paste_text(img, price, 80, (cx, top + 140), color=NAVY if hl else WHITE, center=True)
        paste_text(img, 'par mois', 34, (cx, top + 255), bold=False, color=sub, center=True)
        paste_text(img, desc, 32, (cx, top + 350), bold=False, color=sub, center=True)
    paste_text(img, PACKS_NOTE, 44, (W / 2, 830), color=MINT, center=True)
    return img


def render_visual(spec, path: Path) -> None:
    kind = spec[0]
    if kind == 'slide':
        img = slide_frame(spec[1])
    elif kind == 'shot':
        img = shot_frame(*spec[1:])
    else:
        img = packs_frame()
    img.save(path, quality=95)


# ── audio ───────────────────────────────────────────────────────────────────

def find_user_audio() -> Path | None:
    for ext in ('wav', 'mp3', 'm4a', 'aac', 'ogg'):
        p = ROOT / f'voix-perso.{ext}'
        if p.exists():
            return p
    return None


def tts_segments() -> list[Path]:
    files = []
    ps_lines = [
        'Add-Type -AssemblyName System.Speech',
        '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
        '$v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like "fr*" } | Select-Object -First 1',
        'if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }',
        '$s.Rate = 0',
    ]
    for i, (text, _) in enumerate(SEGMENTS):
        txt = WORK / f'seg-{i:02d}.txt'
        wav = WORK / f'seg-{i:02d}.wav'
        txt.write_text(text, encoding='utf-8')
        ps_lines += [
            f'$s.SetOutputToWaveFile("{wav}")',
            f'$s.Speak([IO.File]::ReadAllText("{txt}", [Text.Encoding]::UTF8))',
        ]
        files.append(wav)
    ps_lines.append('$s.Dispose()')
    ps = WORK / 'tts.ps1'
    ps.write_text('\n'.join(ps_lines), encoding='utf-8-sig')
    subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', str(ps)], check=True)
    return files


EDGE_VOICE = 'fr-FR-HenriNeural'


def edge_segments() -> list[Path]:
    """Voix neuronale Microsoft (en ligne). Extensions C désactivées : elles plantent sur ce poste."""
    import asyncio
    import os
    for lib in ('AIOHTTP', 'YARL', 'MULTIDICT', 'PROPCACHE', 'FROZENLIST'):
        os.environ[f'{lib}_NO_EXTENSIONS'] = '1'
    create_task = asyncio.create_task
    asyncio.create_task = lambda coro, **kw: create_task(coro, **{k: v for k, v in kw.items() if k != 'eager_start'})
    import edge_tts

    async def synth(text: str, out: Path) -> None:
        await edge_tts.Communicate(text, EDGE_VOICE, rate='-4%').save(str(out))

    files = []
    for i, (text, _) in enumerate(SEGMENTS):
        mp3 = WORK / f'henri-{i:02d}.mp3'
        wav = WORK / f'henri-{i:02d}.wav'
        asyncio.run(synth(text, mp3))
        run([FF, '-y', '-i', str(mp3), '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', str(wav)])
        files.append(wav)
    return files


def onecore_segments(voice: str = 'Paul') -> list[Path]:
    """Voix Windows « OneCore » (Paul, Julie…), invisibles pour System.Speech."""
    jobs, files = [], []
    for i, (text, _) in enumerate(SEGMENTS):
        wav = WORK / f'{voice.lower()}-{i:02d}.wav'
        jobs.append({'text': text, 'out': str(wav)})
        files.append(wav)
    job_file = WORK / 'onecore-jobs.json'
    job_file.write_text(json.dumps(jobs, ensure_ascii=False), encoding='utf-8')
    subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
                    str(ROOT / 'tts_onecore.ps1'), str(job_file), voice], check=True)
    return files


def wav_seconds(path: Path) -> float:
    with wave.open(str(path), 'rb') as wf:
        return wf.getnframes() / float(wf.getframerate())


def concat_wavs(files: list[Path], out: Path) -> list[float]:
    durations = []
    with wave.open(str(files[0]), 'rb') as first:
        params = first.getparams()
    gap = b'\x00' * int(params.framerate * GAP_S) * params.sampwidth * params.nchannels
    with wave.open(str(out), 'wb') as dst:
        dst.setparams(params)
        for f in files:
            with wave.open(str(f), 'rb') as src:
                dst.writeframes(src.readframes(src.getnframes()))
            dst.writeframes(gap)
            durations.append(wav_seconds(f) + GAP_S)
    return durations


def media_seconds(path: Path) -> float:
    proc = subprocess.run([FF, '-i', str(path)], capture_output=True, text=True)
    m = re.search(r'Duration:\s*(\d+):(\d+):(\d+\.\d+)', proc.stderr or '')
    if not m:
        raise SystemExit(f'Durée illisible : {path}')
    h, mi, s = m.groups()
    return int(h) * 3600 + int(mi) * 60 + float(s)


# ── montage ─────────────────────────────────────────────────────────────────

def make_clip(image: Path, seconds: float, out: Path) -> None:
    frames = max(int(round(seconds * FPS)), FPS)
    fade = min(0.45, seconds / 4)
    vf = (
        f'scale={W * 2}:{H * 2},'
        f"zoompan=z='min(zoom+0.00035,1.06)':d={frames}:"
        f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={W}x{H}:fps={FPS},"
        f'fade=t=in:st=0:d={fade:.2f},fade=t=out:st={frames / FPS - fade:.2f}:d={fade:.2f},'
        'format=yuv420p'
    )
    run([FF, '-y', '-i', str(image), '-vf', vf, '-frames:v', str(frames),
         '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', str(out)])


def main() -> None:
    WORK.mkdir(exist_ok=True)
    prerender_texts(text_jobs())

    user_audio = find_user_audio()
    if user_audio:
        audio = user_audio
        total = media_seconds(audio)
        weights = [len(t) for t, _ in SEGMENTS]
        durations = [total * w / sum(weights) for w in weights]
        print('AUDIO perso', audio.name, f'{total:.1f}s')
    else:
        segs = None
        for label, make in ((f'Henri ({EDGE_VOICE})', edge_segments),
                            ('Paul (Windows)', onecore_segments),
                            ('Hortense (Windows)', tts_segments)):
            try:
                segs = make()
                break
            except Exception as exc:
                print(label, 'indisponible :', str(exc)[:120], flush=True)
        audio = WORK / 'voix-temp.wav'
        durations = concat_wavs(segs, audio)
        print('AUDIO', label, f'{sum(durations):.1f}s', flush=True)

    clips = []
    n = 0
    for (_, visuals), seg_s in zip(SEGMENTS, durations):
        per = seg_s / len(visuals)
        for spec in visuals:
            img = WORK / f'frame-{n:02d}.jpg'
            clip = WORK / f'clip-{n:02d}.mp4'
            render_visual(spec, img)
            make_clip(img, per, clip)
            clips.append(clip)
            print('CLIP', n, spec[0], spec[1] if len(spec) > 1 else '', f'{per:.1f}s', flush=True)
            n += 1

    listing = WORK / 'clips.txt'
    listing.write_text('\n'.join(f"file '{c.as_posix()}'" for c in clips), encoding='utf-8')
    silent = WORK / 'video-muette.mp4'
    run([FF, '-y', '-f', 'concat', '-safe', '0', '-i', str(listing), '-c', 'copy', str(silent)])
    run([FF, '-y', '-i', str(silent), '-i', str(audio), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
         '-shortest', '-movflags', '+faststart', str(OUT)])
    print('VIDEO', OUT, f'{OUT.stat().st_size // 1024} KB', f'{media_seconds(OUT):.1f}s')


if __name__ == '__main__':
    main()
