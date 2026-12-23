"""Join the render chunks, drop in any re-rendered frames, encode the final MP4 with the mix.
python3 tools/assemble.py   ->  out/secret-son-final.mp4   (1080x1920, 60 fps, 20 Mbps H.264, AAC 320k)
Patch frames: out/patch/t<seconds>.png replaces the frame at round(t*60) (re-render only what changed)."""
# Colours: render.mjs writes the chunks with the BT.601 matrix but tags them BT.709, so they are read back as 601 here and the final is converted to real BT.709
# (otherwise colours drift, and patched PNG frames do not match their neighbours).
import os, glob, subprocess
os.chdir(os.path.join(os.path.dirname(__file__), '..'))
W, H, FPS, TOTAL = 1080, 1920, 60, 4584
FB = W * H * 3
chunks = [f'out/chunks/c{k}.mp4' for k in range(8)]
assert all(os.path.exists(c) for c in chunks), 'chunks missing'
with open('out/chunks/list.txt', 'w') as f: f.writelines(f"file '{os.path.basename(c)}'\n" for c in chunks)
patch = {round(float(os.path.basename(p)[1:-4]) * FPS): p for p in glob.glob('out/patch/t*.png')}
if os.path.exists('out/patch_frames.txt'):
    miss = [f for f in map(int, open('out/patch_frames.txt').read().split()) if f not in patch]
    assert not miss, f'{len(miss)} transition frames missing, e.g. {miss[:5]}'
dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', 'out/chunks/list.txt', '-vf', 'setparams=colorspace=smpte170m,scale', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
out = 'out/secret-son-final.mp4'
enc = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
    '-i', 'audio/mix.wav', '-map', '0:v', '-map', '1:a', '-vf', 'scale=out_color_matrix=bt709:out_range=tv',
    '-c:v', 'libx264', '-preset', 'medium', '-b:v', '20M', '-maxrate', '20M', '-bufsize', '40M', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', str(FPS),
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-af', 'volume=0.3dB,aresample=192000,alimiter=limit=0.8:level=false:attack=3:release=60,aresample=48000', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
n = 0
while True:
    buf = dec.stdout.read(FB)
    if len(buf) < FB: break
    if n in patch:
        buf = subprocess.run(['ffmpeg', '-v', 'error', '-i', patch[n], '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
        assert len(buf) == FB
    enc.stdin.write(buf); n += 1
enc.stdin.close(); enc.wait(); dec.wait()
assert n == TOTAL, f'expected {TOTAL} frames, got {n}'
print('frames', n, 'patched', sum(1 for f in patch if f < n), '->', out)
