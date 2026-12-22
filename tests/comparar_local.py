"""Manda peticiones al azar al servidor de Python (sin OR-Tools) y al de local/servidor.js, y compara. Uso: python tests/comparar_local.py 40"""
import json, os, random, subprocess, sys, tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent)); os.environ["DATABASE_PATH"]=tempfile.mktemp()
for k in("PEY_API_KEY","PEY_WEBHOOK_SECRET"): os.environ.pop(k,None)
from fastapi.testclient import TestClient
from app import optimizador as O, main as M
def no(*a): raise RuntimeError
O._planear_ortools=no; O.log.disabled=True
for l in (M.limite_demo,M.limite_laboratorio): l.maximo=10**9
node=subprocess.Popen(["node","--input-type=module","-e","""
import {preparar,atender} from 'RAIZ/local/servidor.js'; import rl from 'node:readline';
let g=null; preparar({leer:()=>g,poner:x=>g=x});
for await(const l of rl.createInterface({input:process.stdin})){const [m,r,c]=JSON.parse(l);console.log(JSON.stringify(atender(m,r,c)));}""".replace("RAIZ", str(Path(__file__).resolve().parent.parent))],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
def js(m,r,c=None):
    node.stdin.write(json.dumps([m,r,c])+"\n"); node.stdin.flush(); x=json.loads(node.stdout.readline()); return x["codigo"],x.get("datos",x.get("texto"))
NO={"id","cuando","vence","ahora","ahora_ms","ms","enlace","pantallas","pipa_id","pedido","metodo","propuestas"}
def lim(x):
    if isinstance(x,dict): return {k:lim(v) for k,v in x.items() if k not in NO}
    if isinstance(x,list): return [lim(v) for v in x]
    return round(x,9) if isinstance(x,float) else x
def dif(a,b,r=""):
    if type(a)!=type(b) and not(isinstance(a,(int,float)) and isinstance(b,(int,float))): return f"{r}: {a!r} != {b!r}"
    if isinstance(a,dict):
        for k in a.keys()|b.keys():
            if k not in a or k not in b: return f"{r}.{k} falta {'py' if k not in a else 'js'}"
            if d:=dif(a[k],b[k],f"{r}.{k}"): return d
        return
    if isinstance(a,list):
        if len(a)!=len(b): return f"{r}: largo {len(a)} {len(b)}: {str(a)[:200]} // {str(b)[:200]}"
        for i,(x,y) in enumerate(zip(a,b)):
            if d:=dif(x,y,f"{r}[{i}]"): return d
        return
    if a!=b and not(isinstance(a,float) and abs(a-b)<1e-6): return f"{r}: {a!r} != {b!r}"
malas=0;total=0
with TestClient(M.app) as c:
    def py(m,r,d=None):
        x=c.request(m,r,json=d) if d is not None else c.request(m,r); return x.status_code,(None if x.status_code==204 else x.json())
    for sem in range(int(sys.argv[1])):
        A=random.Random(sem); hist=[]; a=py("POST","/api/demo");b=js("POST","/api/demo")
        for paso in range(26):
            total+=1
            if d:=dif(lim(a[1]),lim(b[1])) or (a[0]!=b[0] and f"código {a[0]} {b[0]}"): print(sem,hist[-1:],d);malas+=1;break
            ea,eb=py("GET","/api/viajes")[1],js("GET","/api/viajes")[1]
            if d:=dif(lim(ea),lim(eb)): print(sem,hist[-1:],d);malas+=1;break
            def ids(e,k): return [p["id"] for v in e["viajes"] for p in v["paradas"]]+[p["id"] for p in e["espera"]] if k=="p" else [v["id"] for v in e["viajes"]]
            q=A.random(); cuerpo=None; ped=lambda:dict(litros=A.choice([0,400,500,1000,1500,2000,3000,5000,5500]),espacio_libre=A.choice([1000,3000,9000]),horario=A.choice(["manana","tarde","todo"]),lat=round(A.uniform(19.339,19.391),5),lng=round(A.uniform(-99.326,-99.254),5),angosta=A.random()<.3,indicaciones=A.sample(["porton","cisterna","azotea"],2))
            pa,pb=ids(ea,"p"),ids(eb,"p"); i=A.randrange(len(pa)) if pa else None; va,vb=ids(ea,"v"),ids(eb,"v"); 
            if q<.2 or i is None: m,ra,cuerpo="POST","/api/pedidos",ped(); rb=ra
            elif q<.35: m,s,cuerpo="PUT","",ped(); ra,rb=f"/api/pedidos/{pa[i]}",f"/api/pedidos/{pb[i]}"
            elif q<.7:
                m="POST"; s,cuerpo=A.choice([("cancelar",None),("cancelar",None),("llegada",None),("llegada",None),("cobro",{"litros":1000}),("descarga",None),("revisar",None),("mensaje",{"de":"pipero","codigo":A.choice(["camino","x"])}),("calificacion",{"estrellas":5}),("recepcion",{}),("cobro",{"litros":100,"monto":1}),("cobro-enlace",None),("regresar",None)])
                ra,rb=f"/api/pedidos/{pa[i]}/{s}",f"/api/pedidos/{pb[i]}/{s}"
            elif q<.85 and va:
                j=A.randrange(len(va)); m="POST"; s,cuerpo=A.choice([("retraso",{"minutos":A.choice([0,30,90,180,7])}),("suspender",None)]); ra,rb=f"/api/viajes/{va[j]}/{s}",f"/api/viajes/{vb[j]}/{s}"
            elif q<.93 and (ea["pipas_libres"]): m="POST"; j=A.randrange(len(ea["pipas_libres"])); ra,rb=(f"/api/pipas/{e['pipas_libres'][j]['id']}/activar" for e in (ea,eb))
            else: m="POST";ra=rb="/api/pipas";cuerpo=dict(capacidad=A.choice([3000,5000,8000,5200]),precio=A.choice([600,950,2000]),angosta_ok=A.random()<.6,inicio=A.choice([480,600,780]))
            hist.append((m,ra,cuerpo)); a=py(m,ra,cuerpo); b=js(m,rb,cuerpo)
        for lab in range(2):
            total+=1; d=dict(casas=A.randrange(1,21),semilla=A.randrange(10**6),grandes=A.randrange(0,3),chicas=A.randrange(0,3),angostas=A.random()<.5,horarios=A.random()<.5)
            a,b=py("POST","/api/laboratorio",d),js("POST","/api/laboratorio",d)
            if x:=dif(lim(a[1]),lim(b[1])): print("lab",d,x);malas+=1
    py("POST","/api/demo");js("POST","/api/demo")
    for r in("/api/info","/api/mis-datos"):
        if x:=dif(py("GET",r)[1],(lambda z:json.loads(z) if isinstance(z,str) else z)(js("GET",r)[1])): print(r,x)
    x,y=c.get("/api/corte.csv").content.decode(),js("GET","/api/corte.csv")[1]; print("corte igual:",x==y)
print("comparadas",total,"distintas",malas)
