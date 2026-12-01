# Simulazione di riferimento della classifica (Python, numpy). Legge solo i file del pacchetto.
# Uso: python riferimento/simulazione_classifica.py  (dalla cartella principale del pacchetto)
import json,csv,collections,numpy as np
P={(r['nome'] or r['nome_completo']):r for r in csv.DictReader(open('dati/giocatori_serie_a_2026_27.csv',encoding='utf-8'))}
rose=collections.defaultdict(list)
for r in csv.DictReader(open('dati/rose_lega.csv',encoding='utf-8')): rose[r['squadra_fanta']].append(r['nome'])
CUR={r['squadra_fanta']:(int(r['punti']),float(r['fantapunti_totali'])) for r in csv.DictReader(open('dati/classifica_lega.csv',encoding='utf-8'))}
GIOC=38-10
team={t:[(P[n]['ruolo'],float(P[n]['fm_stimata']),float(P[n]['titolarita_stimata']),float(P[n]['mv_stimata'])) for n in rose[t]] for t in CUR}
FORM={'4-3-3':(4,3,3),'4-4-2':(4,4,2),'3-4-3':(3,4,3),'5-3-2':(5,3,2),'5-4-1':(5,4,1),'3-5-2':(3,5,2),'4-5-1':(4,5,1)}
USE=['4-3-3','4-4-2','3-4-3']
def modif(avg):
    if avg<6: return 0
    if avg==6: return 1
    for th,b in [(6.25,2),(6.5,3),(6.75,4),(7,5)]:
        if avg<=th: return b
    return 6
SD={'P':.6,'D':.5,'C':.5,'A':.6};BSD={'P':.8,'D':.9,'C':1.1,'A':1.8}
rng=np.random.default_rng(11)
def rnd(t,forms,usemod=True):
    byr=collections.defaultdict(list)
    for r,fm,tit,mv in team[t]:
        if rng.random()<tit: byr[r].append((fm,mv,r))
    for r in byr: byr[r].sort(reverse=True)
    best=None
    for k in forms:
        d,c,a=FORM[k];sel=byr['P'][:1]+byr['D'][:d]+byr['C'][:c]+byr['A'][:a]
        e=sum(x[0] for x in sel)-6*(11-len(sel))
        nd=len(byr['D'][:d])
        if usemod and nd>=4 and byr['P']:
            top=sorted([x[1] for x in byr['D'][:d]],reverse=True)[:3]+[byr['P'][0][1]]
            e+=modif(round(np.mean(top)*4)/4)  # stima su medie
        if best is None or e>best[0]: best=(e,k,sel,nd)
    e,k,sel,nd=best;tot=0;votes=[]
    for fm,mv,r in sel:
        v=round((mv+rng.normal(0,SD[r]))*2)/2;tot+=v+(fm-mv)+rng.normal(0,BSD[r]);votes.append((r,v))
    mod=0
    if usemod and nd>=4 and any(r=='P' for r,_ in votes):
        dv=sorted([v for r,v in votes if r=='D'],reverse=True)[:3];pv=[v for r,v in votes if r=='P'][0]
        mod=modif(np.mean(dv+[pv]))
    return tot+mod,k,mod
def goals(s): return 0 if s<66 else int((s-66)//4)+1
T=list(CUR)
def run(forms,usemod,NS=3000,start=True):
    pts=collections.defaultdict(list);pos=collections.defaultdict(lambda:np.zeros(10));fc=collections.defaultdict(collections.Counter);avg=collections.defaultdict(list);mods=collections.defaultdict(list)
    for s in range(NS):
        ts=T[:];rng.shuffle(ts);n=10;sc=[]
        for r in range(9): sc.append([(ts[i],ts[n-1-i]) for i in range(5)]);ts=[ts[0]]+[ts[-1]]+ts[1:-1]
        Pt=collections.Counter({t:(CUR[t][0] if start else 0) for t in T});TT=collections.Counter({t:(CUR[t][1] if start else 0) for t in T})
        G=GIOC if start else 38
        for g in range(G):
            for a,b in sc[g%9]:
                sa,ka,ma=rnd(a,forms,usemod);sb,kb,mb=rnd(b,forms,usemod)
                TT[a]+=sa;TT[b]+=sb;fc[a][ka]+=1;fc[b][kb]+=1;avg[a].append(sa);avg[b].append(sb);mods[a].append(ma);mods[b].append(mb)
                ga,gb=goals(sa),goals(sb)
                if ga>gb:Pt[a]+=3
                elif gb>ga:Pt[b]+=3
                else:Pt[a]+=1;Pt[b]+=1
        order=sorted(T,key=lambda t:(-Pt[t],-TT[t]))
        for i,t in enumerate(order):pos[t][i]+=1
        for t in T:pts[t].append(Pt[t])
    out=[]
    for t in sorted(T,key=lambda t:-np.mean(pts[t])):
        p=pos[t]/NS;tot=sum(fc[t].values())
        out.append(dict(t=t,pts=round(float(np.mean(pts[t])),1),lo=int(np.percentile(pts[t],10)),hi=int(np.percentile(pts[t],90)),win=round(p[0]*100,1),top3=round(p[:3].sum()*100,1),last=round(p[-1]*100,1),avg=round(float(np.mean(avg[t])),1),mod=round(float(np.mean(mods[t])),2),forms={k:round(v/tot*100) for k,v in fc[t].most_common(3)}))
    return out
for o in run(USE,True): print(o)
