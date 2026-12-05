export const EMAIL_LOCALES = ['pt', 'en'] as const
export type EmailLocale = (typeof EMAIL_LOCALES)[number]

/**
 * Email copy, PT (default) and EN. Kept in this package because emails render outside the app;
 * draft until the final PT copy date (18 December 2026), like the app's message files.
 */
export const messages = {
  pt: {
    htmlLang: 'pt-PT',
    sender: 'InoTooL · INOVAFIL',
    footerTeam:
      'Recebe este email porque faz parte da equipa de manutenção no InoTooL. Pode alterar os seus avisos em Perfil → Notificações.',
    testEmail: {
      subject: 'Email de teste do InoTooL',
      preview: 'O envio de emails do InoTooL está a funcionar.',
      overline: 'Email de teste',
      heading: 'O envio de emails está a funcionar',
      intro: (name: string) =>
        `Olá ${name}, este email confirma que o InoTooL consegue enviar avisos.`,
      environment: 'Ambiente',
      sentAt: 'Enviado',
      open: 'Abrir o InoTooL',
      note: 'Não precisa de fazer nada.',
    },
  },
  en: {
    htmlLang: 'en-GB',
    sender: 'InoTooL · INOVAFIL',
    footerTeam:
      "You're receiving this email because you're part of the maintenance team on InoTooL. You can change your alerts in Profile → Notifications.",
    testEmail: {
      subject: 'InoTooL test email',
      preview: 'InoTooL email delivery is working.',
      overline: 'Test email',
      heading: 'Email delivery is working',
      intro: (name: string) => `Hello ${name}, this email confirms that InoTooL can send alerts.`,
      environment: 'Environment',
      sentAt: 'Sent',
      open: 'Open InoTooL',
      note: 'There is nothing you need to do.',
    },
  },
} as const

export type EmailMessages = (typeof messages)[EmailLocale]
