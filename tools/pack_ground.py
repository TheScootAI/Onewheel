"""Pack Poly Haven ground materials into two web textures per layer.

    python3 tools/pack_ground.py <dir with *_diff/_nor_gl/_arm/_disp jpgs> public/assets/ground

  <name>_col.webp  RGB = albedo with ambient occlusion baked in, A = height
  <name>_nrm.webp  R,G = tangent-space normal x,y (OpenGL convention), B = roughness

Sources (CC0, polyhaven.com): forest_leaves_04, forest_ground_04, leaves_forest_ground,
forrest_ground_01.
"""
import sys
from pathlib import Path
from PIL import Image, ImageChops

LAYERS = {  # output name -> (Poly Haven id, resolution)
    "needles": ("forest_leaves_04", "2k"),
    "trail": ("forest_ground_04", "2k"),
    "leaves": ("leaves_forest_ground", "1k"),
    "grass": ("forrest_ground_01", "1k"),
}

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
for name, (pid, res) in LAYERS.items():
    load = lambda kind, mode: Image.open(src / f"{pid}_{kind}_{res}.jpg").convert(mode)
    diff, nor, arm, disp = load("diff", "RGB"), load("nor_gl", "RGB"), load("arm", "RGB"), load("disp", "L")
    ao, rough, _ = arm.split()
    # bake 60% of the ambient occlusion into the albedo
    ao_soft = ao.point(lambda v: int(255 * (0.4 + 0.6 * v / 255)))
    col = ImageChops.multiply(diff, Image.merge("RGB", (ao_soft, ao_soft, ao_soft)))
    lo, hi = disp.getextrema()  # stretch height to the full range
    height = disp.point(lambda v: int(255 * (v - lo) / max(1, hi - lo)))
    col.putalpha(height)
    nx, ny, _ = nor.split()
    nrm = Image.merge("RGB", (nx, ny, rough))
    col.save(out / f"{name}_col.webp", quality=82, method=6, alpha_quality=85)
    nrm.save(out / f"{name}_nrm.webp", quality=88, method=6)
    print(name, col.size, (out / f"{name}_col.webp").stat().st_size // 1024, "KB +", (out / f"{name}_nrm.webp").stat().st_size // 1024, "KB")
