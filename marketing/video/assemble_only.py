"""Assemble slides + voix.wav -> stokeya-presentation.mp4 (sans edge-tts)."""
from __future__ import annotations

import re
import subprocess
import wave
from pathlib import Path

import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent
AUDIO = ROOT / 'voix.wav'
OUT = ROOT / 'stokeya-presentation.mp4'
SLIDES = [ROOT / f'slide-{i:02d}.jpg' for i in range(1, 6)]
FF = imageio_ffmpeg.get_ffmpeg_exe()


def duration_seconds(path: Path) -> float:
    with wave.open(str(path), 'rb') as wf:
        return wf.getnframes() / float(wf.getframerate())


def main() -> None:
    for slide in SLIDES:
        assert slide.exists(), slide
    assert AUDIO.exists(), AUDIO

    dur = duration_seconds(AUDIO)
    per = max(dur / len(SLIDES), 3.0)
    print(f'audio={dur:.1f}s per_slide={per:.1f}s ffmpeg={FF}')

    list_file = ROOT / 'slides.txt'
    lines: list[str] = []
    for slide in SLIDES:
        lines.append(f"file '{slide.as_posix()}'")
        lines.append(f'duration {per:.3f}')
    lines.append(f"file '{SLIDES[-1].as_posix()}'")
    list_file.write_text('\n'.join(lines), encoding='utf-8')

    silent = ROOT / '_slides.mp4'
    cmd_vid = [
        FF, '-y',
        '-f', 'concat', '-safe', '0', '-i', str(list_file),
        '-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease,'
               'pad=1920:1080:(ow-iw)/2:(oh-ih)/2,format=yuv420p',
        '-r', '30',
        '-pix_fmt', 'yuv420p',
        str(silent),
    ]
    proc = subprocess.run(cmd_vid, capture_output=True, text=True)
    if proc.returncode != 0:
        raise SystemExit(proc.stderr[-3000:])

    cmd_mux = [
        FF, '-y',
        '-i', str(silent),
        '-i', str(AUDIO),
        '-c:v', 'libx264',
        '-tune', 'stillimage',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-shortest',
        '-movflags', '+faststart',
        str(OUT),
    ]
    proc = subprocess.run(cmd_mux, capture_output=True, text=True)
    if proc.returncode != 0:
        raise SystemExit(proc.stderr[-3000:])

    silent.unlink(missing_ok=True)
    print('OK', OUT, OUT.stat().st_size)


if __name__ == '__main__':
    main()
