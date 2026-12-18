/** Non-identifying reference already present in both authorized DTOs; never a substitute for shared identity. */
export function candidateReference(proposalItemId: string) { return 'Hồ sơ #' + proposalItemId.slice(-8).toUpperCase(); }
