from huggingface_hub import HfApi
import sys
a=HfApi();seen=set()
for q in sys.argv[1:]:
    for d in a.list_datasets(search=q,limit=40):
        if d.id in seen: continue
        seen.add(d.id);print(q,"|",d.id,d.downloads,(d.tags or [])[:0])
