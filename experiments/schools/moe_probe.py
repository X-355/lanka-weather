import io,sys,requests,pdfplumber
H={"User-Agent":"lanka-weather (github.com/X-355/lanka-weather)"}
for i in range(1,31):
    u=f"https://dmb.moe.gov.lk/2024/01/01_PDF/Tbl202401{i:02d}.pdf"
    try:
        r=requests.get(u,headers=H,timeout=60)
        if r.status_code!=200: print(i,r.status_code); continue
        with pdfplumber.open(io.BytesIO(r.content)) as p: t=(p.pages[0].extract_text() or '')[:330].replace('\n',' / '); print(i,len(p.pages),t)
    except Exception as e: print(i,type(e).__name__,str(e)[:100])
