import { defineConfig, devices } from '@playwright/test'

function e2eFallbackEnv(): Record<string, string> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54421',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_e2e_placeholder',
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'e2e-vapid-public',
    NEXT_PUBLIC_APP_URL: 'http://127.0.0.1:3100',
    SUPABASE_SECRET_KEY: 'sb_secret_e2e_placeholder',
    RESEND_API_KEY: 're_e2e_placeholder',
    EMAIL_FROM: 'InoTooL <e2e@example.test>',
    VAPID_PRIVATE_KEY: 'e2e-vapid-private',
    VAPID_SUBJECT: 'mailto:e2e@example.test',
    DISPATCHER_SECRET: 'e2e-dispatcher-secret-000000000000',
    NAO_FUI_EU_TOKEN_SECRET: 'e2e-nao-fui-eu-secret-00000000000',
    E2E_MODE: '1',
  }
}

function definedEnv(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  )
}

const isCI = Boolean(process.env.CI)
const port = 3100
const baseURL = `http://127.0.0.1:${port}`

/**
 * CI runs Chromium (desktop 1440, tablet 1024, phone 390). WebKit runs locally only
 * (CLAUDE.md, CI section). Viewports match the Figma breakpoints.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // Signs in once per role through the real form and saves the session (e2e/auth.setup.ts).
    { name: 'setup', testMatch: /auth\.setup\.ts/, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
      dependencies: ['setup'],
    },
    {
      name: 'tablet-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 }, hasTouch: true },
      dependencies: ['setup'],
    },
    {
      name: 'phone-chromium',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
      dependencies: ['setup'],
    },
    ...(isCI
      ? []
      : [
          {
            name: 'phone-webkit',
            use: { ...devices['iPhone 15'], viewport: { width: 390, height: 844 } },
            dependencies: ['setup'],
          },
        ]),
  ],
  webServer: {
    command: `pnpm exec next start --port ${port}`,
    url: baseURL,
    reuseExistingServer: !isCI,
    timeout: 120_000,
    // The server validates its environment at startup. E2E against the bootstrap needs no
    // real services, so obviously fake values fill any variable that is not set.
    env: { ...e2eFallbackEnv(), ...definedEnv() },
  },
})
