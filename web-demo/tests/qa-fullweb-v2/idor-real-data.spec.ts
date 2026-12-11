import { expect, test } from '@playwright/test';
import crypto from 'node:crypto';
import { annotateTc, createApiSession, loadQaAccounts, requireLiveQaSuite } from './helpers/qa-env';
import {
  CTU_SCHOOL_ORG_ID,
  CTU_TERM_ID,
  QA04_DEMO_EMAILS,
  qa04Prefix,
  requireWritableTarget,
  uploadAndWaitClean,
  VNM_ENTERPRISE_ORG_ID,
} from './helpers/qa-fixtures';

test.describe('Real-Data Owner-Verified IDOR & Tenant Isolation Suite (QA04 Fixtures)', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
    requireWritableTarget();
  });

  test('TC-M03-19: Partner profile audiences — Owner Enterprise A gets 200 vs Enterprise B gets 404/400 (0 leak)', async () => {
    const accounts = loadQaAccounts();
    const entA = await createApiSession(accounts.enterpriseEmail, accounts.demoPassword);
    const entB = await createApiSession(QA04_DEMO_EMAILS.vnmHr, accounts.demoPassword);

    try {
      const ownerRes = await entA.request.get(
        `/api/v1/organizations/${entA.primaryOrgId}/partner-profile/audiences`,
        { headers: { 'X-Organization-Id': entA.primaryOrgId } }
      );
      expect(ownerRes.status()).toBe(200);

      // Attack 1: Enterprise B uses Enterprise A's org header
      const attackWithOrgA = await entB.request.get(
        `/api/v1/organizations/${entA.primaryOrgId}/partner-profile/audiences`,
        { headers: { 'X-Organization-Id': entA.primaryOrgId } }
      );
      expect(attackWithOrgA.status()).toBe(404);

      // Attack 2: Enterprise B uses its own org header against Enterprise A's URL
      const attackWithOrgB = await entB.request.get(
        `/api/v1/organizations/${entA.primaryOrgId}/partner-profile/audiences`,
        { headers: { 'X-Organization-Id': entB.primaryOrgId } }
      );
      expect(attackWithOrgB.status()).toBe(400);
    } finally {
      await entA.dispose();
      await entB.dispose();
    }
  });

  test('TC-M04-12..13, 16..17: Private file metadata & byte-range download — Owner Student A gets 200/206 vs Student B & Enterprise B get 404', async () => {
    annotateTc('TC-M04-12', 'TC-M04-13', 'TC-M04-16', 'TC-M04-17');
    const accounts = loadQaAccounts();
    const prefix = qa04Prefix();
    const stuA = await createApiSession(QA04_DEMO_EMAILS.studentA, accounts.demoPassword);
    const stuB = await createApiSession(QA04_DEMO_EMAILS.studentB, accounts.demoPassword);
    const entB = await createApiSession(QA04_DEMO_EMAILS.otherEnterprise, accounts.demoPassword);

    try {
      const uploaded = await uploadAndWaitClean(stuA, {
        resourceType: 'STUDENT_PROFILE',
        resourceId: stuA.me.userId,
        purpose: 'CV',
        filename: `${prefix}-cv.pdf`,
        label: prefix,
      });

      // Positive control: Owner Student A reads metadata (200) and partial content (206)
      const ownerMeta = await stuA.request.get(`/api/v1/files/${uploaded.fileId}/metadata`);
      expect(ownerMeta.status()).toBe(200);
      expect(((await ownerMeta.json()) as { originalName: string }).originalName).toBe(
        `${prefix}-cv.pdf`
      );

      const ownerRange = await stuA.request.get(`/api/v1/files/${uploaded.fileId}/content`, {
        headers: { Range: 'bytes=0-15' },
      });
      expect(ownerRange.status()).toBe(206);
      expect((await ownerRange.body()).toString('utf8')).toContain('%PDF-1.7');

      // IDOR attacks: Student B & Enterprise B must get 404 and zero file bytes
      for (const attacker of [stuB, entB]) {
        const atkMeta = await attacker.request.get(`/api/v1/files/${uploaded.fileId}/metadata`);
        expect(atkMeta.status()).toBe(404);
        expect(await atkMeta.text()).not.toContain(`${prefix}-cv.pdf`);

        const atkContent = await attacker.request.get(`/api/v1/files/${uploaded.fileId}/content`);
        expect(atkContent.status()).toBe(404);
        expect((await atkContent.body()).toString('utf8')).not.toContain('%PDF-1.7');
      }
    } finally {
      await stuA.dispose();
      await stuB.dispose();
      await entB.dispose();
    }
  });

  test('TC-M05-23: Student academic eligibility — Owner School gets 200 vs Student B & Enterprise B get 404/403', async () => {
    annotateTc('TC-M05-23', 'TC-M05-25');
    const accounts = loadQaAccounts();
    const ctu = await createApiSession(QA04_DEMO_EMAILS.ctuStaff, accounts.demoPassword);
    const stuA = await createApiSession(QA04_DEMO_EMAILS.studentA, accounts.demoPassword);
    const stuB = await createApiSession(QA04_DEMO_EMAILS.studentB, accounts.demoPassword);
    const entB = await createApiSession(QA04_DEMO_EMAILS.otherEnterprise, accounts.demoPassword);

    try {
      const schoolRes = await ctu.request.get(
        `/api/v1/school/student-eligibilities/${stuA.me.userId}?termId=${CTU_TERM_ID}`,
        { headers: { 'X-Organization-Id': CTU_SCHOOL_ORG_ID } }
      );
      expect(schoolRes.status()).toBe(200);

      const stuDenied = await stuB.request.get(
        `/api/v1/school/student-eligibilities/${stuA.me.userId}?termId=${CTU_TERM_ID}`,
        { headers: { 'X-Organization-Id': CTU_SCHOOL_ORG_ID } }
      );
      expect(stuDenied.status()).toBe(404);

      const entDenied = await entB.request.get(
        `/api/v1/school/student-eligibilities/${stuA.me.userId}?termId=${CTU_TERM_ID}`,
        { headers: { 'X-Organization-Id': CTU_SCHOOL_ORG_ID } }
      );
      expect(entDenied.status()).toBe(404);
    } finally {
      await ctu.dispose();
      await stuA.dispose();
      await stuB.dispose();
      await entB.dispose();
    }
  });

  test('TC-M06-20: Enterprise Demand & Cooperation cross-tenant IDOR — Owner gets 200/201 vs Enterprise B gets 404', async () => {
    annotateTc('TC-M06-07', 'TC-M06-17', 'TC-M06-21');
    const accounts = loadQaAccounts();
    const prefix = qa04Prefix();
    const entA = await createApiSession(QA04_DEMO_EMAILS.vnmCoordinator, accounts.demoPassword);
    const entB = await createApiSession(QA04_DEMO_EMAILS.otherEnterprise, accounts.demoPassword);

    let createdDemandId = '';
    let createdVersion = 1;
    try {
      const catRes = await entA.request.get(
        `/api/v1/enterprise/demand-references/academic-catalog?schoolOrgId=${CTU_SCHOOL_ORG_ID}&termId=${CTU_TERM_ID}`,
        { headers: { 'X-Organization-Id': VNM_ENTERPRISE_ORG_ID } }
      );
      expect(catRes.status()).toBe(200);
      const cat = (await catRes.json()) as { academicCatalogVersion: string };

      const taxRes = await entA.request.get('/api/v1/taxonomy/skills?size=1');
      expect(taxRes.status()).toBe(200);
      const tax = (await taxRes.json()) as { taxonomyVersion: string };

      const csrf = await entA.refreshCsrf();
      const createRes = await entA.request.post('/api/v1/enterprise/demands', {
        headers: {
          [csrf.headerName]: csrf.token,
          'X-Organization-Id': VNM_ENTERPRISE_ORG_ID,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          schoolOrgId: CTU_SCHOOL_ORG_ID,
          termId: CTU_TERM_ID,
          title: `${prefix} IDOR Probe Demand`,
          quantity: 1,
          description: `${prefix} Isolated QA04 test demand`,
          location: 'Can Tho QA',
          benefits: 'QA benefit',
          deadline: '2027-03-01T10:00:00Z',
          required: {
            majorCodes: ['7420201'],
            skills: [{ skillCode: 'BIO_4', minLevel: 2, minYearsPractice: 0.25 }],
            dateRange: { startDate: '2026-12-01', endDate: '2027-01-31' },
          },
          preferred: [{ skillCode: 'CHEM_3', minLevel: 2, minYearsPractice: 0.25 }],
          academicCatalogVersion: cat.academicCatalogVersion,
          taxonomyVersion: tax.taxonomyVersion,
        },
      });
      expect(createRes.status()).toBe(201);
      const demand = (await createRes.json()) as { demandId: string; version: number };
      createdDemandId = demand.demandId;
      createdVersion = demand.version;

      // Positive control: Enterprise A sees its own demand
      const ownerList = await entA.request.get('/api/v1/enterprise/demands?page=0&size=25', {
        headers: { 'X-Organization-Id': VNM_ENTERPRISE_ORG_ID },
      });
      expect(ownerList.status()).toBe(200);
      expect(await ownerList.text()).toContain(createdDemandId);

      // Cross-tenant IDOR: Enterprise B tries to soft-delete Enterprise A's real demandId
      const csrfB = await entB.refreshCsrf();
      const crossDelete = await entB.request.patch(
        `/api/v1/enterprise/demands/${createdDemandId}/soft-delete`,
        {
          headers: {
            [csrfB.headerName]: csrfB.token,
            'X-Organization-Id': entB.primaryOrgId,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { expectedVersion: createdVersion, reasonCode: 'QA_IDOR_TEST' },
        }
      );
      expect(crossDelete.status()).toBe(404);
    } finally {
      if (createdDemandId) {
        const csrfCleanup = await entA.refreshCsrf();
        await entA.request.patch(`/api/v1/enterprise/demands/${createdDemandId}/soft-delete`, {
          headers: {
            [csrfCleanup.headerName]: csrfCleanup.token,
            'X-Organization-Id': VNM_ENTERPRISE_ORG_ID,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { expectedVersion: createdVersion, reasonCode: 'QA04_CLEANUP' },
        });
      }
      await entA.dispose();
      await entB.dispose();
    }
  });

  test('TC-M08-21, TC-M09-23 & TC-M09-24: Real Placement & T3 Case IDOR — Owner gets 200 vs Student B gets 404', async () => {
    annotateTc('TC-M08-21', 'TC-M09-23', 'TC-M09-24');
    const accounts = loadQaAccounts();
    const ctu = await createApiSession(QA04_DEMO_EMAILS.ctuStaff, accounts.demoPassword);
    const stuA = await createApiSession(QA04_DEMO_EMAILS.studentA, accounts.demoPassword);
    const stuB = await createApiSession(QA04_DEMO_EMAILS.studentB, accounts.demoPassword);

    try {
      // Real Placement ID owned by CTU
      const plRes = await ctu.request.get('/api/v1/school/placements?page=0&size=1', {
        headers: { 'X-Organization-Id': CTU_SCHOOL_ORG_ID },
      });
      expect(plRes.status()).toBe(200);
      const plBody = (await plRes.json()) as {
        content: Array<{ placementId: string; version: number }>;
      };
      expect(plBody.content.length).toBeGreaterThan(0);
      const realPlacementId = plBody.content[0].placementId;

      const ownerLink = await ctu.request.get(
        `/api/v1/school/placements/${realPlacementId}/internship-link`,
        { headers: { 'X-Organization-Id': CTU_SCHOOL_ORG_ID } }
      );
      expect(ownerLink.status()).toBe(200);
      const linkData = (await ownerLink.json()) as { caseId?: string };

      const csrfB = await stuB.refreshCsrf();
      const stuCancelAttempt = await stuB.request.post(
        `/api/v1/placements/${realPlacementId}/cancel`,
        {
          headers: {
            [csrfB.headerName]: csrfB.token,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: {
            expectedVersion: plBody.content[0].version,
            decisionRef: 'QA04-IDOR-PROBE',
            reasonCode: 'UNAUTHORIZED',
          },
        }
      );
      expect(stuCancelAttempt.status()).toBe(404);

      // Real T3 Case ID from active CTU Placement (positive control: School A reads link -> 200)
      expect(Boolean(linkData.caseId)).toBe(true);
      const realCaseId = linkData.caseId!;

      // Student B probing another student's real caseId must receive 404
      const attackerCase = await stuB.request.get(`/api/v1/t3/cases/${realCaseId}`);
      expect(attackerCase.status()).toBe(404);

      const attackerResults = await stuB.request.get(`/api/v1/t3/me/results?caseId=${realCaseId}`);
      expect(attackerResults.status()).toBe(404);
    } finally {
      await ctu.dispose();
      await stuA.dispose();
      await stuB.dispose();
    }
  });
});
