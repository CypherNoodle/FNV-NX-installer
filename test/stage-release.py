"""Stage a local installer preview from an already built FNV-NX runtime."""

import argparse
import hashlib
import json
import re
import shutil
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("build", type=Path)
    parser.add_argument("output", type=Path, help="A new directory outside the installer checkout")
    parser.add_argument("--version", default="tu5-pgo-pilot")
    parser.add_argument("--media-id", action="append", help="Media ID supported by this runtime (repeatable)")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}", args.version):
        parser.error("invalid release version")
    if args.media_id and (len(set(args.media_id)) != len(args.media_id) or
                          any(not re.fullmatch(r"[0-9A-F]{8}", value) for value in args.media_id)):
        parser.error("each Media ID must be eight uppercase hexadecimal digits and listed once")
    source = Path(__file__).resolve().parents[1]
    output = args.output.resolve()
    if output.is_relative_to(source):
        parser.error("choose an output directory outside the installer checkout")
    names = ["fnv.nro", "fnv.toml"]
    if (args.build / "pipeline_list.bin").is_file():
        names.append("pipeline_list.bin")
    files = []
    for name in names:
        artifact = args.build / name
        size = artifact.stat().st_size
        if not 0 < size <= 128 * 1024**2:
            parser.error(f"unexpected size for {artifact}")
        with artifact.open("rb") as stream:
            if name == "fnv.nro":
                stream.seek(16)
                if stream.read(4) != b"NRO0":
                    parser.error(f"{artifact} is not an NRO")
                stream.seek(0)
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        files.append({"name": name, "size": size, "sha256": digest})
    output.mkdir()
    for name in ("index.html", "app.js", "style.css", "game-files.json", "editions.js", "install.js", "release.js", "LICENSE"):
        shutil.copyfile(source / name, output / name)
    shutil.copytree(source / "lib", output / "lib")
    release = output / "release"
    runtime = release / args.version
    runtime.mkdir(parents=True)
    for file in files:
        destination = runtime / file["name"]
        shutil.copyfile(args.build / file["name"], destination)
        with destination.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != file["sha256"]:
                raise ValueError(f"{destination.name} changed while staging")
    manifest = {"format": 1, "target": "425307E0-4AC955AA-TU5", "version": args.version, "files": files}
    if args.media_id:
        manifest["mediaIds"] = args.media_id
    (release / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(output)


if __name__ == "__main__":
    main()
