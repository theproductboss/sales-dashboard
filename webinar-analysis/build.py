import csv, sys, glob, os, collections, json, re, datetime
import openpyxl
raw, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
BANDS=['Zero','Under $5000','$5000-$10,000','$10,000 to $25,000','$25,000-$50,000','$50,000 to $100,000','$100,000 to $500,000','$500,000 to $1,000,000','$1,000,000 to $5,000,000']
Q25=set(BANDS[4:])
def norm_band(v):
    v=(v or '').strip()
    if not v: return ''
    l=v.lower().replace(' ','')
    for b in BANDS:
        if b.lower().replace(' ','')==l: return b
    m={'zero':'Zero','under$5000':'Under $5000','under$5,000':'Under $5000'}
    if l in m: return m[l]
    for b in BANDS:
        if l[:8]==b.lower().replace(' ','')[:8]: return b
    return v
def channel(s,m,c):
    s=s.lower().strip(); m=m.lower().strip()
    if s.startswith('meta') or 'laa' in m or 'broad' in m or 'adset' in m or m=='paid': return 'Paid ads','paid'
    if m=='manychat': return 'ManyChat (Instagram)','organic'
    if s in ('invite','convertkit','kit','email','encore','newsletter') or m in ('email','invite','email marketing'):
        if any(k in c.lower() for k in ('live','psst','next 70','seat is waiting')): return 'Email · "we\'re live" blast','organic'
        return 'Email · invites & reminders','organic'
    if s=='website': return 'Website (popup/banner)','organic'
    if s=='podcast': return 'Podcast','organic'
    if s in ('ig','instagram','fb') : return 'Social (organic)','organic'
    if not s and not m: return 'No tracking','unknown'
    return 'Other: '+s,'organic'
def truthy(v): return (v or '').strip().lower() in ('yes','true')
def minutes(x):
    v=(x.get('Time in live room') or '').strip()
    if v and ':' in v:
        h,mn,sec=(v.split(':')+['0','0'])[:3]
        try: return int(h)*60+int(mn)+int(sec)/60
        except: return 0
    try: return float(x.get('Attendance (Minutes)') or 0)
    except: return 0
rows=[]
for f in sorted(glob.glob(os.path.join(raw,'*.csv'))):
    sess=os.path.basename(f)[:10]
    for x in csv.DictReader(open(f,encoding='utf-8-sig',errors='replace')):
        g=lambda *ks: next(((x.get(k) or '').strip() for k in ks if (x.get(k) or '').strip()),'')
        email=g('Email').lower()
        if not email: continue
        s,m,c=g('UTM source','UTM Source'),g('UTM medium','UTM Medium'),g('UTM campaign','UTM Campaign')
        ch,kind=channel(s,m,c)
        phone=bool(g('Phone number','Phone Number (Optional)','Phone Number'))
        rows.append(dict(session=sess,email=email,channel=ch,kind=kind,campaign=c,
            band=norm_band(g('Projected Revenue - 2026','Yearly Revenue (Dropdown)','Yearly Revenue')),
            phone=phone, attended=truthy(g('Attended live','Attended?')), minutes=round(minutes(x),1),
            platform='WebinarJam' if 'Attended live' in x else 'Demio'))
# dedupe within session
seen=set(); R=[]
for r in rows:
    k=(r['session'],r['email'])
    if k in seen: continue
    seen.add(k); R.append(r)
# repeat registrant flag: registered for an earlier session in this data
first={}
for r in sorted(R,key=lambda r:r['session']):
    r['repeat']= r['email'] in first
    first.setdefault(r['email'],r['session'])
# xlsx bookings
wb=openpyxl.load_workbook(os.path.join(raw,'webinar_revenue_breakdown.xlsx'),read_only=True,data_only=True)
book={}
for ws in wb.worksheets:
    try: d=datetime.datetime.strptime(ws.title.replace('Sept','Sep').replace('June','Jun').replace('July','Jul'),'%d %b %Y').date().isoformat()
    except Exception as e: print('skip',ws.title); continue
    hdr=None; tot=None; q=0; forms=0
    for r in ws.iter_rows(values_only=True):
        if r and r[0]=='Revenue Level': hdr=r; continue
        if hdr and r and r[0]:
            bcols=[i for i,h in enumerate(hdr) if h and str(h).lower().startswith('booked')]
            fcols=[i for i,h in enumerate(hdr) if h and str(h).lower().startswith('form')]
            calls=sum((r[i] or 0) for i in bcols); fm=sum((r[i] or 0) for i in fcols)
            if r[0]=='TOTAL': tot=(r[1],r[2],calls,fm); break
            if norm_band(r[0]) in Q25: q+=calls
    if tot: book[d]=dict(xl_registrants=tot[0],xl_attended=tot[1],calls=tot[2],forms=tot[3],calls_25k=q)
json.dump(R,open(os.path.join(out,'registrants.json'),'w'))
# sessions
S=collections.defaultdict(list)
for r in R: S[r['session']].append(r)
sess=[]
for d in sorted(set(S)|set(book)):
    rs=S.get(d,[]); b=book.get(d,{})
    att=sum(r['attended'] for r in rs)
    if rs and att==0 and not b: continue
    def rate(sub):
        n=len(sub); return round(sum(r['attended'] for r in sub)/n*100,1) if n else None
    paid=[r for r in rs if r['kind']=='paid']; org=[r for r in rs if r['kind']=='organic']; unk=[r for r in rs if r['kind']=='unknown']
    reg=len(rs) or b.get('xl_registrants') or 0
    a=att or b.get('xl_attended') or 0
    sess.append(dict(session=d, platform=(rs[0]['platform'] if rs else ''), registered=reg, paid=len(paid), organic=len(org), untracked=len(unk),
        pct_organic=round(len(org)/len(rs)*100,1) if rs else None,
        attended=a, show_rate=round(a/reg*100,1) if reg else None,
        show_paid=rate(paid), show_organic=rate(org),
        phone_pct=round(sum(r['phone'] for r in rs)/len(rs)*100,1) if rs else None,
        pct_25k=round(sum(r['band'] in Q25 for r in rs)/len(rs)*100,1) if rs else None,
        calls=b.get('calls'), calls_25k=b.get('calls_25k'), forms=b.get('forms'),
        book_rate=round(b['calls']/a*100,1) if b.get('calls') is not None and a else None))
json.dump({'rows':sess},open(os.path.join(out,'sessions.json'),'w'),indent=0)
for s in sess[-12:]: print(s)
