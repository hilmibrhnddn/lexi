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
START_SPEED = 0.822
SLOWEST, MIDDLE, FASTEST = 155, 165, 175
LOUDNESS, PEAK = -16, -1.5
NOISE = -9
BITRATES = (56, 58, 60)  # in kbps; the next one is used when the encoder adds a click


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


def next_speed(tried):
    """The last speed if its pace was right, or a new one that aims for the middle of the range.

    tried: [(speed, words a minute), ...], latest last. The voice slows down more than its speed says,
    so once there is a try on each side, the next one goes between them.
    """
    speed, wpm = tried[-1]
    if SLOWEST <= wpm <= FASTEST:
        return speed
    slow = max((t for t in tried if t[1] < MIDDLE), key=lambda t: t[1], default=None)
    fast = min((t for t in tried if t[1] > MIDDLE), key=lambda t: t[1], default=None)
    if slow and fast:
        return round(slow[0] + (fast[0] - slow[0]) * (MIDDLE - slow[1]) / (fast[1] - slow[1]), 3)
    return round(speed * MIDDLE / wpm, 3)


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


def limited(wav):
    return Path(wav).with_suffix('.limited.wav')


def encode(wav, target, kbps=BITRATES[0]):
    """Writes the m4a at LOUDNESS with its peaks held below PEAK. Every timing stays where it was."""
    gain, ceiling = LOUDNESS - float(loudness(wav)['input_i']), PEAK - 2
    run = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i']
    for _ in range(4):
        # The voice is soft with a few sharp peaks, so turning it up needs a limiter. AAC adds a little
        # to the peaks again, so the finished file is measured and the settings corrected.
        limit = f'alimiter=limit={10 ** (ceiling / 20):.4f}:level=false:attack=2:release=60:latency=true'
        subprocess.run([*run, str(wav), '-af', f'volume={gain:.2f}dB,aresample=96000,{limit},aresample={SAMPLE_RATE}',
                        '-ac', '1', str(limited(wav))], check=True)
        # At 24 kHz, or with noise substitution, ffmpeg's encoder adds short bursts of noise to this voice.
        subprocess.run([*run, str(limited(wav)), '-ar', '44100', '-c:a', 'aac', '-aac_coder', 'fast', '-aac_pns', '0', '-aac_tns', '0',
                        '-b:a', f'{kbps}k', '-movflags', '+faststart', '-map_metadata', '-1', str(target)], check=True)
        after = loudness(target)
        short, over = LOUDNESS - float(after['input_i']), float(after['input_tp']) - PEAK
        if abs(short) <= 0.3 and over <= 0:
            break
        gain, ceiling = gain + short, ceiling - (over + 0.2 if over > 0 else 0)


def added_noise(before, after):
    """The loudest moment, in dB, of what is left when one file is taken away from the other."""
    out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(before), '-i', str(after), '-filter_complex',
                          '[0:a]aresample=44100[a];[1:a]aresample=44100,aeval=-val(0)[b];[a][b]amix=inputs=2:normalize=0:duration=shortest,volumedetect',
                          '-f', 'null', '-'], capture_output=True, text=True, check=True).stderr
    return float(re.search(r'max_volume: (\S+) dB', out)[1])


def encode_clean(wav, target, encode=encode, noise=added_noise):
    """Encodes, a little larger each time, until the encoder adds no click. Returns the noise it did add."""
    for kbps in BITRATES:
        encode(wav, target, kbps)
        found = noise(limited(wav), target)
        if found <= NOISE:
            return found
    raise SystemExit(f'the encoder added noise as loud as {found} dB')


def duration(path):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)],
                                capture_output=True, text=True, check=True).stdout)


def main(book_id):
    import soundfile as sf
    script = json.loads(subprocess.run(['node', 'tools/build_books.mjs', '--script', book_id],
                                       cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    parts, ver = script['parts'], script['ver']
    speed, tried = START_SPEED, []
    for _ in range(4):
        samples, ideas = assemble(parts, make_synth(speed), SAMPLE_RATE)
        wpm = words_per_minute(parts, len(samples) / SAMPLE_RATE)
        tried.append((speed, wpm))
        better = next_speed(tried)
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
    noise = encode_clean(wav, target)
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
          f"{wpm:.0f} words a minute, {after['input_i']} LUFS, peak {after['input_tp']} dB, added noise {noise} dB")


if __name__ == '__main__':
    if len(sys.argv) != 2 or not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', sys.argv[1]):
        raise SystemExit(__doc__)
    main(sys.argv[1])
