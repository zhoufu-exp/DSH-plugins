"""Generate scenes/scene.mvsj: 1QA9 CD2/CD58 with the CD58 interface highlighted.

- 1QA9 assembly 1: CD2 (chain A) blue cartoon, CD58 (chain B) orange cartoon.
- CD58 interface residues: ball-and-stick coloured by atom element (C grey,
  N blue, O red, S gold), with dark residue labels.
- 1HNF full extracellular CD2: teal cartoon, aligned onto 1QA9 CD2 by the Kabsch
  matrix, 55% opaque.
- White canvas.
"""
import json
import urllib.request
from pathlib import Path

import numpy as np

URL = 'https://files.rcsb.org/download/1QA9.cif'
OUT = Path(__file__).resolve().parent.parent / 'scenes' / 'scene.mvsj'

# Kabsch transform mapping 1HNF coordinates into the 1QA9 frame (RMSD 1.98 A
# over 99 common CA atoms); column-major 4x4 for MVS `transform.matrix`.
HNF_MATRIX = [
    0.764307, -0.170437, 0.621922, 0.0,
    0.115018, 0.985006, 0.128589, 0.0,
    -0.634513, -0.026749, 0.77245, 0.0,
    20.65921, -9.988407, 19.510155, 1.0,
]

CONTACT_CUTOFF = 4.0


def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'dsh-molstar'})
    with urllib.request.urlopen(req, timeout=60) as response:
        return response.read().decode('utf-8', 'replace')


def parse_atom_site(text):
    lines = text.splitlines()
    columns = None
    rows = []
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if line == 'loop_':
            j = i + 1
            cols = []
            while j < len(lines) and lines[j].strip().startswith('_atom_site.'):
                cols.append(lines[j].strip().split('.', 1)[1])
                j += 1
            if cols and 'group_PDB' in cols:
                while j < len(lines):
                    row = lines[j].strip()
                    if row.startswith('#') or row.startswith('loop_') or row.startswith('_') or row == '':
                        break
                    rows.append(row.split())
                    j += 1
                columns = cols
                break
        i += 1
    index = {name: k for k, name in enumerate(columns)}
    atoms = []
    for row in rows:
        if len(row) < len(columns):
            continue
        atoms.append({name: row[k] for name, k in index.items()})
    return atoms


def collect(atoms, chain):
    """Residue -> list of heavy-atom coordinates, plus CA coordinates per residue."""
    heavy = {}
    ca = {}
    for atom in atoms:
        if atom.get('group_PDB') != 'ATOM':
            continue
        if atom.get('auth_asym_id') != chain:
            continue
        model = atom.get('pdbx_PDB_model_num')
        if model is not None and model not in ('1', '.'):
            continue
        seq = atom.get('auth_seq_id')
        if seq in (None, '.', '?'):
            continue
        comp = atom.get('label_comp_id') or atom.get('auth_comp_id')
        element = (atom.get('type_symbol') or '').upper()
        xyz = [float(atom['Cartn_x']), float(atom['Cartn_y']), float(atom['Cartn_z'])]
        key = (int(seq), comp)
        if element not in ('H', 'D'):
            heavy.setdefault(key, []).append(xyz)
        if atom.get('label_atom_id') == 'CA':
            ca[key] = xyz
    return heavy, ca


def main():
    atoms = parse_atom_site(fetch(URL))
    a_heavy, _ = collect(atoms, 'A')
    b_heavy, b_ca = collect(atoms, 'B')

    a_xyz = np.array([xyz for xyzs in a_heavy.values() for xyz in xyzs])
    contacts = []
    for key, xyzs in b_heavy.items():
        b_xyz = np.array(xyzs)
        distances = np.sqrt(((b_xyz[:, None, :] - a_xyz[None, :, :]) ** 2).sum(axis=2))
        dmin = float(distances.min())
        if dmin <= CONTACT_CUTOFF:
            contacts.append((key[0], key[1], dmin))
    contacts.sort()

    def component_expr(seq):
        return {'auth_asym_id': 'B', 'auth_seq_id': seq}

    def label_text(seq, comp):
        return comp[:1].upper() + comp[1:].lower() + str(seq)

    interface_selector = [component_expr(seq) for seq, _, _ in contacts]
    labels = []
    for seq, comp, _ in contacts:
        position = b_ca.get((seq, comp))
        if position is None:
            continue
        labels.append({
            'kind': 'primitive',
            'params': {
                'kind': 'label',
                'position': [round(v, 2) for v in position],
                'text': label_text(seq, comp),
                'label_color': '#202020',
            },
        })

    scene = {
        'metadata': {'version': '1', 'title': 'Mol* scene channel — CD2/CD58 interface (1QA9 + 1HNF)'},
        'root': {
            'kind': 'root',
            'children': [
                {
                    'kind': 'download',
                    'params': {'url': 'https://files.rcsb.org/download/1QA9.pdb'},
                    'children': [
                        {
                            'kind': 'parse',
                            'params': {'format': 'pdb'},
                            'children': [
                                {
                                    'kind': 'structure',
                                    'params': {'type': 'assembly', 'assembly_id': '1'},
                                    'children': [
                                        {
                                            'kind': 'component',
                                            'params': {'selector': {'auth_asym_id': 'A'}},
                                            'children': [
                                                {
                                                    'kind': 'representation',
                                                    'params': {'type': 'cartoon'},
                                                    'children': [
                                                        {'kind': 'color', 'params': {'color': '#3f7bd8'}},
                                                    ],
                                                },
                                            ],
                                        },
                                        {
                                            'kind': 'component',
                                            'params': {'selector': {'auth_asym_id': 'B'}},
                                            'children': [
                                                {
                                                    'kind': 'representation',
                                                    'params': {'type': 'cartoon'},
                                                    'children': [
                                                        {'kind': 'color', 'params': {'color': '#e07b39'}},
                                                    ],
                                                },
                                            ],
                                        },
                                        {
                                            'kind': 'component',
                                            'params': {'selector': interface_selector},
                                            'children': [
                                                {
                                                    'kind': 'representation',
                                                    'params': {'type': 'ball_and_stick', 'size_factor': 1.3},
                                                    'children': [
                                                        {'kind': 'color', 'params': {'selector': {'type_symbol': 'C'}, 'color': '#909090'}},
                                                        {'kind': 'color', 'params': {'selector': {'type_symbol': 'N'}, 'color': '#3050f8'}},
                                                        {'kind': 'color', 'params': {'selector': {'type_symbol': 'O'}, 'color': '#ff0d0d'}},
                                                        {'kind': 'color', 'params': {'selector': {'type_symbol': 'S'}, 'color': '#e0b000'}},
                                                    ],
                                                },
                                            ],
                                        },
                                        {
                                            'kind': 'primitives',
                                            'params': {
                                                'color': '#e07b39',
                                                'label_color': '#202020',
                                                'label_show_tether': True,
                                                'label_tether_length': 1.5,
                                            },
                                            'children': labels,
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
                {
                    'kind': 'download',
                    'params': {'url': 'https://files.rcsb.org/download/1HNF.cif'},
                    'children': [
                        {
                            'kind': 'parse',
                            'params': {'format': 'mmcif'},
                            'children': [
                                {
                                    'kind': 'structure',
                                    'params': {'type': 'model'},
                                    'children': [
                                        {'kind': 'transform', 'params': {'matrix': HNF_MATRIX}},
                                        {
                                            'kind': 'component',
                                            'params': {'selector': 'polymer'},
                                            'children': [
                                                {
                                                    'kind': 'representation',
                                                    'params': {'type': 'cartoon'},
                                                    'children': [
                                                        {'kind': 'color', 'params': {'color': '#2fb3a3'}},
                                                        {'kind': 'opacity', 'params': {'opacity': 0.55}},
                                                    ],
                                                },
                                            ],
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
                {'kind': 'canvas', 'params': {'background_color': '#ffffff'}},
            ],
        },
    }

    OUT.write_text(json.dumps(scene, indent=2) + '\n', encoding='utf-8')
    print('wrote', OUT)
    print('interface residues:', len(contacts))
    for seq, comp, d in contacts:
        print('  %-4s %3d  min %.2f' % (comp, seq, d))
    print('labels:', len(labels))


if __name__ == '__main__':
    main()
