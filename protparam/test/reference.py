"""Generate Biopython reference values for the ProtParam panel tests.

Run from the package root with a Python that has Biopython installed:

    python test/reference.py

The output (test/reference.json) is committed so the Node tests do not need
Python.  Single-chain expectations come straight from Bio.SeqUtils.ProtParam;
multi-chain expectations use each chain's own termini and solve the combined
net charge, matching the panel's documented treatment of a multi-chain
molecule.
"""

import json
from pathlib import Path

from Bio.SeqUtils.IsoelectricPoint import IsoelectricPoint
from Bio.SeqUtils.ProtParam import ProteinAnalysis

SEQUENCES = {
    "PETER": "PETER",
    "INGAR": "INGAR",
    "ALL20": "ACDEFGHIKLMNPQRSTVWY",
    "A": "A",
    "GGGG": "GGGG",
    "DDDD": "DDDD",
    "RRRR": "RRRR",
    "GD": "GD",
    "GE": "GE",
    "MOO": "MOO",
    "UUU": "UUU",
    "UBIQUITIN": (
        "MQIFVKTLTGKTITLEVEPSDTIENVKAKIQDKEGIPPDQQRLIFAGKQLEDGRTLSDYNIQKESTLHLVLRLRGG"
    ),
    "LYSOZYME": (
        "KVFGRCELAAAMKRHGLDNYRGYSLGNWVCAAKFESNFNTQATNRNTDGSTDYGILQINSRWWCNDGRTPGSRNLC"
        "NIPCSALLSSDITASVNCAKKIVSDGNGMNAWVAWRNRCKGTDVQAWIRGCRL"
    ),
    "DOCTEST": (
        "MAEGEITTFTALTEKFNLPPGNYKKPKLLYCSNGGHFLRILPDGTVDGTRDRSDQHIQLQLSAESVGEVYIKSTETG"
        "QYLAMDTSGLLYGSQTPSEECLFLERLEENHYNTYTSKKHAEKNWFVGLKKNGSCKRGPRTHYGQKAILFLPLPV"
    ),
    "TRASTUZUMAB_HC": (
        "EVQLVESGGGLVQPGGSLRLSCAASGFNIKDTYIHWVRQAPGKGLEWVARIYPTNGYTRYADSVKGRFTISADTSK"
        "NTAYLQMNSLRAEDTAVYYCSRWGGDGFYAMDYWGQGTLVTVSSASTKGPSVFPLAPSSKSTSGGTAALGCLVKDY"
        "FPEPVTVSWNSGALTSGVHTFPAVLQSSGLYSLSSVVTVPSSSLGTQTYICNVNHKPSNTKVDKKVEPKSCDKTHT"
        "CPPCPAPELLGGPSVFLFPPKPKDTLMISRTPEVTCVVVDVSHEDPEVKFNWYVDGVEVHNAKTKPREEQYNSTYR"
        "VVSVLTVLHQDWLNGKEYKCKVSNKALPAPIEKTISKAKGQPREPQVYTLPPSREEMTKNQVSLTCLVKGFYPSDI"
        "AVEWESNGQPENNYKTTPPVLDSDGSFFLYSKLTVDKSRWQQGNVFSCSVMHEALHNHYTQKSLSLSPGK"
    ),
    "TRASTUZUMAB_LC": (
        "DIQMTQSPSSLSASVGDRVTITCRASQDVNTAVAWYQQKPGKAPKLLIYSASFLYSGVPSRFSGSRSGTDFTLTIS"
        "SLQPEDFATYYCQQHYTTPPTFGQGTKVEIKRTVAAPSVFIFPPSDEQLKSGTASVVCLLNNFYPREAKVQWKVDN"
        "ALQSGNSQESVTEQDSKDSTYSLSSTLTLSKADYEKHKVYACEVTHQGLSSPVTKSFNRGEC"
    ),
    "INSULIN_A": "GIVEQCCTSICSLYQLENYCN",
    "INSULIN_B": "FVNQHLCGSHLVEALYLVCGERGFFYTPKT",
}

MULTI = {
    "INSULIN": ["INSULIN_A", "INSULIN_B"],
    "TRASTUZUMAB": ["TRASTUZUMAB_HC", "TRASTUZUMAB_LC"],
    "PETER_INGAR": ["PETER", "INGAR"],
    "RRRR_DDDD": ["RRRR", "DDDD"],
    "UBIQUITIN_LYSOZYME": ["UBIQUITIN", "LYSOZYME"],
}


def single(seq):
    analysed = ProteinAnalysis(seq)
    weight = analysed.molecular_weight()
    reduced, cystines = analysed.molar_extinction_coefficient()
    return {
        "numAa": len(seq),
        "mw": weight,
        "pi": analysed.isoelectric_point(),
        "absReduced": reduced / weight,
        "absNonReduced": cystines / weight,
    }


def combined(seqs):
    points = [
        IsoelectricPoint(seq, ProteinAnalysis(seq).count_amino_acids()) for seq in seqs
    ]
    weight = sum(ProteinAnalysis(seq).molecular_weight() for seq in seqs)
    reduced = sum(
        ProteinAnalysis(seq).molar_extinction_coefficient()[0] for seq in seqs
    )
    # Whole-molecule "all cystines" assumption: one disulfide per pair of Cys.
    cysteines = sum(seq.count("C") for seq in seqs)
    non_reduced = reduced + 125 * (cysteines // 2)

    def charge(pH):
        return sum(point.charge_at_pH(pH) for point in points)

    def pi(pH=7.775, low=4.05, high=12.0):
        value = charge(pH)
        if high - low > 0.0001:
            if value > 0.0:
                low = pH
            else:
                high = pH
            return pi((low + high) / 2, low, high)
        return pH

    return {
        "numAa": sum(len(seq) for seq in seqs),
        "mw": weight,
        "pi": pi(),
        "absReduced": reduced / weight,
        "absNonReduced": non_reduced / weight,
    }


def main():
    data = {
        "single": {name: single(seq) for name, seq in SEQUENCES.items()},
        "multi": {
            name: {"chains": chains, "expected": combined([SEQUENCES[c] for c in chains])}
            for name, chains in MULTI.items()
        },
        "sequences": SEQUENCES,
    }
    out = Path(__file__).with_name("reference.json")
    out.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {out}")
    for name, values in data["single"].items():
        print(
            f"{name:16s} aa={values['numAa']:4d} "
            f"mw={values['mw']:10.2f} pi={values['pi']:6.2f} "
            f"absNR={values['absNonReduced']:.4f} absR={values['absReduced']:.4f}"
        )
    for name, entry in data["multi"].items():
        values = entry["expected"]
        print(
            f"{name:20s} aa={values['numAa']:4d} "
            f"mw={values['mw']:10.2f} pi={values['pi']:6.2f} "
            f"absNR={values['absNonReduced']:.4f} absR={values['absReduced']:.4f}"
        )


if __name__ == "__main__":
    main()
