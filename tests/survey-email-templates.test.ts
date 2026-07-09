import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSurveyInvitationEmail } from '../src/templates/surveyInvitationEmail';
import { buildSurveyReminderEmail } from '../src/templates/surveyReminderEmail';

const PASSWORD_COPY = 'Contraseña: Coloca aqui tu numero de documento';
const ACCESS_CODE_URL = 'https://frontend.test/survey/encuesta/codigo';
const SENSITIVE_ACCESS_CODE = '12345678';

test('buildSurveyInvitationEmail uses the hard-coded password guidance instead of the document code', () => {
  const template = buildSurveyInvitationEmail({
    companyName: 'Empresa Uno',
    campaignName: 'Encuesta Clima',
    accessCodeUrl: ACCESS_CODE_URL
  });

  assert.match(template.text, /Contraseña: Coloca aqui tu numero de documento/);
  assert.match(template.html, /Contraseña<\/strong>: Coloca aqui tu numero de documento/);
  assert.doesNotMatch(template.text, new RegExp(SENSITIVE_ACCESS_CODE));
  assert.doesNotMatch(template.html, new RegExp(SENSITIVE_ACCESS_CODE));
  assert.doesNotMatch(template.text, /Número de documento/i);
});

test('buildSurveyReminderEmail uses the hard-coded password guidance instead of the document code', () => {
  const template = buildSurveyReminderEmail({
    companyName: 'Empresa Uno',
    campaignName: 'Encuesta Clima',
    accessCodeUrl: ACCESS_CODE_URL
  });

  assert.match(template.text, new RegExp(PASSWORD_COPY));
  assert.match(template.html, /Contraseña<\/strong>: Coloca aqui tu numero de documento/);
  assert.doesNotMatch(template.text, new RegExp(SENSITIVE_ACCESS_CODE));
  assert.doesNotMatch(template.html, new RegExp(SENSITIVE_ACCESS_CODE));
  assert.doesNotMatch(template.text, /Código de acceso/i);
});
