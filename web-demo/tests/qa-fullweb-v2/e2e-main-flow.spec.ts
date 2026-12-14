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
  uploadAndWaitClean,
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
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

test.describe('E2E Main 14-Step Business Workflow (HUONG_DAN_DEMO_TONG_THE)', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
    requireWritableTarget();
  });

  test('Full 14-step workflow: Student CV/Project -> Verification -> Demand/Coop -> Publish/Preference -> Matching -> Invite/Consent/Share -> Placement -> T3 Cohort/Group/Mentor -> Task v1/v2 -> Weekly Report -> Rubric/Triple Gate -> Case Closure Guard & Audit', async ({
    browser,
  }) => {
    annotateTc(
      'TC-M05-06', 'TC-M05-07', 'TC-M05-09', 'TC-M05-11', 'TC-M05-13', 'TC-M05-14',
      'TC-M05-16', 'TC-M05-17', 'TC-M05-19',
      'TC-M06-02', 'TC-M06-05', 'TC-M06-13', 'TC-M06-18', 'TC-M06-22',
      'TC-M07-09', 'TC-M07-11',
      'TC-M08-01', 'TC-M08-06', 'TC-M08-07', 'TC-M08-14', 'TC-M08-15', 'TC-M08-19',
      'TC-M09-02', 'TC-M09-03', 'TC-M09-04', 'TC-M09-05', 'TC-M09-06', 'TC-M09-08',
      'TC-M09-10', 'TC-M09-11', 'TC-M09-14', 'TC-M09-15', 'TC-M09-16', 'TC-M09-17',
      'TC-M09-18', 'TC-M09-22',
      'TC-M12-02'
    );
    test.setTimeout(240000);
    const accounts = loadQaAccounts();
    const prefix = qa04Prefix();

    const admin = await createApiSession(accounts.adminEmail, accounts.adminPassword);
    const entRep = await createApiSession(accounts.enterpriseEmail, accounts.demoPassword);
    const ctu = await createApiSession(QA04_DEMO_EMAILS.ctuStaff, accounts.demoPassword);
    const coord = await createApiSession(QA04_DEMO_EMAILS.vnmCoordinator, accounts.demoPassword);
    const hr = await createApiSession(QA04_DEMO_EMAILS.vnmHr, accounts.demoPassword);
    let mentor = await createApiSession(QA04_DEMO_EMAILS.bioMentor, accounts.demoPassword);
    const student: ApiSession = await findUnplacedCtuBioStudent(ctu, 1511, 1560);

    const todayHcm = hcmDateString(new Date());
    const mondayOfCurrentWeekHcm = mondayOfWeekYmd(todayHcm);
    const futurePeriodEndHcm = addDaysYmd(todayHcm, 45);
    const futureDeadlineIso = new Date(Date.now() + 21 * 86400_000).toISOString();
    const inviteExpiresIso = new Date(Date.now() + 7 * 86400_000).toISOString();

    const headersCtu = { 'X-Organization-Id': CTU_SCHOOL_ORG_ID };
    const headersVnm = { 'X-Organization-Id': VNM_ENTERPRISE_ORG_ID };

    try {
      // ── Step 0: Admin organizations & Partner directory baseline ──────────────
      const adminOrgs = await admin.request.get('/api/v1/admin/organizations?page=0&size=10');
      expect(adminOrgs.status()).toBe(200);
      const partnerDir = await entRep.request.get('/api/v1/partner-directory?size=10', {
        headers: { 'X-Organization-Id': entRep.primaryOrgId },
      });
      expect(partnerDir.status()).toBe(200);
      const partnerDirBody = (await partnerDir.json()) as { items?: unknown[] };
      expect(Array.isArray(partnerDirBody.items)).toBe(true);

      // ── Step 1: Student uploads CLEAN CV + Project Evidence & updates Profile
      const cvFile = await uploadAndWaitClean(student, {
        resourceType: 'STUDENT_PROFILE',
        resourceId: student.me.userId,
        purpose: 'CV',
        filename: `${prefix}-cv.pdf`,
        label: `${prefix} CV`,
      });
      const projEvidence = await uploadAndWaitClean(student, {
        resourceType: 'STUDENT_PROFILE',
        resourceId: student.me.userId,
        purpose: 'EVIDENCE',
        filename: `${prefix}-project.pdf`,
        label: `${prefix} Project Evidence`,
      });

      const profBeforeRes = await student.request.get(
        `/api/v1/students/me/profile?termId=${CTU_TERM_ID}`
      );
      expect(profBeforeRes.status()).toBe(200);
      const profBefore = (await profBeforeRes.json()) as {
        profileVersion: number;
        profile: {
          majorCode: string;
          skills: Array<{ skillCode: string; level: number; yearsPractice: number; note: string | null }>;
          customSkills: unknown[];
          availablePeriods: Array<{ startDate: string; endDate: string }>;
          orientationCodes: string[];
          subjectCodes: string[];
          projects: Array<{
            projectId: string;
            title: string;
            description: string;
            role: string;
            skillCodes: string[];
            url: string | null;
            evidenceFileIds: string[];
          }>;
          certificates: unknown[];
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
        : [
            ...sanitizedSkills,
            { skillCode: 'BIO_4', level: 3, yearsPractice: 0.5, note: `${prefix} skill` },
          ];
      const ensurePeriods = [{ startDate: mondayOfCurrentWeekHcm, endDate: futurePeriodEndHcm }];

      const saveProfRes = await student.request.put('/api/v1/students/me/profile', {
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
          availablePeriods: ensurePeriods,
          orientationCodes: profBefore.profile.orientationCodes || [],
          subjectCodes: profBefore.profile.subjectCodes || [],
          projects: [
            ...(profBefore.profile.projects || []),
            {
              projectId: null,
              title: `${prefix} QC Log Project`,
              description: `${prefix} Synthetic quality control log simulation`,
              role: 'QC Intern',
              skillCodes: ['BIO_4', 'CHEM_3'],
              url: null,
              evidenceFileIds: [projEvidence.fileId],
            },
          ],
          certificates: profBefore.profile.certificates || [],
          cvFileId: cvFile.fileId,
          phone: profBefore.profile.phone || '0900000111',
        },
      });
      expect(saveProfRes.status(), await saveProfRes.text()).toBe(200);
      const profAfter = (await saveProfRes.json()) as {
        profileVersion: number;
        completeness: { complete: boolean };
      };
      expect(profAfter.profileVersion).toBe(profBefore.profileVersion + 1);
      expect(profAfter.completeness.complete).toBe(true);

      // Step-jump check: Uploading CV/project must NOT expose student profile to Enterprise
      const premShareRead = await coord.request.get(
        `/api/v1/students/${student.me.userId}/profile?termId=${CTU_TERM_ID}&fields=skills&purpose=INTERNSHIP_SELECTION`,
        { headers: headersVnm }
      );
      expect(premShareRead.status()).toBe(400);

      // ── Step 2 & 3: Enterprise Verification with CTU & School Approval ──────
      const verListRes = await coord.request.get(
        `/api/v1/enterprise/verifications?schoolOrgId=${CTU_SCHOOL_ORG_ID}`,
        { headers: headersVnm }
      );
      expect(verListRes.status()).toBe(200);
      const verList = (await verListRes.json()) as {
        content?: Array<{ verificationId: string; state: string; version: number }>;
        items?: Array<{ verificationId: string; state: string; version: number }>;
      };
      const verRows = verList.content || verList.items || [];
      const alreadyApproved = verRows.find((v) => v.state === 'APPROVED');

      if (!alreadyApproved) {
        let targetVer = verRows.find((v) => v.state === 'SUBMITTED' || v.state === 'DRAFT' || v.state === 'NEEDS_CHANGES');
        if (!targetVer) {
          const createVerRes = await coord.request.post('/api/v1/enterprise/verifications', {
            headers: {
              [(await coord.refreshCsrf()).headerName]: (await coord.refreshCsrf()).token,
              ...headersVnm,
              'Idempotency-Key': crypto.randomUUID(),
            },
            data: {
              schoolOrgId: CTU_SCHOOL_ORG_ID,
              previousVerificationId: null,
              registrationCode: '0300588569',
              registeredName: 'CÔNG TY CỔ PHẦN SỮA VIỆT NAM',
              address: '123 Đường Minh Họa, Quận 1, TP. HCM',
              contactName: 'Trần Minh Đức',
              contactEmail: QA04_DEMO_EMAILS.vnmCoordinator,
              contactPhone: '0900000001',
              evidenceFileIds: [],
            },
          });
          expect(createVerRes.status(), await createVerRes.text()).toBe(201);
          targetVer = (await createVerRes.json()) as {
            verificationId: string;
            version: number;
            state: string;
          };
        }

        if (targetVer.state === 'DRAFT' || targetVer.state === 'NEEDS_CHANGES') {
          const verFile = await uploadAndWaitClean(coord, {
            resourceType: 'ENTERPRISE_VERIFICATION',
            resourceId: targetVer.verificationId,
            purpose: 'VERIFICATION',
            filename: `${prefix}-mock-verify.pdf`,
            label: `${prefix} Mock Tax Verification`,
            orgId: VNM_ENTERPRISE_ORG_ID,
          });

          const updateVerRes = await coord.request.patch(
            `/api/v1/enterprise/verifications/${targetVer.verificationId}`,
            {
              headers: {
                [(await coord.refreshCsrf()).headerName]: (await coord.refreshCsrf()).token,
                ...headersVnm,
                'Idempotency-Key': crypto.randomUUID(),
              },
              data: {
                expectedVersion: targetVer.version,
                data: {
                  schoolOrgId: CTU_SCHOOL_ORG_ID,
                  previousVerificationId: null,
                  registrationCode: '0300588569',
                  registeredName: 'CÔNG TY CỔ PHẦN SỮA VIỆT NAM',
                  address: '123 Đường Minh Họa, Quận 1, TP. HCM',
                  contactName: 'Trần Minh Đức',
                  contactEmail: QA04_DEMO_EMAILS.vnmCoordinator,
                  contactPhone: '0900000001',
                  evidenceFileIds: [verFile.fileId],
                },
              },
            }
          );
          expect(updateVerRes.status(), await updateVerRes.text()).toBe(200);
          const updatedVer = (await updateVerRes.json()) as { version: number; state: string };

          const submitVerRes = await coord.request.patch(
            `/api/v1/enterprise/verifications/${targetVer.verificationId}/submit`,
            {
              headers: {
                [(await coord.refreshCsrf()).headerName]: (await coord.refreshCsrf()).token,
                ...headersVnm,
                'Idempotency-Key': crypto.randomUUID(),
              },
              data: { expectedVersion: updatedVer.version },
            }
          );
          expect(submitVerRes.status(), await submitVerRes.text()).toBe(200);
          targetVer = (await submitVerRes.json()) as {
            verificationId: string;
            version: number;
            state: string;
          };
          expect(targetVer.state).toBe('SUBMITTED');
        }

        const approveVerRes = await ctu.request.patch(
          `/api/v1/school/verifications/${targetVer.verificationId}/decision`,
          {
            headers: {
              [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
              ...headersCtu,
              'Idempotency-Key': crypto.randomUUID(),
            },
            data: {
              expectedVersion: targetVer.version,
              decision: 'APPROVE',
              reasonCode: 'VERIFIED_MOCK',
              decisionRef: `${prefix}-VERIFY`,
              missingFields: [],
            },
          }
        );
        expect(approveVerRes.status(), await approveVerRes.text()).toBe(200);
        expect(((await approveVerRes.json()) as { state: string }).state).toBe('APPROVED');
      }

      // ── Step 4: Enterprise creates Demand & submits Cooperation ─────────────
      const catRes = await coord.request.get(
        `/api/v1/enterprise/demand-references/academic-catalog?schoolOrgId=${CTU_SCHOOL_ORG_ID}&termId=${CTU_TERM_ID}`,
        { headers: headersVnm }
      );
      expect(catRes.status()).toBe(200);
      const cat = (await catRes.json()) as { academicCatalogVersion: string };
      const taxRes = await coord.request.get('/api/v1/taxonomy/skills?size=1');
      expect(taxRes.status()).toBe(200);
      const tax = (await taxRes.json()) as { taxonomyVersion: string };

      const createDemandRes = await coord.request.post('/api/v1/enterprise/demands', {
        headers: {
          [(await coord.refreshCsrf()).headerName]: (await coord.refreshCsrf()).token,
          ...headersVnm,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          schoolOrgId: CTU_SCHOOL_ORG_ID,
          termId: CTU_TERM_ID,
          title: `${prefix} QC Intern`,
          quantity: 1,
          description: `${prefix} E2E full business flow demand`,
          location: 'Can Tho QA',
          benefits: 'Mentor review',
          deadline: futureDeadlineIso,
          required: {
            majorCodes: ['7420201'],
            skills: [{ skillCode: 'BIO_4', minLevel: 2, minYearsPractice: 0.25 }],
            dateRange: { startDate: mondayOfCurrentWeekHcm, endDate: todayHcm },
          },
          preferred: [{ skillCode: 'CHEM_3', minLevel: 2, minYearsPractice: 0.25 }],
          academicCatalogVersion: cat.academicCatalogVersion,
          taxonomyVersion: tax.taxonomyVersion,
        },
      });
      expect(createDemandRes.status()).toBe(201);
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
      const draftCoop = (await createCoopRes.json()) as {
        cooperationId: string;
        version: number;
        state: string;
      };
      expect(draftCoop.state).toBe('DRAFT');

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
      const coop = (await submitCoopRes.json()) as {
        cooperationId: string;
        version: number;
        state: string;
      };
      expect(coop.state).toBe('SUBMITTED');

      // Step-jump check: Unapproved/unpublished cooperation must NOT appear in student opportunities
      const oppHidden = await student.request.get(
        `/api/v1/opportunities?termId=${CTU_TERM_ID}&q=${encodeURIComponent(prefix)}`
      );
      expect(oppHidden.status()).toBe(200);
      expect(((await oppHidden.json()) as { totalElements: number }).totalElements).toBe(0);

      // ── Step 5: School approves Cooperation, publishes Opportunity, Student Preference & Review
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
      const approvedCoop = (await approveCoopRes.json()) as { version: number; state: string };
      expect(approvedCoop.state).toBe('APPROVED');

      // Still invisible before publication!
      const oppBeforePub = await student.request.get(
        `/api/v1/opportunities?termId=${CTU_TERM_ID}&q=${encodeURIComponent(prefix)}`
      );
      expect(((await oppBeforePub.json()) as { totalElements: number }).totalElements).toBe(0);

      const pubRes = await ctu.request.put(
        `/api/v1/school/cooperations/${coop.cooperationId}/publication`,
        {
          headers: {
            [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
            ...headersCtu,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: {
            publishedAt: new Date(Date.now() - 60_000).toISOString(),
            closedAt: futureDeadlineIso,
            expectedVersion: approvedCoop.version,
          },
        }
      );
      expect(pubRes.status()).toBe(200);
      const pubOpp = (await pubRes.json()) as { opportunityId: string; version: number };

      const oppVisible = await student.request.get(
        `/api/v1/opportunities?termId=${CTU_TERM_ID}&q=${encodeURIComponent(prefix)}`
      );
      expect(((await oppVisible.json()) as { totalElements: number }).totalElements).toBe(1);

      const prefSubmitRes = await student.request.post('/api/v1/students/me/preferences', {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          action: 'SUBMIT',
          opportunityId: pubOpp.opportunityId,
          message: `${prefix} student preference`,
          expectedIntentVersion: 0,
        },
      });
      expect(prefSubmitRes.status()).toBe(201);
      const pref = (await prefSubmitRes.json()) as { preferenceId: string; version: number };

      const prefReviewRes = await ctu.request.post(
        `/api/v1/school/preferences/${pref.preferenceId}/review`,
        {
          headers: {
            [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { expectedVersion: pref.version, reasonCode: 'QA04_REVIEWED' },
        }
      );
      expect(prefReviewRes.status()).toBe(200);

      // ── Step 6: Matching Evaluate, Eligibility, Nomination & Invitation ────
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

      // Ensure school eligibility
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

      const nomRes = await ctu.request.post(`/api/v1/matching/runs/${runId}/nominate`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          studentUserIds: [student.me.userId],
          expectedDemandVersion: freshDemand.version,
          expectedCriteriaVersion: freshDemand.criteriaVersion,
          expectedCooperationVersion: pubOpp.version,
          expectedBatchVersion: null,
        },
      });
      expect(nomRes.status()).toBe(201);
      const nomBody = (await nomRes.json()) as {
        items: Array<{ proposalItemId: string; state: string }>;
      };
      const proposalItemId = nomBody.items[0].proposalItemId;
      expect(nomBody.items[0].state).toBe('RESERVED');

      const inviteRes = await ctu.request.post(`/api/v1/school/proposals/${proposalItemId}/invite`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: 1, expiresAt: inviteExpiresIso },
      });
      expect(inviteRes.status()).toBe(202);
      const invitation = (await inviteRes.json()) as { invitationId: string; version: number };

      // Step-jump check: Enterprise cannot see unshared candidate yet
      const entPropBefore = await coord.request.get(
        `/api/v1/enterprise/cooperations/${coop.cooperationId}/proposals`,
        { headers: headersVnm }
      );
      expect(entPropBefore.status()).toBe(200);
      expect(((await entPropBefore.json()) as { totalElements: number }).totalElements).toBe(0);

      // ── Step 7: Student Accept + Consent -> School Share -> Enterprise Accept
      const invDecRes = await student.request.post(
        `/api/v1/invitations/${invitation.invitationId}/decision`,
        {
          headers: {
            [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: {
            decision: 'ACCEPT',
            expectedVersion: invitation.version,
            reasonCode: null,
            reasonText: null,
          },
        }
      );
      expect(invDecRes.status()).toBe(200);

      const polRes = await ctu.request.get(
        `/api/v1/school/terms/${CTU_TERM_ID}/profile-sharing-policy`
      );
      expect(polRes.status()).toBe(200);
      const pol = (await polRes.json()) as { version: number; allowedFields: string[] };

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
          invitationId: invitation.invitationId,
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

      const shareRes = await ctu.request.post(`/api/v1/school/proposals/${proposalItemId}/shares`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          proposalItemId,
          consentId: consent.consentId,
          expectedConsentVersion: consent.consentVersion,
          expectedProposalVersion: 3,
          fieldWhitelist: ['displayName', 'studentCode', 'majorCode', 'skills', 'projects'],
          expiresAt: consent.expiresAt,
        },
      });
      expect(shareRes.status()).toBe(201);

      const entProfRes = await coord.request.get(
        `/api/v1/enterprise/proposals/${proposalItemId}/profile`,
        { headers: headersVnm }
      );
      expect(entProfRes.status()).toBe(200);
      const entProfText = await entProfRes.text();
      expect(entProfText).toContain(`${prefix} QC Log Project`);
      expect(entProfText).not.toContain(student.me.email);

      const entAcceptRes = await coord.request.patch(
        `/api/v1/enterprise/proposals/${proposalItemId}/decision`,
        {
          headers: {
            [(await coord.refreshCsrf()).headerName]: (await coord.refreshCsrf()).token,
            ...headersVnm,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { expectedVersion: 4, decision: 'ACCEPT', reasonCode: null },
        }
      );
      expect(entAcceptRes.status()).toBe(200);
      const entAccepted = (await entAcceptRes.json()) as { version: number; state: string };
      expect(entAccepted.state).toBe('ENTERPRISE_ACCEPTED');

      // ── Step 8: Placement Create -> Approve -> Activate & T3 Handoff ────────
      const createPlRes = await ctu.request.post('/api/v1/school/placements', {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          ...headersCtu,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          proposalItemId,
          expectedProposalVersion: entAccepted.version,
          expectedEligibilityVersion: eligibilityVersion,
          effectiveAt: new Date(Date.now() - 60_000).toISOString(),
          startDate: mondayOfCurrentWeekHcm,
          endDate: todayHcm,
        },
      });
      expect(createPlRes.status()).toBe(201);
      const pl = (await createPlRes.json()) as { placementId: string; version: number; state: string };
      expect(pl.state).toBe('PENDING_APPROVAL');

      const approvePlRes = await ctu.request.post(`/api/v1/placements/${pl.placementId}/approve`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: pl.version, decisionRef: `${prefix}-PL-APP`, reasonCode: 'APPROVED' },
      });
      expect(approvePlRes.status()).toBe(200);
      let curPl = (await approvePlRes.json()) as { version: number; state: string };

      if (curPl.state === 'APPROVED') {
        const actPlRes = await ctu.request.post(`/api/v1/placements/${pl.placementId}/activate`, {
          headers: {
            [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { expectedVersion: curPl.version, decisionRef: `${prefix}-PL-ACT`, reasonCode: 'ACTIVE' },
        });
        expect(actPlRes.status()).toBe(200);
        curPl = (await actPlRes.json()) as { version: number; state: string };
      }
      expect(curPl.state).toBe('ACTIVE');

      // Wait for Placement -> T3 outbox handoff
      let handoffState = '';
      for (let i = 0; i < 20; i++) {
        const linkRes = await ctu.request.get(
          `/api/v1/school/placements/${pl.placementId}/internship-link`,
          { headers: headersCtu }
        );
        expect(linkRes.status()).toBe(200);
        const linkBody = (await linkRes.json()) as { state: string };
        handoffState = linkBody.state;
        if (handoffState !== 'WAITING_HANDOFF') break;
        await new Promise((r) => setTimeout(r, 500));
      }
      expect(handoffState).not.toBe('WAITING_HANDOFF');

      // ── Step 9: HR Cohort -> Batch Intake -> Auto-Group -> Mentor Invite/Accept
      const hrAsgs = (await (await hr.request.get('/api/v1/t3/context-assignments/me')).json()) as Array<{
        id: string;
        kind: string;
        scope: { enterpriseOrgId: string; schoolOrgId: string; termId: string };
      }>;
      const hrAsg = hrAsgs.find(
        (a) =>
          a.kind === 'HR' &&
          a.scope.enterpriseOrgId === VNM_ENTERPRISE_ORG_ID &&
          a.scope.schoolOrgId === CTU_SCHOOL_ORG_ID
      );
      expect(hrAsg).toBeTruthy();
      const hrCtxHdr = { 'X-Context-Assignment-Id': hrAsg!.id };

      const cohortRes = await hr.request.post('/api/v1/t3/cohorts', {
        headers: {
          [(await hr.refreshCsrf()).headerName]: (await hr.refreshCsrf()).token,
          ...hrCtxHdr,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { termId: CTU_TERM_ID, code: prefix, name: `${prefix} Bio Cohort` },
      });
      expect(cohortRes.status()).toBe(201);
      const cohort = (await cohortRes.json()) as { cohortId: string; version: number };

      const intakeRes = await hr.request.post(`/api/v1/t3/cohorts/${cohort.cohortId}/members:batch`, {
        headers: {
          [(await hr.refreshCsrf()).headerName]: (await hr.refreshCsrf()).token,
          ...hrCtxHdr,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: cohort.version, placementIds: [pl.placementId], previewId: null, fileHash: null },
      });
      expect(intakeRes.status()).toBe(200);
      const intake = (await intakeRes.json()) as {
        version: number;
        items: Array<{ caseId: string; outcome: string }>;
      };
      const caseId = intake.items[0].caseId;
      expect(Boolean(caseId)).toBe(true);

      const previewGrpRes = await hr.request.post(`/api/v1/t3/cohorts/${cohort.cohortId}/groups:auto`, {
        headers: {
          [(await hr.refreshCsrf()).headerName]: (await hr.refreshCsrf()).token,
          ...hrCtxHdr,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { mode: 'PREVIEW', groupSize: 1, expectedCohortVersion: intake.version },
      });
      expect(previewGrpRes.status()).toBe(200);
      const plan = (await previewGrpRes.json()) as { planId: string };

      const confirmGrpRes = await hr.request.post(`/api/v1/t3/cohorts/${cohort.cohortId}/groups:auto`, {
        headers: {
          [(await hr.refreshCsrf()).headerName]: (await hr.refreshCsrf()).token,
          ...hrCtxHdr,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { mode: 'CONFIRM', planId: plan.planId, expectedCohortVersion: intake.version },
      });
      expect(confirmGrpRes.status()).toBe(200);
      const groupsPage = (await (
        await hr.request.get(`/api/v1/t3/cohorts/${cohort.cohortId}/groups`, { headers: hrCtxHdr })
      ).json()) as { content: Array<{ groupId: string }> };
      const groupId = groupsPage.content[0].groupId;

      const mInviteRes = await hr.request.post('/api/v1/t3/mentor-invitations', {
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
      });
      expect(mInviteRes.status()).toBe(202);
      const mInvite = (await mInviteRes.json()) as { invitationId: string; version: number };

      const mAcceptRes = await mentor.request.post(
        `/api/v1/t3/mentor-invitations/${mInvite.invitationId}/accept`,
        {
          headers: {
            [(await mentor.refreshCsrf()).headerName]: (await mentor.refreshCsrf()).token,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { expectedVersion: mInvite.version },
        }
      );
      expect(mAcceptRes.status()).toBe(200);

      // Role/assignment acceptance may rotate or revoke the prior session; re-login cleanly.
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

      // ── Step 10: Task Create -> Step-Jump Guard -> v1 -> Revision -> v2 -> Stale Guard -> Accept
      const taskRes = await mentor.request.post('/api/v1/t3/tasks', {
        headers: {
          [(await mentor.refreshCsrf()).headerName]: (await mentor.refreshCsrf()).token,
          ...mCtxHdr,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          groupId,
          title: `${prefix} Task`,
          description: `${prefix} Task description`,
          dueAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
          priority: 'NORMAL',
          caseIds: [caseId],
          lateAllowed: true,
        },
      });
      expect(taskRes.status()).toBe(201);
      const task = (await taskRes.json()) as {
        assignments: Array<{ assignmentId: string; version: number }>;
      };
      const asgId = task.assignments[0].assignmentId;
      let asgVer = task.assignments[0].version;

      // Step-jump guard: Submitting while task is NEW must fail with 409
      const premSub = await student.request.post(`/api/v1/t3/assignments/${asgId}/submissions`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          expectedAssignmentVersion: asgVer,
          fileIds: [],
          url: 'https://example.test/premature',
          note: 'premature',
        },
      });
      expect(premSub.status()).toBe(409);

      const start1 = await student.request.patch(`/api/v1/t3/assignments/${asgId}/status`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: asgVer, state: 'IN_PROGRESS' },
      });
      expect(start1.status()).toBe(200);
      asgVer = ((await start1.json()) as { version: number }).version;

      const subFile1 = await uploadAndWaitClean(student, {
        resourceType: 'TASK_ASSIGNMENT',
        resourceId: asgId,
        purpose: 'SUBMISSION',
        filename: `${prefix}-v1.pdf`,
        label: `${prefix} v1`,
      });
      const sub1Res = await student.request.post(`/api/v1/t3/assignments/${asgId}/submissions`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          expectedAssignmentVersion: asgVer,
          fileIds: [subFile1.fileId],
          url: null,
          note: `${prefix} v1`,
        },
      });
      expect(sub1Res.status()).toBe(201);
      const sub1 = (await sub1Res.json()) as { submissionId: string; versionNo: number };
      expect(sub1.versionNo).toBe(1);

      const revReqRes = await mentor.request.post(
        `/api/v1/t3/submissions/${sub1.submissionId}/reviews`,
        {
          headers: {
            [(await mentor.refreshCsrf()).headerName]: (await mentor.refreshCsrf()).token,
            ...mCtxHdr,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: {
            expectedAssignmentVersion: asgVer + 1,
            verdict: 'REQUEST_REVISION',
            comment: `${prefix} Please add checklist`,
          },
        }
      );
      expect(revReqRes.status()).toBe(201);
      asgVer = ((await revReqRes.json()) as { assignmentVersion: number }).assignmentVersion;

      const start2 = await student.request.patch(`/api/v1/t3/assignments/${asgId}/status`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: asgVer, state: 'IN_PROGRESS' },
      });
      expect(start2.status()).toBe(200);
      asgVer = ((await start2.json()) as { version: number }).version;

      const subFile2 = await uploadAndWaitClean(student, {
        resourceType: 'TASK_ASSIGNMENT',
        resourceId: asgId,
        purpose: 'SUBMISSION',
        filename: `${prefix}-v2.pdf`,
        label: `${prefix} v2`,
      });
      const sub2Res = await student.request.post(`/api/v1/t3/assignments/${asgId}/submissions`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          expectedAssignmentVersion: asgVer,
          fileIds: [subFile2.fileId],
          url: null,
          note: `${prefix} v2`,
        },
      });
      expect(sub2Res.status()).toBe(201);
      const sub2 = (await sub2Res.json()) as { submissionId: string; versionNo: number };
      expect(sub2.versionNo).toBe(2);

      // Stale review guard: reviewing v1 after v2 exists -> 409
      const staleRev = await mentor.request.post(
        `/api/v1/t3/submissions/${sub1.submissionId}/reviews`,
        {
          headers: {
            [(await mentor.refreshCsrf()).headerName]: (await mentor.refreshCsrf()).token,
            ...mCtxHdr,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: {
            expectedAssignmentVersion: asgVer + 1,
            verdict: 'ACCEPT',
            comment: 'stale attempt',
          },
        }
      );
      expect(staleRev.status()).toBe(409);

      const acceptRev = await mentor.request.post(
        `/api/v1/t3/submissions/${sub2.submissionId}/reviews`,
        {
          headers: {
            [(await mentor.refreshCsrf()).headerName]: (await mentor.refreshCsrf()).token,
            ...mCtxHdr,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: {
            expectedAssignmentVersion: asgVer + 1,
            verdict: 'ACCEPT',
            comment: `${prefix} v2 accepted`,
          },
        }
      );
      expect(acceptRev.status()).toBe(201);

      const historyRes = await student.request.get(`/api/v1/t3/assignments/${asgId}/submissions`);
      expect(historyRes.status()).toBe(200);
      expect(((await historyRes.json()) as { totalElements: number }).totalElements).toBe(2);

      // ── Step 11: Weekly Report Create -> Submit -> Mentor Review ────────────
      const repCreate = await student.request.post('/api/v1/t3/reports', {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          caseId,
          weekStart: mondayOfCurrentWeekHcm,
          completedWork: `${prefix} Completed QC form`,
          difficulties: `${prefix} None`,
          nextPlan: `${prefix} Final review`,
          evidenceFileIds: [],
        },
      });
      expect(repCreate.status()).toBe(201);
      const rep = (await repCreate.json()) as { reportId: string; version: number };

      const repSubmit = await student.request.post(`/api/v1/t3/reports/${rep.reportId}/submit`, {
        headers: {
          [(await student.refreshCsrf()).headerName]: (await student.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: rep.version },
      });
      expect(repSubmit.status()).toBe(200);
      const repSubDto = (await repSubmit.json()) as { version: number; state: string };
      expect(repSubDto.state).toBe('SUBMITTED');

      const repReview = await mentor.request.post(`/api/v1/t3/reports/${rep.reportId}/reviews`, {
        headers: {
          [(await mentor.refreshCsrf()).headerName]: (await mentor.refreshCsrf()).token,
          ...mCtxHdr,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: repSubDto.version, comment: `${prefix} Report reviewed` },
      });
      expect(repReview.status()).toBe(200);
      expect(((await repReview.json()) as { state: string }).state).toBe('REVIEWED');

      // ── Step 12: Rubric Evaluation & Triple Visibility Gate ─────────────────
      const hrPolRead = await hr.request.get(
        `/api/v1/t3/organizations/${VNM_ENTERPRISE_ORG_ID}/grade-visibility?termId=${CTU_TERM_ID}`,
        { headers: hrCtxHdr }
      );
      expect(hrPolRead.status()).toBe(200);
      const hrPol = (await hrPolRead.json()) as { enabled: boolean; version: number };
      if (!hrPol.enabled) {
        const hrPolSet = await hr.request.put(
          `/api/v1/t3/organizations/${VNM_ENTERPRISE_ORG_ID}/grade-visibility?termId=${CTU_TERM_ID}`,
          {
            headers: {
              [(await hr.refreshCsrf()).headerName]: (await hr.refreshCsrf()).token,
              ...hrCtxHdr,
              'Idempotency-Key': crypto.randomUUID(),
            },
            data: { expectedVersion: hrPol.version, enabled: true },
          }
        );
        expect(hrPolSet.status()).toBe(200);
      }

      const schPolRead = await ctu.request.get(
        `/api/v1/t3/schools/${CTU_SCHOOL_ORG_ID}/terms/${CTU_TERM_ID}/result-visibility`
      );
      expect(schPolRead.status()).toBe(200);
      const schPol = (await schPolRead.json()) as { enabled: boolean; version: number };
      if (!schPol.enabled) {
        const schPolSet = await ctu.request.put(
          `/api/v1/t3/schools/${CTU_SCHOOL_ORG_ID}/terms/${CTU_TERM_ID}/result-visibility`,
          {
            headers: {
              [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
              'Idempotency-Key': crypto.randomUUID(),
            },
            data: { expectedVersion: schPol.version, enabled: true },
          }
        );
        expect(schPolSet.status()).toBe(200);
      }

      const tplRes = await mentor.request.get(`/api/v1/t3/rubric-templates?termId=${CTU_TERM_ID}`, {
        headers: mCtxHdr,
      });
      expect(tplRes.status()).toBe(200);
      const tpl = ((await tplRes.json()) as {
        content: Array<{
          templateId: string;
          templateVersion: number;
          criteria: Array<{ criterionCode: string }>;
        }>;
      }).content[0];

      const evalCreate = await mentor.request.post('/api/v1/t3/evaluations', {
        headers: {
          [(await mentor.refreshCsrf()).headerName]: (await mentor.refreshCsrf()).token,
          ...mCtxHdr,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          caseId,
          templateId: tpl.templateId,
          templateVersion: tpl.templateVersion,
          scores: tpl.criteria.map((c, idx) => ({
            criterionCode: c.criterionCode,
            score: idx === 0 ? 5.0 : 4.0,
            comment: `${prefix} criterion comment`,
            evidenceFileIds: [],
          })),
        },
      });
      expect(evalCreate.status()).toBe(201);
      const evDraft = (await evalCreate.json()) as { evaluationId: string; version: number };

      const evalSub = await mentor.request.post(`/api/v1/t3/evaluations/${evDraft.evaluationId}/submit`, {
        headers: {
          [(await mentor.refreshCsrf()).headerName]: (await mentor.refreshCsrf()).token,
          ...mCtxHdr,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: { expectedVersion: evDraft.version },
      });
      expect(evalSub.status()).toBe(200);
      const evSubmitted = (await evalSub.json()) as { version: number; state: string };
      expect(evSubmitted.state).toBe('SUBMITTED');

      // Security check: Student must NOT see grade while SUBMITTED (unpublished)
      const hiddenRes = await student.request.get(`/api/v1/t3/me/results?caseId=${caseId}`);
      expect(hiddenRes.status()).toBe(200);
      const hiddenJson = (await hiddenRes.json()) as { visibility: string; evaluation: unknown };
      expect(hiddenJson.visibility).toBe('HIDDEN');
      expect(hiddenJson.evaluation).toBeNull();
      expect(await hiddenRes.text()).not.toContain('total100');

      // Step-jump guard: Premature normal closure BEFORE evaluation is published must return 409
      const casesBeforePubRes = await student.request.get('/api/v1/t3/me/cases?page=0&size=25');
      expect(casesBeforePubRes.status()).toBe(200);
      const casesBeforePub = (await casesBeforePubRes.json()) as {
        content: Array<{ caseId: string; state: string; version: number }>;
      };
      const caseBeforePub = casesBeforePub.content.find((c) => c.caseId === caseId);
      expect(caseBeforePub).toBeTruthy();

      const premClose = await ctu.request.post(`/api/v1/t3/cases/${caseId}/close`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          expectedVersion: caseBeforePub!.version,
          decision: 'NORMAL_COMPLETION',
          decisionRef: `${prefix}-PREM-CLOSE`,
          reasonCode: 'NORMAL_COMPLETION',
        },
      });
      expect(premClose.status()).toBe(409);

      const pubEval = await ctu.request.post(
        `/api/v1/t3/evaluations/${evDraft.evaluationId}/publish`,
        {
          headers: {
            [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
            'Idempotency-Key': crypto.randomUUID(),
          },
          data: { expectedVersion: evSubmitted.version, decisionRef: `${prefix}-GRADE-PUB` },
        }
      );
      expect(pubEval.status()).toBe(200);

      const visibleRes = await student.request.get(`/api/v1/t3/me/results?caseId=${caseId}`);
      expect(visibleRes.status()).toBe(200);
      const visibleJson = (await visibleRes.json()) as {
        visibility: string;
        evaluation: { state: string; total100: number };
      };
      expect(visibleJson.visibility).toBe('VISIBLE');
      expect(visibleJson.evaluation.state).toBe('PUBLISHED');
      expect(Number(visibleJson.evaluation.total100)).toBe(90);

      // Verify in real browser UI that Student sees published result on /thuc-tap/bao-cao-danh-gia
      const stuUi = await uiLogin(browser, student.me.email, accounts.demoPassword);
      try {
        await visitAndAssertHealthy(stuUi, '/thuc-tap/bao-cao-danh-gia');
      } finally {
        await stuUi.close();
      }

      // ── Step 13: Real Normal Case Closure & Audit Log Verification ──────────
      const casesAfterPubRes = await student.request.get('/api/v1/t3/me/cases?page=0&size=25');
      expect(casesAfterPubRes.status()).toBe(200);
      const casesAfterPub = (await casesAfterPubRes.json()) as {
        content: Array<{ caseId: string; state: string; version: number }>;
      };
      const caseAfterPub = casesAfterPub.content.find((c) => c.caseId === caseId);
      expect(caseAfterPub).toBeTruthy();

      const closeRes = await ctu.request.post(`/api/v1/t3/cases/${caseId}/close`, {
        headers: {
          [(await ctu.refreshCsrf()).headerName]: (await ctu.refreshCsrf()).token,
          'Idempotency-Key': crypto.randomUUID(),
        },
        data: {
          expectedVersion: caseAfterPub!.version,
          decision: 'NORMAL_COMPLETION',
          decisionRef: `${prefix}-CLOSE`,
          reasonCode: 'NORMAL_COMPLETION',
        },
      });
      expect(closeRes.status()).toBe(200);
      const closedCase = (await closeRes.json()) as { state: string; version: number };
      expect(closedCase.state).toBe('COMPLETED');

      const casesAfterCloseRes = await student.request.get('/api/v1/t3/me/cases?page=0&size=25');
      expect(casesAfterCloseRes.status()).toBe(200);
      const casesAfterClose = (await casesAfterCloseRes.json()) as {
        content: Array<{ caseId: string; state: string }>;
      };
      expect(casesAfterClose.content.find((c) => c.caseId === caseId)?.state).toBe('COMPLETED');

      const auditRes = await admin.request.get('/api/v1/admin/audit-logs?page=0&size=20');
      expect(auditRes.status()).toBe(200);
      expect(((await auditRes.json()) as { totalElements: number }).totalElements).toBeGreaterThan(0);
    } finally {
      await Promise.all([
        admin.dispose(),
        entRep.dispose(),
        ctu.dispose(),
        coord.dispose(),
        hr.dispose(),
        mentor.dispose(),
        student.dispose(),
      ]);
    }
  });
});
