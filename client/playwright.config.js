import { defineConfig } from '@playwright/test';
import { env } from 'node:process';

const baseURL = 'http://127.0.0.1:5178';
export default defineConfig({
    fullyParallel: true,
    workers: 3,
    testDir: './e2e',
    use: { baseURL, channel: env.PW_CHANNEL || 'chrome' },
    webServer: {
        command: 'npm run dev -- --host 127.0.0.1 --port 5178 --strictPort',
        url: baseURL,
    },
});
