/**
 * Lets other panels (summary sources, decision hints) open a specific quote in
 * the evidence list, even when it is on a later page or hidden by a filter.
 */
export const REVEAL_EVIDENCE_EVENT = "orca:reveal-evidence";

export const revealEvidence = (evidenceId: string): void => {
	window.dispatchEvent(
		new CustomEvent<string>(REVEAL_EVIDENCE_EVENT, { detail: evidenceId })
	);
};
