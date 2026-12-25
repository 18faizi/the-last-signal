"""Downloads CC0 source material from Poly Haven into the art cache.

usage: fetch.py CACHE textures|models RES NAME...
"""
import concurrent.futures, json, os, sys, urllib.request

UA = {"User-Agent": "Mozilla/5.0"}
MAPS = {"Diffuse": "diff", "nor_gl": "nor", "arm": "arm"}


def get(url, path):
    if os.path.exists(path):
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        data = r.read()
    with open(path + ".part", "wb") as f:
        f.write(data)
    os.replace(path + ".part", path)


def fetch(cache, kind, res, name):
    listing = f"{cache}/{kind}/{name}/files.json"
    get(f"https://api.polyhaven.com/files/{name}", listing)
    files = json.load(open(listing))
    base = f"{cache}/{kind}/{name}"
    if kind == "textures":
        for key, short in MAPS.items():
            if key in files:
                get(files[key][res]["jpg"]["url"], f"{base}/{short}.jpg")
    else:
        g = files["gltf"][res]["gltf"]
        get(g["url"], f"{base}/model.gltf")
        for rel, inc in g["include"].items():
            get(inc["url"], f"{base}/{rel}")


if __name__ == "__main__":
    cache, kind, res, *names = sys.argv[1:]
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        jobs = {pool.submit(fetch, cache, kind, res, n): n for n in names}
        for job in concurrent.futures.as_completed(jobs):
            if job.exception():
                print("FAILED", jobs[job], job.exception())
