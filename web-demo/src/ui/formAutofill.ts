export type FreelanceProjectDraft = {
  title: string;
  scope: string;
  deliverables: string;
  acceptanceCriteria: string;
  skills: string;
  capacity: string;
  referenceFee: string;
};

export type TaskCreateDraft = {
  title: string;
  description: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH';
  due: string;
};

export type FreelanceApplyDraft = {
  message: string;
  extraNote?: string;
};

export type MentorEvaluationDraft = {
  note: string;
};

export type AutofillMap = {
  'freelance-project': FreelanceProjectDraft;
  'task-create': TaskCreateDraft;
  'freelance-apply': FreelanceApplyDraft;
  'mentor-evaluation': MentorEvaluationDraft;
};

export type AutofillTarget = keyof AutofillMap;

export type AutofillPayload = {
  [K in AutofillTarget]: { target: K; data: AutofillMap[K]; createdAt: number };
}[AutofillTarget];

const STORAGE_KEY = 'utbridora:pending-form-autofill';
const EVENT_NAME = 'utbridora:form-autofill';
const TTL_MS = 10 * 60_000;

export function publishAutofill<K extends AutofillTarget>(payload: { target: K; data: AutofillMap[K] }) {
  const full = { ...payload, createdAt: Date.now() } as AutofillPayload;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(full));
  } catch { /* ignore storage restrictions */ }
  window.dispatchEvent(new CustomEvent<AutofillPayload>(EVENT_NAME, { detail: full }));
}

export function peekAutofill<T extends AutofillTarget>(target: T): AutofillMap[T] | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AutofillPayload;
    if (!parsed || parsed.target !== target) return null;
    if (Date.now() - parsed.createdAt > TTL_MS) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed.data as AutofillMap[T];
  } catch {
    return null;
  }
}

export function consumeAutofill<T extends AutofillTarget>(target: T): AutofillMap[T] | null {
  const data = peekAutofill(target);
  if (data) {
    try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }
  return data;
}

export function subscribeAutofill<T extends AutofillTarget>(
  target: T,
  handler: (data: AutofillMap[T]) => void,
  options?: { consume?: boolean },
) {
  const shouldConsume = options?.consume !== false;
  const onEvent = (event: Event) => {
    const detail = (event as CustomEvent<AutofillPayload>).detail;
    if (detail && detail.target === target) {
      if (shouldConsume) {
        try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
      }
      handler(detail.data as AutofillMap[T]);
    }
  };
  window.addEventListener(EVENT_NAME, onEvent);
  return () => window.removeEventListener(EVENT_NAME, onEvent);
}

const fold = (value: string) =>
  value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();

function localDateTimeOffset(daysAhead: number, hour = 17, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, minute, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const FREELANCE_PROJECT_PRESETS: { id: string; label: string; draft: FreelanceProjectDraft }[] = [
  {
    id: 'web-api',
    label: 'Phát triển Web và API',
    draft: {
      title: 'Xây dựng mô-đun báo cáo và API đồng bộ dữ liệu nội bộ',
      scope: 'Thiết kế và triển khai giao diện tra cứu dữ liệu cùng bộ API REST kết nối cơ sở dữ liệu nghiệp vụ, đảm bảo phân quyền truy cập và xử lý lỗi rõ ràng.',
      deliverables: '- Mã nguồn Frontend và Backend đẩy trên nhánh Git kèm tài liệu cài đặt.\n- Bộ API REST hoạt động ổn định kèm tài liệu mô tả đầu vào và đầu ra.\n- Bộ test cơ bản cho các luồng nghiệp vụ chính.',
      acceptanceCriteria: '- Các màn hình hiển thị đúng trên máy tính và di động, không lỗi giao diện.\n- API trả đúng mã trạng thái, kiểm tra hợp lệ dữ liệu đầu vào.\n- Qua vòng rà soát mã nguồn và chạy thử thành công cùng người phụ trách.',
      skills: 'React, TypeScript, Java, SQL, REST API',
      capacity: '2',
      referenceFee: '4000000',
    },
  },
  {
    id: 'data',
    label: 'Phân tích dữ liệu và báo cáo',
    draft: {
      title: 'Tổng hợp, làm sạch dữ liệu và xây dựng bảng biểu báo cáo',
      scope: 'Thu thập, chuẩn hóa tập dữ liệu định kỳ, phát hiện sai lệch và xây dựng bảng tổng hợp trực quan phục vụ đánh giá vận hành.',
      deliverables: '- Tập dữ liệu đã làm sạch và chuẩn hóa đơn vị đo.\n- Báo cáo phân tích kèm biểu đồ trực quan và nhận xét chính.\n- Tài liệu hướng dẫn quy trình cập nhật dữ liệu định kỳ.',
      acceptanceCriteria: '- Dữ liệu đối chiếu khớp 100% với nguồn gốc, không trùng lặp hoặc thiếu cột bắt buộc.\n- Biểu đồ và chỉ số rõ ràng, dễ hiểu cho nhóm vận hành.\n- Nộp đầy đủ tệp nguồn và báo cáo đúng hạn.',
      skills: 'Excel, SQL, Python, Phân tích dữ liệu',
      capacity: '2',
      referenceFee: '3000000',
    },
  },
  {
    id: 'qa',
    label: 'Kiểm thử phần mềm QA',
    draft: {
      title: 'Lập bộ kịch bản kiểm thử và rà soát chất lượng ứng dụng',
      scope: 'Xây dựng danh sách ca kiểm thử theo luồng nghiệp vụ, thực hiện kiểm thử thủ công kết hợp kiểm thử tự động cơ bản và báo cáo lỗi chi tiết.',
      deliverables: '- Tài liệu test case bao phủ luồng chính và các trường hợp biên.\n- Báo cáo danh sách lỗi kèm bước tái hiện và ảnh chụp minh chứng.\n- Biên bản kiểm thử lại sau khi nhóm phát triển khắc phục.',
      acceptanceCriteria: '- Phủ đầy đủ các màn hình trọng yếu theo phạm vi mô tả.\n- Mỗi lỗi ghi nhận rõ bước tái hiện, kết quả kỳ vọng và mức độ ưu tiên.\n- Xác nhận hoàn tất kiểm thử hồi quy trước bàn giao.',
      skills: 'Kiểm thử phần mềm, Test Case, Postman, Playwright',
      capacity: '1',
      referenceFee: '2500000',
    },
  },
  {
    id: 'ui-doc',
    label: 'Thiết kế giao diện và tài liệu',
    draft: {
      title: 'Thiết kế giao diện mẫu và biên soạn tài liệu hướng dẫn sử dụng',
      scope: 'Chuẩn hóa bố cục màn hình theo trải nghiệm người dùng và biên soạn bộ tài liệu hướng dẫn thao tác dễ hiểu kèm minh họa.',
      deliverables: '- Bộ màn hình thiết kế hoàn chỉnh trên Figma cho máy tính và di động.\n- Tài liệu hướng dẫn sử dụng tiếng Việt theo từng vai trò.\n- Danh sách thành phần giao diện tái sử dụng.',
      acceptanceCriteria: '- Giao diện đồng bộ màu sắc, căn lề rõ ràng và dễ thao tác.\n- Tài liệu hướng dẫn đúng luồng thực tế, ngôn ngữ mạch lạc.\n- Đã chỉnh sửa hoàn thiện sau 1 vòng góp ý của người phụ trách.',
      skills: 'Figma, UI/UX, Soạn thảo tài liệu',
      capacity: '1',
      referenceFee: '2500000',
    },
  },
];

export function suggestFreelanceProjectDraft(source: string): FreelanceProjectDraft {
  const clean = source.trim();
  const folded = fold(clean);
  const preset = folded.includes('kiem thu') || folded.includes('test') || folded.includes('qa')
    ? FREELANCE_PROJECT_PRESETS[2]
    : folded.includes('du lieu') || folded.includes('data') || folded.includes('excel') || folded.includes('bao cao so lieu')
      ? FREELANCE_PROJECT_PRESETS[1]
      : folded.includes('figma') || folded.includes('thiet ke') || folded.includes('ui') || folded.includes('tai lieu')
        ? FREELANCE_PROJECT_PRESETS[3]
        : FREELANCE_PROJECT_PRESETS[0];

  if (clean.length < 6) return { ...preset.draft };

  const capMatch = /(\d+)\s*(?:chỗ|cho|sinh viên|sinh vien|bạn|ban|người|nguoi|slot)/iu.exec(clean);
  const feeMillion = /(\d+(?:[.,]\d+)?)\s*(?:triệu|trieu|tr\b)/iu.exec(clean);
  const feeRaw = /(\d{6,9})\s*(?:đ|vnd|dong|đồng)?/iu.exec(clean);
  const fee = feeMillion
    ? String(Math.round(Number(feeMillion[1].replace(',', '.')) * 1_000_000))
    : feeRaw ? feeRaw[1] : preset.draft.referenceFee;

  const knownSkills = [
    'React', 'TypeScript', 'JavaScript', 'Java', 'Spring Boot', 'Python', 'SQL', 'MySQL', 'PostgreSQL',
    'Node.js', 'REST API', 'Docker', 'Figma', 'UI/UX', 'Playwright', 'Postman', 'Excel', 'Power BI',
    'Kiểm thử phần mềm', 'Phân tích dữ liệu', 'HTML/CSS', 'Tailwind', 'Git',
  ];
  const matchedSkills = knownSkills.filter(s => folded.includes(fold(s)));
  const stripped = clean
    .replace(/^(?:tạo|tao|soạn|soan|điền|dien|gợi ý|goi y|nháp|nhap)\s+(?:nháp\s+|nhap\s+|mẫu\s+|mau\s+)?(?:dự án|du an)?\s*(?:freelance)?\s*[:,-]?\s*/iu, '')
    .trim();
  const shortTitle = stripped
    .split(/[,.;\n]/u)[0]
    .replace(/\s+(?:bằng|bang|thù lao|thu lao|ngân sách|ngan sach|\d+\s*(?:chỗ|cho|triệu|trieu)).*$/iu, '')
    .trim();
  const title = shortTitle.length >= 6
    ? (shortTitle[0].toLocaleUpperCase('vi') + shortTitle.slice(1)).slice(0, 160)
    : preset.draft.title;

  return {
    title,
    scope: stripped.length >= 12
      ? `${stripped[0].toLocaleUpperCase('vi') + stripped.slice(1)}.\n\n${preset.draft.scope}`
      : preset.draft.scope,
    deliverables: preset.draft.deliverables,
    acceptanceCriteria: preset.draft.acceptanceCriteria,
    skills: matchedSkills.length > 0 ? matchedSkills.join(', ') : preset.draft.skills,
    capacity: capMatch && Number(capMatch[1]) >= 1 && Number(capMatch[1]) <= 20 ? capMatch[1] : preset.draft.capacity,
    referenceFee: fee,
  };
}

export const TASK_CREATE_PRESETS: { id: string; label: string; draft: Omit<TaskCreateDraft, 'due'>; days: number }[] = [
  {
    id: 'research',
    label: 'Khảo sát và tổng hợp',
    days: 4,
    draft: {
      title: 'Khảo sát yêu cầu và tổng hợp bảng dữ liệu đầu vào',
      description: 'Thu thập thông tin theo phạm vi được phân công, phân loại dữ liệu rõ ràng và đối chiếu các mục còn thiếu.\n\nTiêu chí hoàn thành:\n- Bảng tổng hợp đầy đủ các trường thông tin theo mẫu.\n- Ghi chú rõ nguồn dữ liệu và các điểm cần làm rõ thêm.\n- Nộp tệp kết quả đúng hạn trên Bảng công việc.',
      priority: 'NORMAL',
    },
  },
  {
    id: 'implement',
    label: 'Triển khai tính năng',
    days: 5,
    draft: {
      title: 'Triển khai chức năng theo mô tả kỹ thuật và tự kiểm thử',
      description: 'Hoàn thiện mã nguồn hoặc sản phẩm theo yêu cầu kỹ thuật của nhóm, đảm bảo chạy ổn định và dễ bảo trì.\n\nTiêu chí hoàn thành:\n- Chức năng hoạt động đúng các tình huống chính và xử lý lỗi cơ bản.\n- Kèm ảnh chụp kết quả chạy thử hoặc đường dẫn mã nguồn.\n- Cập nhật trạng thái sang Đã nộp trước hạn để Mentor rà soát.',
      priority: 'HIGH',
    },
  },
  {
    id: 'qa-review',
    label: 'Kiểm thử và rà soát',
    days: 3,
    draft: {
      title: 'Kiểm thử luồng nghiệp vụ và lập danh sách điểm cần khắc phục',
      description: 'Kiểm tra toàn bộ luồng thao tác, đối chiếu tiêu chí nghiệm thu và ghi nhận cụ thể các lỗi hoặc điểm chưa khớp.\n\nTiêu chí hoàn thành:\n- Checklist kiểm thử đầy đủ các bước và kết quả Đạt / Chưa đạt.\n- Mỗi lỗi ghi rõ bước tái hiện và ảnh chụp minh chứng.\n- Tổng hợp đề xuất ưu tiên chỉnh sửa.',
      priority: 'NORMAL',
    },
  },
  {
    id: 'report',
    label: 'Báo cáo và thuyết trình',
    days: 5,
    draft: {
      title: 'Hoàn thiện báo cáo tiến độ và bản trình bày tổng kết tuần',
      description: 'Tổng hợp kết quả đã thực hiện, khó khăn gặp phải và kế hoạch bước tiếp theo thành tài liệu trình bày ngắn gọn.\n\nTiêu chí hoàn thành:\n- Trình bày mạch lạc gồm mục tiêu, kết quả đạt được, vướng mắc và kế hoạch kế tiếp.\n- Kèm số liệu hoặc hình ảnh minh họa thực tế.\n- Gửi bản hoàn chỉnh trước buổi họp nhóm.',
      priority: 'LOW',
    },
  },
];

export function presetTaskCreateDraft(preset: (typeof TASK_CREATE_PRESETS)[number]): TaskCreateDraft {
  return { ...preset.draft, due: localDateTimeOffset(preset.days) };
}

export function suggestTaskCreateDraft(source: string): TaskCreateDraft {
  const clean = source.trim();
  const folded = fold(clean);
  const preset = folded.includes('kiem thu') || folded.includes('test') || folded.includes('ra soat')
    ? TASK_CREATE_PRESETS[2]
    : folded.includes('bao cao') || folded.includes('slide') || folded.includes('thuyet trinh')
      ? TASK_CREATE_PRESETS[3]
      : folded.includes('api') || folded.includes('code') || folded.includes('giao dien') || folded.includes('trien khai') || folded.includes('tinh nang')
        ? TASK_CREATE_PRESETS[1]
        : TASK_CREATE_PRESETS[0];

  if (clean.length < 5) {
    return { ...preset.draft, due: localDateTimeOffset(preset.days) };
  }

  const priority: 'LOW' | 'NORMAL' | 'HIGH' =
    folded.includes('uu tien cao') || folded.includes('gap') || folded.includes('khan') || folded.includes('quan trong')
      ? 'HIGH'
      : folded.includes('uu tien thap') || folded.includes('khong gap')
        ? 'LOW'
        : preset.draft.priority;

  const stripped = clean
    .replace(/^(?:tạo|tao|soạn|soan|điền|dien|gợi ý|goi y|giao)\s+(?:nháp\s+|nhap\s+|mẫu\s+|mau\s+)?(?:nhiệm vụ|nhiem vu|task|công việc|cong viec)\s*[:,-]?\s*/iu, '')
    .trim();
  const title = stripped.length >= 4
    ? (stripped[0].toLocaleUpperCase('vi') + stripped.slice(1)).slice(0, 180)
    : preset.draft.title;

  return {
    title,
    description: `${title}.\n\nTiêu chí hoàn thành:\n- Thực hiện đúng yêu cầu và phạm vi được giao.\n- Đính kèm minh chứng hoặc tệp sản phẩm trước khi chuyển trạng thái Đã nộp.\n- Ghi chú rõ các vướng mắc (nếu có) để Mentor hỗ trợ kịp thời.`,
    priority,
    due: localDateTimeOffset(preset.days),
  };
}

export function buildFreelanceApplyMessage(params: {
  projectTitle: string;
  projectSkills: string[];
  extraNote?: string;
  studentSkills?: string[];
  majorName?: string;
}): string {
  const matched = params.studentSkills?.length
    ? params.projectSkills.filter(ps => params.studentSkills!.some(ss => fold(ss) === fold(ps) || fold(ss).includes(fold(ps))))
    : [];
  const skillHighlight = matched.length > 0
    ? matched.join(', ')
    : params.projectSkills.slice(0, 4).join(', ');
  const lines = [
    `Em xin ứng tuyển tham gia dự án "${params.projectTitle}".`,
    params.majorName
      ? `Hiện em đang học chuyên ngành ${params.majorName} và có nền tảng thực hành với ${skillHighlight || 'các yêu cầu của dự án'}.`
      : `Em đã tìm hiểu kỹ phạm vi công việc và có kinh nghiệm thực hành với ${skillHighlight || 'các kỹ năng yêu cầu của dự án'}.`,
    'Em cam kết tuân thủ tiến độ từng mốc bàn giao, chủ động trao đổi cùng anh/chị phụ trách và hoàn thiện sản phẩm đạt đúng tiêu chí nghiệm thu.',
  ];
  if (params.extraNote?.trim()) {
    lines.push(`Ghi chú thêm: ${params.extraNote.trim()}`);
  }
  lines.push('Rất mong nhận được cơ hội đóng góp cho dự án.');
  return lines.join('\n\n');
}

export type EvaluationTaskMetric = {
  total: number;
  completed: number;
  submitted: number;
  inProgress: number;
  revision: number;
  overdue: number;
};

export function suggestEvaluationDraftForCriteria(
  criteria: { criterionCode: string; label: string; weight: number }[],
  metrics: EvaluationTaskMetric,
): { scores: { criterionCode: string; score: string; comment: string }[]; summary: string } {
  const ratio = metrics.total > 0 ? (metrics.completed + metrics.submitted * 0.6) / metrics.total : 0.75;
  const overduePenalty = Math.min(1.2, metrics.overdue * 0.25);
  const revisionPenalty = Math.min(0.6, metrics.revision * 0.15);
  const rawScore = Math.max(2.0, Math.min(5.0, Math.round((3.2 + ratio * 1.8 - overduePenalty - revisionPenalty) * 2) / 2));

  const summary = metrics.total === 0
    ? 'Chưa có dữ liệu nhiệm vụ thực tập trong hồ sơ — gợi ý mức khung cơ bản để Mentor điều chỉnh theo quan sát thực tế.'
    : `Tổng hợp từ ${metrics.total} nhiệm vụ thực tế: ${metrics.completed} hoàn thành, ${metrics.submitted} đã nộp chờ duyệt, ${metrics.inProgress} đang thực hiện, ${metrics.revision} cần sửa, ${metrics.overdue} quá hạn.`;

  const scores = criteria.map(c => {
    const labelFold = fold(c.label);
    let score = rawScore;
    let comment: string;
    if (labelFold.includes('ky luat') || labelFold.includes('thai do') || labelFold.includes('chuyen can') || labelFold.includes('tien do') || labelFold.includes('dung han')) {
      score = Math.max(2.0, Math.min(5.0, Math.round((rawScore + (metrics.overdue === 0 ? 0.5 : -0.5)) * 2) / 2));
      comment = metrics.total === 0
        ? 'Sinh viên có tinh thần cầu thị và phối hợp trao đổi tốt trong quá trình hướng dẫn.'
        : metrics.overdue === 0
          ? `Sinh viên tuân thủ tốt tiến độ, hoàn thành ${metrics.completed}/${metrics.total} nhiệm vụ và không có nhiệm vụ quá hạn.`
          : `Sinh viên đã hoàn thành ${metrics.completed}/${metrics.total} nhiệm vụ nhưng còn ${metrics.overdue} nhiệm vụ trễ hạn; cần cải thiện việc quản lý thời gian.`;
    } else if (labelFold.includes('bao cao') || labelFold.includes('trinh bay') || labelFold.includes('giao tiep') || labelFold.includes('nhom')) {
      comment = metrics.total === 0
        ? 'Trình bày nội dung rõ ràng, phối hợp tốt với thành viên nhóm và người hướng dẫn.'
        : `Chủ động cập nhật tiến độ (${metrics.completed + metrics.submitted}/${metrics.total} nhiệm vụ đã bàn giao sản phẩm), phối hợp trao đổi và tiếp thu góp ý tốt.`;
    } else {
      comment = metrics.total === 0
        ? 'Nắm được yêu cầu chuyên môn cơ bản và có khả năng hoàn thiện đầu việc theo hướng dẫn.'
        : metrics.revision === 0
          ? `Đáp ứng tốt yêu cầu chuyên môn của tiêu chí "${c.label}", hoàn thành ${metrics.completed}/${metrics.total} nhiệm vụ đúng tiêu chí nghiệm thu.`
          : `Nắm được kiến thức nền cho tiêu chí "${c.label}" (${metrics.completed}/${metrics.total} hoàn thành); có ${metrics.revision} nhiệm vụ cần chỉnh sửa và đã tiếp thu cải thiện.`;
    }
    return {
      criterionCode: c.criterionCode,
      score: score.toFixed(1).replace(/\.0$/, ''),
      comment,
    };
  });
  return { scores, summary };
}

export type AssistantAutofillMatch = {
  target: AutofillTarget;
  route: string;
  routeLabel: string;
  reply: string;
  payload: { [K in AutofillTarget]: { target: K; data: AutofillMap[K] } }[AutofillTarget];
};

export function tryMatchAssistantAutofill(
  message: string,
  audience?: string,
  subRole?: 'HR' | 'MENTOR',
): AssistantAutofillMatch | null {
  const q = fold(message);
  const asksDraft = /\b(tu dien|dien mau|soan nhap|soan mau|goi y dien|viet giup|viet mau|tao nhap)\b/.test(q);
  if (!asksDraft) return null;

  // 1. Enterprise HR Freelance Project
  if (audience === 'enterprise' && subRole !== 'MENTOR' && (q.includes('freelance') || q.includes('du an')) && !q.includes('ung tuyen')) {
    const draft = suggestFreelanceProjectDraft(message);
    return {
      target: 'freelance-project',
      route: '/freelance',
      routeLabel: 'Mở tạo dự án Freelance và điền sẵn',
      payload: { target: 'freelance-project', data: draft },
      reply: `Mình đã soạn sẵn bản nháp dự án Freelance:\n• Tên dự án: ${draft.title}\n• Kỹ năng: ${draft.skills}\n• Quy mô: ${draft.capacity} chỗ · Thù lao tham khảo: ${Number(draft.referenceFee).toLocaleString('vi-VN')} ₫\n\nBấm nút bên dưới để mở ngay biểu mẫu đã điền sẵn và kiểm tra lại trước khi lưu.`,
    };
  }

  // 2. Student Freelance Application
  if (audience === 'student' && (q.includes('freelance') || q.includes('ung tuyen') || q.includes('gioi thieu'))) {
    const note = message.replace(/^(?:tự điền|tu dien|soạn nháp|soan nhap|viết giúp|viet giup|gợi ý|goi y).*?(?:ứng tuyển|ung tuyen|freelance|giới thiệu|gioi thieu)\s*[:,-]?\s*/iu, '').trim();
    const draft: FreelanceApplyDraft = {
      message: buildFreelanceApplyMessage({ projectTitle: 'dự án Freelance', projectSkills: [], extraNote: note }),
      extraNote: note || undefined,
    };
    return {
      target: 'freelance-apply',
      route: '/freelance',
      routeLabel: 'Mở Freelance để áp dụng lời giới thiệu',
      payload: { target: 'freelance-apply', data: draft },
      reply: `Mình đã chuẩn bị sẵn mẫu lời giới thiệu ứng tuyển Freelance. Khi bạn mở biểu mẫu Ứng tuyển một dự án cụ thể, hệ thống sẽ tự điền kèm đúng tên và kỹ năng của dự án đó.`,
    };
  }

  // 3. Mentor Evaluation
  if (audience === 'enterprise' && subRole === 'MENTOR' && (q.includes('danh gia') || q.includes('nhan xet cuoi ky') || q.includes('diem thuc tap'))) {
    return {
      target: 'mentor-evaluation',
      route: '/workspace/evaluations',
      routeLabel: 'Mở Đánh giá thực tập và gợi ý nhận xét',
      payload: { target: 'mentor-evaluation', data: { note: message.trim() } },
      reply: 'Mình sẽ mở màn Đánh giá thực tập cho bạn. Khi chọn hồ sơ sinh viên và mẫu đánh giá, hệ thống sẽ tự tổng hợp điểm và nhận xét từ số nhiệm vụ thật của sinh viên đó để bạn rà lại trước khi lưu.',
    };
  }

  // 4. Mentor Create Task
  if (audience === 'enterprise' && subRole === 'MENTOR' && (q.includes('nhiem vu') || q.includes('task') || q.includes('cong viec'))) {
    const draft = suggestTaskCreateDraft(message);
    const pri = draft.priority === 'HIGH' ? 'Cao' : draft.priority === 'LOW' ? 'Thấp' : 'Bình thường';
    return {
      target: 'task-create',
      route: '/workspace/internship/groups',
      routeLabel: 'Mở nhóm thực tập để điền nhiệm vụ',
      payload: { target: 'task-create', data: draft },
      reply: `Mình đã soạn sẵn mẫu nhiệm vụ:\n• Tiêu đề: ${draft.title}\n• Ưu tiên: ${pri}\n\nBấm nút bên dưới để vào nhóm thực tập, mở tab Nhiệm vụ và mục Giao nhiệm vụ mới sẽ tự nhận sẵn nội dung này.`,
    };
  }

  return null;
}
