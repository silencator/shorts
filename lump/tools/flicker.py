"""Look for black frames, frozen frames and one-frame flashes: python3 tools/flicker.py k  (chunk number)"""
import subprocess, sys, numpy as np
k = int(sys.argv[1])
p = subprocess.run(['ffmpeg','-v','error','-threads','1','-i',f'out/chunks/c{k}.mp4','-vf','scale=108:192','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True).stdout
a = np.frombuffer(p, np.uint8).reshape(-1,192,108).astype(float)
d1 = np.abs(a[1:]-a[:-1]).mean((1,2)); d2 = np.abs(a[2:]-a[:-2]).mean((1,2)); m = a.mean((1,2))
odd = [k*505+i+1 for i in range(len(d2)) if min(d1[i],d1[i+1]) > 4 and d2[i] < 0.4*min(d1[i],d1[i+1])]
print(f'c{k}: {len(a)} frames, darkest {m.min():.0f}, identical pairs {(d1<0.01).sum()}, one-frame flashes {odd}')
