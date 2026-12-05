"""Compute the rigid transform that superposes 1HNF CD2 onto 1QA9 CD2.

Outputs the MVS `transform.matrix` (column-major 4x4) and the RMSD over CA atoms
of the aligned common region.
"""
import json
import urllib.request

import numpy as np

RCSB = 'https://files.rcsb.org/download/{}.cif'


def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'dsh-molstar'})
    with urllib.request.urlopen(req, timeout=60) as response:
        return response.read().decode('utf-8', 'replace')


def parse_atom_site(text):
    """Yield atom-site rows as dicts for the first model of chain A CA atoms."""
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
            if cols:
                while j < len(lines):
                    row = lines[j].strip()
                    if row.startswith('#') or row.startswith('loop_') or row.startswith('_') or row == '':
                        break
                    rows.append(row.split())
                    j += 1
                if 'group_PDB' in cols:
                    columns = cols
                    break
        i += 1
    if columns is None:
        raise SystemExit('no _atom_site loop found')
    index = {name: k for k, name in enumerate(columns)}
    parsed = []
    for row in rows:
        if len(row) < len(columns):
            continue
        item = {name: row[k] for name, k in index.items()}
        parsed.append(item)
    return parsed


def ca_map(atoms, chain):
    """Map auth seq id -> CA coordinates for one chain, polymer only, model 1."""
    result = {}
    order = []
    for atom in atoms:
        if atom.get('group_PDB') != 'ATOM':
            continue
        if atom.get('label_atom_id', '') != 'CA':
            continue
        if atom.get('auth_asym_id') != chain and atom.get('label_asym_id') != chain:
            continue
        model = atom.get('pdbx_PDB_model_num')
        if model is not None and model not in ('1', '.'):
            continue
        seq = atom.get('auth_seq_id') or atom.get('label_seq_id')
        if seq in (None, '.', '?'):
            continue
        if seq in result:
            continue
        xyz = np.array([float(atom['Cartn_x']), float(atom['Cartn_y']), float(atom['Cartn_z'])])
        result[seq] = (atom.get('label_comp_id', ''), xyz)
        order.append(seq)
    return result, order


def nw_align(seq_a, seq_b):
    """Global alignment returning index pairs (a_index, b_index), simple scoring."""
    n, m = len(seq_a), len(seq_b)
    gap = -1
    score = np.zeros((n + 1, m + 1), dtype=float)
    trace = np.zeros((n + 1, m + 1), dtype=int)
    score[:, 0] = np.arange(n + 1) * gap
    score[0, :] = np.arange(m + 1) * gap
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            same = 1.0 if seq_a[i - 1] == seq_b[j - 1] else -1.0
            diagonal = score[i - 1, j - 1] + same
            up = score[i - 1, j] + gap
            left = score[i, j - 1] + gap
            best = max(diagonal, up, left)
            score[i, j] = best
            trace[i, j] = 0 if best == diagonal else (1 if best == up else 2)
    pairs = []
    i, j = n, m
    while i > 0 and j > 0:
        if trace[i, j] == 0:
            if seq_a[i - 1] == seq_b[j - 1]:
                pairs.append((i - 1, j - 1))
            i -= 1
            j -= 1
        elif trace[i, j] == 1:
            i -= 1
        else:
            j -= 1
    return list(reversed(pairs))


def kabsch(mobile, target):
    """Return rotation R and translation t with target ~ R @ mobile + t."""
    cm = mobile.mean(axis=0)
    ct = target.mean(axis=0)
    q = mobile - cm
    p = target - ct
    h = q.T @ p
    u, _, vt = np.linalg.svd(h)
    d = np.sign(np.linalg.det(vt.T @ u.T))
    rot = vt.T @ np.diag([1.0, 1.0, d]) @ u.T
    trans = ct - rot @ cm
    return rot, trans


def main():
    qa9 = parse_atom_site(fetch(RCSB.format('1QA9')))
    hnf = parse_atom_site(fetch(RCSB.format('1HNF')))

    qa9_map, qa9_order = ca_map(qa9, 'A')
    hnf_map, hnf_order = ca_map(hnf, 'A')
    print('1QA9 chain A CA residues:', len(qa9_order), qa9_order[:3], '...', qa9_order[-3:])
    print('1HNF chain A CA residues:', len(hnf_order), hnf_order[:3], '...', hnf_order[-3:])

    qa9_seq = [qa9_map[s][0] for s in qa9_order]
    hnf_seq = [hnf_map[s][0] for s in hnf_order]
    pairs = nw_align(hnf_seq, qa9_seq)
    print('aligned residue pairs:', len(pairs))

    mobile = np.array([hnf_map[hnf_order[i]][1] for i, _ in pairs])
    target = np.array([qa9_map[qa9_order[j]][1] for _, j in pairs])
    rot, trans = kabsch(mobile, target)

    fitted = mobile @ rot.T + trans
    rmsd = float(np.sqrt(((fitted - target) ** 2).sum(axis=1).mean()))
    print('RMSD (CA):', round(rmsd, 3), 'A')

    m = np.eye(4)
    m[:3, :3] = rot
    m[:3, 3] = trans
    column_major = [round(float(m[i, j]), 6) for j in range(4) for i in range(4)]
    print('MVS matrix (column-major 4x4):')
    print(json.dumps(column_major))

    # Sanity check: transformed first aligned mobile point.
    probe = mobile[0] @ rot.T + trans
    print('probe mobile->target:', np.round(probe, 2), 'expected', np.round(target[0], 2))


if __name__ == '__main__':
    main()
