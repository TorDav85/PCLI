import json,sys,hashlib
from pathlib import Path
from PIL import Image,ImageOps
base=Path(sys.argv[1])
out=Path('src/lib/data');out.mkdir(parents=True,exist_ok=True)
thumb=Path('public/catalogue-thumbs');thumb.mkdir(parents=True,exist_ok=True)
rows=[]
for line in (base/'produits.jsonl').open(encoding='utf-8-sig'):
 r=json.loads(line)
 imgs=json.loads(r.get('images') or '[]') if isinstance(r.get('images'),str) else r.get('images') or []
 image=None
 for name in imgs:
  p=base/name
  if not p.is_file() or p.parent.resolve() != (base/'images').resolve(): continue
  target=thumb/(p.stem+'.webp')
  try:
   if not target.exists():
    with Image.open(p) as im:
     im=ImageOps.exif_transpose(im);im.thumbnail((240,240));im.convert('RGB').save(target,'WEBP',quality=75)
   image='/catalogue-thumbs/'+target.name
   break
  except (OSError,ValueError): continue
 keys=['description','description_fr','reference','hs_code','supplier','quantity','pieces_per_carton','cartons','unit_price','unit_price_rmb','unit_price_eur','unit_price_usd','total_price','total_price_rmb','total_price_eur','total_price_usd','currency','volume_m3','length_cm','width_cm','height_cm','dimensions_as_labeled','gross_weight_kg','net_weight_kg','volume_carton_calc_m3','volume_total_calc_m3','packaging','lead_time','sheet','row']
 d={k:r.get(k) for k in keys}
 d.update(id=r['source_id']+':'+str(r['sheet'])+':'+str(r['row']), source=Path(r['source_file']).name,image=image)
 rows.append(d)
(out/'catalogue.json').write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print(len(rows),sum(bool(r['image']) for r in rows))
