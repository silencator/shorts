"""Fetch this video's Epidemic Sound files from a text file of signed links (argv[1]) into audio/sfx/."""
import re, sys, glob, subprocess
from concurrent.futures import ThreadPoolExecutor
N = {'58c0e705': 'music_funny1','dc19c6e2': 'music_funny2','205ed09e': 'music_find','ce291468': 'choir','36d506f7': 'whoosh','86a42508': 'boing','2f0a40ab': 'hit','750b3bb7': 'ding','bf81899c': 'shing','ee3816cf': 'cricket','c31636f3': 'scratch','25d0febe': 'honk','1fbd4f9f': 'squelch','93d9ea3c': 'stamp','c277fa27': 'monitor','6bdd6c4f': 'splash','da8d1ea1': 'party','a50e5b13': 'sadparty','0287b3d1': 'spot','4bba0de8': 'slurp','15fb5184': 'buzzer','c01d3778': 'tick','801510f8': 'cutlery','a2632461': 'crunch','3020c887': 'cough','e46407b9': 'mouthpop','9e530be5': 'pops','9d3a2613': 'clink'}
txt = ''.join(open(f, errors='ignore').read() for f in sys.argv[1:])
L = {m[1]: m[2] for m in re.finditer(r'epidemic_sound:([0-9a-f]{8})[^{}]{0,160}?(https://pdn\.epidemicsound\.com/[^"\\ ]+)', txt)}
def get(k): r = subprocess.run(['curl','-sS','-f','-m','50','-o',f'audio/sfx/{N[k]}.mp3',L[k]],capture_output=True,text=True); return N[k], r.returncode, r.stderr.strip()
print('missing links', [N[k] for k in N if k not in L])
with ThreadPoolExecutor(6) as ex:
    for r in ex.map(get, [k for k in N if k in L]): print(*r)
