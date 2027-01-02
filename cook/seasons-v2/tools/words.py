"""words.py <prompts.json> <out.pt> : turns the written directions into what the painter reads. Its own process, so that
the text model leaves the graphics card before the painter needs it."""
import sys, os, json, torch
from transformers import AutoConfig, AutoTokenizer, Qwen3ForCausalLM
from diffusers.pipelines.flux2.pipeline_flux2_klein import Flux2KleinPipeline

M = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "models", "klein")
src, out = sys.argv[1:3]
words = json.load(open(src, encoding="utf-8"))
old = torch.load(out) if os.path.exists(out) else {}
todo = {k: v for k, v in words.items() if old.get(k, (None,))[0] != v}
if todo:
    cfg = AutoConfig.from_pretrained(M + "/text_encoder"); cfg.num_hidden_layers = 27; cfg.layer_types = cfg.layer_types[:27]   # only layers 9, 18 and 27 are read
    tok = AutoTokenizer.from_pretrained(M + "/tokenizer")
    te = Qwen3ForCausalLM.from_pretrained(M + "/text_encoder", config=cfg, dtype=torch.bfloat16, device_map="cuda", attn_implementation="sdpa", use_kernels=False)
    te.model.norm = torch.nn.Identity()
    with torch.no_grad():
        for k, v in todo.items():
            old[k] = (v, Flux2KleinPipeline._get_qwen3_prompt_embeds(te, tok, v, torch.bfloat16, "cuda").cpu())
    print("VRAM", torch.cuda.max_memory_allocated() // 2**20)
torch.save({k: old[k] for k in words}, out)
print("ready:", list(words))
