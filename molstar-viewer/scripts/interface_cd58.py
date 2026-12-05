import json
import urllib.request

import numpy as np

URL = 'https://files.rcsb.org/download/1QA9.cif'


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


def residues(atoms, chain):
    result = {}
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
        if element == 'H' or element == 'D':
            continue
        key = (int(seq), comp)
        result.setdefault(key, []).append(
            [float(atom['Cartn_x']), float(atom['Cartn_y']), float(atom['Cartn_z'])]
        )
    return result


def main():
    atoms = parse_atom_site(fetch(URL))
    a = residues(atoms, 'A')
    b = residues(atoms, 'B')
    a_xyz = np.array([xyz for xyzs in a.values() for xyz in xyzs])
    a_owner = np.array([key for key, xyzs in a.items() for _ in xyzs])

    contact_map = {}
    for (seq, comp), xyzs in b.items():
        b_xyz = np.array(xyzs)
        d2 = ((b_xyz[:, None, :] - a_xyz[None, :, :]) ** 2).sum(axis=2)
        dmin = float(np.sqrt(d2.min()))
        contact_map[(seq, comp)] = dmin

    for cutoff in (4.0, 4.5):
        hits = sorted([(seq, comp, d) for (seq, comp), d in contact_map.items() if d <= cutoff])
        print('cutoff', cutoff, 'residues:', len(hits))
        for seq, comp, d in hits:
            print('  %-4s %4d  min %.2f A' % (comp, seq, d))

    hits = [(seq, comp) for (seq, comp), d in contact_map.items() if d <= 4.0]
    print('json:', json.dumps([{'seq': s, 'comp': c} for s, c in sorted(hits)]))


if __name__ == '__main__':
    main()
