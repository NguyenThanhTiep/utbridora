import { expect, test } from '@playwright/test';
import crypto from 'node:crypto';
import {
  annotateTc,
  type ApiSession,
  createApiSession,
  loadQaAccounts,
  requireLiveQaSuite,
  uiLogin,
  visitAndAssertHealthy,
} from './helpers/qa-env';
import {
  CTU_SCHOOL_ORG_ID,
  CTU_TERM_ID,
  findUnplacedCtuBioStudent,
  QA04_DEMO_EMAILS,
  qa04Prefix,
  requireWritableTarget,
  VNM_ENTERPRISE_ORG_ID,
} from './helpers/qa-fixtures';

function hcmDateString(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function addDaysYmd(ymd: string, days: number): string {
  const dt = new Date(`${ymd}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function mondayOfWeekYmd(ymd: string): string {
  const dt = new Date(`${ymd}T00:00:00Z`);
  const day = dt.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

async function prepareMatchingReadyStudent(
  student: ApiSession,
  prefix: string,
  startDate: string,
  endDate: string
): Promise<void> {
  const profBeforeRes = await student.request.get(
    `/api/v1/students/me/profile?termId=${CTU_TERM_ID}`
  );
  expect(profBeforeRes.status()).toBe(200);
  const profBefore = (await profBeforeRes.json()) as {
    profileVersion: number;
    profile: {
      skills: Array<{ skillCode: string; level: number; yearsPractice: number; note: string | null }>;
      customSkills: unknown[];
      orientationCodes: string[];
      subjectCodes: string[];
      projects: unknown[];
      certificates: unknown[];
      cvFileId: string | null;
      phone: string | null;
    };
  };
  const sanitizedSkills = (profBefore.profile.skills || []).map((s) => ({
    skillCode: s.skillCode,
    level: s.level,
    yearsPractice: s.yearsPractice,
    note: s.note ?? null,
  }));
  const ensureBio4 = sanitizedSkills.some((s) => s.skillCode === 'BIO_4')
    ? sanitizedSkills
    : [...sanitizedSkills, { skillCode: 'BIO_4', level: 3, yearsPractice: 0.5, note: `${prefix} skill` }];

  const saveRes = await student.request.put('/api/v1/students/me/profile', {
    headers: {
      [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
      'Idempotency-Key': crypto.randomUUID(),
    },
    data: {
      expectedProfileVersion: profBefore.profileVersion,
      termId: CTU_TERM_ID,
      majorCode: '7420201',
      skillsDeclared: true,
      skills: ensureBio4,
      customSkills: profBefore.profile.customSkills || [],
      availabilityDeclared: true,
      availablePeriods: [{ startDate, endDate }],
      orientationCodes: profBefore.profile.orientationCodes || [],
      subjectCodes: profBefore.profile.subjectCodes || [],
      projects: profBefore.profile.projects || [],
      certificates: profBefore.profile.certificates || [],
      cvFileId: profBefore.profile.cvFileId,
      phone: profBefore.profile.phone || '0900000222',
    },
  });
  expect(saveRes.status(), await saveRes.text()).toBe(200);
}

async function createPublishedMatchedDemand(
  coord: ApiSession,
  ctu: ApiSession,
  student: ApiSession,
  prefix: string,
  quantity: number,
  dateStart: string,
  dateEnd: string
): Promise<{
  demandId: string;
  demandVersion: number;
  criteriaVersion: number;
  cooperationId: string;
  opportunityId: string;
  oppVersion: number;
  runId: string;
  eligibilityVersion: number;
}> {
  const headersCtu = { 'X-Organization-Id': CTU_SCHOOL_ORG_ID };
  const headersVnm = { 'X-Organization-Id': VNM_ENTERPRISE_ORG_ID };

  const catRes = await coord.request.get(
    `/api/v1/enterprise/demand-references/academic-catalog?schoolOrgId=${CTU_SCHOOL_ORG_ID}&termId=${CTU_TERM_ID}`,
    { headers: headersVnm }
  );
  expect(catRes.status()).toBe(200);
  const cat = (await catRes.json()) as { academicCatalogVersion: string };
  const taxRes = await coord.request.get('/api/v1/taxonomy/skills?size=1');
  expect(taxRes.status()).toBe(200);
  const tax = (await taxRes.json()) as { taxonomyVersion: string };

  const deadlineIso = new Date(Date.now() + 21 * 86400_000).toISOString();
  const createDemandRes = await coord.request.post('/api/v1/enterprise/demands', {
    headers: {
      [(await coord.refreshCsrf()).headerName]: (await coord.refreshCsrf()).token,
      ...headersVnm,
      'Idempotency-Key': crypto.randomUUID(),
    },
    data: {
      schoolOrgId: CTU_SCHOOL_ORG_ID,
      termId: CTU_TERM_ID,
      title: `${prefix} Subscenario Demand`,
      quantity,
      description: `${prefix} Subscenario isolated demand`,
      location: 'Can Tho QA',
      benefits: 'Mentor review',
      deadline: deadlineIso,
      required: {
        majorCodes: ['7420201'],
        skills: [{ skillCode: 'BIO_4', minLevel: 2, minYearsPractice: 0.25 }],
        dateRange: { startDate: dateStart, endDate: dateEnd },
      },
      preferred: [],
      academicCatalogVersion: cat.academicCatalogVersion,
      taxonomyVersion: tax.taxonomyVersion,
    },
  });
  expect(createDemandRes.status(), await createDemandRes.text()).toBe(201);
  const demand = (await createDemandRes.json()) as {
    demandId: string;
    version: number;
    criteriaVersion: number;
  };

  const createCoopRes = await coord.request.post('/api/v1/enterprise/cooperations', {
    headers: {
      [(await coord.refreshCsrf()).headerName]: (await coord.refreshCsrf()).token,
      ...headersVnm,
      'Idempotency-Key': crypto.randomUUID(),
    },
    data: { demandId: demand.demandId, expectedDemandVersion: demand.version },
  });
  expect(createCoopRes.status()).toBe(201);
  const draftCoop = (await createCoopRes.json()) as { cooperationId: string; version: number };

  const submitCoopRes = await coord.request.patch(
    `/api/v1/enterprise/cooperations/${draftCoop.cooperationId}/submit`,
    {
      headers: {
        [(await coord.refreshCsrf()).headerName]: (await coord.refreshCsrf()).token,
        ...headersVnm,
        'Idempotency-Key': crypto.randomUUID(),
      },
      data: { expectedVersion: draftCoop.version, expectedDemandVersion: demand.version },
    }
  );
  expect(submitCoopRes.status()).toBe(200);
  const coop = (await submitCoopRes.json()) as { cooperationId: string; version: number };

  const approveCoopRes = await ctu.request.patch(
    `/api/v1/school/cooperations/${coop.cooperationId}/decision`,
    {
      headers: {
        [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
        ...headersCtu,
        'Idempotency-Key': crypto.randomUUID(),
      },
      data: {
        expectedVersion: coop.version,
        decision: 'APPROVE',
        reasonCode: 'QA04_APPROVED',
        decisionRef: `${prefix}-COOP`,
        missingFields: [],
      },
    }
  );
  expect(approveCoopRes.status()).toBe(200);
  const approvedCoop = (await approveCoopRes.json()) as { version: number };

  const pubRes = await ctu.request.put(`/api/v1/school/cooperations/${coop.cooperationId}/publication`, {
    headers: {
      [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
      ...headersCtu,
      'Idempotency-Key': crypto.randomUUID(),
    },
    data: {
      publishedAt: new Date(Date.now() - 60_000).toISOString(),
      closedAt: deadlineIso,
      expectedVersion: approvedCoop.version,
    },
  });
  expect(pubRes.status()).toBe(200);
  const pubOpp = (await pubRes.json()) as { opportunityId: string; version: number };

  const eligRead = await ctu.request.get(
    `/api/v1/school/student-eligibilities/${student.me.userId}?termId=${CTU_TERM_ID}`,
    { headers: headersCtu }
  );
  expect(eligRead.status()).toBe(200);
  const eligBody = (await eligRead.json()) as {
    eligibility: { version: number; schoolApproved: boolean };
  };
  let eligibilityVersion = eligBody.eligibility.version;
  if (!eligBody.eligibility.schoolApproved) {
    const eligDec = await ctu.request.post('/api/v1/school/student-eligibilities/decisions', {
      headers: {
        [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
        'Idempotency-Key': crypto.randomUUID(),
      },
      data: {
        studentUserId: student.me.userId,
        termId: CTU_TERM_ID,
        expectedVersion: eligibilityVersion,
        schoolApproved: true,
        reasonCode: 'QA04_ELIGIBLE',
        decisionRef: `${prefix}-ELIG`,
      },
    });
    expect(eligDec.status()).toBe(200);
    eligibilityVersion = ((await eligDec.json()) as { version: number }).version;
  }

  const coopDetailRes = await ctu.request.get(
    `/api/v1/school/cooperations/${coop.cooperationId}`,
    { headers: headersCtu }
  );
  expect(coopDetailRes.status()).toBe(200);
  const freshDemand = ((await coopDetailRes.json()) as {
    demand: { version: number; criteriaVersion: number };
  }).demand;

  const matchRes = await ctu.request.post('/api/v1/matching/evaluate', {
    headers: {
      [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
      'Idempotency-Key': crypto.randomUUID(),
    },
    data: {
      demandId: demand.demandId,
      expectedDemandVersion: freshDemand.version,
      expectedCriteriaVersion: freshDemand.criteriaVersion,
    },
  });
  expect(matchRes.status()).toBe(200);
  const matchRun = (await matchRes.json()) as {
    summary?: { run?: { matchRunId?: string } };
  };
  const runId = matchRun.summary?.run?.matchRunId || '';
  expect(Boolean(runId)).toBe(true);

  return {
    demandId: demand.demandId,
    demandVersion: freshDemand.version,
    criteriaVersion: freshDemand.criteriaVersion,
    cooperationId: coop.cooperationId,
    opportunityId: pubOpp.opportunityId,
    oppVersion: pubOpp.version,
    runId,
    eligibilityVersion,
  };
}

test.describe('E2E Edge Sub-Scenarios (Rejection, Expiry, Late Submit, Double Submit, Session Loss)', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
    requireWritableTarget();
  });

  test('Sub-scenario 1 & 2: Enterprise declines proposal (409 placement blocked); Student declines & expires invitation (409 INVITATION_EXPIRED)', async () => {
    annotateTc('TC-M05-20', 'TC-M05-26', 'TC-M12-03');
    test.setTimeout(120000);
    const accounts = loadQaAccounts();
    const prefix = qa04Prefix();
    const ctu = await createApiSession(QA04_DEMO_EMAILS.ctuStaff, accounts.demoPassword);
    const coord = await createApiSession(QA04_DEMO_EMAILS.vnmCoordinator, accounts.demoPassword);
    const student = await findUnplacedCtuBioStudent(ctu, 1561, 1640);

    const todayHcm = hcmDateString(new Date());
    const mondayHcm = mondayOfWeekYmd(todayHcm);
    const futureEndHcm = addDaysYmd(todayHcm, 30);

    try {
      await prepareMatchingReadyStudent(student, prefix, mondayHcm, futureEndHcm);
      const ctx1 = await createPublishedMatchedDemand(
        coord,
        ctu,
        student,
        `${prefix}-S1`,
        2,
        mondayHcm,
        todayHcm
      );

      // Sub-scenario 1: Nominate -> Invite -> Accept + Consent -> Share -> Enterprise DECLINE
      const nom1 = await ctu.request.post(`/api/v1/matching/runs/${ctx1.runId}/nominate`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          studentUserIds: [student.me.userId],
          expectedDemandVersion: ctx1.demandVersion,
          expectedCriteriaVersion: ctx1.criteriaVersion,
          expectedCooperationVersion: ctx1.oppVersion,
          expectedBatchVersion: null,
        },
      });
      expect(nom1.status()).toBe(201);
      const nom1Body = (await nom1.json()) as {
        batchVersion: number;
        items: Array<{ proposalItemId: string }>;
      };
      const item1Id = nom1Body.items[0].proposalItemId;

      const inv1Res = await ctu.request.post(`/api/v1/school/proposals/${item1Id}/invite`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          expectedVersion: 1,
          expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
        },
      });
      expect(inv1Res.status()).toBe(202);
      const inv1 = (await inv1Res.json()) as { invitationId: string; version: number };

      const acc1Res = await student.request.post(`/api/v1/invitations/${inv1.invitationId}/decision`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { decision: 'ACCEPT', expectedVersion: inv1.version, reasonCode: null, reasonText: null },
      });
      expect(acc1Res.status()).toBe(200);

      const pol = (await (
        await ctu.request.get(`/api/v1/school/terms/${CTU_TERM_ID}/profile-sharing-policy`)
      ).json()) as { version: number };
      const existingConsents = (await (
        await student.request.get('/api/v1/students/me/consents?page=0&size=25')
      ).json()) as { content: Array<{ recipientOrgId: string; lineageVersion: number }> };
      const prevLineage = existingConsents.content
        .filter((c) => c.recipientOrgId === VNM_ENTERPRISE_ORG_ID)
        .reduce((max, c) => Math.max(max, c.lineageVersion), 0);

      const consentRes = await student.request.post('/api/v1/students/me/consents', {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          invitationId: inv1.invitationId,
          purpose: 'INTERNSHIP_SELECTION',
          fieldWhitelist: ['displayName', 'studentCode', 'majorCode', 'skills', 'projects'],
          expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
          policyVersion: 'v1',
          expectedSchoolPolicyVersion: pol.version,
          expectedLineageVersion: prevLineage,
        },
      });
      expect(consentRes.status()).toBe(201);
      const consent = (await consentRes.json()) as {
        consentId: string;
        consentVersion: number;
        expiresAt: string;
      };

      const shareRes = await ctu.request.post(`/api/v1/school/proposals/${item1Id}/shares`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          proposalItemId: item1Id,
          consentId: consent.consentId,
          expectedConsentVersion: consent.consentVersion,
          expectedProposalVersion: 3,
          fieldWhitelist: ['displayName', 'studentCode', 'majorCode', 'skills', 'projects'],
          expiresAt: consent.expiresAt,
        },
      });
      expect(shareRes.status()).toBe(201);

      const declinePropRes = await coord.request.patch(
        `/api/v1/enterprise/proposals/${item1Id}/decision`,
        {
          headers: {
            [(await coord.refreshCsrf()).headerName]: (await coord.refreshCsrf()).token,
            'X-Organization-Id': VNM_ENTERPRISE_ORG_ID,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { expectedVersion: 4, decision: 'DECLINE', reasonCode: 'NOT_SUITABLE' },
        }
      );
      expect(declinePropRes.status()).toBe(200);
      const declinedProp = (await declinePropRes.json()) as { version: number; state: string };
      expect(declinedProp.state).toBe('DECLINED');

      // Guard: Creating placement on a DECLINED proposal must fail with 409
      const blockedPl = await ctu.request.post('/api/v1/school/placements', {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'X-Organization-Id': CTU_SCHOOL_ORG_ID,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          proposalItemId: item1Id,
          expectedProposalVersion: declinedProp.version,
          expectedEligibilityVersion: ctx1.eligibilityVersion,
          effectiveAt: new Date(Date.now() - 60_000).toISOString(),
          startDate: mondayHcm,
          endDate: todayHcm,
        },
      });
      expect(blockedPl.status()).toBe(409);

      // Sub-scenario 2a: Student DECLINES invitation on separate demand -> 200 DECLINED, re-accept -> 409
      const ctx2 = await createPublishedMatchedDemand(
        coord,
        ctu,
        student,
        `${prefix}-S2A`,
        1,
        mondayHcm,
        todayHcm
      );
      const nom2 = await ctu.request.post(`/api/v1/matching/runs/${ctx2.runId}/nominate`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          studentUserIds: [student.me.userId],
          expectedDemandVersion: ctx2.demandVersion,
          expectedCriteriaVersion: ctx2.criteriaVersion,
          expectedCooperationVersion: ctx2.oppVersion,
          expectedBatchVersion: null,
        },
      });
      expect(nom2.status()).toBe(201);
      const item2Id = ((await nom2.json()) as { items: Array<{ proposalItemId: string }> }).items[0]
        .proposalItemId;

      const inv2Res = await ctu.request.post(`/api/v1/school/proposals/${item2Id}/invite`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          expectedVersion: 1,
          expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
        },
      });
      expect(inv2Res.status()).toBe(202);
      const inv2 = (await inv2Res.json()) as { invitationId: string; version: number };

      const dec2Res = await student.request.post(`/api/v1/invitations/${inv2.invitationId}/decision`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          decision: 'DECLINE',
          expectedVersion: inv2.version,
          reasonCode: 'QA04_DECLINE',
          reasonText: 'Student declined invitation',
        },
      });
      expect(dec2Res.status()).toBe(200);
      expect(((await dec2Res.json()) as { state: string }).state).toBe('DECLINED');

      const reAcceptRes = await student.request.post(
        `/api/v1/invitations/${inv2.invitationId}/decision`,
        {
          headers: {
            [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { decision: 'ACCEPT', expectedVersion: inv2.version + 1, reasonCode: null, reasonText: null },
        }
      );
      expect(reAcceptRes.status()).toBe(409);

      // Sub-scenario 2b: Expired invitation cannot be accepted (409 INVITATION_EXPIRED)
      const ctx3 = await createPublishedMatchedDemand(
        coord,
        ctu,
        student,
        `${prefix}-S2B`,
        1,
        mondayHcm,
        todayHcm
      );
      const nom3 = await ctu.request.post(`/api/v1/matching/runs/${ctx3.runId}/nominate`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          studentUserIds: [student.me.userId],
          expectedDemandVersion: ctx3.demandVersion,
          expectedCriteriaVersion: ctx3.criteriaVersion,
          expectedCooperationVersion: ctx3.oppVersion,
          expectedBatchVersion: null,
        },
      });
      expect(nom3.status()).toBe(201);
      const item3Id = ((await nom3.json()) as { items: Array<{ proposalItemId: string }> }).items[0]
        .proposalItemId;

      const inv3Res = await ctu.request.post(`/api/v1/school/proposals/${item3Id}/invite`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          expectedVersion: 1,
          expiresAt: new Date(Date.now() + 2500).toISOString(),
        },
      });
      expect(inv3Res.status()).toBe(202);
      const inv3 = (await inv3Res.json()) as { invitationId: string; version: number };

      await new Promise((r) => setTimeout(r, 3200));

      const expAcceptRes = await student.request.post(
        `/api/v1/invitations/${inv3.invitationId}/decision`,
        {
          headers: {
            [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { decision: 'ACCEPT', expectedVersion: inv3.version, reasonCode: null, reasonText: null },
        }
      );
      expect(expAcceptRes.status()).toBe(409);
      const expErr = (await expAcceptRes.json()) as { errorCode?: string; error?: string };
      expect(expErr.errorCode || expErr.error).toBe('INVITATION_EXPIRED');
    } finally {
      await Promise.all([ctu.dispose(), coord.dispose(), student.dispose()]);
    }
  });

  test('Sub-scenario 3 & 4: Late submission blocked (422) vs allowed (201 lateFlag=true), and Idempotency-Key replay vs double-submit conflict (409)', async () => {
    annotateTc('TC-M09-12', 'TC-M09-25');
    test.setTimeout(150000);
    const accounts = loadQaAccounts();
    const prefix = qa04Prefix();
    const ctu = await createApiSession(QA04_DEMO_EMAILS.ctuStaff, accounts.demoPassword);
    const coord = await createApiSession(QA04_DEMO_EMAILS.vnmCoordinator, accounts.demoPassword);
    const hr = await createApiSession(QA04_DEMO_EMAILS.vnmHr, accounts.demoPassword);
    let mentor = await createApiSession(QA04_DEMO_EMAILS.bioMentor, accounts.demoPassword);
    const student = await findUnplacedCtuBioStudent(ctu, 1541, 1580);

    const todayHcm = hcmDateString(new Date());
    const mondayHcm = mondayOfWeekYmd(todayHcm);
    const futureEndHcm = addDaysYmd(todayHcm, 30);

    try {
      await prepareMatchingReadyStudent(student, prefix, mondayHcm, futureEndHcm);
      const ctx = await createPublishedMatchedDemand(
        coord,
        ctu,
        student,
        `${prefix}-T3EDGE`,
        1,
        mondayHcm,
        todayHcm
      );

      const nom = await ctu.request.post(`/api/v1/matching/runs/${ctx.runId}/nominate`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          studentUserIds: [student.me.userId],
          expectedDemandVersion: ctx.demandVersion,
          expectedCriteriaVersion: ctx.criteriaVersion,
          expectedCooperationVersion: ctx.oppVersion,
          expectedBatchVersion: null,
        },
      });
      expect(nom.status()).toBe(201);
      const itemId = ((await nom.json()) as { items: Array<{ proposalItemId: string }> }).items[0]
        .proposalItemId;

      const invRes = await ctu.request.post(`/api/v1/school/proposals/${itemId}/invite`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          expectedVersion: 1,
          expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
        },
      });
      expect(invRes.status()).toBe(202);
      const inv = (await invRes.json()) as { invitationId: string; version: number };

      expect(
        (
          await student.request.post(`/api/v1/invitations/${inv.invitationId}/decision`, {
            headers: {
              [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
              'Idempotency-Key': crypto.randomUUID(),
            },
            data: { decision: 'ACCEPT', expectedVersion: inv.version, reasonCode: null, reasonText: null },
          })
        ).status()
      ).toBe(200);

      const pol = (await (
        await ctu.request.get(`/api/v1/school/terms/${CTU_TERM_ID}/profile-sharing-policy`)
      ).json()) as { version: number };
      const existingConsents = (await (
        await student.request.get('/api/v1/students/me/consents?page=0&size=25')
      ).json()) as { content: Array<{ recipientOrgId: string; lineageVersion: number }> };
      const prevLineage = existingConsents.content
        .filter((c) => c.recipientOrgId === VNM_ENTERPRISE_ORG_ID)
        .reduce((max, c) => Math.max(max, c.lineageVersion), 0);

      const consentRes = await student.request.post('/api/v1/students/me/consents', {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          invitationId: inv.invitationId,
          purpose: 'INTERNSHIP_SELECTION',
          fieldWhitelist: ['displayName', 'studentCode', 'majorCode', 'skills', 'projects'],
          expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
          policyVersion: 'v1',
          expectedSchoolPolicyVersion: pol.version,
          expectedLineageVersion: prevLineage,
        },
      });
      expect(consentRes.status()).toBe(201);
      const consent = (await consentRes.json()) as {
        consentId: string;
        consentVersion: number;
        expiresAt: string;
      };

      expect(
        (
          await ctu.request.post(`/api/v1/school/proposals/${itemId}/shares`, {
            headers: {
              [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
              'Idempotency-Key': crypto.randomUUID(),
            },
            data: {
              proposalItemId: itemId,
              consentId: consent.consentId,
              expectedConsentVersion: consent.consentVersion,
              expectedProposalVersion: 3,
              fieldWhitelist: ['displayName', 'studentCode', 'majorCode', 'skills', 'projects'],
              expiresAt: consent.expiresAt,
            },
          })
        ).status()
      ).toBe(201);

      const entAccept = await coord.request.patch(`/api/v1/enterprise/proposals/${itemId}/decision`, {
        headers: {
          [(await coord.refreshCsrf()).headerName]: (await coord.refreshCsrf()).token,
          'X-Organization-Id': VNM_ENTERPRISE_ORG_ID,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: 4, decision: 'ACCEPT', reasonCode: null },
      });
      expect(entAccept.status()).toBe(200);
      const entAccVer = ((await entAccept.json()) as { version: number }).version;

      const plRes = await ctu.request.post('/api/v1/school/placements', {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'X-Organization-Id': CTU_SCHOOL_ORG_ID,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          proposalItemId: itemId,
          expectedProposalVersion: entAccVer,
          expectedEligibilityVersion: ctx.eligibilityVersion,
          effectiveAt: new Date(Date.now() - 60_000).toISOString(),
          startDate: mondayHcm,
          endDate: todayHcm,
        },
      });
      expect(plRes.status()).toBe(201);
      const pl = (await plRes.json()) as { placementId: string; version: number };

      const appPl = await ctu.request.post(`/api/v1/placements/${pl.placementId}/approve`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: pl.version, decisionRef: `${prefix}-APP`, reasonCode: 'APPROVED' },
      });
      expect(appPl.status()).toBe(200);
      const curPl = (await appPl.json()) as { version: number; state: string };
      if (curPl.state === 'APPROVED') {
        expect(
          (
            await ctu.request.post(`/api/v1/placements/${pl.placementId}/activate`, {
              headers: {
                [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
                'Idempotency-Key': crypto.randomUUID(),
              },
              data: { expectedVersion: curPl.version, decisionRef: `${prefix}-ACT`, reasonCode: 'ACTIVE' },
            })
          ).status()
        ).toBe(200);
      }

      for (let i = 0; i < 20; i++) {
        const lk = (await (
          await ctu.request.get(`/api/v1/school/placements/${pl.placementId}/internship-link`, {
            headers: { 'X-Organization-Id': CTU_SCHOOL_ORG_ID },
          })
        ).json()) as { state: string };
        if (lk.state !== 'WAITING_HANDOFF') break;
        await new Promise((r) => setTimeout(r, 500));
      }

      const hrAsgs = (await (await hr.request.get('/api/v1/t3/context-assignments/me')).json()) as Array<{
        id: string;
        kind: string;
        scope: { enterpriseOrgId: string; schoolOrgId: string };
      }>;
      const hrAsg = hrAsgs.find(
        (a) =>
          a.kind === 'HR' &&
          a.scope.enterpriseOrgId === VNM_ENTERPRISE_ORG_ID &&
          a.scope.schoolOrgId === CTU_SCHOOL_ORG_ID
      );
      expect(hrAsg).toBeTruthy();
      const hrCtxHdr = { 'X-Context-Assignment-Id': hrAsg!.id };

      const cohort = (await (
        await hr.request.post('/api/v1/t3/cohorts', {
          headers: {
            [(await hr.refreshCsrf()).headerName]: (await hr.refreshCsrf()).token,
            ...hrCtxHdr,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { termId: CTU_TERM_ID, code: prefix, name: `${prefix} Subscenario Cohort` },
        })
      ).json()) as { cohortId: string; version: number };

      const intake = (await (
        await hr.request.post(`/api/v1/t3/cohorts/${cohort.cohortId}/members:batch`, {
          headers: {
            [(await hr.refreshCsrf()).headerName]: (await hr.refreshCsrf()).token,
            ...hrCtxHdr,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { expectedVersion: cohort.version, placementIds: [pl.placementId], previewId: null, fileHash: null },
        })
      ).json()) as { version: number; items: Array<{ caseId: string }> };
      const caseId = intake.items[0].caseId;

      const plan = (await (
        await hr.request.post(`/api/v1/t3/cohorts/${cohort.cohortId}/groups:auto`, {
          headers: {
            [(await hr.refreshCsrf()).headerName]: (await hr.refreshCsrf()).token,
            ...hrCtxHdr,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { mode: 'PREVIEW', groupSize: 1, expectedCohortVersion: intake.version },
        })
      ).json()) as { planId: string };

      expect(
        (
          await hr.request.post(`/api/v1/t3/cohorts/${cohort.cohortId}/groups:auto`, {
            headers: {
              [(await hr.refreshCsrf()).headerName]: (await hr.refreshCsrf()).token,
              ...hrCtxHdr,
              'Idempotency-Key': crypto.randomUUID(),
            },
            data: { mode: 'CONFIRM', planId: plan.planId, expectedCohortVersion: intake.version },
          })
        ).status()
      ).toBe(200);

      const groupId = (
        (await (
          await hr.request.get(`/api/v1/t3/cohorts/${cohort.cohortId}/groups`, { headers: hrCtxHdr })
        ).json()) as { content: Array<{ groupId: string }> }
      ).content[0].groupId;

      const mInvite = (await (
        await hr.request.post('/api/v1/t3/mentor-invitations', {
          headers: {
            [(await hr.refreshCsrf()).headerName]: (await hr.refreshCsrf()).token,
            ...hrCtxHdr,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: {
            email: QA04_DEMO_EMAILS.bioMentor,
            enterpriseOrgId: VNM_ENTERPRISE_ORG_ID,
            groupIds: [groupId],
            termId: CTU_TERM_ID,
            decisionRef: `${prefix}-MENTOR`,
          },
        })
      ).json()) as { invitationId: string; version: number };

      expect(
        (
          await mentor.request.post(`/api/v1/t3/mentor-invitations/${mInvite.invitationId}/accept`, {
            headers: {
              [(await mentor.refreshCsrf()).headerName]: (await mentor.refreshCsrf()).token,
              'Idempotency-Key': crypto.randomUUID(),
            },
            data: { expectedVersion: mInvite.version },
          })
        ).status()
      ).toBe(200);

      await mentor.dispose();
      mentor = await createApiSession(QA04_DEMO_EMAILS.bioMentor, accounts.demoPassword);

      const mAsgsRes = await mentor.request.get('/api/v1/t3/context-assignments/me');
      expect(mAsgsRes.status(), await mAsgsRes.text()).toBe(200);
      const mAsgs = (await mAsgsRes.json()) as Array<{
        id: string;
        kind: string;
        scope: { groupId?: string };
      }>;
      const mAsg = mAsgs.find((a) => a.kind === 'MENTOR' && a.scope.groupId === groupId);
      expect(mAsg).toBeTruthy();
      const mCtxHdr = { 'X-Context-Assignment-Id': mAsg!.id };

      // Sub-scenario 3a: Task A with lateAllowed=false, short deadline -> 422 SUBMISSION_LATE
      const taskARes = await mentor.request.post('/api/v1/t3/tasks', {
        headers: {
          [(await mentor.refreshCsrf()).headerName]: (await mentor.refreshCsrf()).token,
          ...mCtxHdr,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          groupId,
          title: `${prefix} Late Blocked`,
          description: `${prefix} Strict deadline`,
          dueAt: new Date(Date.now() + 3000).toISOString(),
          priority: 'NORMAL',
          caseIds: [caseId],
          lateAllowed: false,
        },
      });
      expect(taskARes.status()).toBe(201);
      const asgA = ((await taskARes.json()) as { assignments: Array<{ assignmentId: string; version: number }> })
        .assignments[0];

      // Sub-scenario 3b: Task B with lateAllowed=true, short deadline -> 201 with lateFlag=true
      const taskBRes = await mentor.request.post('/api/v1/t3/tasks', {
        headers: {
          [(await mentor.refreshCsrf()).headerName]: (await mentor.refreshCsrf()).token,
          ...mCtxHdr,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          groupId,
          title: `${prefix} Late Allowed`,
          description: `${prefix} Soft deadline`,
          dueAt: new Date(Date.now() + 3000).toISOString(),
          priority: 'NORMAL',
          caseIds: [caseId],
          lateAllowed: true,
        },
      });
      expect(taskBRes.status()).toBe(201);
      const asgB = ((await taskBRes.json()) as { assignments: Array<{ assignmentId: string; version: number }> })
        .assignments[0];

      const startA = await student.request.patch(`/api/v1/t3/assignments/${asgA.assignmentId}/status`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: asgA.version, state: 'IN_PROGRESS' },
      });
      expect(startA.status()).toBe(200);
      const verA = ((await startA.json()) as { version: number }).version;

      const startB = await student.request.patch(`/api/v1/t3/assignments/${asgB.assignmentId}/status`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: asgB.version, state: 'IN_PROGRESS' },
      });
      expect(startB.status()).toBe(200);
      const verB = ((await startB.json()) as { version: number }).version;

      // Wait until both deadlines expire
      await new Promise((r) => setTimeout(r, 3800));

      const lateBlockedRes = await student.request.post(
        `/api/v1/t3/assignments/${asgA.assignmentId}/submissions`,
        {
          headers: {
            [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: {
            expectedAssignmentVersion: verA,
            fileIds: [],
            url: 'https://example.test/qa04-late-blocked',
            note: 'late blocked attempt',
          },
        }
      );
      expect(lateBlockedRes.status()).toBe(422);
      const lateErr = (await lateBlockedRes.json()) as { errorCode?: string; error?: string };
      expect(lateErr.errorCode || lateErr.error).toBe('SUBMISSION_LATE');

      const lateAllowedRes = await student.request.post(
        `/api/v1/t3/assignments/${asgB.assignmentId}/submissions`,
        {
          headers: {
            [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: {
            expectedAssignmentVersion: verB,
            fileIds: [],
            url: 'https://example.test/qa04-late-allowed',
            note: 'late allowed attempt',
          },
        }
      );
      expect(lateAllowedRes.status()).toBe(201);
      const lateAllowedDto = (await lateAllowedRes.json()) as { lateFlag: boolean; versionNo: number };
      expect(lateAllowedDto.lateFlag).toBe(true);
      expect(lateAllowedDto.versionNo).toBe(1);

      // Sub-scenario 4: Double submit & Idempotency-Key replay on Task C
      const taskCRes = await mentor.request.post('/api/v1/t3/tasks', {
        headers: {
          [(await mentor.refreshCsrf()).headerName]: (await mentor.refreshCsrf()).token,
          ...mCtxHdr,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          groupId,
          title: `${prefix} Idempotency Check`,
          description: `${prefix} Double submit check`,
          dueAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
          priority: 'NORMAL',
          caseIds: [caseId],
          lateAllowed: true,
        },
      });
      expect(taskCRes.status()).toBe(201);
      const asgC = ((await taskCRes.json()) as { assignments: Array<{ assignmentId: string; version: number }> })
        .assignments[0];

      const startC = await student.request.patch(`/api/v1/t3/assignments/${asgC.assignmentId}/status`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: asgC.version, state: 'IN_PROGRESS' },
      });
      expect(startC.status()).toBe(200);
      const verC = ((await startC.json()) as { version: number }).version;

      const idemKey = crypto.randomUUID();
      const payloadC = {
        expectedAssignmentVersion: verC,
        fileIds: [],
        url: 'https://example.test/qa04-idem',
        note: `${prefix} idem v1`,
      };

      const subFirst = await student.request.post(`/api/v1/t3/assignments/${asgC.assignmentId}/submissions`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': idemKey,
        },
        data: payloadC,
      });
      expect(subFirst.status()).toBe(201);
      const firstDto = (await subFirst.json()) as { submissionId: string; versionNo: number };
      expect(firstDto.versionNo).toBe(1);

      const subReplay = await student.request.post(`/api/v1/t3/assignments/${asgC.assignmentId}/submissions`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': idemKey,
        },
        data: payloadC,
      });
      expect(subReplay.status()).toBe(201);
      const replayDto = (await subReplay.json()) as { submissionId: string; versionNo: number };
      expect(replayDto.submissionId).toBe(firstDto.submissionId);
      expect(replayDto.versionNo).toBe(1);

      const subSecondDistinct = await student.request.post(
        `/api/v1/t3/assignments/${asgC.assignmentId}/submissions`,
        {
          headers: {
            [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: {
            expectedAssignmentVersion: verC + 1,
            fileIds: [],
            url: 'https://example.test/qa04-idem-second',
            note: `${prefix} duplicate submit`,
          },
        }
      );
      expect(subSecondDistinct.status()).toBe(409);
    } finally {
      await Promise.all([ctu.dispose(), coord.dispose(), hr.dispose(), mentor.dispose(), student.dispose()]);
    }
  });

  test('Sub-scenario 5: Session expiry during browser form input fails closed (401) without uncaught JS errors or 5xx', async ({
    browser,
  }) => {
    annotateTc('TC-M12-22');
    const accounts = loadQaAccounts();
    const prefix = qa04Prefix();
    const stuUi = await uiLogin(browser, accounts.studentEmail, accounts.demoPassword);

    try {
      await visitAndAssertHealthy(stuUi, '/ho-so');
      const visibleInputs = stuUi.page.locator('input:visible, textarea:visible');
      if ((await visibleInputs.count()) > 0) {
        await visibleInputs.first().fill(`${prefix} draft`);
      }

      // Simulate session cookie expiration mid-form
      await stuUi.context.clearCookies();

      const meAfterExpiry = await stuUi.page.request.get('/api/v1/auth/me');
      expect(meAfterExpiry.status()).toBe(401);

      await stuUi.page.reload({ waitUntil: 'domcontentloaded' });
      await stuUi.page.waitForTimeout(800);
      stuUi.monitor.assertHealthy('session-expiry-mid-form');
    } finally {
      await stuUi.close();
    }
  });
});
