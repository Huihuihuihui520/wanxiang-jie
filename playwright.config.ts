import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    ...devices['Pixel 7'],
    // CI 使用 GitHub runner 预装的 Google Chrome，避免每次下载浏览器和系统依赖（apt 镜像偶尔极慢）
    channel: process.env.CI ? 'chrome' : undefined,
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
