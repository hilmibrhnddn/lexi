"""Record one book as a single audio file: audio/<id>-<ver>.m4a, plus its timings in content/books/audio.json.

    .cache/voice/venv/bin/python tools/record_book.py <id>

Needs tools/voice-requirements.txt, ffmpeg, and the two voice model files in .cache/voice/ (see README.md).
Each spoken sentence is kept in .cache/voice/clips/, so recording again after a small correction is quick.
"""
import hashlib
import json
import re
import subprocess
import sys
from array import array
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.cache' / 'voice'
VOICE = 'af_heart'
SAMPLE_RATE = 24000
START_SPEED = 0.85
SLOWEST, MIDDLE, FASTEST = 155, 165, 175
LOUDNESS, PEAK = -16, -1.5


def assemble(parts, synth, sr):
    """Join the spoken parts and their pauses. Returns the samples and, per idea, when it and each sentence start."""
    samples = array('f')
    ideas = {}
    for p in parts:
        now = round(len(samples) / sr, 3)
        idea = ideas.setdefault(p['idea'], {'start': now, 'at': []})
        if p['kind'] == 'sentence':
            idea['at'].append(now)
        samples.extend(synth(p['text']))
        samples.extend(array('f', bytes(4 * round(p['gap'] * sr))))
    return samples, ideas


def words_per_minute(parts, seconds):
    return sum(len(p['text'].split()) for p in parts) / seconds * 60


def next_speed(speed, wpm):
    """The same speed if the pace is right, or one that brings the book to the middle of the range."""
    return speed if SLOWEST <= wpm <= FASTEST else round(speed * MIDDLE / wpm, 3)


def outdated(names, book_id, ver):
    return [n for n in names if re.fullmatch(re.escape(book_id) + r'-[0-9a-f]{8}\.m4a', n) and n != f'{book_id}-{ver}.m4a']


def make_synth(speed):
    import numpy as np
    from kokoro_onnx import Kokoro
    kokoro = None
    clips = CACHE / 'clips'
    clips.mkdir(parents=True, exist_ok=True)

    def synth(text):
        nonlocal kokoro
        clip = clips / (hashlib.sha256(f'{VOICE}|{speed}|{text}'.encode()).hexdigest()[:24] + '.npy')
        if not clip.exists():
            kokoro = kokoro or Kokoro(str(CACHE / 'kokoro-v1.0.onnx'), str(CACHE / 'voices-v1.0.bin'))
            sound, sr = kokoro.create(text, voice=VOICE, speed=speed, lang='en-us')
            if sr != SAMPLE_RATE:
                raise SystemExit(f'the voice speaks at {sr} Hz, not {SAMPLE_RATE}')
            np.save(clip, sound.astype(np.float32))
        return np.load(clip).tolist()
    return synth


def loudness(path, tail=':print_format=json'):
    """ffmpeg's loudness measurement of a file."""
    out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-af',
                          f'loudnorm=I={LOUDNESS}:TP=-2:LRA=11{tail}', '-f', 'null', '-'],
                         capture_output=True, text=True, check=True).stderr
    return json.loads(out[out.rindex('{'):out.rindex('}') + 1])


def encode(wav, target):
    m = loudness(wav)
    # The second pass only turns the volume up or down, so every timing stays where it was.
    fix = (f"loudnorm=I={LOUDNESS}:TP=-2:LRA=11:linear=true:measured_I={m['input_i']}:measured_TP={m['input_tp']}"
           f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}")
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', str(wav), '-af', fix, '-ar', str(SAMPLE_RATE),
                    '-ac', '1', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', '-map_metadata', '-1', str(target)], check=True)


def duration(path):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)],
                                capture_output=True, text=True, check=True).stdout)


def main(book_id):
    import soundfile as sf
    script = json.loads(subprocess.run(['node', 'tools/build_books.mjs', '--script', book_id],
                                       cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    parts, ver = script['parts'], script['ver']
    speed = START_SPEED
    for _ in range(3):
        samples, ideas = assemble(parts, make_synth(speed), SAMPLE_RATE)
        wpm = words_per_minute(parts, len(samples) / SAMPLE_RATE)
        better = next_speed(speed, wpm)
        print(f'speed {speed}: {wpm:.0f} words a minute', flush=True)
        if better == speed:
            break
        speed = better
    else:
        raise SystemExit('could not reach 155 to 175 words a minute')

    wav = CACHE / f'{book_id}.wav'
    sf.write(wav, samples, SAMPLE_RATE)
    audio = ROOT / 'audio'
    audio.mkdir(exist_ok=True)
    target = audio / f'{book_id}-{ver}.m4a'
    encode(wav, target)
    seconds = duration(target)
    if abs(seconds - len(samples) / SAMPLE_RATE) > 0.2:
        raise SystemExit('the encoded file has a different length')
    after = loudness(target)
    if float(after['input_tp']) > PEAK:
        raise SystemExit(f"peak is {after['input_tp']} dB")

    for name in outdated([f.name for f in audio.iterdir()], book_id, ver):
        (audio / name).unlink()
    index = ROOT / 'content' / 'books' / 'audio.json'
    known = json.loads(index.read_text())
    known[book_id] = {'file': f'audio/{target.name}', 'ver': ver, 'sec': round(seconds, 1), 'bytes': target.stat().st_size, 'ideas': ideas}
    lines = [f'  {json.dumps(k)}: {json.dumps(known[k])}' for k in sorted(known)]
    index.write_text('{\n' + ',\n'.join(lines) + '\n}\n')
    print(f"{target.name}: {seconds / 60:.1f} min, {target.stat().st_size / 1e6:.1f} MB, "
          f"{wpm:.0f} words a minute, {after['input_i']} LUFS, peak {after['input_tp']} dB")


if __name__ == '__main__':
    if len(sys.argv) != 2 or not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', sys.argv[1]):
        raise SystemExit(__doc__)
    main(sys.argv[1])
