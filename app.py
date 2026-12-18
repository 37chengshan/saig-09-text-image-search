import base64
import io
import json
import os
import time
import zipfile
from http.client import HTTPConnection,HTTPException
from flask import Flask,request,send_file,abort
from PIL import UnidentifiedImageError,Image
from engine import ROOT, Encoder,Index,fixtures,row,crop

def submit(item,order):
    if order not in ("07","09"):
        raise ValueError("订单号无效")
    event=f"L{order}-{item['id']}"
    body=dict(schemaVersion=1,source="local",eventId=event,orderId=order,
              cameraId=item["camera"],capturedAt=item["stamp"]+"+08:00",
              jpeg=base64.b64encode(item["data"]).decode())
    conn=HTTPConnection("127.0.0.1",int(os.getenv("BOARD_PORT","3047")),timeout=4)
    try:
        conn.request("POST","/api/alerts",json.dumps(body),{"Content-Type":"application/json"})
        res=conn.getresponse()
        if res.status not in (200,201) or json.load(res).get("eventId")!=event:
            raise ValueError("请查看本机看板，送审未确认")
        return {"event":event}
    except (OSError,HTTPException):
        raise ValueError("复核看板未连接，未确认送达")
    finally:
        conn.close()

def create(index):
    app=Flask(__name__)
    app.config.update(MAX_CONTENT_LENGTH=13*1024*1024,TRUSTED_HOSTS=["127.0.0.1"])
    @app.before_request
    def guard():
        if request.method=="POST" and (request.headers.get("Origin")!="http://"+request.host
                                      or request.headers.get("X-Desk")!="1"):
            abort(403)
    @app.after_request
    def headers(response):
        response.headers.update({"Content-Security-Policy":"default-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
                                 "Cache-Control":"no-store","X-Content-Type-Options":"nosniff"})
        return response
    @app.errorhandler(ValueError)
    @app.errorhandler(UnidentifiedImageError)
    @app.errorhandler(Image.DecompressionBombError)
    def invalid(error):
        return {"error":str(error) if type(error)==ValueError and str(error)[:1]>'\u3000' else "请检查图片和参数"},400
    @app.get("/")
    def home():return app.send_static_file("index.html")
    @app.get("/health")
    def health():
        return {
            "ok": True,
            "service": "saig-09-retrieval",
            "offline": True,
            "advisory_only": True,
            "backend": getattr(index.encoder, "backend", "custom"),
            "weight_mb": getattr(index.encoder, "weight_mb", 0),
            "count": len(index.items),
        }
    @app.get("/count")
    def count():return {"count":len(index.items)}
    @app.get("/image/<key>")
    def picture(key):
        if key not in index.items:abort(404)
        return send_file(io.BytesIO(index.items[key]["data"]),mimetype="image/jpeg",download_name=key+".jpg")
    @app.post("/search")
    def search():
        t=time.perf_counter()
        f=request.form
        opts={k:f.get(k,"") for k in ("date","start","end","camera")}
        if f.get("mode")=="07":
            result=index.query(picture=selection(),minimum=float(f.get("minimum",".65")),**opts)
        elif f.get("mode")=="09":
            result=index.query(description=f.get("text","").strip()[:128],**opts)
        else:abort(400)
        return {**result,"ms":round((time.perf_counter()-t)*1000)}
    def selection():
        data=request.files["file"].read()
        if len(data)>12*1024*1024:abort(413)
        return crop(data,request.form.get("box","").split(","),request.form.get("approved"))
    regions=None
    @app.post("/auto")
    def auto():
        nonlocal regions
        f=request.form
        if f.get("approved")!="yes":
            raise ValueError("请先核验素材授权和来源")
        data=request.files["file"].read()
        if len(data)>12*1024*1024:abort(413)
        if any(mark in data.lower() for mark in (b"aigc",b"c2pa",b"ai generated","ai生成".encode())):
            raise ValueError("请勿使用生成素材")
        if regions is None:
            from regions import Regions
            regions=Regions()
        rows=[row(pic,f["site"],f["stamp"]) for _,pic in regions.extract(data)]
        if rows:index.insert(rows)
        return {"count":len(index.items),"ids":[r["id"] for r in rows]}
    @app.post("/insert")
    def insert():
        f=request.form
        item=row(selection(),f["site"],f["stamp"])
        index.insert([item])
        return {"count":len(index.items),"id":item["id"]}
    @app.post("/library")
    def switch():
        mode=request.form.get("library")
        if mode not in ["empty","demo"]:abort(400)
        fresh=Index(index.encoder)
        if mode=="demo":
            fresh.insert([r for r,_ in fixtures()],ROOT/"demo.npz")
        index.items=fresh.items
        return count()
    @app.post("/remove")
    def remove():
        index.items.pop(request.form["id"],None)
        return count()
    @app.post("/review")
    def review():
        key=request.form["id"]
        if key not in index.items:abort(404)
        return submit(index.items[key],request.form["mode"])
    @app.post("/export")
    def export():
        keys=list(dict.fromkeys(request.form.getlist("id")))
        if not 1<=len(keys)<=20 or not all(k in index.items for k in keys):abort(400)
        out=io.BytesIO()
        with zipfile.ZipFile(out,"w") as z:
            for k in keys:
                r=index.items[k]
                z.writestr(f"{r['camera']}_{r['stamp'].replace(':','-')}_{k}.jpg",r["data"])
            z.writestr("说明.txt","外观相似提示，仅供人工复核。\n"+(ROOT/"fixtures/README.md").read_text())
        out.seek(0)
        return send_file(out,mimetype="application/zip",download_name="candidates.zip",as_attachment=True)
    return app

if __name__=="__main__":
    idx=Index(Encoder())
    idx.insert([r for r,_ in fixtures()],ROOT/"demo.npz")
    create(idx).run(host="127.0.0.1",port=int(os.getenv("PORT","3046")),threaded=False)
