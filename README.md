# FNV-NX Web Installer

This browser-based installer prepares the Switch SD card layout for [FNV-NX](https://github.com/CypherNoodle/FNV-NX). It supports the Xbox 360 disc build with Title ID `425307E0` and Media ID `4AC955AA` with Title Update 5 (`0.0.5.3`).

## Prepare the SD card

1. Open the page in desktop Chrome or Edge. To serve it locally, run `python -m http.server 8000 --bind 127.0.0.1` from this checkout and open [localhost](http://127.0.0.1:8000/).
2. Select your Xbox 360 ISO or its extracted directory with `default.xex` and `Data/`.
3. Select your original `tu00000003_00000000` package or the extracted TU5 directory. The installer verifies the three files required by the port and puts them in the expected locations.
4. Select your FNV-NX build directory. It must contain `fnv.nro`, `fnv.toml` and `deko3d_glsl.bin`. Add the matching `deko3d_shaders.bin` and `deko3d_shaders.bin.idx`, plus `pipeline_list.bin` when available. Take all of these from the same build kit. The page uses the supplied shader libraries and cache.
5. Optionally select your Fallout: New Vegas Xbox 360 DLC packages. Choose the STFS files directly.
6. Save the ZIP to a drive that supports files larger than 4 GiB, then extract its `switch/` folder to the root of your Switch SD card. Open `switch/fnv-nx/fnv.nro` from the Homebrew Menu in application mode.

The page streams the ZIP to disk and generates the VFS index from the actual files going into `game_root/`. Disc extras, locally extracted DLC files and existing saves are excluded. Game and build files are read in the browser. This repository contains the installer source and the supported disc file manifest.

## Coverage

The file manifest was validated against the Spanish TU5 test setup. Other disc or language revisions need their own file manifest and compatible executable. This version assembles the selected build kit and validates file names and formats. Browser-side translation and compilation of game shaders are not implemented.

## Credits

- FNV-NX port and maintenance by Cyphernoodle. [Port repository](https://github.com/CypherNoodle/FNV-NX)
- STFS, XDVDFS, ZIP and VFS index modules from ChanseyIsTheBest's reNut installer at commit `50ee2bc062fbe439b5f3ad891225362b06e3c338`, distributed under GPL-3.0. [Upstream installer](https://github.com/ChanseyIsTheBest/renut_nx_ultimate_installer/tree/50ee2bc062fbe439b5f3ad891225362b06e3c338)
- Fallout: New Vegas was developed by Obsidian Entertainment and published by Bethesda Softworks.
