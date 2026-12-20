const nextSteps: Record<string, string> = {
  DRAFT: 'Kiểm tra thông tin và minh chứng trước khi chọn Gửi xác minh.',
  SUBMITTED: 'Trường đang xét duyệt hồ sơ. Theo dõi kết quả tại đây.',
  NEEDS_CHANGES: 'Kiểm tra các mục trường yêu cầu, bổ sung hồ sơ rồi gửi lại.',
  APPROVED: 'Doanh nghiệp đã được xác minh tại trường nhận hồ sơ.',
  REJECTED: 'Xem kết quả và căn cứ quyết định của trường trong hồ sơ.',
  EXPIRED: 'Xác thực kỳ trước đã hết hạn. Chọn Gia hạn cho kỳ mới để gửi lại hồ sơ xác minh nhanh.',
};

export function VerificationJourney({ state, hasEvidence }: { state?: string; hasEvidence?: boolean }) {
  const current = !state || ['DRAFT', 'NEEDS_CHANGES'].includes(state) ? 0 : state === 'SUBMITTED' ? 1 : 2;
  const hint = !state ? 'Chọn trường nhận hồ sơ, điền thông tin doanh nghiệp và chuẩn bị minh chứng.'
    : state === 'DRAFT' && hasEvidence === false ? 'Chọn Bổ sung hồ sơ để đính kèm minh chứng trước khi gửi.'
    : nextSteps[state];
  return <section className="verification-journey" aria-label="Tiến trình xác minh theo trường">
    <ol className="t5-process-steps">{[state === 'NEEDS_CHANGES' ? 'Bổ sung hồ sơ' : 'Chuẩn bị hồ sơ', 'Trường xét duyệt', 'Kết quả'].map((label, index) => <li key={label} aria-current={current === index ? 'step' : undefined}><span aria-hidden="true">{index + 1}</span>{label}</li>)}</ol>
    {hint && <p className="field-hint">{hint}</p>}
  </section>;
}
