import { formatDateInputDMY } from '../../../ui/dateFormat';
import type { Publication } from './types';

export type PublicationPhase = 'unpublished' | 'scheduled' | 'active' | 'closed';

export type PublicationSummary = {
  phase: PublicationPhase;
  configured: boolean;
  badge: string;
  summary: string;
};

export function toLocalDateTimeInput(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function describePublication(value: Publication | null, nowMs = Date.now()): PublicationSummary {
  if (!value?.publishedAt || !value?.closedAt) {
    return {
      phase: 'unpublished',
      configured: false,
      badge: 'Chưa công bố',
      summary: 'Chưa đặt lịch công bố. Sinh viên cùng trường, cùng kỳ sẽ thấy cơ hội này sau khi bạn lưu khoảng thời gian mở.',
    };
  }

  const startMs = Date.parse(value.publishedAt);
  const endMs = Date.parse(value.closedAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs >= endMs) {
    return {
      phase: 'unpublished',
      configured: false,
      badge: 'Chưa công bố',
      summary: 'Chưa đặt lịch công bố hợp lệ. Vui lòng chọn thời điểm công bố và thời điểm đóng.',
    };
  }

  const startLabel = formatDateInputDMY(toLocalDateTimeInput(value.publishedAt), 'datetime-local');
  const endLabel = formatDateInputDMY(toLocalDateTimeInput(value.closedAt), 'datetime-local');

  if (nowMs < startMs) {
    return {
      phase: 'scheduled',
      configured: true,
      badge: 'Sắp mở công bố',
      summary: `Mở cho sinh viên từ ${startLabel} đến ${endLabel}.`,
    };
  }

  if (nowMs < endMs) {
    return {
      phase: 'active',
      configured: true,
      badge: 'Đang công bố',
      summary: `Sinh viên cùng trường, cùng kỳ xem được cơ hội từ ${startLabel} đến ${endLabel}.`,
    };
  }

  return {
    phase: 'closed',
    configured: true,
    badge: 'Đã hết hạn công bố',
    summary: `Đã đóng lúc ${endLabel} (mở từ ${startLabel}).`,
  };
}
