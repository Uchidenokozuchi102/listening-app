 # scripts/align_all.py
# 使い方:
#   python scripts/align_all.py                 # 全ID
#   UNIT=1 python scripts/align_all.py         # 1-01..1-30のみ
#   IDS=1-01,1-02 python scripts/align_all.py  # 指定IDのみ
import os, json, re, subprocess, pathlib, sys

def readlines(p):
    if not os.path.exists(p): return []
    with open(p, encoding="utf-8") as f:
        return [s.strip() for s in f if s.strip()]

def to2(x):
    try: return round(float(x)*100)/100
    except: return 0.0

def approx(en, duration):
    n=len(en)
    if n==0 or not duration or duration<=0: return [(0.0,0.0)]*n
    import re as _re
    w=[max(1,len(_re.sub(r"\s+","",s))) for s in en]; ssum=sum(w) or 1
    pause=min(0.25, duration/(n*5))
    avail=max(0.0, duration - pause*(n-1))
    t=0.0; used=0.0; segs=[]
    for i in range(n):
        dur_i=(avail-used) if i==n-1 else avail*(w[i]/ssum)
        st=t; ed=st+max(0.2,dur_i); used+=max(0.2,dur_i); t=ed+(pause if i<n-1 else 0.0)
        segs.append((to2(st), to2(ed)))
    return segs

def filter_question(id, en, ja):
    # もう除外しない
    return en, ja

def main():
    pl=json.load(open("assets/playlist.json",encoding="utf-8"))
    unit = os.getenv("UNIT")
    ids_env = os.getenv("IDS")
    allow_overwrite = os.getenv("FORCE","0") in ("1","true","True")

    targets=[]
    for l in pl.get("lessons",[]):
        id=l["id"]
        if unit and not id.startswith(f"{int(unit)}-"): continue
        if ids_env and id not in ids_env.split(","): continue
        targets.append((id, l["audio"]))

    pathlib.Path("assets/captions").mkdir(parents=True, exist_ok=True)
    pathlib.Path("tmp").mkdir(parents=True, exist_ok=True)

    done=0
    for id,audio in targets:
        out_json=f"assets/captions/{id}.json"
        if os.path.exists(out_json) and not allow_overwrite:
            print(f"[skip-exists] {id}")
            done+=1; continue

        enp=f"assets/text/{id}.en.txt"
        jap=f"assets/text/{id}.ja.txt"
        if not (os.path.exists(audio) and os.path.exists(enp)):
            print(f"[skip-missing] {id}"); continue

        en=readlines(enp)
        ja=readlines(jap) if os.path.exists(jap) else [""]*len(en)
        en, ja = filter_question(id, en, ja)

        outa=f"tmp/{id}.aeneas.json"
        try:
            subprocess.run([
                "python","-m","aeneas.tools.execute_task", audio, enp,
                "task_language=eng|is_text_type=plain|os_task_file_format=json|"
                "task_adjust_boundary_algorithm=percent|task_adjust_boundary_percent_value=50",
                outa
            ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except subprocess.CalledProcessError:
            pass

        fr=[]
        if os.path.exists(outa):
            aj=json.load(open(outa,encoding="utf-8"))
            fr=[(to2(f.get("begin","0")), to2(f.get("end","0"))) for f in aj.get("fragments",[])]

        if len(fr)!=len(en):
            try:
                r=subprocess.check_output([
                    "ffprobe","-v","error","-show_entries","format=duration",
                    "-of","default=noprint_wrappers=1:nokey=1", audio
                ], encoding="utf-8").strip()
                dur=float(r) if r else 0.0
            except Exception:
                dur=0.0
            fr=approx(en, dur)

        caps=[{"start":st,"end":ed,"en":en[i],"ja":(ja[i] if i<len(ja) else "")}
              for i,(st,ed) in enumerate(fr[:len(en)])]
        json.dump(caps, open(out_json,"w",encoding="utf-8"), ensure_ascii=False, indent=2)
        print(f"[done] {id} -> {len(caps)} lines")
        done+=1

    print(f"finished: {done}/{len(targets)}")
if __name__=="__main__":
    main()
