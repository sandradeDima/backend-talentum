import assert from 'node:assert/strict';
import test from 'node:test';
import { DashboardGroupBy, Role } from '@prisma/client';
import { Workbook } from 'exceljs';
import { env } from '../src/config/env';
import { AppError } from '../src/errors/appError';
import { prisma } from '../src/lib/prisma';
import { DashboardService } from '../src/services/dashboard.service';
import type { SessionPrincipal } from '../src/types/auth';

const adminPrincipal: SessionPrincipal = {
  id: 'admin_1',
  email: 'admin@talentum.test',
  name: 'Admin',
  role: Role.ADMIN,
  companyId: null,
  companySlug: null,
  isActive: true
};

const clientAdminPrincipal: SessionPrincipal = {
  id: 'client_admin_1',
  email: 'client-admin@talentum.test',
  name: 'Client Admin',
  role: Role.CLIENT_ADMIN,
  companyId: 'company_1',
  companySlug: 'company-1',
  isActive: true
};

const service = new DashboardService();

test('DashboardService exports later open responses without linking them to detailed rows', async (t) => {
  const minimum = env.DASHBOARD_ANONYMITY_MIN_COUNT;
  const company = { id: 'company_1', name: 'Empresa Uno', slug: 'empresa-uno' };
  const question = '¿Qué podríamos mejorar?';
  let submitted = minimum;
  const mockPrisma = <Key extends string, Args extends unknown[], Result>(
    target: Record<Key, unknown>,
    key: Key,
    implementation: (...args: Args) => Result
  ) => {
    const original = target[key];
    const mock = t.mock.fn(implementation);
    target[key] = mock;
    t.after(() => { target[key] = original; });
    return mock;
  };

  mockPrisma(prisma.surveyCampaign, 'findUnique', async () => ({
    id: 'survey_1',
    slug: 'survey-1',
    name: 'Encuesta',
    leaderQuestions: ['¿Tu líder comunica con claridad?'],
    finalNpsQuestion: '¿Recomendarías trabajar aquí?',
    finalOpenQuestion: question,
    company
  }));
  mockPrisma(prisma, '$queryRaw', async ({ sql }: { sql: string }) =>
    sql.includes('COUNT(r.id)')
      ? [{
          groupKey: company.slug,
          groupLabel: company.name,
          totalRespondents: minimum,
          startedRespondents: minimum,
          submittedRespondents: submitted
        }]
      : []
  );
  const detailedRows = mockPrisma(prisma.respondent, 'findMany', async (_query: unknown) =>
    [1, 2].map((value) => ({
      company,
      gerencia: 'Operaciones',
      centro: 'Central',
      metadata: value === 2 ? { antiguedadAnios: '4', city: 'La Paz' } : {},
      response: {
        answers: value === 2
          ? [{ questionKey: 'final_nps', value }, { questionKey: 'leader_q1', value: 5 }]
          : [{ questionKey: 'final_nps', value }]
      }
    }))
  );
  const openAnswers = mockPrisma(prisma.surveyAnswer, 'findMany', async (_query: unknown) => [
    { value: '' },
    { value: 'Más capacitación' },
    { value: 'Apoyo al equipo' }
  ]);

  const download = async () => {
    const file = await service.generateExportDirect(
      { surveySlug: 'survey-1', groupBy: DashboardGroupBy.COMPANY },
      adminPrincipal
    );
    const workbook = new Workbook();
    await workbook.xlsx.load(file.buffer);
    return workbook;
  };

  const workbook = await download();
  assert.partialDeepStrictEqual(detailedRows.mock.calls[0].arguments[0], {
    include: { response: { include: { answers: { where: { questionKey: { not: 'final_open' } } } } } }
  });
  assert.partialDeepStrictEqual(openAnswers.mock.calls[0].arguments[0], { select: { value: true } });
  const detailed = workbook.getWorksheet('Respuestas Detalladas');
  assert.equal(detailed?.getCell('A1').value, 'COOLTURA  /  TALENTUM');
  assert.equal(detailed?.getCell('C4').value, 'Centro de trabajo');
  assert.equal(detailed?.getCell('D4').value, 'Antigüedad (años)');
  assert.equal(detailed?.getCell('E4').value, 'Ciudad');
  assert.equal(detailed?.getCell('F4').value, 'Liderazgo · Pregunta 1');
  assert.equal(detailed?.getCell('F4').note, '¿Tu líder comunica con claridad?');
  assert.equal(detailed?.getCell('G4').value, 'Recomendación laboral');
  assert.equal(detailed?.getCell('F6').value, 5);
  assert.equal(detailed?.columnCount, 7);
  assert.equal(detailed?.views[0]?.ySplit, 4);
  const open = workbook.getWorksheet('Respuestas Abiertas');
  assert.equal(open?.columnCount, 2);
  assert.equal(open?.rowCount, 6);
  assert.equal(open?.getCell('B4').value, 'Comentario');
  assert.equal(open?.getCell('A5').value, question);
  assert.equal(open?.getCell('B5').value, 'Apoyo al equipo');
  assert.equal(open?.getCell('B6').value, 'Más capacitación');

  submitted = minimum - 1;
  assert.equal((await download()).getWorksheet('Respuestas Abiertas'), undefined);
  assert.equal(openAnswers.mock.callCount(), 1);
});

test('DashboardService.createDashboardExportJob rejects CLIENT_ADMIN', async () => {
  await assert.rejects(
    service.createDashboardExportJob(
      {
        surveySlug: 'survey-1',
        groupBy: DashboardGroupBy.COMPANY
      },
      clientAdminPrincipal
    ),
    (error: unknown) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.statusCode, 403);
      assert.equal(error.mensajeTecnico, 'DASHBOARD_EXPORT_ADMIN_REQUIRED');
      return true;
    }
  );
});

test('DashboardService.getDashboardExportDownload rejects CLIENT_ADMIN', async () => {
  await assert.rejects(
    service.getDashboardExportDownload('job_123', clientAdminPrincipal),
    (error: unknown) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.statusCode, 403);
      assert.equal(error.mensajeTecnico, 'DASHBOARD_EXPORT_ADMIN_REQUIRED');
      return true;
    }
  );
});

test('DashboardService export methods remain callable by ADMIN without role rejection', async () => {
  await assert.rejects(
    service.getDashboardExportDownload('job_123', adminPrincipal),
    (error: unknown) => {
      if (error instanceof AppError) {
        assert.notEqual(error.mensajeTecnico, 'DASHBOARD_EXPORT_ADMIN_REQUIRED');
      }
      return true;
    }
  );
});
