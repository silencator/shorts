"""Fetch this video's Epidemic Sound files from a text file of signed links (argv[1]) into audio/sfx/."""
import re, sys, glob, subprocess
from concurrent.futures import ThreadPoolExecutor
N = {'7f3c8db5':'music_pizz','35846e6d':'music_sus','616e672f':'lick','440f6481':'licklong','2e6bf127':'squelch','ce9a409b':'alarm','15acac69':'shutdown','36d506f7':'whoosh','a84af27b':'boing','9e530be5':'pops','e46407b9':'mouthpop','ee3816cf':'cricket','5e8d6de2':'balloon','ced8410a':'chomp','50583798':'drill','2f0a40ab':'hit','05d5b9a5':'shing','fddcb5ce':'ding','ae471bb6':'tick','c31636f3':'scratch','ceb6051f':'suck'}
txt = ''.join(open(f, errors='ignore').read() for f in sys.argv[1:])
L = {m[1]: m[2] for m in re.finditer(r'epidemic_sound:([0-9a-f]{8})[^{}]{0,160}?(https://pdn\.epidemicsound\.com/[^"\\ ]+)', txt)}
def get(k): r = subprocess.run(['curl','-sS','-f','-m','50','-o',f'audio/sfx/{N[k]}.mp3',L[k]],capture_output=True,text=True); return N[k], r.returncode, r.stderr.strip()
print('missing links', [N[k] for k in N if k not in L])
with ThreadPoolExecutor(6) as ex:
    for r in ex.map(get, [k for k in N if k in L]): print(*r)
