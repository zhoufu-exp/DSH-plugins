#!/usr/bin/env python3
"""ANARCI bridge used by the MSA Studio Host half.

Reads {"sequences": [{"id", "name", "sequence"}]} from stdin, writes one JSON
object to stdout. Every failure is reported as JSON as well, so the Host never
has to parse a traceback.
"""

import contextlib
import json
import os
import shutil
import sys
import traceback

SCHEMES = ("imgt", "kabat", "chothia", "martin")

# Standard CDR definitions in numbering coordinates. Heavy and light chains use
# different Kabat/Chothia ranges; IMGT uses the same positions for both.
CDR_TABLE = {
    "imgt": {"H": [(27, 38), (56, 65), (105, 117)], "L": [(27, 38), (56, 65), (105, 117)]},
    "kabat": {"H": [(31, 35), (50, 65), (95, 102)], "L": [(24, 34), (50, 56), (89, 97)]},
    "chothia": {"H": [(26, 32), (52, 56), (95, 102)], "L": [(24, 34), (50, 56), (89, 97)]},
    "martin": {"H": [(26, 35), (50, 58), (95, 102)], "L": [(24, 34), (50, 56), (89, 97)]},
}


def emit(payload):
    sys.stdout.write(json.dumps(payload, ensure_ascii=False))
    sys.stdout.flush()


def ensure_hmmer_path():
    """Make hmmscan discoverable for ANARCI (Cygwin build or a configured dir)."""
    candidates = []
    for name in ("MSA_HMMER_PATH", "ANARCI_HMMER_PATH"):
        value = os.environ.get(name)
        if value:
            candidates.extend(part for part in value.split(os.pathsep) if part)
    candidates.extend([
        r"C:\cygwin64\usr\local\bin",
        r"C:\cygwin64\bin",
        r"C:\msys64\mingw64\bin",
        "/usr/local/bin",
        "/opt/homebrew/bin",
        "/usr/bin",
    ])
    directories = [path for path in candidates if os.path.isdir(path)]
    if directories:
        os.environ["PATH"] = os.pathsep.join(directories + [os.environ.get("PATH", "")])
    return shutil.which("hmmscan")


def chain_group(chain_type):
    if chain_type == "H":
        return "H"
    if chain_type in ("K", "L"):
        return "L"
    return None


def cdr_entries(numbering, chain_type, scheme):
    group = chain_group(chain_type)
    table = CDR_TABLE.get(scheme, {}).get(group)
    if not table:
        return None
    entries = []
    for index, (start, end) in enumerate(table):
        residues = "".join(
            str(aa)
            for ((pos, _ins), aa) in numbering
            if start <= int(pos) <= end and str(aa) not in ("-", ".")
        )
        entries.append({"name": "CDR%d" % (index + 1), "start": start, "end": end, "sequence": residues})
    return entries


def load_numberer():
    import anarci  # noqa: F401  (the import itself is the availability check)

    number = getattr(anarci, "number", None)
    if number is None:
        inner = getattr(anarci, "anarci", None)
        number = getattr(inner, "number", None)
    if number is None:
        raise RuntimeError("the installed anarci package exposes no number() function")
    version = getattr(anarci, "__version__", "") or ""
    return number, version


def number_one(number, entry, scheme):
    sequence = "".join(char for char in str(entry.get("sequence", "")).upper() if char.isalpha())
    if not sequence:
        return {"id": entry.get("id"), "name": entry.get("name"), "ok": False, "error": "empty sequence"}
    try:
        # ANARCI prints progress/warnings on stdout in some paths; keep stdout
        # clean for the JSON response.
        with contextlib.redirect_stdout(sys.stderr):
            outcome = number(sequence, scheme=scheme)
        # ANARCI <= 2020 returns (numbering, chain_type, details); 2026 returns
        # (numbering, chain_type) only.
        if isinstance(outcome, (tuple, list)) and len(outcome) >= 3:
            numbering, chain_type = outcome[0], outcome[1]
        elif isinstance(outcome, (tuple, list)) and len(outcome) == 2:
            numbering, chain_type = outcome
        else:
            return {
                "id": entry.get("id"),
                "name": entry.get("name"),
                "ok": False,
                "error": "unexpected ANARCI return value: %r" % (outcome,),
            }
    except Exception as exc:  # ANARCI raises many shapes of errors
        return {
            "id": entry.get("id"),
            "name": entry.get("name"),
            "ok": False,
            "error": "%s: %s" % (type(exc).__name__, exc),
        }
    if not numbering:
        return {
            "id": entry.get("id"),
            "name": entry.get("name"),
            "ok": False,
            "error": "no antibody or TCR domain recognised",
        }
    positions = []
    for (position, insertion), amino_acid in numbering:
        positions.append({
            "pos": int(position),
            "ins": str(insertion or "").strip(),
            "aa": str(amino_acid),
        })
    return {
        "id": entry.get("id"),
        "name": entry.get("name"),
        "ok": True,
        "sequence": sequence,
        "chainType": chain_type,
        "positions": positions,
        "cdrs": cdr_entries(numbering, chain_type, scheme),
    }


def main():
    scheme = sys.argv[1] if len(sys.argv) > 1 else "imgt"
    if scheme not in SCHEMES:
        emit({"ok": False, "error": "unsupported numbering scheme: %s" % scheme})
        return
    try:
        payload = json.load(sys.stdin)
    except Exception as exc:
        emit({"ok": False, "error": "invalid request: %s" % exc})
        return
    entries = payload.get("sequences") or []
    try:
        number, version = load_numberer()
    except Exception as exc:
        emit({"ok": False, "error": "ANARCI could not be imported: %s" % exc})
        return
    hmmscan = ensure_hmmer_path()
    if not hmmscan:
        emit({
            "ok": False,
            "error": "ANARCI is installed but HMMER hmmscan was not found. "
                     "Install HMMER or set MSA_HMMER_PATH to its bin directory.",
        })
        return
    results = []
    for entry in entries:
        try:
            results.append(number_one(number, entry, scheme))
        except Exception:
            results.append({
                "id": entry.get("id"),
                "name": entry.get("name"),
                "ok": False,
                "error": traceback.format_exc(limit=2).strip().splitlines()[-1],
            })
    emit({"ok": True, "scheme": scheme, "anarciVersion": version, "results": results})


if __name__ == "__main__":
    try:
        main()
    except Exception:
        emit({"ok": False, "error": traceback.format_exc(limit=4)})
