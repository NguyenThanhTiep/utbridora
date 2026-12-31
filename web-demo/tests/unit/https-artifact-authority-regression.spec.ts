import { expect, test } from '@playwright/test';
import { httpsArtifact } from '../../src/modules/internship/workflow';

const userinfo = [
  ['empty userinfo', 'https://@files.example.net/report.pdf'],
  ['empty username and password', 'https://:@files.example.net/report.pdf'],
  ['empty userinfo with a port', 'https://@files.example.net:8443/report.pdf'],
  ['empty userinfo on IPv6', 'https://@[2001:db8::1]/report.pdf'],
  ['extra leading slashes normalized by URL', 'https:////@files.example.net/report.pdf'],
  ['extra slashes with empty credential pair', 'https:////:@files.example.net/report.pdf'],
  ['username', 'https://alice@files.example.net/report.pdf'],
  ['password without username', 'https://:secret@files.example.net/report.pdf'],
  ['username and password', 'https://alice:secret@files.example.net/report.pdf'],
  ['percent-encoded credentials', 'https://%61lice%3Asecret@files.example.net/report.pdf'],
  ['repeated userinfo separators', 'https://@@files.example.net/report.pdf'],
] as const;
for (const [label, value] of userinfo) {
  test('httpsArtifact rejects authority userinfo: ' + label, () => {
    expect(httpsArtifact(value)).toBe(false);
  });
}

const invalid = [
  ['empty input', ''],
  ['relative path', '/reports/result.pdf'],
  ['HTTP scheme', 'http://files.example.net/report.pdf'],
  ['executable scheme', 'javascript:alert(1)'],
  ['noncanonical scheme prefix from the existing contract', 'HTTPS://files.example.net/report.pdf'],
  ['leading whitespace', ' https://files.example.net/report.pdf'],
  ['trailing whitespace', 'https://files.example.net/report.pdf '],
  ['embedded whitespace', 'https://files.example.net/bad report.pdf'],
  ['embedded tab', 'https://files.example.net/a\tb.pdf'],
  ['ambiguous backslash', 'https://files.example.net\\report.pdf'],
  ['missing host', 'https://'],
  ['invalid port', 'https://files.example.net:65536/report.pdf'],
  ['malformed IPv6', 'https://[2001:db8::1/report.pdf'],
  ['encoded at sign in the hostname', 'https://%40files.example.net/report.pdf'],
] as const;
for (const [label, value] of invalid) {
  test('httpsArtifact retains rejection of invalid URLs: ' + label, () => {
    expect(httpsArtifact(value)).toBe(false);
  });
}

const valid = [
  ['ordinary artifact', 'https://files.example.net/report.pdf?version=2#result'],
  ['root URL', 'https://files.example.net'],
  ['at sign in path', 'https://files.example.net/@team/report.pdf'],
  ['credential-shaped path', 'https://files.example.net/alice:secret@team/report.pdf'],
  ['at sign after a doubled path slash', 'https://files.example.net//alice@team/report.pdf'],
  ['at sign in query', 'https://files.example.net/report.pdf?owner=alice@example.net'],
  ['userinfo-looking URL inside query', 'https://files.example.net/report.pdf?source=https://@mirror.example.net/a'],
  ['at sign in fragment', 'https://files.example.net/report.pdf#alice:secret@example.net'],
  ['encoded at sign in path', 'https://files.example.net/%40team/report.pdf'],
  ['IPv6 and nondefault port', 'https://[2001:db8::1]:8443/@team/report.pdf'],
  ['normalized extra leading slashes without userinfo', 'https:////files.example.net/@team/report.pdf'],
  ['default HTTPS port', 'https://files.example.net:443/report.pdf?owner=@team#@result'],
] as const;
for (const [label, value] of valid) {
  test('httpsArtifact accepts HTTPS with no authority userinfo: ' + label, () => {
    expect(httpsArtifact(value)).toBe(true);
  });
}