"""Stage the FNV-NX browser shader pilot with tools and runtime test fixtures."""

import argparse
import hashlib
import json
import shutil
from pathlib import Path


RUNTIME = {
    "ps_0d9a0e2bde87c428.bin",
    "ps_56c2c0c87e6bf17b.bin",
    "ps_c8bf07ea26d464be.bin",
    "vs_7196d0d4ea542105.bin",
    "vs_f3709aab9b75efdb.bin",
}


def copy_selected(source, destination, names):
    destination.mkdir(parents=True, exist_ok=True)
    for name in names:
        shutil.copyfile(source / name, destination / name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("preview", "upstream", "translator", "header", "shaderpackage", "captures", "variants"):
        parser.add_argument(name, type=Path)
    parser.add_argument("--runtime-from-nro", action="store_true", help="Read the runtime shaders embedded in the NRO")
    args = parser.parse_args()
    site = Path(__file__).resolve().parents[1]
    preview = args.preview.resolve()
    if preview.is_relative_to(site) or (preview / ".git").exists():
        parser.error("choose a preview directory outside the installer checkout")
    manifest = preview / "release/manifest.json"
    settings = json.loads(manifest.read_text(encoding="utf-8-sig"))
    release = preview / "release" / settings["version"]
    tools = preview / "shader-tools"
    copy_selected(site, preview, ["app.js", "index.html", "editions.js", "install.js", "release.js",
                                  "shader-build.js", "shader-build-worker.js", "shader-dictionary.js", "shader-index.js"])
    copy_selected(args.upstream, tools, ["glsl_worker.js", "uam_worker.js", "LICENSE", "NOTICES.md"])
    copy_selected(args.upstream / "lib", tools / "lib", ["build.js", "chain.js", "cpdb.js", "glsl_job.js", "nro.js", "package.js",
                  "pool.js", "py.js", "sources.js", "uam.js", "variants.js", "xex.js", "xexp.js", "zstd.js"])
    copy_selected(args.upstream / "wasm", tools / "wasm",
                  [base + suffix for base in ("dxc_web", "spirv_cross", "uam", "zstd") for suffix in (".mjs", ".wasm")])
    copy_selected(args.translator, tools / "wasm", ["renut_hlsl.mjs", "renut_hlsl.wasm"])
    shutil.copytree(args.upstream / "py", tools / "py", dirs_exist_ok=True)
    shutil.copytree(args.upstream / "vendor/pyodide", tools / "vendor/pyodide", dirs_exist_ok=True)

    disc_bytes = args.shaderpackage.read_bytes()
    containers = []
    seen = set()
    for capture in sorted(args.captures.glob("*.bin")):
        raw = capture.read_bytes()
        offset = disc_bytes.find(raw)
        sha = hashlib.sha256(raw).hexdigest()
        if offset >= 0 and sha not in seen:
            containers.append({"at": offset, "length": len(raw), "sha256": sha})
            seen.add(sha)
    if len(containers) != 614:
        raise ValueError(f"Expected 614 distinct disc shaders, found {len(containers)}")
    sources = {"files": [{
        "file": "Data/Shaders/shaderpackage.sdp", "offset": 0, "stored": len(disc_bytes),
        "size": len(disc_bytes), "codec": "raw", "containers": containers,
    }]}
    if args.runtime_from_nro:
        if (release / "runtime").exists():
            raise ValueError("Stage the NRO-backed mode in a fresh preview without runtime fixtures")
        sources["runtimeFromNro"] = sorted(name[:3] + name[3:-4].upper() for name in RUNTIME)
    else:
        runtime = release / "runtime"
        copy_selected(args.captures, runtime, sorted(RUNTIME))
        sources["runtime"] = [
            {"name": name, "sha256": hashlib.sha256((runtime / name).read_bytes()).hexdigest()}
            for name in sorted(RUNTIME)
        ]
    (release / "shader-sources.json").write_text(json.dumps(sources, separators=(",", ":")), encoding="utf-8")
    shutil.copyfile(args.header, release / "shader_common.h")
    shutil.copyfile(args.variants, release / "variants.txt")
    settings["generateShaders"] = True
    manifest.write_text(json.dumps(settings, indent=2) + "\n", encoding="utf-8")
    runtime_mode = "from the NRO" if args.runtime_from_nro else "from local fixtures"
    print(f"Staged {len(containers)} disc shaders and {len(RUNTIME)} runtime shaders {runtime_mode} in {preview}")


if __name__ == "__main__":
    main()
