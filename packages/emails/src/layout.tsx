import {
  Body,
  Button,
  Container,
  Head,
  Html,
  Preview,
  Section,
  Text,
} from '@react-email/components'
import type { ReactNode } from 'react'

import { messages, type EmailLocale } from './messages'
import { color, radius, text } from './tokens'

type EmailLayoutProps = {
  locale: EmailLocale
  /** Inbox preview line, shown after the subject. */
  preview: string
  overline: string
  heading: string
  intro: string
  /** Why the person gets this email; defaults to the maintenance-team line from Figma. */
  footerReason?: string
  children?: ReactNode
}

/**
 * Base email (Figma N-01 `71:15`): header with the logo, body (overline, heading, intro, content),
 * footer with why the person receives it and the sender. 600 px wide, single column, so it
 * reads the same in Outlook, Gmail and phone mail apps.
 */
export function EmailLayout({
  locale,
  preview,
  overline,
  heading,
  intro,
  footerReason,
  children,
}: EmailLayoutProps) {
  const copy = messages[locale]
  return (
    <Html lang={copy.htmlLang}>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ margin: 0, padding: '24px 0', backgroundColor: color.bgDefault }}>
        <Container
          style={{
            width: '100%',
            maxWidth: '600px',
            backgroundColor: color.bgDefault,
            border: `1px solid ${color.borderDefault}`,
            borderRadius: radius.lg,
            overflow: 'hidden',
          }}
        >
          <Section
            style={{ padding: '24px 32px', borderBottom: `1px solid ${color.borderDefault}` }}
          >
            {/* Wordmark only: mail apps block SVG, and the bolt needs a public PNG host (TD-017). */}
            <Text style={{ ...text.logo, margin: 0, color: color.textPrimary }}>InoTooL</Text>
          </Section>

          <Section style={{ padding: '32px' }}>
            <Text style={{ ...text.overline, margin: 0, color: color.textBrand }}>{overline}</Text>
            <Text style={{ ...text.title, margin: '8px 0 0', color: color.textPrimary }}>
              {heading}
            </Text>
            <Text style={{ ...text.body, margin: '8px 0 0', color: color.textSecondary }}>
              {intro}
            </Text>
            {children}
          </Section>

          <Section
            style={{
              padding: '24px 32px',
              backgroundColor: color.bgSubtle,
              borderTop: `1px solid ${color.borderDefault}`,
            }}
          >
            <Text style={{ ...text.small, margin: 0, color: color.textTertiary }}>
              {footerReason ?? copy.footerTeam}
            </Text>
            <Text style={{ ...text.monoSmall, margin: '6px 0 0', color: color.textTertiary }}>
              {copy.sender}
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}

export type Detail = { label: string; value: string; mono?: boolean }

/** Key/value rows on a subtle panel (Figma Detail row `35:651`): mono for IDs, dates and hours. */
export function DetailList({ rows }: { rows: readonly Detail[] }) {
  return (
    <Section
      style={{
        marginTop: '20px',
        padding: '8px 16px',
        backgroundColor: color.bgSubtle,
        borderRadius: radius.md,
      }}
    >
      {rows.map((row, index) => (
        <table
          key={row.label}
          role="presentation"
          width="100%"
          cellPadding={0}
          cellSpacing={0}
          style={{
            borderBottom: index < rows.length - 1 ? `1px solid ${color.borderDefault}` : 'none',
          }}
        >
          <tbody>
            <tr>
              <td
                style={{
                  ...text.dense,
                  width: '112px',
                  padding: '8px 12px 8px 0',
                  verticalAlign: 'top',
                  color: color.textSecondary,
                }}
              >
                {row.label}
              </td>
              <td
                style={{
                  ...(row.mono ? text.monoDense : text.dense),
                  padding: '8px 0',
                  verticalAlign: 'top',
                  color: color.textPrimary,
                }}
              >
                {row.value}
              </td>
            </tr>
          </tbody>
        </table>
      ))}
    </Section>
  )
}

/** The one main action (Figma Button / Primary, Large 44 px). */
export function EmailButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Section style={{ marginTop: '20px' }}>
      <Button
        href={href}
        style={{
          ...text.label,
          display: 'inline-block',
          padding: '10px 20px',
          backgroundColor: color.actionPrimary,
          color: color.actionPrimaryText,
          borderRadius: radius.sm,
          textDecoration: 'none',
        }}
      >
        {children}
      </Button>
    </Section>
  )
}

/** Small secondary line under the action (Figma `71:46`). */
export function EmailNote({ children }: { children: ReactNode }) {
  return (
    <Text style={{ ...text.small, margin: '20px 0 0', color: color.textSecondary }}>
      {children}
    </Text>
  )
}
