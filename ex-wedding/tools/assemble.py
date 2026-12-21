"""Join the render chunks, drop in the re-rendered transition frames, encode the final MP4 with the mix.
python3 tools/assemble.py   ->  out/ex-wedding-final.mp4   (1080x1920, 60 fps, 20 Mbps H.264, AAC 320k)"""
import os, glob, subprocess, numpy as np
os.chdir(os.path.join(os.path.dirname(__file__), '..'))
W, H, FPS, TOTAL = 1080, 1920, 60, 3696
FB = W * H * 3
chunks = [f'out/chunks/c{k}.mp4' for k in range(8)]
assert all(os.path.exists(c) for c in chunks), 'chunks missing'
with open('out/chunks/list.txt', 'w') as f: f.writelines(f"file '{os.path.basename(c)}'\n" for c in chunks)
patch = {}
for p in glob.glob('out/patch/t*.png'):
    t = float(os.path.basename(p)[1:-4]); patch[round(t * FPS)] = p
want = [int(x) for x in open('out/patch_frames.txt').read().split()]
missing = [f for f in want if f not in patch]
assert not missing, f'{len(missing)} patch frames missing, e.g. {missing[:5]}'

# re-rendered span for the Kayla bride line (captions + mouth re-synced): frames 1464..1781
B0, B1 = 1464, 1782
assert os.path.exists('out/bride_a.mp4') and os.path.exists('out/bride_b.mp4'), 'bride span missing'
with open('out/bride_list.txt', 'w') as f: f.write("file 'bride_a.mp4'\nfile 'bride_b.mp4'\n")
bdec = subprocess.Popen(['ffmpeg', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', 'out/bride_list.txt', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', 'out/chunks/list.txt', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
out = 'out/ex-wedding-final.mp4'
enc = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
    '-i', 'audio/mix.wav', '-map', '0:v', '-map', '1:a',
    '-c:v', 'libx264', '-preset', 'medium', '-b:v', '20M', '-maxrate', '20M', '-bufsize', '40M', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', str(FPS),
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
n = 0
while True:
    buf = dec.stdout.read(FB)
    if len(buf) < FB: break
    if B0 <= n < B1:
        buf = bdec.stdout.read(FB); assert len(buf) == FB
    elif n in patch:
        buf = subprocess.run(['ffmpeg', '-v', 'error', '-i', patch[n], '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
        assert len(buf) == FB
    enc.stdin.write(buf); n += 1
enc.stdin.close(); enc.wait(); dec.wait()
print('frames', n, 'patched', sum(1 for f in patch if f < n), '->', out)
