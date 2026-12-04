# FNV-NX Web Installer

This browser-based installer prepares the Switch SD card layout for [FNV-NX](https://github.com/CypherNoodle/FNV-NX). It supports the Xbox 360 disc build with Title ID `425307E0` and Media ID `4AC955AA` with Title Update 5 (`0.0.5.3`).

## Prepare the SD card

1. Open the page in desktop Chrome or Edge. To serve it locally, run `python -m http.server 8000 --bind 127.0.0.1` from this checkout and open [localhost](http://127.0.0.1:8000/).
2. Select your Xbox 360 ISO or its extracted directory with `default.xex` and `Data/`.
3. Select your original `tu00000003_00000000` package or the extracted TU5 directory. The installer verifies the three files required by the port and puts them in the expected locations.
4. Leave **FNV-NX build** on automatic to download the v1.0 installer runtime and compile the shader library and cache from your game in the browser. Compilation can take several minutes. If you already have a prepared kit, choose the folder that directly contains `fnv.nro`, `fnv.toml`, and `deko3d_glsl.bin`. Include the matching `deko3d_shaders.bin` and `deko3d_shaders.bin.idx`, plus `pipeline_list.bin` when available. The standalone v1.0 release and its runtime ZIP contain the executable and settings. The shader library and cache are generated during installation.
5. Optionally select your Fallout: New Vegas Xbox 360 DLC packages. Choose the STFS files directly.
6. Save the ZIP to a drive that supports files larger than 4 GiB, then extract its `switch/` folder to the root of your Switch SD card. Open `switch/fnv-nx/fnv.nro` from the Homebrew Menu in application mode.

The page streams the ZIP to disk and generates the VFS index from the actual files going into `game_root/`. Disc extras, locally extracted DLC files and existing saves are excluded. Game and build files are read in the browser. This repository contains the installer source and the supported disc file manifest.

## Coverage

The file manifest uses the Spanish TU5 test setup as its reference. With the matching `default.xex`, the installer accepts different sizes for six localized files: both credits files, `final_master_xml.dat`, `Fallout - Voices1.bsa`, `FalloutNV.esm`, and `FNVIntro.bik`. All six must be present and nonempty. The voice archive, master file, and intro must also have valid headers when their sizes differ. Other manifest sizes and the TU5 hashes must match.

## Test automatic runtime downloads

From the installer checkout, stage a new preview directory and serve it over loopback.

```powershell
python test/stage-release.py <build-folder> ../installer-preview --version tu5-pgo-pilot
python -m http.server 8137 --bind 127.0.0.1 --directory ../installer-preview
```

Serve a staging copy of the site with `release/manifest.json` and the release files under `release/<version>/`. The manifest contains `format: 1`, `target: "425307E0-4AC955AA-TU5"`, `version` and a `files` array with `name`, `size` in bytes and lowercase `sha256` for each file. Include `fnv.nro` and `fnv.toml`. You may include `pipeline_list.bin` from the same build.

In this mode the page downloads and verifies the runtime files and asks the player for the locally prepared shader library and optional cache pair. A site without a manifest uses the build-folder picker. Keep locally generated game shader files outside the published site.

## Test browser shader generation

`test/stage-shader-pilot.py` extends the staged preview with the reNut WebAssembly tools, FNV-NX's matching translator and header, and a shader source manifest. Run it with `--help` for the staging arguments.

The pilot verifies 614 shader containers from the player's `Data/Shaders/shaderpackage.sdp`. With `--runtime-from-nro` it reads the five runtime shaders from the selected release NRO, so no external capture files are needed. The earlier test mode still accepts local runtime capture fixtures. It translates and compiles the shaders in workers, builds the deko3d library and cache, and writes a matching cache index. The page needs only the game and TU5 selections when this mode is enabled. DLC remains optional.

The runtime fixtures stay local. The NRO-backed workflow needs a Switch build with the five runtime shaders embedded as a raw-frame package. The v1.0 release provides that build in its installer runtime ZIP.

## Credits

- FNV-NX port and maintenance by Cyphernoodle. [Port repository](https://github.com/CypherNoodle/FNV-NX)
- STFS, XDVDFS, ZIP and VFS index modules from ChanseyIsTheBest's reNut installer at commit `50ee2bc062fbe439b5f3ad891225362b06e3c338`, distributed under GPL-3.0. [Upstream installer](https://github.com/ChanseyIsTheBest/renut_nx_ultimate_installer/tree/50ee2bc062fbe439b5f3ad891225362b06e3c338)
- The browser shader toolchain uses that same upstream revision with the FNV-NX translator. See [shader tool notices](shader-tools/NOTICES.md) and the [v1.0 port source](https://github.com/CypherNoodle/FNV-NX/tree/v1.0) for licenses and corresponding source.
- Fallout: New Vegas was developed by Obsidian Entertainment and published by Bethesda Softworks.
