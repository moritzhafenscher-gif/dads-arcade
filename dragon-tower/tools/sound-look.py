# python3 tools/sound-look.py out.png a.f32|a.wav[@from-to] ...  - sheet of spectrograms (40 Hz to 20 kHz, log, 80 dB) with the wave below
import sys, wave, numpy as np
from PIL import Image, ImageDraw
W, HS, HW, COL = 380, 220, 46, 5
def load(p):
    p, _, r = p.partition('@')
    if p.endswith('.f32'): x, sr = np.fromfile(p, np.float32), 48000
    else:
        w = wave.open(p); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, w.getnchannels()).mean(1) / 32768
    if r: a, b = map(float, r.split('-')); x = x[int(a * sr):int(b * sr)]
    return x, sr
def panel(p):
    x, sr = load(p); n = 1024 if len(x) < sr * 1.5 else 4096; pad = np.pad(x, n // 2); idx = np.linspace(0, len(x) - 1, W).astype(int)
    F = np.abs(np.fft.rfft(np.stack([pad[i:i + n] for i in idx]) * np.hanning(n), n * 2)) / n * 4; f = 40 * 500 ** (1 - np.arange(HS) / HS); db = 20 * np.log10(F[:, np.clip(f / sr * n * 2, 0, n).astype(int)].T + 1e-9)
    v = np.clip((db - db.max() + 80) / 80, 0, 1); im = np.zeros((HS + HW, W, 3), np.uint8); im[:HS] = np.stack([np.clip(v * 2.2 - .5, 0, 1), np.clip(v * 2 - 1, 0, 1), np.clip(np.sin(v * 3.3) * .8 + (v > .95), 0, 1)], -1) * 255
    for i in range(W): s = x[i * len(x) // W:(i + 1) * len(x) // W + 1]; a, b = [int(np.clip(HS + HW / 2 - q * HW / 2, HS, HS + HW - 1)) for q in (s.max(), s.min())]; im[a:b + 1, i] = (140, 200, 140)
    im = Image.fromarray(im); d = ImageDraw.Draw(im); d.text((4, 2), f"{p.split('/')[-1]} {len(x) / sr:.2f}s", fill='white')
    for q in (100, 1000, 10000): y = HS * (1 - np.log(q / 40) / np.log(500)); d.line((0, y, 6, y), fill='white'); d.text((8, y - 5), str(q), fill=(170, 170, 170))
    return im
ps = [panel(p) for p in sys.argv[2:]]; rows = -(-len(ps) // COL); sheet = Image.new('RGB', (min(len(ps), COL) * (W + 4), rows * (HS + HW + 4)))
for i, im in enumerate(ps): sheet.paste(im, (i % COL * (W + 4), i // COL * (HS + HW + 4)))
sheet.save(sys.argv[1])
