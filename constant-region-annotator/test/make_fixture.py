# -*- coding: utf-8 -*-
"""Build test fixtures for the constant-region annotator plugin from the BsIgG workbook.

Ground truth is computed with an independent Needleman-Wunsch alignment in Python
(the same logic that reproduced Sheet1's mutation lists exactly), against the
germline parent sequences the plugin ships as defaults.
"""
import json
import os

import openpyxl

SRC = r"C:\工作文件夹\1_项目文件夹\BsIgG\BsIgG_designs_round1.xlsx".replace(".xlsx", "_V2.xlsx")
OUT_DIR = r"C:\dsh workspace\constant-region-annotator\test\fixtures"

IGG1 = (
    "ASTKGPSVFPLAPSSKSTSGGTAALGCLVKDYFPEPVTVSWNSGALTSGVHTFPAVLQSS"
    "GLYSLSSVVTVPSSSLGTQTYICNVNHKPSNTKVDKKVEPKSCDKTHTCPPCPAPELLGG"
    "PSVFLFPPKPKDTLMISRTPEVTCVVVDVSHEDPEVKFNWYVDGVEVHNAKTKPREEQYN"
    "STYRVVSVLTVLHQDWLNGKEYKCKVSNKALPAPIEKTISKAKGQPREPQVYTLPPSRDE"
    "LTKNQVSLTCLVKGFYPSDIAVEWESNGQPENNYKTTPPVLDSDGSFFLYSKLTVDKSRW"
    "QQGNVFSCSVMHEALHNHYTQKSLSLSPGK"
)
KAPPA = (
    "RTVAAPSVFIFPPSDEQLKSGTASVVCLLNNFYPREAKVQWKVDNALQSGNSQESVTEQD"
    "SKDSTYSLSSTLTLSKADYEKHKVYACEVTHQGLSSPVTKSFNRGEC"
)
EU_H = list(range(118, 118 + len(IGG1)))
EU_L = list(range(108, 108 + len(KAPPA)))


def align(ref, qry):
    n, m = len(ref), len(qry)
    score = [[0] * (m + 1) for _ in range(n + 1)]
    trace = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        score[i][0] = score[i - 1][0] - 2
        trace[i][0] = 1
    for j in range(1, m + 1):
        score[0][j] = score[0][j - 1] - 2
        trace[0][j] = 2
    for i in range(1, n + 1):
        ri = ref[i - 1]
        for j in range(1, m + 1):
            d = score[i - 1][j - 1] + (2 if ri == qry[j - 1] else -1)
            u = score[i - 1][j] - 2
            l = score[i][j - 1] - 2
            best = max(d, u, l)
            score[i][j] = best
            trace[i][j] = 0 if best == d else (1 if best == u else 2)
    i, j = n, m
    pairs = []
    while i > 0 or j > 0:
        t = trace[i][j]
        if i > 0 and j > 0 and t == 0:
            pairs.append((i - 1, j - 1)); i -= 1; j -= 1
        elif i > 0 and (j == 0 or t == 1):
            pairs.append((i - 1, None)); i -= 1
        else:
            pairs.append((None, j - 1)); j -= 1
    pairs.reverse()
    return pairs


def find_start(seq, ref, window=14, need=12):
    """Best window match of the reference prefix, tolerant of terminal mutations."""
    best_score, best_pos = -1, -1
    for pos in range(0, len(seq) - window + 1):
        score = sum(1 for a, b in zip(seq[pos:pos + window], ref[:window]) if a == b)
        if score > best_score:
            best_score, best_pos = score, pos
    return best_pos if best_score >= need else -1


def annotate(seq, ref, eus):
    # locate the constant region, then global-align the remainder
    idx = find_start(seq, ref)
    if idx < 0:
        raise SystemExit(f"constant region not found for {seq[:20]}")
    cr = seq[idx:]
    subs = []
    dels = []
    for ri, qi in align(ref, cr):
        if ri is not None and qi is not None:
            if ref[ri] != cr[qi]:
                subs.append(f"{ref[ri]}{eus[ri]}{cr[qi]}")
        elif ri is not None:
            dels.append(f"{ref[ri]}{eus[ri]}del")
    return subs + dels


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    wb = openpyxl.load_workbook(SRC)
    ws = wb["Sheet2"]

    expected = {"molecules": []}
    fasta_lines = []
    tsv_rows = [["注释", "ID", "H", "L", "M", "N"]]
    for row in range(2, 13):
        rid = ws.cell(row, 2).value
        if not rid:
            continue
        chains = []
        values = [ws.cell(row, 3).value, ws.cell(row, 4).value, ws.cell(row, 5).value, ws.cell(row, 6).value]
        for label, seq in zip(["H", "L", "M", "N"], values):
            seq = str(seq).strip().rstrip("*")
            if label in ("H", "M"):
                mutations = annotate(seq, IGG1, EU_H)
            else:
                mutations = annotate(seq, KAPPA, EU_L)
            chains.append({"chain": label, "mutations": mutations, "length": len(seq)})
            fasta_lines.append(f">{rid}_{label}")
            for start in range(0, len(seq), 60):
                fasta_lines.append(seq[start:start + 60])
        expected["molecules"].append({"id": rid, "chains": chains})
        tsv_rows.append(["", rid] + values)

    with open(os.path.join(OUT_DIR, "bsigg_sheet2.fasta"), "w", encoding="utf-8") as fh:
        fh.write("\n".join(fasta_lines) + "\n")
    with open(os.path.join(OUT_DIR, "bsigg_sheet2_expected.json"), "w", encoding="utf-8") as fh:
        json.dump(expected, fh, ensure_ascii=False, indent=1)
    with open(os.path.join(OUT_DIR, "bsigg_sheet2.tsv"), "w", encoding="utf-8") as fh:
        fh.write("\n".join("\t".join(str(c) for c in row) for row in tsv_rows) + "\n")

    print("molecules:", len(expected["molecules"]))
    for mol in expected["molecules"][:3]:
        print(mol["id"], [(c["chain"], len(c["mutations"])) for c in mol["chains"]])
    print("fasta bytes:", os.path.getsize(os.path.join(OUT_DIR, "bsigg_sheet2.fasta")))


if __name__ == "__main__":
    main()
