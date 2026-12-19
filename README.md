# FNV-NX Web Installer

This browser-based installer prepares the Switch SD card layout for [FNV-NX](https://github.com/CypherNoodle/FNV-NX). It detects the disc's Media ID from `default.xex` and checks the executable and update against the matching edition.

| Xbox 360 disc | Media ID | TU5 version | TU5 package |
| --- | --- | --- | --- |
| Spanish | `4AC955AA` | `0.0.5.3` | `tu00000003_00000000` |
| English | `6470401C` | `0.0.5.1` | `tu00000001_00000000` |
| French | `78FF7252` | `0.0.5.5` | `tu00000005_00000000` |

All three editions share Title ID `425307E0` and the same runtime. ReXGlue produces the same patched image byte for byte for the three validated disc and update pairs. The installer preserves the French disc's text and voice files. Use French DLC packages for French expansion dialogue and text.

A community member confirmed Italian Media ID `28D1E279` on Switch. Use `tu00000006_00000000` or its extracted files. The installer checks that the TU5 patch targets the selected disc and checks the format of the companion update files. Use the original 19,928-byte `Fallout.ini` without editing it. A Switch user reported successful gameplay with a 19,929-byte padded copy, which remains supported.

## Prepare the SD card

1. Open the page in desktop Chrome or Edge. To serve it locally, run `python -m http.server 8000 --bind 127.0.0.1` from this checkout and open [localhost](http://127.0.0.1:8000/).
2. Select your Xbox 360 ISO or its extracted directory with `default.xex` and `Data/`.
3. Select the original TU5 package from the table or its extracted directory. The installer verifies all three required files against the detected disc. Package names alone do not identify the update version.
4. **v1.3 includes new shaders.** When upgrading manually, copy all ten files from `switch/fnv-nx/`, including the shader cache, its matching index the three files in `mako-fg/` ([MAKO credits](https://github.com/CypherNoodle/FNV-NX/blob/v1.3/README.md#credits-and-license)) and the startup plan in `cache/`. Updating only the NRO and TOML leaves the old shaders in place. For the tested console build with the optimized shaders, download and extract [FNV-NX-v1.3-installer-runtime.zip](https://github.com/CypherNoodle/FNV-NX/releases/download/v1.3/FNV-NX-v1.3-installer-runtime.zip). Under **FNV-NX build**, choose its `switch/fnv-nx` folder. Leave the build selection on automatic to download the same runtime and optimized shader caches. The installer verifies every downloaded file before writing the SD ZIP. LSFG requires your own compatible Lossless.dll in switch/fnv-nx/lsfg/.
5. Optionally select your Fallout: New Vegas Xbox 360 DLC packages. Choose the STFS files directly.
6. Save the ZIP to a drive that supports files larger than 4 GiB, then extract its `switch/` folder to the root of your Switch SD card. Open `switch/fnv-nx/fnv.nro` from the Homebrew Menu in application mode.

The page streams the ZIP to disk and generates the VFS index from the actual files going into `game_root/`. Disc extras, locally extracted DLC files and existing saves are excluded. Game and build files are read in the browser. This repository contains the installer source and the supported disc file manifest.

## Coverage

The file manifest uses the Spanish TU5 test setup as its reference. With the matching `default.xex`, the installer accepts different sizes for six localized files: both credits files, `final_master_xml.dat`, `Fallout - Voices1.bsa`, `FalloutNV.esm`, and `FNVIntro.bik`. All six must be present and nonempty. The voice archive, master file, and intro must also have valid headers when their sizes differ. Other manifest sizes and the TU5 hashes must match.

To add another edition that produces the same patched image, verify the image using ReXGlue, add its executable and TU5 hashes and any edition-specific file sizes to `editions.js`, and list its Media ID in `release/manifest.json`. A different patched image needs its own verified runtime and shader inputs.

## Test automatic runtime downloads

From the installer checkout, stage a new preview directory and serve it over loopback.

```powershell
python test/stage-release.py <build-folder> ../installer-preview --version tu5-pgo-pilot
python -m http.server 8137 --bind 127.0.0.1 --directory ../installer-preview
```

Serve a staging copy of the site with `release/manifest.json` and the release files under `release/<version>/`. The manifest contains `format: 1`, `target: "425307E0-4AC955AA-TU5"`, `version` and a `files` array with `name`, `size` in bytes and lowercase `sha256` for each file. Use `--media-id` for each edition verified with that runtime. A manifest without `mediaIds` defaults to the Media ID in `target`. Include `fnv.nro` and `fnv.toml`. You may include `pipeline_list.bin` from the same build.

In this mode the page downloads and verifies the runtime files and asks the player for the locally prepared shader library and optional cache pair. A site without a manifest uses the build-folder picker. Keep locally generated game shader files outside the published site.

## Test browser shader generation

`test/stage-shader-pilot.py` extends the staged preview with the reNut WebAssembly tools, FNV-NX's matching translator and header, and a shader source manifest. Run it with `--help` for the staging arguments.

The pilot verifies 614 shader containers from the player's `Data/Shaders/shaderpackage.sdp`. With `--runtime-from-nro` it reads the five runtime shaders from the selected release NRO, so no external capture files are needed. The earlier test mode still accepts local runtime capture fixtures. It translates and compiles the shaders in workers, builds the deko3d library and cache, and writes a matching cache index. The page needs only the game and TU5 selections when this mode is enabled. DLC remains optional.

The experimental browser shader workflow used the v1.0 NRO with embedded runtime shaders. Automatic v1.3 installs download the verified release shader caches from GitHub Pages.

## Credits

- FNV-NX port and maintenance by Cyphernoodle. [Port repository](https://github.com/CypherNoodle/FNV-NX)
- STFS, XDVDFS, ZIP and VFS index modules from ChanseyIsTheBest's reNut installer at commit `50ee2bc062fbe439b5f3ad891225362b06e3c338`, distributed under GPL-3.0. [Upstream installer](https://github.com/ChanseyIsTheBest/renut_nx_ultimate_installer/tree/50ee2bc062fbe439b5f3ad891225362b06e3c338)
- The browser shader toolchain uses that same upstream revision with the FNV-NX translator. See [shader tool notices](shader-tools/NOTICES.md) and the [v1.0 port source](https://github.com/CypherNoodle/FNV-NX/tree/v1.0) for licenses and corresponding source.
- Fallout: New Vegas was developed by Obsidian Entertainment and published by Bethesda Softworks.
