Feature('Anonymous authentication UI @smoke @basic @frontend');

Before(async ({ I }) => {
  await I.openLogin();
});

// AUTH_LOGIN-01
Scenario('login page exposes its title, fields and submit button', async ({ I }) => {
  await I.seeInTitle('Đăng nhập | UT.Bridora');
  await I.see('Đăng nhập', '.auth-title');
  await I.seeElement('input[type="email"]');
  await I.seeElement('input[type="password"]');
  await I.see('Đăng nhập', '.auth-submit');
});

// AUTH_LOGIN-08
Scenario('password visibility toggles without submitting credentials', async ({ I }) => {
  await I.fillField('Mật khẩu', 'Codecept-fixture-only');
  await I.click({ css: 'button[aria-label="Hiện mật khẩu"]' });
  await I.seeElement('input[autocomplete="current-password"][type="text"]');
  await I.click({ css: 'button[aria-label="Ẩn mật khẩu"]' });
  await I.seeElement('input[autocomplete="current-password"][type="password"]');
});

// AUTH_FORGOT-01
Scenario('forgot password view returns to login without requesting email', async ({ I }) => {
  await I.click('Quên mật khẩu?');
  await I.waitForText('Quên mật khẩu', 10, '.auth-title');
  await I.see('Gửi hướng dẫn', '.auth-submit');
  await I.dontSeeElement('input[type="password"]');
  await I.click('Quay lại đăng nhập');
  await I.waitForVisible('.auth-form-login');
});

// AUTH_SUPPORT-01
Scenario('access help opens and closes', async ({ I }) => {
  await I.click('Cần hỗ trợ?');
  await I.waitForVisible('dialog#auth-help[open]');
  await I.see('Hỗ trợ truy cập', 'dialog#auth-help');
  await I.pressKey('Escape');
  await I.waitForInvisible('dialog#auth-help');
});

// ORG_REGISTER-01
Scenario('organization registration link points to the onboarding route', async ({ I }) => {
  await I.see('Đăng ký trường / doanh nghiệp', '.auth-organization-link');
  await I.seeAttributesOnElements('.auth-organization-link', { href: '/dang-ky-to-chuc' });
});
