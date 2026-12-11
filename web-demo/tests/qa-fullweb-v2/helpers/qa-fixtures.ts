import { expect } from '@playwright/test';
import crypto from 'node:crypto';
import { createApiSession, type ApiSession, loadQaAccounts } from './qa-env';
import { test } from '@playwright/test';

export const CTU_SCHOOL_ORG_ID = '5e59fc67-0b23-5196-9623-3ec180c67c4e';
export const CTU_TERM_ID = '2c39b0ba-1163-586d-9140-4c7e4d50caf7';
export const VNM_ENTERPRISE_ORG_ID = 'fa83fb2b-25b2-5afc-8b25-bb64c8c25180';

export const QA04_DEMO_EMAILS = {
  ctuStaff: 'utb20261128.ctu.canbo@demo.utbridora.test',
  vnmCoordinator: 'utb20261128.ctu.dieuphoi@demo.utbridora.test',
  vnmHr: 'utb20261128.vnm.hr@demo.utbridora.test',
  bioMentor: 'utb20261128.bio.mentor1@demo.utbridora.test',
  otherEnterprise: 'utb20261128.bk.dieuphoi@demo.utbridora.test',
  studentA: 'utb20261128.sv001511@demo.utbridora.test',
  studentB: 'utb20261128.sv001512@demo.utbridora.test',
};

export function requireWritableTarget(): void {
  test.skip(
    process.env.QA_READONLY === 'true',
    'NOT RUN: Skipped in read-only mode (QA_READONLY=true)'
  );
}

export function qa04Prefix(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const tag = crypto.randomUUID().slice(0, 8);
  return `QA04-${y}${m}${d}-${tag}`;
}

export function syntheticPdfBuffer(label: string): Buffer {
  return Buffer.from(`%PDF-1.7\n% ${label}\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n`, 'utf8');
}

export interface UploadedFileDto {
  fileId: string;
  scanStatus: string;
  originalName: string;
  sizeBytes: number;
}

export async function uploadAndWaitClean(
  session: ApiSession,
  opts: {
    resourceType: string;
    resourceId: string;
    purpose: string;
    filename: string;
    label: string;
    orgId?: string;
  }
): Promise<UploadedFileDto> {
  const csrf = await session.refreshCsrf();
  const headers: Record<string, string> = {
    [csrf.headerName]: csrf.token,
    'Idempotency-Key': crypto.randomUUID(),
  };
  if (opts.orgId) {
    headers['X-Organization-Id'] = opts.orgId;
  }

  const uploadRes = await session.request.post('/api/v1/files', {
    headers,
    multipart: {
      resourceType: opts.resourceType,
      resourceId: opts.resourceId,
      purpose: opts.purpose,
      file: {
        name: opts.filename,
        mimeType: 'application/pdf',
        buffer: syntheticPdfBuffer(opts.label),
      },
    },
  });
  expect(uploadRes.status(), `POST /api/v1/files (${opts.purpose})`).toBe(202);
  let dto = (await uploadRes.json()) as UploadedFileDto;

  const metaHeaders: Record<string, string> = opts.orgId ? { 'X-Organization-Id': opts.orgId } : {};
  const deadline = Date.now() + 25_000;
  while (dto.scanStatus !== 'CLEAN' && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 400));
    const metaRes = await session.request.get(`/api/v1/files/${dto.fileId}/metadata`, {
      headers: metaHeaders,
    });
    expect(metaRes.status()).toBe(200);
    dto = (await metaRes.json()) as UploadedFileDto;
  }
  expect(dto.scanStatus, `File ${dto.fileId} scanStatus must reach CLEAN`).toBe('CLEAN');
  return dto;
}

export async function listPlacedStudentIdsForCtu(ctuSession: ApiSession): Promise<Set<string>> {
  const placed = new Set<string>();
  let page = 0;
  let totalPages = 1;
  while (page < totalPages && page < 10) {
    const res = await ctuSession.request.get(`/api/v1/school/placements?page=${page}&size=25`, {
      headers: { 'X-Organization-Id': CTU_SCHOOL_ORG_ID },
    });
    expect(res.status()).toBe(200);
    const body = (await res.json()) as {
      content: Array<{ studentUserId: string; state: string }>;
      totalPages: number;
    };
    totalPages = body.totalPages || 1;
    for (const item of body.content || []) {
      if (item.state === 'APPROVED' || item.state === 'ACTIVE') {
        placed.add(item.studentUserId);
      }
    }
    page++;
  }
  return placed;
}

export async function findUnplacedCtuBioStudent(
  ctuSession: ApiSession,
  startSuffix = 1511,
  endSuffix = 1560
): Promise<ApiSession> {
  const accounts = loadQaAccounts();
  const placed = await listPlacedStudentIdsForCtu(ctuSession);
  for (let n = startSuffix; n <= endSuffix; n++) {
    const email = `utb20261128.sv00${n}@demo.utbridora.test`;
    const stu = await createApiSession(email, accounts.demoPassword);
    if (!placed.has(stu.me.userId)) {
      const profRes = await stu.request.get(
        `/api/v1/students/me/profile?termId=${CTU_TERM_ID}`
      );
      if (profRes.status() === 200) {
        return stu;
      }
    }
    await stu.dispose();
  }
  throw new Error(`No unplaced CTU student found in sv00${startSuffix}..sv00${endSuffix}`);
}
