import json,copy,sys
w=json.load(open(sys.argv[2],encoding='utf-8'));w=w.get('workspace',w)
g=lambda k:w[k] if isinstance(w[k],dict) else {e['id']:e for e in w[k]}
T,I,F=g('tokens'),g('items'),g('effects');R={r['id']:r for rs in w['recipePools'].values() for r in rs if r.get('id')}
E=[];cp=copy.deepcopy
def put(op,kind,id,note,value=None): E.append({"op":op,"kind":kind,"id":id,**({"value":value} if value is not None else {}),"note":note})
grow=lambda l:2880000 if l<15 else 3600000 if l<40 else 5400000 if l<66 else 7200000
def plant(rid,name,skill,l,ms,inp,tok,note,tier,op='create'):
    put(op,'recipe',rid,note,{"id":rid,"name":name,"skill":skill,"levelRequirement":l,"foundationKinds":["farmland"],"plant":{"growMs":ms},"inputs":[{"itemId":inp[0],"quantity":inp[1]}],"outputs":[{"tokenId":tok,"chance":100,"minQty":1,"maxQty":1,"baseQty":{"min":1,"max":1},"variable":False}],"durationMs":0,"xp":0,"requiresContext":[],"plan":{"status":"live","tier":tier}})
# Farmland
v=cp(T['token_farmland']);v['tags']=['Field'];put('edit','token','token_farmland','Carries the Field tag, so a Well makes whatever is growing on it grow faster',v)
# Fields and gardens
HERB={'lavender','mint','rose','mandrake','moonpetal','starflower'}
for c in 'potato wheat carrot onion garlic tomato emberroot voidcap lavender mint rose mandrake moonpetal starflower'.split():
    r=R['recipe_'+c];cr=r['crop'];herb=c in HERB;nm=c.title()+(' Garden' if herb else ' Field')
    tid={'wheat':'token_wheat_field','lavender':'token_wild_lavender'}.get(c) or f'token_{c}_'+('garden' if herb else 'field')
    lv=r['levelRequirement'];tier=r['plan']['tier']
    v={"name":nm,"description":"","sprite":cr['ripeSprite'],"tokenType":"resource","rarity":"common","tier":1,"tags":["Field"],"size":1,"uses":cr['harvests'],"requiresHero":True,"staysPut":True,
       "config":{"skill":"farming","skillRequired":lv,"cycleTimeMs":r['durationMs'],"xp":r['xp'],"inputs":[],"outputs":cp(r['outputs'])},"autoSyncId":False if c=='wheat' else True,
       "respawn":{"mode":"refill","afterMs":cr['growMs'],"restingSprite":"t_garden"},"returnsToFoundation":True,"sim":cp(r['sim']),"effects":[{"effectId":"effect_field_blossom","scale":1}],"id":tid,"plan":{"status":"live","tier":tier}}
    op='edit' if tid in T else 'create'
    n={'wheat':'The Field becomes the Wheat Field: ripe wheat, harvested out, then Farmland again','lavender':'Wild Lavender is now the Lavender Garden, the same wild or grown, picked by Farming'}.get(c,f'Grown on Farmland from {c.title()} Seeds; its last harvest leaves Farmland'+'. Its own picture is still to draw')
    put(op,'token',tid,n,v)
    s=r['inputs'][0];plant('recipe_'+c,nm,'farming',lv,cr['growMs'],(s['itemId'],s['quantity']),tid,f'Picked on Farmland for its seeds; grows {cr["growMs"]//60000} minutes with no hero, as today',tier,'edit')
put('delete','token','token_herb_garden','Each herb has a garden of its own now')
for i in('effect_field_station','effect_herb_garden_station'): put('delete','effect',i,'Nothing works as a Field station any more')
# Seeds for what had none
def seed(i,n,sp,tier,src): put('create','item',i,f'{src} gives it now and then; your drawing',{"name":n,"description":"","type":"material","sprite":sp,"restoreAmount":0,"equipSlot":"","value":None,"autoSyncId":True,"id":i,"tags":["Seed"],"plan":{"status":"live","tier":tier}})
def drops(tid,item,ch):
    v=cp(T[tid]);ec=v.pop('endChance',None)
    if ec: v['uses']=max(1,round(100/ec))
    v['config']['outputs'].append({"itemId":item,"chance":ch,"minQty":1,"maxQty":1,"baseQty":{"min":1,"max":1},"variable":True});return v
for tid,nm,sid,sn,sp in(('token_redberry_bush','Redberry Bush','item_redberry_seed','Redberry Seed','i_seed_redberry'),('token_blackberry_bush','Blackberry Bush','item_blackberry_seed','Blackberry Seed','i_seed_blackberry'),('token_blueberry_bush','Blueberry Bush','item_blueberry_seed','Blueberry Seed','i_seed_blueberry'),('token_strawberry_bush','Strawberry Bush','item_strawberry_seed','Strawberry Seed','i_seed_strawberry'),('token_watermelon_patch','Watermelon Patch','item_watermelon_seed','Watermelon Seed','i_seed_watermelon'),('token_pineapple_bush','Pineapple Grove','item_pineapple_shoot','Pineapple Shoot','i_shoot_pineapple'),('token_banana_tree','Banana Grove','item_banana_seed','Banana Seed','i_seed_banana')):
    t=T[tid];lv=t['config']['skillRequired'];tier=t['plan']['tier'];assert t['name']==nm
    seed(sid,sn,sp,tier,nm);put('edit','token',tid,f'A wild one gives a {sn} now and then, to plant at home',drops(tid,sid,15))
    plant('recipe_plant_'+tid[6:],nm,'farming',lv,grow(lv),(sid,3),tid,'Planted on Farmland; once grown it stays and is picked again and again',tier)
t=T['token_coconut_tree'];plant('recipe_plant_coconut_grove','Coconut Grove','farming',t['config']['skillRequired'],7200000,('item_coconut',3),'token_coconut_tree','Planted from Coconuts; once grown it stays',t['plan']['tier'])
t=T['token_grapevine'];plant('recipe_plant_grapevine','Grapevine','farming',t['config']['skillRequired'],grow(19),('item_grape_seed',3),'token_grapevine','A Farming planting now, no longer a Construction build',t['plan']['tier'])
# Orchards
for k in('cherry','lemon','orange'):
    N=k.title();t=T[f'token_{k}_tree'];lv=t['config']['skillRequired'];tier=t['plan']['tier'];seed(f'item_{k}_seed',N+' Seed','i_seed_'+k,tier,f'A wild {N} Tree')
    v=drops(f'token_{k}_tree',f'item_{k}_seed',20);v['respawn']={**v['respawn'],'needsNearby':[f'token_{k}_orchard']}
    put('edit','token',f'token_{k}_tree',f'Gives a {N} Seed now and then, and fruits again only while its {N} Orchard stands, as the Apple Tree does',v)
    o=cp(T['token_apple_orchard']);o.update(id=f'token_{k}_orchard',name=N+' Orchard',plan={"status":"live","tier":tier});o['spawner']['spawns']=[{"typeId":f'token_{k}_tree',"weight":1}]
    put('create','token',o['id'],f'Keeps {N} Trees around it, as the Apple Orchard does. It wears the Apple Orchard until its own is drawn',o)
    plant(f'recipe_plant_{k}_orchard',N+' Orchard','farming',lv,grow(lv),(f'item_{k}_seed',3),o['id'],'Planted on Farmland from its seeds',tier)
t=T['token_apple_tree'];plant('recipe_plant_apple_orchard','Apple Orchard','farming',t['config']['skillRequired'],2880000,('item_apple_seed',3),'token_apple_orchard','A Farming planting now, no longer a Construction build',T['token_apple_orchard']['plan']['tier'])
for k in('oak','fir','birch','maple','cedar','mahogany','ebony'):
    lv=T[f'token_{k}_tree']['config']['skillRequired'];plant(f'recipe_plant_{k}_forest',k.title()+' Forest','forestry',lv,grow(lv),(f'item_{k}_seedling',3),f'token_{k}_forest','A Forestry planting now, no longer a Construction build',T[f'token_{k}_forest']['plan']['tier'])
for r in R.values():
    if 'farmland' in (r.get('foundationKinds') or []) and r['skill']=='construction': put('delete','recipe',r['id'],f'{r["name"]}: nobody builds on Farmland any more, it grows what you pick')
# Starter camp
c=cp(w['starterCamp'])
for t in c['tokens']:
    if t['typeId']=='token_wheat_field': t['typeId']='token_farmland'
put('edit','starterCamp','starterCamp','The camp starts with a Farmland in place of the Field',c)
# Herbs are Farming's out in the world too
wd=cp(w['world'])
for l in wd['lines']:
    if l['id']=='herbs': assert l['skill']=='alchemy';l['skill']='farming'
for k in wd['kits']:
    if 'alchemy' in k['work']: k['work']['farming']=k['work'].get('farming',0)+k['work'].pop('alchemy')
wd['specialties']=[x for x in wd['specialties'] if x!='alchemy']
put('edit','world','world','Herbs places ask for Farming, the skill that picks them; the Wetland counts its Alchemy hero as a second farmer; no place specialises in Alchemy',wd)
# Planned ones, so their art is on the board
def stub(kind,i,v,n):
    if i in(T if kind=='token' else I): return
    put('create',kind,i,n,{**v,"autoSyncId":True,"id":i})
for k,l,kind in(('flax',3,'Field'),('sage',20,'Garden'),('nightshade',35,'Garden'),('chamomile',8,'Garden'),('foxglove',25,'Garden'),('wolfsbane',46,'Garden'),('frostfern',55,'Garden'),('ghost_orchid',70,'Garden'),('dragons_tongue',85,'Garden'),('coffee',28,'Bush'),('sarsaparilla',34,'Garden')):
    N={'dragons_tongue':"Dragon's Tongue"}.get(k) or k.replace('_',' ').title();it={'sarsaparilla':'item_sarsaparilla_root'}.get(k,'item_'+k);assert it in I,it
    tier=I[it]['plan']['tier'];sd=f'item_{k}_seed'
    stub('item',sd,{"name":N+' Seed',"type":"material","plan":{"status":"planned","tier":tier,"note":f"Planted on Farmland at Farming {l}.","skill":"farming","level":l}},f'Planned: planted on Farmland at Farming {l}')
    stub('token',f'token_{k}_{kind.lower()}',{"name":f'{N} {kind}',"plan":{"status":"planned","tier":tier,"note":f"Farming {l}; gives {I[it]['name']}; grown on Farmland.","skill":"farming","level":l,"gives":[it]}},f'Planned: gives {I[it]["name"]} at Farming {l}')
pk={"format":"fantasy-guild-change-pack","version":1,"id":"2026-12-17-farmland","createdAt":"2026-12-17T21:00:00Z","asked":"Farmland grows what you pick (owner, 2026-12-16, brief 1260): every crop and herb a Field or Garden of its own, bushes, groves, orchards and forests planted from seeds, nothing built on Farmland any more.","entries":E}
json.dump(pk,open(sys.argv[1],'w',encoding='utf-8'),ensure_ascii=False,indent=1)
from collections import Counter;print(len(E),Counter((e['op'],e['kind']) for e in E))
