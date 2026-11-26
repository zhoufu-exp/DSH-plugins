# Mol* molecular viewer

A DeepSeek Harness plugin that adds the [Mol* Viewer](https://molstar.org/viewer/) to the Web GUI's right Sidebar, so protein and molecular structures can be inspected without leaving a session.

## What it adds

- A right-Sidebar tab type, **Molecular viewer**, kept mounted while you switch tabs so a loaded structure and camera stay in place.
- A **Molecular viewer** card on the right Sidebar's guide page (the add-tab control).
- A molecule button in the composer tool row that opens the viewer tab, or reveals the tab already open in the current Session.

The tab's toolbar accepts one of three structure sources — a 4-character **PDB entry** ID, an **AlphaFold** UniProt accession, or a **File URL** to a publicly readable structure file — plus quick example chips and an **Open in Mol*** link that opens the same view in a standalone browser tab.

## How it works

The body embeds the official Mol* Viewer from `https://molstar.org/viewer/` and drives it through its documented query parameters: `pdb`, `afdb`, and `structure-url` (with `structure-url-format` filled in when the URL ends in `.cif`, `.pdb`, `.gro`, `.sdf`, `.mol`, or `.mol2`). The last successfully loaded source is remembered in the browser's `localStorage` (`dsh.molstar-viewer.v1`), so reopening the tab restores it.

A failed or slow load never leaves the pane covered: after 15 seconds the loading state notes the delay, and after 30 seconds it gives way to a notice with **Reload** and **Open in Mol*** actions while the viewer stays reachable.

## Limitations

- Mol* runs in an iframe served by molstar.org, so a network connection is required, and the viewer keeps its own theme controls: it does not follow the Harness light/dark setting.
- Structures are fetched by molstar.org, not by the Host; a file URL must be publicly readable and allow cross-origin requests. Download and parse problems are reported inside the Mol* view. The plugin sends nothing else and stores no structure data.
- The toolbar reloads the viewer for each new structure, which resets a running Mol* session (trajectory playback, measurements, selections).

## Attribution

Mol* is developed by the Mol* project (PDBe, RCSB PDB, CEITEC and contributors) and is distributed under the MIT license. When using Mol*, cite: David Sehnal, Sebastian Bittrich, Mandar Deshpande, Radka Svobodová, Karel Berka, Václav Bazgier, Sameer Velankar, Stephen K Burley, Jaroslav Koča, Alexander S Rose. *Mol\* Viewer: modern web app for 3D visualization and analysis of large biomolecular structures.* Nucleic Acids Research, 2021.
