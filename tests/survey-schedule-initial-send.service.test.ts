import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CompanyStatus,
  InitialSendStatus,
  Role,
  SurveyCampaignStatus,
  SurveyTemplateKey
} from '@prisma/client';
import { prisma } from '../src/lib/prisma';
import type { ScheduleSurveySendDto } from '../src/dto/survey.dto';
import type { SurveyCampaignDetailRow } from '../src/repositories/survey.repository';
import { SurveyService } from '../src/services/survey.service';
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

const companyRow = {
  id: 'company_1',
  name: 'Empresa Uno',
  slug: 'empresa-uno',
  workerCount: 120,
  contactEmail: 'rrhh@empresa-uno.test',
  status: CompanyStatus.ACTIVE,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  logoUrl: null
};

const makeCampaignRow = (
  overrides: Partial<SurveyCampaignDetailRow> = {}
): SurveyCampaignDetailRow =>
  ({
    id: 'survey_1',
    companyId: companyRow.id,
    slug: 'encuesta-clima',
    name: 'Encuesta de clima',
    templateKey: SurveyTemplateKey.BASE_CLIMA_V1,
    status: SurveyCampaignStatus.BORRADOR,
    startDate: new Date('2026-07-08T04:01:00.000Z'),
    endDate: new Date('2026-07-09T03:59:00.000Z'),
    initialSendScheduledAt: null,
    initialSendStatus: null,
    initialSendAttemptCount: 0,
    initialSendLastAttemptAt: null,
    initialSendProcessedAt: null,
    initialSendNextRetryAt: null,
    initialSendErrorMessage: null,
    remindersLockedAt: null,
    finalizedAt: null,
    introGeneral: 'intro',
    leaderIntro: 'leader intro',
    leaderQuestions: ['q1'],
    leaderExtraQuestion: null,
    teamIntro: 'team intro',
    teamQuestions: ['q2'],
    teamExtraQuestion: null,
    organizationIntro: 'org intro',
    organizationQuestions: ['q3'],
    organizationExtraQuestion: null,
    finalNpsQuestion: 'nps',
    finalOpenQuestion: 'open',
    closingText: 'gracias',
    tutorialVideoUrl: null,
    reminders: [],
    reminderSchedules: [],
    createdAt: new Date('2026-07-01T00:00:00.000Z'),
    updatedAt: new Date('2026-07-01T00:00:00.000Z'),
    ...overrides
  }) as SurveyCampaignDetailRow;

const runWithPatchedPrisma = async (callback: () => Promise<void>) => {
  const originalTransaction = prisma.$transaction;
  const originalRespondentCount = prisma.respondent.count;

  (prisma as unknown as { $transaction: typeof prisma.$transaction }).$transaction =
    (async (arg: unknown) => {
      if (typeof arg === 'function') {
        return (arg as (tx: unknown) => Promise<unknown>)({});
      }

      throw new Error('Unexpected prisma.$transaction signature in test');
    }) as typeof prisma.$transaction;

  (prisma.respondent as unknown as { count: typeof prisma.respondent.count }).count =
    (async () => 1) as typeof prisma.respondent.count;

  try {
    await callback();
  } finally {
    (prisma as unknown as { $transaction: typeof prisma.$transaction }).$transaction =
      originalTransaction;
    (prisma.respondent as unknown as { count: typeof prisma.respondent.count }).count =
      originalRespondentCount;
  }
};

const buildService = (
  campaign: SurveyCampaignDetailRow,
  onUpdate: (data: Record<string, unknown>) => void,
  onAudit?: (metadata: { scheduledAt?: Date }) => void
) => {
  const surveyRepository = {
    findByCompanyIdAndSlug: async () => campaign,
    updateById: async (_campaignId: string, data: Record<string, unknown>) => {
      onUpdate(data);

      return makeCampaignRow({
        ...campaign,
        ...data,
        status: SurveyCampaignStatus.CREADA,
        initialSendScheduledAt:
          (data.initialSendScheduledAt as Date | undefined) ?? campaign.initialSendScheduledAt,
        initialSendStatus: InitialSendStatus.PENDING
      });
    }
  };
  const companyRepository = {
    findBySlugForAdmin: async () => companyRow
  };
  const auditLogRepository = {
    create: async (payload: { metadata?: { scheduledAt?: Date } }) => {
      onAudit?.(payload.metadata ?? {});
      return { persisted: true, fallbackUsed: false };
    }
  };

  return new SurveyService(
    surveyRepository as never,
    companyRepository as never,
    auditLogRepository as never
  );
};

test('SurveyService.scheduleInitialSend preserves a future time selected after the survey start date', async () => {
  const now = new Date('2026-07-08T15:00:00.000Z');
  const campaign = makeCampaignRow();
  const input: ScheduleSurveySendDto = {
    scheduledAt: '2026-07-08T15:15:00.000Z'
  };
  let updatePayload: Record<string, unknown> | null = null;
  let auditScheduledAt: Date | null = null;
  const service = buildService(
    campaign,
    (data) => {
      updatePayload = data;
    },
    (metadata) => {
      auditScheduledAt = metadata.scheduledAt ?? null;
    }
  );
  const originalDateNow = Date.now;

  Date.now = () => now.getTime();

  try {
    await runWithPatchedPrisma(async () => {
      const result = await service.scheduleInitialSend(
        companyRow.slug,
        campaign.slug,
        input,
        adminPrincipal
      );

      assert.ok(updatePayload);
      assert.equal(
        (updatePayload?.initialSendScheduledAt as Date).toISOString(),
        '2026-07-08T15:15:00.000Z'
      );
      assert.equal(result.initialSendScheduledAt?.toISOString(), '2026-07-08T15:15:00.000Z');
      assert.equal(result.initialSendStatus, InitialSendStatus.PENDING);
      assert.equal(result.lifecycle.state, 'ACTIVE');
      assert.equal(auditScheduledAt?.toISOString(), '2026-07-08T15:15:00.000Z');
    });
  } finally {
    Date.now = originalDateNow;
  }
});

test('SurveyService.scheduleInitialSend activates immediately only when the explicit activate-now signal is used', async () => {
  const now = new Date('2026-07-08T15:00:00.000Z');
  const campaign = makeCampaignRow();
  const input: ScheduleSurveySendDto = {
    scheduledAt: campaign.startDate.toISOString()
  };
  let updatePayload: Record<string, unknown> | null = null;
  const service = buildService(campaign, (data) => {
    updatePayload = data;
  });
  const originalDateNow = Date.now;

  Date.now = () => now.getTime();

  try {
    await runWithPatchedPrisma(async () => {
      const result = await service.scheduleInitialSend(
        companyRow.slug,
        campaign.slug,
        input,
        adminPrincipal
      );

      assert.ok(updatePayload);
      assert.equal(
        (updatePayload?.initialSendScheduledAt as Date).toISOString(),
        now.toISOString()
      );
      assert.equal(result.initialSendScheduledAt?.toISOString(), now.toISOString());
      assert.equal(result.initialSendStatus, InitialSendStatus.PENDING);
    });
  } finally {
    Date.now = originalDateNow;
  }
});
