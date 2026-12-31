# python3 tools/sound-check.py x.wav  - looks for clicks: jumps that stand alone in silence or in smooth sound, and gives energy per octave
import sys, wave, numpy as np
for p in sys.argv[1:]:
    w = wave.open(p); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2) / 32768
    # third difference = only the very top of the spectrum. A click is 1-3 samples long; steel and drums stay high for hundreds.
    bad = []
    for c in (0, 1):
        d = np.abs(np.diff(x[:, c], 3)); m = 96; n = len(d) // m; b = d[:n * m].reshape(n, m); pk = b.max(1); med = np.median(b, 1); nxt = np.median(np.roll(b, -1, 0), 1); prv = np.median(np.roll(b, 1, 0), 1)
        hit = np.where((pk > .012) & (pk > 14 * np.maximum(np.maximum(med, nxt), prv)))[0]; bad += [round(i * m / sr, 3) for i in hit]
    P = np.zeros(8193)
    for i in range(0, len(x) - 16384, 8192): P += np.abs(np.fft.rfft(x[i:i + 16384].mean(1) * np.hanning(16384))) ** 2
    f = np.fft.rfftfreq(16384, 1 / sr); oct = {int(c): round(10 * np.log10(P[(f > c / 1.414) & (f <= c * 1.414)].sum() / P.sum()), 1) for c in (31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000)}
    print(p.split('/')[-1], 'clicks', len(bad), sorted(set(bad))[:12], 'peak %.2f dB' % (20 * np.log10(np.abs(x).max())), 'dc %.5f' % np.abs(x.mean(0)).max(), oct)
