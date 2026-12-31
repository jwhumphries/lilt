"""Reference implementation of Lilt's analysis rules (SPEC.md, section 6).

It defines the expected behaviour; the app's code is TypeScript in
frontend/src/analysis/. Regenerate the test vectors with:

    python3 analysis.py cmudict.dict > vectors.json

cmudict.dict is cmusphinx/cmudict at 74790861f652b15e4ac49015a90074ad62a27690.
"""
import re,sys,unicodedata,json,random
D={}
for ln in open(sys.argv[1],encoding='utf-8'):
    ln=ln.split(' #')[0].split()
    if not ln: continue
    w=re.sub(r'\(\d\)$','',ln[0]); D.setdefault(w,[]).append(ln[1:])
V=lambda p:p[-1].isdigit()
FUNC=set("""a an the and or but nor so yet for of in on at to by as if from with into onto than that this these those there then
i me my mine we us our you your he him his she her it its they them their who whom whose which what when where while
am is are was were be been being do does did have has had can could will would shall should may might must
not no i'm i'll i'd i've you're you'll you'd you've he's he'll he'd she's she'll she'd it's it'll we're we'll we'd we've they're they'll they'd they've
that's there's what's don't doesn't didn't can't couldn't won't wouldn't isn't aren't wasn't weren't ain't
thee thou thy thine shalt hath doth 'tis 'twas o'er 'cause 'til till up down out off over""".split())
def norm(w):
    w=unicodedata.normalize('NFKD',w.replace('\u2019',"'").replace('\u2018',"'").lower())
    return ''.join(c for c in w if not unicodedata.combining(c))
def guess(w):
    w=re.sub(r"[^a-z]","",w)
    if not w: return 0
    s=w
    n=len(re.findall(r'[aeiouy]+',s))
    if re.search(r'[^aeiouy]e$',s) and not re.search(r'[^aeiouyl]le$',s): n-=1
    if re.search(r'[^aeiouytd]ed$',s): n-=1
    if re.search(r'[^aeiouyscgzx]es$',s) and not re.search(r'(sh|ch|[^aeiouyl]l)es$',s): n-=1
    n+=len(re.findall(r'i[ao](?!u)',s)) - len(re.findall(r'[tcsg]i[ao]',s))
    n+=len(re.findall(r'[^q]u[ao]|eo(?!u)|ying',s))
    if re.search(r'[^aeiouy]sms?$',s): n+=1
    return max(1,n)

ONES="zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS="- - twenty thirty forty fifty sixty seventy eighty ninety".split()
def number(n):
    """Words for 0-9999, or None. 1100-1999 read as years: nineteen ninety nine."""
    if n<20: return [ONES[n]]
    if n<100: return [TENS[n//10]]+([ONES[n%10]] if n%10 else [])
    if 1100<=n<2000 and n%100: return number(n//100)+(['oh'] if n%100<10 else [])+number(n%100)
    if n<1000: return [ONES[n//100],'hundred']+(number(n%100) if n%100 else [])
    if 1100<=n<2000: return number(n//100)+['hundred']
    if n<10000: return [ONES[n//1000],'thousand']+(number(n%1000) if n%1000 else [])
    return None
def ed(p):
    l=p[-1]
    return p+(['IH0','D'] if l in('T','D') else ['T'] if l in('P','K','F','S','SH','CH','TH') else ['D'])
def es(p):
    l=p[-1]
    return p+(['IH0','Z'] if l in('S','Z','SH','ZH','CH','JH') else ['S'] if l in('P','T','K','F','TH') else ['Z'])
def stems(b):
    yield b; yield b+'e'
    if len(b)>2 and b[-1]==b[-2]: yield b[:-1]
    if b.endswith('i'): yield b[:-1]+'y'
def look(w):
    """(source, pronunciations or None). Sources: dict, derived, guess, unknown."""
    if re.fullmatch(r"\d{1,4}",w): return "derived",[[p for x in number(int(w)) for p in D[x][0]]]
    if re.search(r"\d",w): return "unknown",None
    if w in D: return 'dict',D[w]
    b=w.strip("'")
    if b in D: return 'dict',D[b]
    if re.search(r"in'$",w):
        g=w[:-1]+'g'
        s,p=look(g)
        if p: return 'derived',[x[:-1]+['N'] if x[-1]=='NG' else x for x in p]
    def go(cut,f):
        for st in stems(b[:-cut]):
            if len(st)>=2 and st in D: return [f(x) for x in D[st]]
    for suf,f in(("'s",es),("s'",es),("ed",ed),("ing",lambda p:p+['IH0','NG']),("es",es),("s",es),("er",lambda p:p+['ER0']),("est",lambda p:p+['AH0','S','T']),("ly",lambda p:p+['L','IY0']),("ness",lambda p:p+['N','AH0','S']),("less",lambda p:p+['L','AH0','S'])):
        if b.endswith(suf) and len(b)>len(suf)+1:
            r=go(len(suf),f)
            if r: return 'derived',r
    return 'guess',None
def syl(w):
    s,p=look(w); return s,(sum(map(V,p[0])) if p else None if s=='unknown' else guess(w))
def key(p):
    i=[k for k,x in enumerate(p) if x[-1] in '12'] or [k for k,x in enumerate(p) if V(x)]
    return ' '.join(x.rstrip('012') for x in p[i[-1]:]) if i else ' '.join(p)
TOK=re.compile(r"[’']?[^\W_]+(?:[’'][^\W_]+)*[’']?")
def words(l): return [norm(x) for x in TOK.findall(l)]
HEAD=re.compile(r'\s*\[[^\[\]]+\]\s*')
def scheme(lines):
    """Letters start again at each blank line and [Heading]."""
    o='';stanza=[]
    for l in lines:
        if l.strip() and not HEAD.fullmatch(l): stanza.append(l);continue
        o+=rhymes(stanza)+'-';stanza=[]
    return o+rhymes(stanza)
def rhymes(lines):
    g={};mem=[];of=[]
    for l in lines:
        ws=words(l)
        if not ws: of.append(None);continue
        s,p=look(ws[-1]); ks=list(dict.fromkeys(map(key,p))) if p else ['='+ws[-1]]
        i=next((g[k] for k in ks if k in g),None)
        if i is None:
            i=len(mem);mem.append(0)
            for k in ks: g.setdefault(k,i)
        else:
            hit=next(k for k in ks if k in g)
            for k in [k for k,v in g.items() if v==i and k!=hit]: del g[k]
        mem[i]+=1;of.append(i)
    L={};o=''
    for i in of:
        if i is None or mem[i]<2:o+='-';continue
        L.setdefault(i,chr(65+len(L)));o+=L[i]
    return o
def cls(w):
    s,p=look(w)
    if s=='unknown': return ['?']
    if not p:
        n=guess(w); return ['m' if w not in FUNC else 'f'] if n==1 else ['?']*n
    st=[x[-1] for x in p[0] if V(x)]
    if len(st)==1: return ['f' if w in FUNC else 'm']
    return [{'1':'P','2':'2','0':'0'}[x] for x in st]
C={'P':(8,0),'0':(0,8),'2':(2,0),'m':(3,0),'f':(0,1),'?':(0,0)}   # (cost weak, cost strong)
def iamb(l):
    c=[x for w in words(l) for x in cls(w)]
    if not c:return '',0
    best={0:(C[c[0]][0],'w'),1:(C[c[0]][1]+2,'S!')}
    best={a:(v,[t]) for a,(v,t) in best.items()}
    for x in c[1:]:
        nb={}
        for a in(0,1):
            o=[(best[b][0]+C[x][a]+(4 if a==b else 0),a==b,best[b][1]) for b in(1-a,a)]
            v,f,t=min(o,key=lambda z:z[0]); nb[a]=(v,t+[('wS'[a])+('!' if f else '')])
        best=nb
    v,t=min((best[1],(best[0][0]+1,best[0][1])),key=lambda z:z[0])
    return ' '.join(t),v
def allit(l):
    ws=words(l);f=[]
    for w in ws:
        s,p=look(w); f.append(None if w in FUNC or not p or V(p[0][0]) else p[0][0])
    return [w for w,x in zip(ws,f) if x and f.count(x)>1]
F={'iambic':'wS','trochaic':'Sw','anapestic':'wwS','dactylic':'Sww'}
N=['','mono','di','tri','tetra','penta','hexa','hepta','octa']
def meter(l):
    c=[x for w in words(l) for x in cls(w)]; n=len(c); r=[]
    if n<4: return None
    for i,(m,f) in enumerate(F.items()):
        for off in range(len(f)):
            pat=''.join(f[(off+k)%len(f)] for k in range(n)); cost=sum(C[x][p=='S'] for x,p in zip(c,pat))+(3 if off else 0)
            r.append((cost/n,i,m,pat.count('S'),off))
    r.sort(); return r[0][2],N[min(r[0][3],8)]+'meter',round(r[0][0],2),'next',r[1][2],round(r[1][0],2)
FAM={}
for i,g in enumerate(["P T K","B D G","M N NG","F TH S SH","V DH Z ZH","L","R","CH","JH","HH","W","Y"]):
    for p in g.split(): FAM[p]=i
VO={0:'s',1:'s',3:'f',4:'f'}
fam=lambda p:VO.get(FAM[p],FAM[p])
def tail(p,last):
    i=[k for k,x in enumerate(p) if V(x)]
    s=[k for k in i if p[k][-1] in '12']; k=(i if last or not s else s)[-1]
    return [x.rstrip('012') for x in p[k:]]
isV=lambda x:x in "AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW".split()
def sl(a,b):
    if len(a)==len(b) and all(x==y if isV(x) or isV(y) else fam(x)==fam(y) for x,y in zip(a,b)): return True
    s,l=sorted((a,b),key=len); return len(l)==len(s)+1 and l[:-1]==s and l[-1] in('S','Z','T','D')
def slant(x,y):
    X=look(x)[1];Y=look(y)[1]
    return any(sl(tail(p,m),tail(q,m)) for p in X for q in Y for m in(False,True))

WORDS="the i love yellow ghosted lovin' runnin' 'cause café fire hour poem every selfie vibing yeeted bougie tiktok skrrt neighbour's streetlights moonlit rhythm stopped cities’ 7 24 100 1905 1999 2026 12345 1st".split()
LINES=["The porch light hums a yellow tune","Your coat still hanging by the door","I wrote your name across the moon","And watched it fade along the shore","So stay a little longer, love","The night is not as cold as it seems","And I'll keep singing just above","The quiet edges of your dreams","Shall I compare thee to a summer's day?","But, soft! what light through yonder window breaks?","Tyger Tyger, burning bright,","Once upon a midnight dreary, while I pondered, weak and weary","'Twas the night before Christmas, when all through the house","Because I could not stop for Death","To be, or not to be, that is the question","And the sheen of their spears was like stars on the sea","Picture yourself in a boat on a river","Peter Piper picked a peck","heart-broken, half-awake","Yeah","","   "]
SCHEMES=[LINES[:4]+[""]+LINES[4:8],["time","sometime","bedtime","heartbreak","lake"],["live","give","five"],["yellow","mellow","orange"],["love","my love","above"],["skrrt","skrrt","melody","me"],["love","moon","above","tune","","door","love","shore","dove"],["love","...","above","[Chorus]","moon","love","tune"]]
PAIRS=[p.split() for p in "time mine;love enough;home alone;melody me;road rope;rain days;heart dark;day days;cold road;night light;love move;cat dog;time tune;orange door;running coming;table paper;fire higher".split(";")]
if __name__=='__main__':
    json.dump({
      'words':[dict(zip(('word','source','syllables','phones'),(w,*syl(norm(w)),' '.join((look(norm(w))[1] or [[]])[0])))) for w in WORDS],
      'lines':[{'text':t,'words':words(t),'syllables':sum(syl(w)[1] or 0 for w in words(t)),'iambic':iamb(t)[0],'alliteration':allit(t),'meter':meter(t)[:2] if meter(t) else None} for t in LINES],
      'schemes':[{'lines':s,'letters':scheme(s)} for s in SCHEMES],
      'slant':[{'a':x,'b':y,'match':slant(x,y)} for x,y in PAIRS]},sys.stdout,indent=1,ensure_ascii=False)
