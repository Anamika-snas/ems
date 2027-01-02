"""paint.py <words.pt> <jobs.json> : paints.
job = {out, words, w, h, seed, refs: [pictures], steps, mask, base, strength}; with `mask` and `base` only the masked part is painted anew."""
import sys, os, json, time, torch, numpy as np
from PIL import Image
from safetensors import safe_open
from accelerate import init_empty_weights
from accelerate.utils import set_module_tensor_to_device
from diffusers.models.autoencoders.vae import DecoderOutput
from diffusers import Flux2Transformer2DModel, AutoencoderKLFlux2, FlowMatchEulerDiscreteScheduler, Flux2KleinPipeline, Flux2KleinInpaintPipeline

M = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "models", "klein")
words, jobs = torch.load(sys.argv[1]), json.load(open(sys.argv[2], encoding="utf-8"))
t0 = time.time()
torch.cuda.set_per_process_memory_fraction(.86)        # rather tidy up than spill into slow shared memory
with init_empty_weights():
    tr = Flux2Transformer2DModel.from_config(Flux2Transformer2DModel.load_config(M + "/transformer"))
with safe_open(M + "/transformer/diffusion_pytorch_model.safetensors", "pt", device="cuda") as f:
    for k in f.keys():
        t = f.get_tensor(k)
        small = t.ndim == 2 and "norm" not in k and "embed" not in k and "proj_out" not in k and "modulation" not in k
        set_module_tensor_to_device(tr, k, "cuda", value=t, dtype=torch.float8_e4m3fn if small else torch.bfloat16)
tr.eval(); tr.enable_layerwise_casting(torch.float8_e4m3fn, torch.bfloat16, skip_modules_pattern=("norm", "embed", "proj_out", "modulation"))
vae = AutoencoderKLFlux2.from_pretrained(M + "/vae", torch_dtype=torch.bfloat16).to("cuda"); vae.enable_tiling(); vae.tile_sample_min_size = 512; vae.tile_latent_min_size = 64
def in_tiles(run, x, size, out):
    """Runs the coder over half-overlapping tiles. Every tile comes out with a slightly different tint, so the tiles are
    first balanced against their neighbours and then melted together; the usual way leaves faint upright edges in a sky."""
    H, W = x.shape[-2:]; cut = lambda n: sorted({*range(0, max(n - size, 0), size // 2), max(n - size, 0)}); at = [(a, b) for a in cut(H) for b in cut(W)]
    got = [run(x[..., a:a + size, b:b + size]).float().cpu() for a, b in at]; k = lambda n: round(n * out); rows, want = [], []
    for i, (a, b) in enumerate(at):
        for j, (c, d) in enumerate(at[:i]):
            y0, y1, x0, x1 = k(max(a, c)), k(min(a, c) + size), k(max(b, d)), k(min(b, d) + size)
            if y1 <= y0 or x1 <= x0: continue
            u = got[i][..., y0 - k(a):y1 - k(a), x0 - k(b):x1 - k(b)] - got[j][..., y0 - k(c):y1 - k(c), x0 - k(d):x1 - k(d)]; n = ((y1 - y0) * (x1 - x0)) ** .5; r = torch.zeros(len(at)); r[i], r[j] = n, -n; rows.append(r); want.append(-u.mean((0, 2, 3)) * n)
    rows.append(torch.ones(len(at)) * size); want.append(torch.zeros(got[0].shape[1])); off = torch.linalg.lstsq(torch.stack(rows), torch.stack(want)).solution
    w = torch.sin((torch.arange(k(size)) + .5) / k(size) * torch.pi) ** 2 + 1e-3; w = w[:, None] * w; total = torch.zeros(*got[0].shape[:2], k(H), k(W)); weight = torch.zeros(k(H), k(W))
    for (a, b), g, o in zip(at, got, off): total[..., k(a):k(a + size), k(b):k(b + size)] += (g + o[None, :, None, None]) * w; weight[k(a):k(a + size), k(b):k(b + size)] += w
    return (total / weight).to(x.device, x.dtype)


def decode(z, return_dict=True): x = in_tiles(lambda t: vae.decoder(vae.post_quant_conv(t) if vae.post_quant_conv is not None else t), z, 64, 8); return DecoderOutput(sample=x) if return_dict else (x,)


vae.tiled_decode = decode; vae._tiled_encode = vae.tiled_encode = lambda x, **kw: in_tiles(lambda t: vae.quant_conv(vae.encoder(t)) if vae.quant_conv is not None else vae.encoder(t), x, 512, 1 / 8)
sch = FlowMatchEulerDiscreteScheduler.from_pretrained(M + "/scheduler")
parts = dict(scheduler=sch, vae=vae, text_encoder=None, tokenizer=None, transformer=tr)
pipe = Flux2KleinPipeline(**parts, is_distilled=True); fill = Flux2KleinInpaintPipeline(**parts, is_distilled=True)
for p in (pipe, fill): p.set_progress_bar_config(disable=True)
print(f"loaded {time.time() - t0:.0f}s VRAM {torch.cuda.memory_allocated() // 2**20}", flush=True)
for j in jobs:
    t = time.time(); w, h = j["w"], j["h"]
    pic = lambda p: Image.open(p).convert("RGB").resize((w, h), Image.LANCZOS) if not j.get("refsize") else Image.open(p).convert("RGB")
    kw = dict(prompt_embeds=words[j["words"]][1].to("cuda"), height=h, width=w, num_inference_steps=j.get("steps", 4), guidance_scale=1.)
    for again in range(4):                              # now and then a sheet comes out empty: once more with another seed
        kw["generator"] = torch.Generator("cuda").manual_seed(j.get("seed", 1) + 100 * again)
        with torch.no_grad():
            if "mask" in j:
                r = fill(image=pic(j["base"]), image_reference=[pic(p) for p in j["refs"]] if j.get("refs") else None, mask_image=Image.open(j["mask"]).convert("L").resize((w, h)), strength=j.get("strength", 1.), **kw)
            else:
                r = pipe(image=[pic(p) for p in j["refs"]] if j.get("refs") else None, callback_on_step_end=lambda p_, i, t_, k: (print(f'  step {i} {time.time() - t:.0f}s peak {torch.cuda.max_memory_allocated() // 2**20}', flush=True), torch.cuda.reset_peak_memory_stats(), k)[2], **kw)
        torch.cuda.empty_cache()
        if np.asarray(r.images[0]).max() > 0: break
    os.makedirs(os.path.dirname(os.path.abspath(j["out"])), exist_ok=True)
    r.images[0].save(j["out"])
    print(f"{j['out']} try {again} {time.time() - t:.0f}s VRAM {torch.cuda.max_memory_allocated() // 2**20}", flush=True)
