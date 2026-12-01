/** Shared synthetic antibody sequences for the test suite. */

export const VH = 'QVQLVQSGAEVKKPGASVKVSCKASGYTFTSYAMHWVRQAPGQRLEWMGWINAGNGNTKYSQKFQGRVTITRDTSASTAYMELSSLRSEDTAVYYCARDYYGSSYWYFDVWGQGTLVTVSS';
export const VL = 'DIQMTQSPSSLSASVGDRVTITCRASQSISSYLNWYQQKPGKAPKLLIYAASSLQSGVPSRFSGSGSGTDFTLTISSLQPEDFATYYCQQSYSTPPTFGGGTKVEIK';
/** One substitution away: under exact matching this is a different record. */
export const VH_SIMILAR = VH
  .replace('QVQLVQSGAEVKKPGASVKVSCKAS', 'QVQLVQSGAEVKKPGASVKVSCKAT')
  .replace('DYYGSSYWYFDV', 'DYYGSAYWYFDV');

/** Same CDR-H3, substantially different framework: still a different record. */
export const VH_CLONE = VH.replace('QVQLVQSGAEVKKPGASVKVSCKAS', 'EVQLVESGGGLVQPGGSLRLSCAAS')
  .replace('WVRQAPGQRLEWMG', 'WVRQAPGKGLEWVA')
  .replace('RVTITRDTSASTAYMELSSLRSEDT', 'RITISRDNSKNTLYLQMNSLRAEDT');

/** One-residue truncation, a different record under exact matching. */
export const VH_SHORT = VH.slice(0, -1);

/** A second heavy-type chain (M) with its own CDR-H3. */
export const VH_M = VH.replace('DYYGSSYWYFDV', 'DGYSSGWYFDV');

/** A second light-type chain (N) with its own CDR-L3. */
export const VL_N = VL.replace('QQSYSTPPT', 'QQYGSSPPT');

/** FASTA for one four-chain bispecific: H + L + M + N. */
export const FASTA_FOUR = `>BI-1.H
${VH}
>BI-1.L
${VL}
>BI-1.M
${VH_M}
>BI-1.N
${VL_N}
`;

/** Table with all four chain columns and a trimmed row. */
export const TABLE_FOUR = `name\tH\tL\tM\tN
BI-1\t${VH}\t${VL}\t${VH_M}\t${VL_N}
BI-2\t${VH}\t${VL}\t\t
`;

/** A short nucleotide chain (constant-region fragment, long enough to classify). */
export const NT = 'GCTAGCACCAAGGGCCCATCGGTCTTCCCCCTGGCACCCTCCTCCAAGAGCACCTCTGGGGGCACAGCGGCCCTGGGCTGCCTGGTCAAGGACTACTTCCCCGAACCGGTGACGGTGTCGTGGAACTCAGGCGCCCTGACCAGCGGCGTGCACACCTTCCCGGCTGTCCTACAGTCCTCAGGACTCTACTCCCTCAGCAGCGTGGTGACCGTGCCCTCCAGCAGCTTGGGCACCCAGACCTACATCTGCAACGTGAATCACAAGCCCAGCAACACCAAGGTGGACAAGAGAGTTGAGCCCAAATCTTGTGACAAAACTCACACATGCCCACCGTGCCCAGCACCTGAACTCCTGGGG';

/** FASTA with two chains of one antibody and a second single-chain entry. */
export const FASTA_TWO = `>GPC3-1A7.H
${VH}
>GPC3-1A7.L
${VL}
>VHH-9
${VH_CLONE}
`;

/** Table with heavy and light columns. */
export const TABLE = `name\tH\tL\ttags
GPC3-1A7\t${VH}\t${VL}\tGPC3;lead
VHH-9\t${VH_CLONE}\t\tVHH
`;
