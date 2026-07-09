import assert from 'node:assert/strict';
import test from 'node:test';
import { Role } from '@prisma/client';
import { AppError } from '../src/errors/appError';
import { CoolturaConfigService } from '../src/services/cooltura-config.service';
import type { SessionPrincipal } from '../src/types/auth';

const adminPrincipal: SessionPrincipal = {
  id: 'admin_1',
  email: 'admin@talentum.test',
  name: 'Admin Global',
  role: Role.ADMIN,
  companyId: null,
  companySlug: null,
  isActive: true
};

const clientAdminPrincipal: SessionPrincipal = {
  id: 'client_admin_1',
  email: 'client@talentum.test',
  name: 'Client Admin',
  role: Role.CLIENT_ADMIN,
  companyId: 'company_1',
  companySlug: 'empresa-uno',
  isActive: true
};

test('CoolturaConfigService.sendTestEmail sends the test email for ADMIN', async () => {
  const sentPayloads: Array<{
    to: string;
    requestedByName: string;
    requestedByEmail: string;
  }> = [];
  const service = new CoolturaConfigService({
    sendAdminTestEmail: async (input: {
      to: string;
      requestedByName: string;
      requestedByEmail: string;
    }) => {
      sentPayloads.push(input);

      return {
        to: input.to,
        subject: 'Correo de prueba Talentum',
        sentAt: new Date('2026-07-08T16:00:00.000Z')
      };
    }
  } as never);

  const result = await service.sendTestEmail(
    { to: 'destino@empresa.test' },
    adminPrincipal
  );

  assert.equal(sentPayloads.length, 1);
  assert.deepEqual(sentPayloads[0], {
    to: 'destino@empresa.test',
    requestedByName: adminPrincipal.name,
    requestedByEmail: adminPrincipal.email
  });
  assert.equal(result.to, 'destino@empresa.test');
  assert.equal(result.subject, 'Correo de prueba Talentum');
  assert.equal(result.sentAt.toISOString(), '2026-07-08T16:00:00.000Z');
});

test('CoolturaConfigService.sendTestEmail rejects CLIENT_ADMIN', async () => {
  const service = new CoolturaConfigService({
    sendAdminTestEmail: async () => {
      throw new Error('Should not be called');
    }
  } as never);

  await assert.rejects(
    service.sendTestEmail({ to: 'destino@empresa.test' }, clientAdminPrincipal),
    (error: unknown) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.statusCode, 403);
      assert.equal(error.mensajeTecnico, 'COOLTURA_CONFIG_ADMIN_REQUIRED');
      return true;
    }
  );
});
