# Session-driven scenes (MolViewSpec)

The viewer tab's **Scene (MVS)** source turns the embedded Mol* Viewer into a declarative rendering surface: a scene file describes the structures, representations, colors, selections, camera, labels, measurements, and animations, and the viewer renders that description. You edit the file — or ask the agent to — and the viewer reloads.

## How the channel works

- The scene file is `scenes/scene.mvsj` in this package.
- The Host half serves it read-only at `/molstar-scene/scene.mvsj`, with an `ETag`. In a browser the page and the Host share an origin. The Desktop shell loads the page from `file://`, so the plugin builds the scene URL from the shell-provided Host base (`__DSH_TRANSPORT__.streamBaseUrl`), never from `location.origin`, and the route accepts that shell's opaque origin. Cross-origin reads are granted to `https://molstar.org` (URL fallback) and to the shell; other origins cannot read it.
- The tab fetches the scene text, validates it as JSON, compacts it, and loads it into the official Mol* Viewer through its documented `mvs-data` URL parameter. Scenes too large to inline (over ~8 KB encoded) fall back to `mvs-url`, which the viewer fetches itself.
- With **Auto-refresh** on, the tab polls the scene route's ETag every 2.5 s and reloads when the file changes. Turn it off to freeze the current view.
- Another public `.mvsj` URL works too: enter it in the scene field and press **Load**.

## What a scene can control

MolViewSpec builds exactly what you describe, so parts you do not list are not shown. The node kinds available here include:

| Node | Purpose |
|---|---|
| `download` + `parse` + `structure` | Fetch a structure file and make a model, assembly, symmetry, or symmetry mates |
| `component` | Select a subset: `polymer`, `protein`, `nucleic`, `ligand`, `ion`, `water`, `branched`, `coarse`, `all`, or a `ComponentExpression` (`label_asym_id`, `auth_asym_id`, sequence ranges, atom names, …) |
| `representation` | `cartoon`, `backbone`, `ball_and_stick`, `line`, `spacefill`, `carbohydrate`, `surface`, `putty` |
| `color` | Uniform color, or apply a color to a selector inside one representation |
| `color_from_uri` | Colors from an annotation file with categorical or continuous palettes |
| `clip`, `opacity` | Per-representation clipping plane and transparency |
| `label`, `tooltip` | Text on a component, and hover text |
| `focus` | Zoom the camera to a component |
| `camera`, `canvas` | Explicit target/position/up, and the canvas background |
| `primitives` + `primitive` | Distance measurements, angle measurements, arrows, ellipses, meshes, labels |
| `component_from_source` / `component_from_uri` | Components defined by annotations in the structure file or an external resource |

Animations (sequential snapshots with transitions and interpolated properties) are a MolViewSpec collection format documented at [molstar.org/mol-view-spec-docs/animations](https://molstar.org/mol-view-spec-docs/animations/). The bundled scene is a single tree; ask the agent to generate an animated `.mvsj` when you want a movie-like sequence.

## Recipes

Color one chain inside a cartoon and focus the ligand:

```json
{
  "kind": "component",
  "params": { "selector": "polymer" },
  "children": [
    {
      "kind": "representation",
      "params": { "type": "cartoon" },
      "children": [
        { "kind": "color", "params": { "color": "green" } },
        {
          "kind": "color",
          "params": {
            "selector": { "label_asym_id": "A", "beg_label_seq_id": 1, "end_label_seq_id": 50 },
            "color": "#6688ff"
          }
        }
      ]
    }
  ]
}
```

Show only a ligand, as ball and stick, and zoom in:

```json
{
  "kind": "component",
  "params": { "selector": "ligand" },
  "children": [
    {
      "kind": "representation",
      "params": { "type": "ball_and_stick" },
      "children": [{ "kind": "color", "params": { "color": "#cc3399" } }]
    },
    { "kind": "focus", "params": { "radius_factor": 0.8 } }
  ]
}
```

Molecular surface:

```json
{
  "kind": "component",
  "params": { "selector": "protein" },
  "children": [
    {
      "kind": "representation",
      "params": { "type": "surface", "surface_type": "molecular" },
      "children": [{ "kind": "color", "params": { "color": "#a8c4e0" } }]
    }
  ]
}
```

Clip a cartoon (the plane is expressed in Angstroms):

```json
{
  "kind": "representation",
  "params": { "type": "cartoon" },
  "children": [
    { "kind": "clip", "params": { "type": "plane", "point": [0, 0, 0], "normal": [0, 0, 1] } }
  ]
}
```

A distance measurement between two residues:

```json
{
  "kind": "primitives",
  "params": { "color": "#ffffff" },
  "children": [
    {
      "kind": "primitive",
      "params": {
        "kind": "distance_measurement",
        "start": { "label_asym_id": "A", "label_seq_id": 10 },
        "end": { "label_asym_id": "A", "label_seq_id": 42 }
      }
    }
  ]
}
```

Camera and background are siblings of the structure branch under `root`.

## Troubleshooting

- **"No scene file found"** — `scenes/scene.mvsj` is missing. Create it, or switch the source back to a PDB entry.
- **"Could not read the scene file"** — the route is unavailable (the profile has no Web server) or the request failed.
- **"The scene file is not valid MolViewSpec JSON"** — the file does not parse as JSON. A file that parses but is not a valid MVS tree shows the viewer's own error instead; load it at [molstar.org/viewer](https://molstar.org/viewer/) with `mvs-url` to read that error.
- **"The scene file is larger than the 4 MiB limit"** — the Host refuses to serve it. Keep scenes below 4 MiB; this limit applies to the URL fallback as well.
- **Nothing appears, or a partial view** — a scene renders exactly what it lists; add the components you expect to see.
- **"This scene is large, so it loads by URL"** — the scene no longer fits in the iframe URL. Browsers with Local Network Access restrictions may then block the viewer's fetch to the local route; keep scenes small enough to inline when that happens.

## References

- [MolViewSpec extension in Mol* Viewer](https://molstar.org/viewer-docs/extensions/mvs/) — `mvs-url`, `mvs-data`, `mvs-format`.
- [MolViewSpec tree schema](https://molstar.org/mol-view-spec-docs/tree-schema/) — every node kind and parameter.
- [Selectors](https://molstar.org/mol-view-spec-docs/selectors/) and [MolQL](https://molstar.org/mol-view-spec-docs/molql/).
- [Animations](https://molstar.org/mol-view-spec-docs/animations/).
- Viewer query parameters: [molstar.org/viewer-docs/query-parameters](https://molstar.org/viewer-docs/query-parameters/).
