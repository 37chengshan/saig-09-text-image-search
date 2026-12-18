"""Local matching of preselected clothing and object crops only."""
import os
os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1")
import hashlib
import io
import random
import re
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
CAMERAS = {"C1":"入口","C2":"转角","C3":"广场","C4":"出口"}
WEIGHTS = "612923381c76ec5a9bed335d1c48827e3f2e506ac31b044b63b2031fadee6a0b"


def jpeg(im):
    im = im.convert("RGB")
    im.thumbnail((1440,1440))
    out = io.BytesIO()
    im.save(out, "JPEG", quality=92)
    return out.getvalue()


def crop(data, box, approved):
    if approved != "yes":
        raise ValueError("须确认来源与无头脸选区")
    with Image.open(io.BytesIO(data), formats=["JPEG", "PNG"]) as im:
        if im.width*im.height > 24000000 or getattr(im, "n_frames", 1)!=1:
            raise ValueError("限 2400 万像素的单张图片")
        if any(mark in data.lower() for mark in (b"aigc",b"c2pa",b"ai generated","AI生成".encode().lower())):
            raise ValueError("此入口仅接收非生成图片，请保留原始标识")
        im = ImageOps.exif_transpose(im)
        if "A" in im.getbands():
            im=Image.alpha_composite(Image.new("RGBA",im.size,"white"),im.convert("RGBA"))
        x,y,r,b = map(float, box)
        if not (0<=x<r<=1 and 0<=y<b<=1 and (r-x)*im.width>=16 and (b-y)*im.height>=16):
            raise ValueError("请框选至少 16 × 16 像素的衣物或物件")
        return jpeg(im.crop((x*im.width,y*im.height,r*im.width,b*im.height)))


class Encoder:
    def __init__(self):
        d = ROOT / "models"
        tiny = d / "tiny_siglip_student.pt"
        if tiny.exists() and os.getenv("USE_LARGE_SIGLIP", "0") != "1":
            from tiny_encoder import TinySiglipEncoder
            self._delegate = TinySiglipEncoder(tiny)
            self.backend = "tiny"
            self.weight_mb = round(tiny.stat().st_size / (1024 * 1024), 2)
            with tiny.open("rb") as f:
                self.model_tag = "tiny-" + hashlib.file_digest(f, "sha256").hexdigest()[:16]
            return
        import torch
        from transformers import AutoProcessor, AutoModel
        self._delegate = None
        self.backend = "large"
        self.weight_mb = round((d / "model.safetensors").stat().st_size / (1024 * 1024), 2)
        self.model_tag = WEIGHTS
        with (d/"model.safetensors").open("rb") as f:
            if hashlib.file_digest(f,"sha256").hexdigest()!=WEIGHTS:
                raise RuntimeError("模型校验失败")
        self.torch=torch
        torch.set_num_threads(4)
        self.processor=AutoProcessor.from_pretrained(d, local_files_only=True, use_fast=False)
        self.model=AutoModel.from_pretrained(d, local_files_only=True, use_safetensors=True).eval()

    def encode(self,*,images=None,text=None):
        if self._delegate is not None:
            return self._delegate.encode(images=images, text=text)
        with self.torch.inference_mode():
            if text is not None:
                tokens=self.processor(text=[text],padding="max_length",max_length=64,
                                      truncation=True,return_tensors="pt")
                z=self.model.get_text_features(input_ids=tokens.input_ids)
            else:
                pixels=self.processor(images=[Image.open(io.BytesIO(data)).convert("RGB") for data in images],
                                      return_tensors="pt").pixel_values
                z=self.model.get_image_features(pixel_values=pixels)
            return self.torch.nn.functional.normalize(z).numpy()


def row(data,camera,stamp):
    if camera not in CAMERAS or not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d",stamp):
        raise ValueError("请选择有效点位和拍摄时间")
    datetime.fromisoformat(stamp)
    key=hashlib.sha256((camera+stamp).encode()+data).hexdigest()[:24]
    return dict(id=key,camera=camera,stamp=stamp,data=data)


def fixtures():
    # The answer key lives exclusively in the evaluator, never in vector metadata.
    rng=random.Random(46)
    cams=["C1","C2","C3","C4"]
    real_dir=ROOT/"fixtures"/"real_crops"
    real_files=sorted(real_dir.glob("*.jpg")) if real_dir.exists() else []
    samples=[]
    if real_files:
        for i,path in enumerate(real_files):
            cam=cams[i%4]
            hour=14+(i%4)
            minute=(i*7)%60
            stamp=f"2026-12-18T{hour:02}:{minute:02}:00"
            samples.append((row(path.read_bytes(),cam,stamp),path.stem))
        rng.shuffle(samples)
        return samples
    for path in sorted((ROOT/"fixtures").glob("*.png")):
        for i,cam in enumerate(["C3","C1","C4","C2"]):
            im=Image.open(path).convert("RGBA")
            im.thumbnail((258,258))
            im=im.rotate(rng.randint(-16,16),resample=Image.Resampling.BICUBIC,expand=True)
            scene=Image.new("RGB",(328,328),rng.choice(["#efeadb","#efe8ed","#dce9e7","#edf3fa"]))
            scene.paste(im,((328-im.width)//2+rng.randint(-17,17),(328-im.height)//2+rng.randint(-14,14)),im)
            stamp=f"2026-12-18T{14+i:02}:{rng.randrange(60):02}:00"
            samples.append((row(jpeg(scene),cam,stamp),path.stem))
    rng.shuffle(samples)
    return samples


def filters(sentence,camera="",start="",end="",date=""):
    if camera and camera not in CAMERAS:
        raise ValueError("无效点位")
    if date:
        datetime.strptime(date,"%Y-%m-%d")
    if re.search(r"人脸|脸部|面部|姓名|身份|是谁|叫什|证件|车牌|住址|手机号码|学号|找人|长相|五官|[0-9]{7}",sentence):
        raise ValueError("仅支持描述衣物与物件")
    cams={camera} if camera else set(CAMERAS)
    for key,name in CAMERAS.items():
        if name in sentence or key in sentence.upper():
            cams.intersection_update([key])
            sentence=re.sub(name+"|"+key,"",sentence,flags=re.I)
    def sec(t,default):
        if not t:return default
        ts=datetime.strptime(t,"%H:%M" if len(t)<=5 else "%H:%M:%S")
        return ts.hour*3600+ts.minute*60+ts.second
    lo,hi=sec(start,0),sec(end,86399)
    pattern=r"(上午|下午|晚上|中午)?\s*(\d{1,2}|[一二三四五六七八九十]{1,3})(?:点|时|:)(半|\d{1,2})?分?(?:以|之)?(前|后)"
    for period,h,m,direction in re.findall(pattern,sentence):
        cn="零一二三四五六七八九十"
        if h.isdigit(): hour=int(h)
        elif h in cn: hour=cn.index(h)
        elif "十" in h:
            a,b=h.split("十")
            hour=10*cn.index(a or "一")+cn.index(b or "零")
        else: raise ValueError("请用数字表示时间")
        if period in ("下午","晚上","中午") and hour<12:hour+=12
        t=sec(f"{hour:02}:{30 if m=='半' else int(m or 0):02}",0)
        if direction=="后":lo=max(lo,t+1)
        else:hi=min(hi,t-1)
    text=re.sub(pattern,"",sentence).strip("， ,。").removeprefix("的")
    return text,cams,lo,hi,date


class Index:
    def __init__(self,encoder):
        self.encoder=encoder
        self.items={}

    def insert(self,rows,cache=None):
        vectors=None
        tag=getattr(self.encoder,"model_tag",WEIGHTS)
        digest=hashlib.sha256((tag+"".join(r["id"] for r in rows)).encode()).hexdigest()
        if cache and cache.exists():
            with np.load(cache,allow_pickle=False) as saved:
                if str(saved["digest"])==digest:
                    vectors=saved["vectors"]
        if vectors is None:
            vectors=np.vstack([self.encoder.encode(images=[r["data"] for r in rows[i:i+8]])
                               for i in range(0,len(rows),8)])
            if cache:np.savez(cache,digest=digest,vectors=vectors)
        for r,v in zip(rows,vectors,strict=True):
            self.items[r["id"]]={**r,"vector":v}

    def query(self,description="",picture=None,minimum=.65,**options):
        text,cams,lo,hi,date=filters(description,**options)
        if picture is None and not text:
            raise ValueError("请描述物件或衣着")
        if not .4<=minimum<=1:
            raise ValueError("请设置有效相似度")
        q=self.encoder.encode(text=text)[0] if picture is None else self.encoder.encode(images=[picture])[0]
        hits=[]
        for r in self.items.values():
            stamp=r["stamp"]
            seconds=int(stamp[11:13])*3600+int(stamp[14:16])*60+int(stamp[17:])
            if r["camera"] not in cams or not stamp.startswith(date) or not lo<=seconds<=hi:
                continue
            score=float(q@r["vector"])
            if picture is not None and score<minimum:continue
            hits.append(dict(id=r["id"],stamp=stamp,camera=r["camera"],score=round(score,5)))
        hits.sort(key=lambda h:(-h["score"],h["id"]))
        if picture is not None:
            # Suppress the shared visual background at each camera. Never use ids
            # or time for similarity. Keep close alternatives for manual review.
            def norm(v):
                return v / max(float(np.linalg.norm(v)),1e-8)
            bank=list(self.items.values())
            query=norm(q-.8*np.mean([r["vector"] for r in bank],axis=0)) if bank else q
            candidates=[]
            for camera in CAMERAS:
                vectors=[r["vector"] for r in bank if r["camera"]==camera]
                group=[h for h in hits if h["camera"]==camera]
                if not group:continue
                if len(vectors)>=4:
                    center=.8*np.mean(vectors,axis=0)
                    for h in group:
                        h["rank"]=float(query@norm(self.items[h["id"]]["vector"]-center))
                    group.sort(key=lambda h:-h["rank"])
                    best=group[0]["rank"]
                    group=[h for i,h in enumerate(group) if h["score"]>=.90 or
                           (i<2 and h["rank"]>=max(.10,best-.09))]
                candidates.extend(group[:5])
            hits=sorted(candidates,key=lambda h:h["stamp"])
        else: hits=hits[:5]
        clock=lambda t:f"{t//3600:02}:{t//60%60:02}:{t%60:02}"
        desc=" · ".join([text or "外观相似"," / ".join(sorted(cams)) or "无交集",date or "所有日期",
                         f"{clock(lo)} – {clock(hi)}" if lo<=hi else "无交集"])
        return dict(parsed=desc,hits=hits)
