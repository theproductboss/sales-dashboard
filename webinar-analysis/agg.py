import json, sys, os, collections
out=sys.argv[1]
R=json.load(open(os.path.join(out,'registrants.json')))
Q25={'$25,000-$50,000','$50,000 to $100,000','$100,000 to $500,000','$500,000 to $1,000,000','$1,000,000 to $5,000,000'}
sess_att=collections.Counter(); 
for r in R: sess_att[r['session']]+=r['attended']
R=[r for r in R if sess_att[r['session']]>0]  # only sessions with attendance recorded
def summ(rs):
    n=len(rs); a=sum(r['attended'] for r in rs)
    return dict(registrants=n, attended=a, show_rate=round(a/n*100,1) if n else None,
        pct_25k=round(sum(r['band'] in Q25 for r in rs)/n*100,1) if n else None,
        pct_phone=round(sum(r['phone'] for r in rs)/n*100,1) if n else None,
        pct_repeat=round(sum(r['repeat'] for r in rs)/n*100,1) if n else None,
        avg_minutes=round(sum(r['minutes'] for r in rs if r['attended'])/a,0) if a else None)
recent=[r for r in R if r['session']>='2026-10-05']
ch=collections.defaultdict(list)
for r in recent: ch[r['channel']].append(r)
order=['Email · invites & reminders','Email · "we\'re live" blast','ManyChat (Instagram)','Website (popup/banner)','Podcast','Social (organic)','Paid ads','No tracking']
rows=[]
for c in sorted(ch,key=lambda c: order.index(c) if c in order else 99):
    d=summ(ch[c]); d['channel']=c; d['kind']=ch[c][0]['kind']; rows.append(d)
json.dump({'rows':rows,'meta':[{'label':'Window','value':'WebinarJam sessions Oct 5 - Nov 30, 2026 (16 webinars)'}]},open(os.path.join(out,'channels.json'),'w'),indent=0)
for d in rows: print(d)
# phone vs show (recent, all kinds and by kind)
ph=[]
for kind in ('paid','organic'):
    for p in (True,False):
        rs=[r for r in recent if r['kind']==kind and r['phone']==p]; d=summ(rs); ph.append(dict(group=f"{'Paid' if kind=='paid' else 'Organic'} · {'gave phone' if p else 'no phone'}",registrants=d['registrants'],show_rate=d['show_rate']))
json.dump({'rows':ph},open(os.path.join(out,'phone.json'),'w'),indent=0); print(ph)
# bands
BANDS=['Zero','Under $5000','$5000-$10,000','$10,000 to $25,000','$25,000-$50,000','$50,000 to $100,000','$100,000 to $500,000','$500,000 to $1,000,000','$1,000,000 to $5,000,000']
br=[]
for b in BANDS:
    rs=[r for r in recent if r['band']==b]; d=summ(rs)
    p=[r for r in rs if r['kind']=='paid']; o=[r for r in rs if r['kind']=='organic']
    br.append(dict(band=b,registrants=d['registrants'],show_rate=d['show_rate'],pct_organic=round(len(o)/len(rs)*100,1) if rs else None))
json.dump({'rows':br},open(os.path.join(out,'bands.json'),'w'),indent=0)
for b in br: print(b)
# organic: new vs repeat show-up
for kind in ('paid','organic'):
    for rp in (True,False):
        rs=[r for r in recent if r['kind']==kind and r['repeat']==rp]; print(kind,'repeat' if rp else 'first-time',summ(rs)['registrants'],summ(rs)['show_rate'])
