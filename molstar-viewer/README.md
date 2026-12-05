# Mol* molecular viewer

A DeepSeek Harness plugin that adds the [Mol* Viewer](https://molstar.org/viewer/) to the Web GUI's right Sidebar, so protein and molecular structures can be inspected without leaving a session.

A detailed usage guide (UI tour, scene recipes, troubleshooting) is available in [docs/USAGE.md](docs/USAGE.md).

## What it adds

- A right-Sidebar tab type, **Molecular viewer**, kept mounted while you switch tabs so a loaded structure and camera stay in place.
- A **Molecular viewer** card on the right Sidebar's guide page (the add-tab control).
- A molecule button in the composer tool row that opens the viewer tab, or reveals the tab already open in the current Session.

The tab's toolbar accepts one of four sources — a **MolViewSpec scene**, a 4-character **PDB entry** ID, an **AlphaFold** UniProt accession, or a **File URL** to a publicly readable structure file — plus quick example chips and an **Open in Mol*** link that opens the same view in a standalone browser tab.

## How it works

The body embeds the official Mol* Viewer from `https://molstar.org/viewer/` and drives it through its documented query parameters: `pdb`, `afdb`, and `structure-url` (with `structure-url-format` filled in when the URL ends in `.cif`, `.pdb`, `.gro`, `.sdf`, `.mol`, or `.mol2`). The last successfully loaded source is remembered in the browser's `localStorage` (`dsh.molstar-viewer.v1`), so reopening the tab restores it.

A failed or slow load never leaves the pane covered: after 15 seconds the loading state notes the delay, and after 30 seconds it gives way to a notice with **Reload** and **Open in Mol*** actions while the viewer stays reachable.

## Session-driven scenes (MolViewSpec)

The **Scene (MVS)** source makes the viewer a declarative surface: a scene file describes structures, components, representations, colors, camera, labels, measurements, and animations.

- The scene lives at [`scenes/scene.mvsj`](scenes/scene.mvsj). Edit it, or ask the agent to change it.
- The Host half serves it read-only at `/molstar-scene/scene.mvsj` (same origin, with CORS and an `ETag`).
- The tab fetches the scene text and loads it through the viewer's `mvs-data` parameter, so the common path needs no cross-origin request. Scenes too large to inline fall back to `mvs-url`.
- With **Auto-refresh** on, the tab follows the file's ETag and reloads the viewer when the file changes; a public `.mvsj` URL can also be entered directly.

Examples: *"只显示 A 链并染成蓝色，配体用球棍"*, *"给蛋白加分子表面，背景改成白色"*, *"标出 10 号和 42 号残基的距离"*, *"把镜头转到配体并加标签"*. The scene format covers component selection, coloring, representations, clipping, opacity, labels, measurements, and camera; [docs/SCENES.md](docs/SCENES.md) lists the node kinds, examples, and troubleshooting. Animations are MolViewSpec snapshot sequences; ask the agent to generate one when you want a movie-like sequence.

What a scene cannot do: it renders exactly what it describes, so it is not an interactive script over a running Mol* session (click selections, reading state back), and exporting a video file stays a manual step in the viewer's own Make Movie controls.

## Limitations

- Mol* runs in an iframe served by molstar.org, so a network connection is required, and the viewer keeps its own theme controls: it does not follow the Harness light/dark setting.
- Structures are fetched by molstar.org, not by the Host; a file URL must be publicly readable and allow cross-origin requests. Download and parse problems are reported inside the Mol* view.
- A scene small enough to inline is placed in the viewer's iframe URL, so its JSON reaches molstar.org; use a publicly hosted scene URL when the scene contains annotations you would rather not send.
- The scene route is read-only, serves exactly one file from this package, and caps it at 4 MiB. Cross-origin reads are limited to `https://molstar.org` (URL fallback) and the Desktop shell's opaque origin; a browser page reads it same-origin.
- Reloading a scene or structure resets the running Mol* session (trajectory playback, measurements, selections).

## Attribution

Mol* is developed by the Mol* project (PDBe, RCSB PDB, CEITEC and contributors) and is distributed under the MIT license. When using Mol*, cite: David Sehnal, Sebastian Bittrich, Mandar Deshpande, Radka Svobodová, Karel Berka, Václav Bazgier, Sameer Velankar, Stephen K Burley, Jaroslav Koča, Alexander S Rose. *Mol\* Viewer: modern web app for 3D visualization and analysis of large biomolecular structures.* Nucleic Acids Research, 2021.
