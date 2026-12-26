import { test, expect, type Page } from '@playwright/test';

const studentId = '00000000-0000-4000-8000-000000000002';
const schoolId = '00000000-0000-4000-8000-000000000011';
const termId = '00000000-0000-4000-8000-000000000021';

const studentName = 'Nguyễn Minh An';

const pageOf = (content: unknown[]) => ({
    content,
    page: 0,
    size: 100,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0
});

const profile = {
    studentUserId: studentId,
    schoolOrgId: schoolId,
    profileVersion: 1,
    profile: {
        termId,
        majorCode: 'IT',
        phone: null,
        skillsDeclared: false,
        skills: [],
        customSkills: [],
        availabilityDeclared: true,
        availablePeriods: [],
        orientationCodes: [],
        subjectCodes: [],
        projects: [],
        certificates: [],
        cvFileId: null
    },
    completeness: {
        policyVersion: 'qa-v1',
        complete: false,
        checks: [
            {
                code: 'MAJOR_VALID',
                passed: true,
                reasonCode: 'OK'
            },
            {
                code: 'SKILLS_DECLARED',
                passed: false,
                reasonCode: 'MISSING'
            },
            {
                code: 'AVAILABILITY_DECLARED',
                passed: true,
                reasonCode: 'OK'
            }
        ]
    }
};

const opportunities = [
    {
        opportunityId: '00000000-0000-4000-8000-000000000081',
        schoolOrgId: schoolId,
        termId,
        title: 'Thực tập Java',
        enterpriseName: 'Doanh nghiệp kiểm thử A',
        majorCodes: ['IT'],
        dateRange: {
            startDate: '2026-12-01',
            endDate: '2027-04-01'
        },
        closedAt: '2099-01-01T00:00:00Z',
        location: 'TP. Hồ Chí Minh'
    },
    {
        opportunityId: '00000000-0000-4000-8000-000000000082',
        schoolOrgId: schoolId,
        termId,
        title: 'Thực tập Frontend',
        enterpriseName: 'Doanh nghiệp kiểm thử B',
        majorCodes: ['IT'],
        dateRange: {
            startDate: '2026-12-01',
            endDate: '2027-04-01'
        },
        closedAt: '2099-01-01T00:00:00Z',
        location: 'TP. Hồ Chí Minh'
    }
];

// Giả lập dữ liệu API sinh viên

async function openDashboard(
    page: Page,
    options: {
        profileMissing?: boolean;
        opportunityError?: boolean;
    } = {}
) {
    await page.emulateMedia({
        reducedMotion: 'reduce'
    });

    const tasks = [
        {
            taskId: 'task-01',
            title: 'Nhiệm vụ QA frontend',
            dueAt: new Date().toISOString(),
            assignments: [
                {
                    assignmentId: 'assignment-01',
                    caseId: 'case-01',
                    studentUserId: studentId,
                    state: 'NEW'
                }
            ]
        },
        {
            taskId: 'task-02',
            title: 'Nhiệm vụ của sinh viên khác',
            dueAt: new Date().toISOString(),
            assignments: [
                {
                    assignmentId: 'assignment-02',
                    caseId: 'case-02',
                    studentUserId: 'other-student',
                    state: 'NEW'
                }
            ]
        }
    ];

    await page.route('**/api/v1/**', async route => {

        const url = new URL(route.request().url());
        const path = url.pathname.replace('/api/v1', '');

        if (path === '/auth/me') {
            return route.fulfill({
                json: {
                    userId: studentId,
                    displayName: studentName,
                    email: 'student@example.test',
                    memberships: [
                        {
                            role: 'STUDENT',
                            organizationId: schoolId
                        }
                    ]
                }
            });
        }

        if (path === '/auth/me/permissions') {
            return route.fulfill({
                json: [{
                    role: 'STUDENT',
                    organizationId: schoolId,
                    permissions: [
                        'student_profile:self:read',
                        'student_profile:self:write'
                    ]
                }]
            });
        }

        if (path === '/auth/csrf') {
            return route.fulfill({
                json: {
                    headerName: 'X-CSRF-TOKEN',
                    token: 'qa-test-token'
                }
            });
        }

        if (path === '/auth/activity') {
            return route.fulfill({
                json: {
                    idleTimeoutSeconds: 1800,
                    lastActivityAt: new Date().toISOString()
                }
            });
        }

        if (path === '/onboarding/organizations') {
            return route.fulfill({
                json: [{
                    id: schoolId,
                    name: 'Trường đại học kiểm thử',
                    type: 'UNIVERSITY'
                }]
            });
        }

        if (path === '/terms') {
            return route.fulfill({
                json: pageOf([{
                    termId,
                    schoolOrgId: schoolId,
                    termCode: 'HK1-2026',
                    startDate: '2026-09-01',
                    endDate: '2027-04-01',
                    status: 'ACTIVE',
                    version: 1
                }])
            });
        }

        if (path === '/students/me/profile/academic-identity') {
            return route.fulfill({
                json: {
                    studentUserId: studentId,
                    schoolOrgId: schoolId,
                    termId,
                    fullName: studentName,
                    studentCode: 'SVTEST001'
                }
            });
        }

        if (path === '/students/me/profile') {

            if (options.profileMissing) {
                return route.fulfill({
                    status: 404,
                    json: {
                        errorCode: 'RESOURCE_NOT_FOUND'
                    }
                });
            }

            return route.fulfill({
                json: profile
            });
        }

        if (path === '/students/me/catalogs') {
            return route.fulfill({
                json: {
                    catalogVersion: 'v1',
                    entries: pageOf([{
                        code: 'IT',
                        name: 'Công nghệ thông tin',
                        status: 'ACTIVE',
                        majorCodes: []
                    }])
                }
            });
        }

        if (path === '/invitations/me') {
            return route.fulfill({
                json: pageOf([
                    {
                        state: 'PENDING',
                        expiresAt: '2099-01-01T00:00:00Z'
                    },
                    {
                        state: 'PENDING',
                        expiresAt: '2000-01-01T00:00:00Z'
                    },
                    {
                        state: 'ACCEPTED',
                        expiresAt: '2099-01-01T00:00:00Z'
                    }
                ])
            });
        }

        if (path === '/t3/tasks') {
            return route.fulfill({
                json: pageOf(tasks)
            });
        }

        if (path === '/opportunities') {

            if (options.opportunityError) {
                return route.fulfill({
                    status: 503,
                    json: {
                        errorCode: 'DEPENDENCY_UNAVAILABLE'
                    }
                });
            }

            const keyword =
                (url.searchParams.get('q') || '').toLowerCase();

            const results = opportunities.filter(item =>
                `${item.title} ${item.enterpriseName}`
                    .toLowerCase()
                    .includes(keyword)
            );

            return route.fulfill({
                json: pageOf(results)
            });
        }

        if (
            path === '/preferences/me' ||
            path === '/t3/me/cases' ||
            path === '/taxonomy/categories'
        ) {
            return route.fulfill({
                json: pageOf([])
            });
        }

        if (path === '/taxonomy/skills') {
            return route.fulfill({
                json: {
                    taxonomyVersion: 'v1',
                    skills: pageOf([])
                }
            });
        }

        return route.fulfill({
            status: 404,
            json: {
                errorCode: 'RESOURCE_NOT_FOUND'
            }
        });
    });

    await page.goto('/tong-quan');

    await expect(
        page.locator('.workspace-student .topbar-title')
    ).toHaveText('Tổng quan');
}

function metric(page: Page, label: string) {
    return page.locator('.student-home-stat')
        .filter({
            has: page.getByText(label, { exact: true })
        })
        .locator('.student-home-stat-value');
}

// TC01: Hiển thị thông tin và số liệu tổng quan

test('TC01 - Hien thi thong tin va thong ke sinh vien', async ({ page }) => {

    await openDashboard(page);

    const hero = page.locator('.student-dash-hero');

    await expect(hero.getByRole('heading', {
        name: `Xin chào, ${studentName}!`
    })).toBeVisible();

    await expect(hero.getByText('MSSV: SVTEST001'))
        .toBeVisible();

    await expect(page.locator('.student-home-stat'))
        .toHaveCount(4);

    await expect(metric(page, 'Tiêu chí hồ sơ'))
        .toHaveText('2/3');

    await expect(metric(page, 'Lời mời thực tập'))
        .toHaveText('1');

    await expect(metric(page, 'Việc cần làm'))
        .toHaveText('1');

    await expect(metric(page, 'Cơ hội thực tập'))
        .toHaveText('2');
});

// TC02: Kiểm tra lịch tuần và nhiệm vụ cá nhân

test('TC02 - Hien thi lich va nhiem vu cua sinh vien', async ({ page }) => {

    await openDashboard(page);

    await expect(
        page.getByLabel('Các ngày trong tuần').locator('li')
    ).toHaveCount(7);

    await expect(
        page.getByRole('button', {
            name: /Nhiệm vụ QA frontend/
        })
    ).toBeVisible();

    await expect(
        page.getByText('Nhiệm vụ của sinh viên khác', {
            exact: false
        })
    ).toHaveCount(0);
});

// TC03: Kiểm tra điều hướng sang hồ sơ

test('TC03 - Dieu huong den trang ho so sinh vien', async ({ page }) => {

    await openDashboard(page);

    await page.locator('.student-dash-hero')
        .getByRole('button', {
            name: 'Hoàn thiện hồ sơ'
        }).click();

    await expect(page).toHaveURL(/\/ho-so$/);
});

// TC04: Kiểm tra tìm kiếm cơ hội thực tập

test('TC04 - Tim kiem co hoi thuc tap', async ({ page }) => {

    await openDashboard(page);

    await expect(page.locator('.student-opp-card'))
        .toHaveCount(2);

    await page.getByLabel(
        'Tìm theo vị trí hoặc doanh nghiệp'
    ).fill('Java');

    await expect(page.locator('.student-opp-card'))
        .toHaveCount(1);

    await expect(page.locator('.student-opp-card'))
        .toContainText('Thực tập Java');

    await expect(metric(page, 'Cơ hội thực tập'))
        .toHaveText('2');
});

// TC05: API trả lỗi

test('TC05 - Xu ly loi khi tai co hoi thuc tap', async ({ page }) => {

    await openDashboard(page, {
        opportunityError: true
    });

    await expect(page.getByText(
        'Chưa tải được danh sách cơ hội thực tập trong kỳ này.',
        { exact: true }
    )).toBeVisible();

    await expect(metric(page, 'Cơ hội thực tập'))
        .toHaveText('Chưa tải được');
});

// TC06: Kiểm tra responsive

test('TC06 - Kiem tra responsive trang tong quan', async ({ page }) => {

    await page.setViewportSize({
        width: 1440,
        height: 900
    });

    await openDashboard(page);

    for (const width of [1440, 768, 390, 320]) {

        await page.setViewportSize({
            width,
            height: 900
        });

        await expect(
            page.locator('.student-dash-hero')
        ).toBeVisible();

        await expect.poll(() =>
            page.evaluate(() =>
                document.documentElement.scrollWidth
                    - window.innerWidth
            )
        ).toBeLessThanOrEqual(1);
    }
});

// TC07: Sinh viên chưa có hồ sơ

test('TC07 - Sinh vien chua tao ho so', async ({ page }) => {

    await openDashboard(page, {
        profileMissing: true
    });

    await expect(metric(page, 'Tiêu chí hồ sơ'))
        .toHaveText('Chưa có hồ sơ');

    await expect(
        page.locator('.student-dash-hero')
            .getByRole('button', {
                name: 'Hoàn thiện hồ sơ'
            })
    ).toBeVisible();
});