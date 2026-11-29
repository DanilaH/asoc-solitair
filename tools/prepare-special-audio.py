"""Reproducible editing of CC0 recordings; no runtime synthesis or decoding."""
import hashlib, json, pathlib, subprocess, sys, wave
import numpy as np

root = pathlib.Path(sys.argv[1])
out = pathlib.Path('public/audio')
rate = 22050

def recording(path):
    data = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(root / path), '-f', 'f32le', '-ac', '1',
        '-ar', str(rate), '-af', 'highpass=f=110,lowpass=f=6800', '-'])
    return np.frombuffer(data, dtype='<f4').copy()

def piece(path, duration, offset=0):
    data = recording(path)[int(offset * rate):]
    threshold = max(.002, float(np.max(np.abs(data))) * .035)
    nonzero = np.flatnonzero(np.abs(data) > threshold)
    start = max(0, int(nonzero[0]) - 45) if len(nonzero) else 0
    return np.pad(data[start:start + round(duration * rate)], (0, max(0, round(duration * rate) - len(data[start:]))))

specs = [
    ('special-thaw-1', [('ice-source.mp3', .43, 0, 1)]),
    ('special-thaw-2', [('ice-source.mp3', .39, .8, 1)]),
    ('special-cut', [('rpg-audio/OGG/knifeSlice.ogg', .28, 0, .8), ('rpg-audio/OGG/clothBelt.ogg', .28, 0, .25)]),
    ('special-join', [('rpg-audio/OGG/metalClick.ogg', .22, 0, .55), ('rpg-audio/OGG/bookPlace1.ogg', .22, 0, .6)]),
    ('special-gold', [('rpg-audio/OGG/handleCoins2.ogg', .38, 0, 1)]),
    ('special-booster', [('rpg-audio/OGG/chop.ogg', .24, 0, .65), ('rpg-audio/OGG/cloth2.ogg', .24, 0, .3)]),
    ('special-key', [('rpg-audio/OGG/metalClick.ogg', .20, 0, 1)]),
    ('special-unlock', [('rpg-audio/OGG/metalLatch.ogg', .36, 0, 1)]),
]
records = []
for name, layers in specs:
    data = sum(piece(path, duration, offset) * gain for path, duration, offset, gain in layers)
    data -= np.mean(data)
    # Match short material cues by both RMS and peak, retaining transient shape.
    rms = float(np.sqrt(np.mean(data * data)))
    data *= min(.12 / max(rms, 1e-8), .48 / max(float(np.max(np.abs(data))), 1e-8))
    attack, release = 44, min(660, len(data) // 4)
    data[:attack] *= np.linspace(0, 1, attack)
    data[-release:] *= np.linspace(1, 0, release)
    target = out / (name + '.wav')
    with wave.open(str(target), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        w.writeframes((np.clip(data, -1, 1) * 32767).astype('<i2').tobytes())
    records.append({'file': str(target), 'layers': [{'source': path, 'offset': offset, 'duration': duration, 'gain': gain,
        'sourceSHA256': hashlib.sha256((root / path).read_bytes()).hexdigest()} for path, duration, offset, gain in layers],
        'sha256': hashlib.sha256(target.read_bytes()).hexdigest(), 'duration': len(data) / rate,
        'peak': float(np.max(np.abs(data))), 'rms': float(np.sqrt(np.mean(data * data)))})

manifest = {'sources': [
    {'author': 'Kenney', 'page': 'https://kenney.nl/assets/rpg-audio', 'mirror': 'https://opengameart.org/content/50-rpg-sound-effects',
     'download': 'https://opengameart.org/sites/default/files/RPGsounds_Kenney.zip', 'license': 'CC0-1.0',
     'archiveSHA256': hashlib.sha256((root / 'rpg-audio.zip').read_bytes()).hexdigest()},
    {'author': 'egomassive; original recording jwb4', 'page': 'https://freesound.org/people/egomassive/sounds/536807/',
     'download': 'https://cdn.freesound.org/previews/536/536807_1415754-hq.mp3', 'license': 'CC0-1.0',
     'sourceSHA256': hashlib.sha256((root / 'ice-source.mp3').read_bytes()).hexdigest()}],
    'processing': 'Recorded foley only. Mono22050 PCM16; highpass110/lowpass6800; onset trim, bounded RMS .12/peak .48, 2ms attack/30ms release. Layers/offsets below. Never decoded or generated on gestures.',
    'files': records}
pathlib.Path('docs/art/SPECIAL_AUDIO_V1.json').write_text(json.dumps(manifest, indent=2) + '\n')
out.joinpath('LICENSE-specials.txt').write_text('Special-card recordings, CC0-1.0\n\nKenney — RPG Audio\nhttps://kenney.nl/assets/rpg-audio\nhttps://opengameart.org/content/50-rpg-sound-effects\n\negomassive — Ice.ogg; original: jwb4, ice 1 (CC0)\nhttps://freesound.org/people/egomassive/sounds/536807/\n\nhttps://creativecommons.org/publicdomain/zero/1.0/\nEdited/layered by this project; provenance and hashes: docs/art/SPECIAL_AUDIO_V1.json.\n')
print('Prepared', len(records), 'recorded cues,', sum((out / (name + '.wav')).stat().st_size for name, _ in specs), 'bytes')
