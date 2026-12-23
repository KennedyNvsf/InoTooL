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
    newDevice: {
      subject: 'Novo início de sessão na sua conta InoTooL',
      preview: (device: string, when: string) => `${device} · ${when}. Não foi você? Avise-nos.`,
      overline: 'Segurança',
      heading: 'Novo início de sessão',
      intro: (name: string) =>
        `Olá ${name}, a sua conta entrou no InoTooL num dispositivo que ainda não tínhamos visto. Se foi você, não precisa de fazer nada.`,
      when: 'Quando',
      device: 'Dispositivo',
      workId: 'Nº de trabalhador',
      kind: 'Tipo',
      shared: 'Dispositivo partilhado',
      personal: 'Dispositivo pessoal',
      notMe: 'Não fui eu',
      note: 'Ao carregar em "Não fui eu", terminamos a sessão em todos os dispositivos e avisamos o seu Team Lead.',
      footer:
        'Enviamos este aviso sempre que a sua conta entra num dispositivo novo. Este aviso não pode ser desligado.',
    },
    unrecognisedSignIn: {
      subject: (person: string) => `${person} não reconhece um início de sessão`,
      preview: (logs: number) =>
        logs === 0
          ? 'Sessões terminadas. Nenhum registo feito nesse dispositivo.'
          : `Sessões terminadas. ${logs} ${logs === 1 ? 'registo feito' : 'registos feitos'} nesse dispositivo para rever.`,
      overline: 'Segurança',
      heading: 'Início de sessão não reconhecido',
      intro: (lead: string, person: string) =>
        `Olá ${lead}, ${person} carregou em "Não fui eu" num aviso de início de sessão. Terminámos a sessão da conta em todos os dispositivos.`,
      logs: 'Registos',
      logsValue: (logs: number) => (logs === 0 ? 'Nenhum para rever' : `${logs} para rever`),
      worker: 'Trabalhador',
      workerValue: (person: string, workId: string) => `${person} · Nº ${workId}`,
      when: 'Quando',
      device: 'Dispositivo',
      shared: 'partilhado',
      note: (person: string) =>
        `Se um registo não foi feito por ${person}, corrija-o. A correção fica no histórico da máquina.`,
      footer: (person: string) => `Recebe este email porque é Team Lead de ${person}.`,
    },
    logVoided: {
      subject: (task: string, machine: string) => `Registo anulado · ${task} · ${machine}`,
      preview: (by: string | null, when: string, reason: string) =>
        `${by ?? 'O Team Lead'} anulou o registo de ${when}. Motivo: ${reason}`,
      overline: 'Registo anulado',
      intro: (name: string, by: string | null, machine: string) =>
        `Olá ${name}, ${by ?? 'o Team Lead'} anulou o seu registo desta tarefa na máquina ${machine}. O registo continua no histórico, marcado como anulado.`,
      machine: 'Máquina',
      logged: 'Registado',
      reason: 'Motivo',
      open: 'Abrir tarefa',
      note: 'Se a tarefa voltou a ficar aberta, registe-a de novo depois de a fazer.',
    },
    task: {
      machine: 'Máquina',
      plan: 'Plano',
      due: 'Prazo',
      noteLabel: 'Nota',
      open: 'Abrir tarefa',
      note: 'Os guias da máquina (PDF e vídeo) estão na tarefa.',
      every: (interval: string) => `A cada ${interval}`,
      days: (n: number) => (n === 1 ? '1 dia' : `${n} dias`),
      or: (a: string, b: string) => `${a} ou ${b}`,
      assigned: {
        subject: (task: string, machine: string) => `Nova tarefa · ${task} · ${machine}`,
        preview: (due: string, by: string | null) =>
          by ? `Prazo ${due}. Atribuída por ${by}.` : `Prazo ${due}.`,
        overline: 'Nova tarefa',
        intro: (name: string, by: string | null, machine: string) =>
          by
            ? `Olá ${name}, ${by} atribuiu-lhe uma tarefa de manutenção na máquina ${machine}.`
            : `Olá ${name}, foi-lhe atribuída uma tarefa de manutenção na máquina ${machine}.`,
      },
      dueSoon: {
        subject: (when: string, task: string, machine: string) =>
          `Vence ${when} · ${task} · ${machine}`,
        preview: 'Abra a tarefa para ver o guia e registar.',
        overline: 'A vencer',
        intro: (name: string, machine: string) =>
          `Olá ${name}, esta tarefa na máquina ${machine} está a vencer.`,
      },
      overdue: {
        subject: (task: string, machine: string) => `Em atraso · ${task} · ${machine}`,
        preview: (since: string) => `Desde ${since}. Se já foi feita, registe-a.`,
        overline: 'Em atraso',
        intro: (name: string, machine: string) =>
          `Olá ${name}, esta tarefa na máquina ${machine} passou o prazo. Se já foi feita, registe-a.`,
      },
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
    newDevice: {
      subject: 'New sign-in to your InoTooL account',
      preview: (device: string, when: string) => `${device} · ${when}. Wasn't you? Let us know.`,
      overline: 'Security',
      heading: 'New sign-in',
      intro: (name: string) =>
        `Hello ${name}, your account signed in to InoTooL on a device we hadn't seen before. If it was you, there is nothing you need to do.`,
      when: 'When',
      device: 'Device',
      workId: 'Work ID',
      kind: 'Type',
      shared: 'Shared device',
      personal: 'Personal device',
      notMe: "It wasn't me",
      note: `If you tap "It wasn't me", we sign your account out on every device and tell your Team Lead.`,
      footer:
        "We send this alert whenever your account signs in on a new device. It can't be turned off.",
    },
    unrecognisedSignIn: {
      subject: (person: string) => `${person} doesn't recognise a sign-in`,
      preview: (logs: number) =>
        logs === 0
          ? 'Sessions ended. No logs were made on that device.'
          : `Sessions ended. ${logs} ${logs === 1 ? 'log' : 'logs'} made on that device to review.`,
      overline: 'Security',
      heading: 'Unrecognised sign-in',
      intro: (lead: string, person: string) =>
        `Hello ${lead}, ${person} tapped "It wasn't me" on a sign-in alert. We have signed the account out on every device.`,
      logs: 'Logs',
      logsValue: (logs: number) => (logs === 0 ? 'None to review' : `${logs} to review`),
      worker: 'Worker',
      workerValue: (person: string, workId: string) => `${person} · ID ${workId}`,
      when: 'When',
      device: 'Device',
      shared: 'shared',
      note: (person: string) =>
        `If a log wasn't made by ${person}, correct it. The correction stays in the machine's history.`,
      footer: (person: string) =>
        `You're receiving this email because you're ${person}'s Team Lead.`,
    },
    logVoided: {
      subject: (task: string, machine: string) => `Log voided · ${task} · ${machine}`,
      preview: (by: string | null, when: string, reason: string) =>
        `${by ?? 'The Team Lead'} voided the log from ${when}. Reason: ${reason}`,
      overline: 'Log voided',
      intro: (name: string, by: string | null, machine: string) =>
        `Hello ${name}, ${by ?? 'the Team Lead'} voided your log of this task on machine ${machine}. The log stays in the history, marked as voided.`,
      machine: 'Machine',
      logged: 'Logged',
      reason: 'Reason',
      open: 'Open task',
      note: 'If the task is open again, log it once you have done it.',
    },
    task: {
      machine: 'Machine',
      plan: 'Plan',
      due: 'Due',
      noteLabel: 'Note',
      open: 'Open task',
      note: "The machine's guides (PDF and video) are in the task.",
      every: (interval: string) => `Every ${interval}`,
      days: (n: number) => (n === 1 ? '1 day' : `${n} days`),
      or: (a: string, b: string) => `${a} or ${b}`,
      assigned: {
        subject: (task: string, machine: string) => `New task · ${task} · ${machine}`,
        preview: (due: string, by: string | null) =>
          by ? `Due ${due}. Assigned by ${by}.` : `Due ${due}.`,
        overline: 'New task',
        intro: (name: string, by: string | null, machine: string) =>
          by
            ? `Hello ${name}, ${by} assigned you a maintenance task on machine ${machine}.`
            : `Hello ${name}, you've been assigned a maintenance task on machine ${machine}.`,
      },
      dueSoon: {
        subject: (when: string, task: string, machine: string) =>
          `Due ${when} · ${task} · ${machine}`,
        preview: 'Open the task to see the guide and log it.',
        overline: 'Due soon',
        intro: (name: string, machine: string) =>
          `Hello ${name}, this task on machine ${machine} is due soon.`,
      },
      overdue: {
        subject: (task: string, machine: string) => `Overdue · ${task} · ${machine}`,
        preview: (since: string) => `Since ${since}. If it's done, log it.`,
        overline: 'Overdue',
        intro: (name: string, machine: string) =>
          `Hello ${name}, this task on machine ${machine} is past its deadline. If it's done, log it.`,
      },
    },
  },
} as const

/** «Chrome em Windows» / «Chrome on Windows». */
export function deviceLabel(locale: EmailLocale, browser: string, os: string): string {
  return locale === 'pt' ? `${browser} em ${os}` : `${browser} on ${os}`
}

/** «28/11/2026 · 15:20» in Lisbon time (Figma N-04, N-06). */
export function formatWhen(locale: EmailLocale, iso: string): string {
  const date = new Date(iso)
  const tag = locale === 'pt' ? 'pt-PT' : 'en-GB'
  const day = new Intl.DateTimeFormat(tag, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Lisbon',
  }).format(date)
  const time = new Intl.DateTimeFormat(tag, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Europe/Lisbon',
  }).format(date)
  return `${day} · ${time}`
}

export type EmailMessages = (typeof messages)[EmailLocale]
