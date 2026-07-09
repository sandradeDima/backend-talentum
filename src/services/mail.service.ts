import { env } from '../config/env';
import { mailer } from '../lib/mailer';
import { buildInvitationEmail } from '../templates/invitationEmail';
import { buildPasswordResetEmail } from '../templates/passwordResetEmail';
import { buildSurveyInvitationEmail } from '../templates/surveyInvitationEmail';
import { buildSurveyReminderEmail } from '../templates/surveyReminderEmail';

export class MailService {
  async sendAdminTestEmail(input: {
    to: string;
    requestedByName: string;
    requestedByEmail: string;
  }) {
    const sentAt = new Date();
    const subject = 'Correo de prueba Talentum';
    const text = [
      'Hola,',
      '',
      'Este es un correo de prueba enviado desde el panel de super admin de Talentum.',
      '',
      `Solicitado por: ${input.requestedByName} <${input.requestedByEmail}>`,
      `Fecha: ${sentAt.toISOString()}`,
      '',
      'Si recibiste este mensaje, la configuración de envío está funcionando correctamente.'
    ].join('\n');
    const html = `
      <div style="font-family:Arial,sans-serif;line-height:1.5;color:#1f2937">
        <p>Hola,</p>
        <p>Este es un correo de prueba enviado desde el panel de super admin de Talentum.</p>
        <p><strong>Solicitado por:</strong> ${input.requestedByName} &lt;${input.requestedByEmail}&gt;</p>
        <p><strong>Fecha:</strong> ${sentAt.toISOString()}</p>
        <p>Si recibiste este mensaje, la configuración de envío está funcionando correctamente.</p>
      </div>
    `;

    await mailer.sendMail({
      from: env.SMTP_FROM,
      to: input.to,
      subject,
      text,
      html
    });

    return {
      to: input.to,
      subject,
      sentAt
    };
  }

  async sendInvitationEmail(input: {
    to: string;
    companyName: string;
    rawToken: string;
    expiresAt: Date;
  }) {
    const invitationUrl = `${env.FRONTEND_URL}/invite/accept?token=${encodeURIComponent(input.rawToken)}`;

    const template = buildInvitationEmail({
      companyName: input.companyName,
      invitationUrl,
      expiresAt: input.expiresAt
    });

    await mailer.sendMail({
      from: env.SMTP_FROM,
      to: input.to,
      subject: template.subject,
      text: template.text,
      html: template.html
    });

    return { invitationUrl };
  }

  async sendPasswordResetEmail(input: {
    to: string;
    userName: string;
    companyName: string;
    rawToken: string;
    expiresAt: Date;
  }) {
    const resetUrl = `${env.FRONTEND_URL}/password/reset?token=${encodeURIComponent(input.rawToken)}`;

    const template = buildPasswordResetEmail({
      userName: input.userName,
      companyName: input.companyName,
      resetUrl,
      expiresAt: input.expiresAt
    });

    await mailer.sendMail({
      from: env.SMTP_FROM,
      to: input.to,
      subject: template.subject,
      text: template.text,
      html: template.html
    });

    return { resetUrl };
  }

  private buildSurveyAccessCodeUrl(campaignSlug: string) {
    return `${env.FRONTEND_URL}/survey/${campaignSlug}/codigo`;
  }

  async sendSurveyInvitationEmail(input: {
    to: string;
    companyName: string;
    campaignName: string;
    campaignSlug: string;
    magicLinkToken: string;
    accessCode: string;
    expiresAt: Date;
  }) {
    const accessCodeUrl = this.buildSurveyAccessCodeUrl(input.campaignSlug);

    const template = buildSurveyInvitationEmail({
      companyName: input.companyName,
      campaignName: input.campaignName,
      accessCodeUrl
    });

    await mailer.sendMail({
      from: env.SMTP_FROM,
      to: input.to,
      subject: template.subject,
      text: template.text,
      html: template.html
    });

    return { accessCodeUrl };
  }

  async sendSurveyReminderEmail(input: {
    to: string;
    companyName: string;
    campaignName: string;
    campaignSlug: string;
    magicLinkToken: string;
    accessCode: string;
    expiresAt: Date;
  }) {
    const accessCodeUrl = this.buildSurveyAccessCodeUrl(input.campaignSlug);

    const template = buildSurveyReminderEmail({
      companyName: input.companyName,
      campaignName: input.campaignName,
      accessCodeUrl
    });

    await mailer.sendMail({
      from: env.SMTP_FROM,
      to: input.to,
      subject: template.subject,
      text: template.text,
      html: template.html
    });

    return { accessCodeUrl };
  }
}
