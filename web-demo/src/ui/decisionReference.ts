const syntheticDecisionReference = /^utb-synth-\d{8}-v\d+\/SYNTHETIC$/;

export function assignmentDecisionLabel(reference: string) {
  return syntheticDecisionReference.test(reference) ? 'Phân công mẫu' : reference;
}
