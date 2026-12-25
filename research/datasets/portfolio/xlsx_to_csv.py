"""Dump every sheet of the Web Almanac results workbooks to CSV (needs openpyxl)."""
import openpyxl, csv, sys, os, re
src=sys.argv[1]; out=os.path.splitext(src)[0]+'_csv'; os.makedirs(out,exist_ok=True)
wb=openpyxl.load_workbook(src,read_only=True)
for ws in wb.worksheets:
    with open(os.path.join(out,re.sub(r'\W+','_',ws.title)+'.csv'),'w',newline='') as f:
        w=csv.writer(f)
        for i,row in enumerate(ws.iter_rows(values_only=True)):
            if i>5000: break
            w.writerow(row)
