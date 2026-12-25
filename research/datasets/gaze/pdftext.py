"""python pdftext.py URL OUT.txt : download a PDF and dump text (helper for reading papers)."""
import sys,requests,pypdf,io
r=requests.get(sys.argv[1],headers={"User-Agent":"Mozilla/5.0"},timeout=90,allow_redirects=True)
t="\n".join((p.extract_text() or "") for p in pypdf.PdfReader(io.BytesIO(r.content)).pages)
open(sys.argv[2],"w").write(t);print(len(t),"chars")
