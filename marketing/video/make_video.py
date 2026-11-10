"""Génère la voix FR puis assemble la vidéo de présentation Stokeya."""
from __future__ import annotations

import asyncio
import subprocess
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SCRIPT = (ROOT / 'script.txt').read_text(encoding='utf-8')
AUDIO_MP3 = ROOT / 'voix.mp3'
AUDIO_WAV = ROOT / 'voix.wav'
OUT_MP4 = ROOT / 'stokeya-presentation.mp4'
SLIDES = [ROOT / f'slide-{i:02d}.jpg' for i in range(1, 6)]


def make_wav_sapi() -> Path:
    """Fallback Windows SAPI (Hortense FR)."""
    import win32com.client  # type: ignore

    speaker = win32com.client.Dispatch('SAPI.SpVoice')
    stream = win32com.client.Dispatch('SAPI.SpFileStream')
    for voice in speaker.GetVoices():
        name = voice.GetDescription()
        if 'Hortense' in name or 'French' in name or 'français' in name.lower():
            speaker.Voice = voice
            break
    stream.Open(str(AUDIO_WAV), 3)  # SSFMCreateForWrite
    speaker.AudioOutputStream = stream
    speaker.Rate = -1
    speaker.Speak(SCRIPT)
    stream.Close()
    return AUDIO_WAV


async def make_mp3_edge() -> Path:
    import edge_tts

    voice = 'fr-FR-DeniseNeural'
    communicate = edge_tts.Communicate(SCRIPT, voice, rate='-5%')
    await communicate.save(str(AUDIO_MP3))
    return AUDIO_MP3


def audio_duration_seconds(path: Path) -> float:
    if path.suffix.lower() == '.wav':
        with wave.open(str(path), 'rb') as wf:
            return wf.getnframes() / float(wf.getframerate())
    # ffprobe via imageio-ffmpeg
    import imageio_ffmpeg

    ff = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [
        ff, '-i', str(path),
        '-f', 'null', '-',
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    # Duration is in stderr: Duration: HH:MM:SS.xx
    import re

    m = re.search(r'Duration:\s*(\d+):(\d+):(\d+\.\d+)', proc.stderr or '')
    if not m:
        return 60.0
    h, mi, s = m.groups()
    return int(h) * 3600 + int(mi) * 60 + float(s)


def assemble(audio: Path) -> Path:
    import imageio_ffmpeg

    ff = imageio_ffmpeg.get_ffmpeg_exe()
    duration = audio_duration_seconds(audio)
    per = max(duration / len(SLIDES), 3.0)

    # concat demuxer with durations
    list_file = ROOT / 'slides.txt'
    lines = []
    for i, slide in enumerate(SLIDES):
        lines.append(f"file '{slide.as_posix()}'")
        # last slide gets remaining time via -t on output; set each duration
        lines.append(f'duration {per:.3f}')
    lines.append(f"file '{SLIDES[-1].as_posix()}'")  # concat quirk
    list_file.write_text('\n'.join(lines), encoding='utf-8')

    silent_video = ROOT / '_slides.mp4'
    cmd_vid = [
        ff, '-y',
        '-f', 'concat', '-safe', '0', '-i', str(list_file),
        '-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,format=yuv420p',
        '-r', '30',
        '-pix_fmt', 'yuv420p',
        str(silent_video),
    ]
    subprocess.run(cmd_vid, check=True, capture_output=True)

    cmd_mux = [
        ff, '-y',
        '-i', str(silent_video),
        '-i', str(audio),
        '-c:v', 'libx264',
        '-tune', 'stillimage',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-shortest',
        '-movflags', '+faststart',
        str(OUT_MP4),
    ]
    proc = subprocess.run(cmd_mux, capture_output=True, text=True)
    if proc.returncode != 0:
        # try without libx264 tune if fails
        print(proc.stderr[-2000:], file=sys.stderr)
        proc.check_returncode()
    silent_video.unlink(missing_ok=True)
    return OUT_MP4


def main() -> None:
    for slide in SLIDES:
        if not slide.exists():
            raise SystemExit(f'Missing slide: {slide}')

    audio: Path
    try:
        audio = asyncio.run(make_mp3_edge())
        print('VOICE edge-tts', audio)
    except Exception as exc:
        print('edge-tts failed:', exc)
        try:
            audio = make_wav_sapi()
            print('VOICE SAPI', audio)
        except Exception as exc2:
            # pure PowerShell / System.Speech fallback written separately
            raise SystemExit(f'TTS failed: {exc} / {exc2}') from exc2

    out = assemble(audio)
    print('VIDEO', out, 'size', out.stat().st_size)


if __name__ == '__main__':
    main()
