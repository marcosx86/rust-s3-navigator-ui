import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  createExifJpegBytes,
  createTestPngBytes,
  getFreePort,
  startMockS3,
  type MockS3Handle,
} from './helpers/mock-s3';

async function waitForHttpOk(url: string, label: string, logs: string[]): Promise<void> {
  const deadline = Date.now() + 25_000;
  let lastError = '';
  while (Date.now() < deadline) {
    try {
      const resp = await fetch(url);
      if (resp.ok) return;
      lastError = `HTTP ${resp.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(
    `${label} did not become healthy at ${url} within 25s (${lastError}). Logs:\n${logs.join('')}`,
  );
}

async function stopChild(proc: ChildProcess | null): Promise<void> {
  if (!proc || proc.killed || proc.exitCode !== null) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      try {
        proc.kill('SIGKILL');
      } catch {
        // Ignore already-exited child
      }
      resolve();
    }, 3_000);
    proc.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      proc.kill('SIGTERM');
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

test.describe.serial('S3 Navigator & Picasa Gallery E2E', () => {
  let mockS3: MockS3Handle;
  let tmpDir = '';
  let backendProc: ChildProcess | null = null;
  let viteProc: ChildProcess | null = null;
  let uiUrl = '';
  let pngBytes: Buffer;

  test.beforeAll(async () => {
    mockS3 = await startMockS3();
    pngBytes = createTestPngBytes();
    const exifJpgBytes = createExifJpegBytes();

    mockS3.putObject('media-gallery', 'albums/trip/a.png', pngBytes, 'image/png');
    mockS3.putObject('media-gallery', 'albums/trip/b.png', pngBytes, 'image/png');
    mockS3.putObject('media-gallery', 'portrait.jpg', exifJpgBytes, 'image/jpeg');
    for (let i = 1; i <= 52; i += 1) {
      const num = String(i).padStart(2, '0');
      mockS3.putObject('media-gallery', `shot-${num}.png`, pngBytes, 'image/png');
    }

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 's3nav-e2e-'));
    const cacheDir = path.join(tmpDir, 'cache');
    fs.mkdirSync(cacheDir, { recursive: true });

    const backendPort = await getFreePort();
    const uiPort = await getFreePort();
    uiUrl = `http://127.0.0.1:${uiPort}`;

    const configPath = path.join(tmpDir, 'config.toml');
    const configToml = `
default_profile = "e2e-s3"

[server]
listen_addr = "127.0.0.1:${backendPort}"
log_level = "info"
log_format = "pretty"
cors_allowed_origins = ["${uiUrl}", "http://localhost:${uiPort}"]

[cache]
dir = "${cacheDir.replaceAll('\\', '\\\\')}"

[media]
ffmpeg_path = "ffmpeg"
ffprobe_path = "ffprobe"
ffmpeg_max_concurrency = 2
transcode_enabled = false

[security]
permissions_ttl_secs = 300
allow_private_endpoints = true
allow_metadata_ip = false

[[profiles]]
id = "e2e-s3"
name = "E2E Mock S3"
endpoint_url = "${mockS3.endpoint}"
region = "us-east-1"
anonymous = false
access_key_id = "E2EACCESS"
secret_access_key = "E2ESECRET"
force_path_style = true
`;
    fs.writeFileSync(configPath, configToml, 'utf8');

    const backendBin = '/home/marcos/git/rust-s3-navigator/target/debug/s3-navigator';
    const backendLogs: string[] = [];
    backendProc = spawn(
      backendBin,
      ['--config', configPath, '--cache-dir', cacheDir, '--listen-addr', `127.0.0.1:${backendPort}`],
      {
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    backendProc.stdout?.on('data', (chunk: Buffer) => backendLogs.push(chunk.toString()));
    backendProc.stderr?.on('data', (chunk: Buffer) => backendLogs.push(chunk.toString()));

    await waitForHttpOk(
      `http://127.0.0.1:${backendPort}/healthz`,
      'rust-s3-navigator backend',
      backendLogs,
    );

    const viteLogs: string[] = [];
    viteProc = spawn(
      'pnpm',
      ['exec', 'vite', '--host', '127.0.0.1', '--port', String(uiPort), '--strictPort'],
      {
        cwd: '/home/marcos/git/rust-s3-navigator-ui',
        env: {
          ...process.env,
          VITE_API_BASE_URL: `http://127.0.0.1:${backendPort}`,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    viteProc.stdout?.on('data', (chunk: Buffer) => viteLogs.push(chunk.toString()));
    viteProc.stderr?.on('data', (chunk: Buffer) => viteLogs.push(chunk.toString()));

    await waitForHttpOk(uiUrl, 'Vite UI dev server', viteLogs);
  });

  test.afterAll(async () => {
    await stopChild(viteProc);
    await stopChild(backendProc);
    if (mockS3) {
      await mockS3.close();
    }
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('navigates buckets and prefixes, paginates Picasa gallery, zooms thumbnails, inspects EXIF lightbox, and mutates objects', async ({
    page,
  }) => {
    await page.goto(uiUrl);

    const sidebar = page.getByTestId('workspace-sidebar');
    await expect(sidebar.getByRole('button', { name: /media-gallery/i })).toBeVisible();

    const grid = page.getByTestId('picasa-gallery-grid');
    await expect(grid).toBeVisible();
    await expect(grid.locator('button[title="albums/"]')).toBeVisible();
    await expect(page.getByTestId('media-card-portrait.jpg')).toBeVisible();

    const pagination = page.getByRole('navigation', { name: 'Picasa pagination' });
    await expect(pagination.getByRole('button', { name: '1', exact: true })).toBeVisible();
    await expect(pagination.getByRole('button', { name: '2', exact: true })).toBeVisible();

    // View mode switching: Gallery <-> List
    await page.getByRole('button', { name: 'List view' }).click();
    await expect(page.getByTestId('detail-list-view')).toBeVisible();
    await page.getByRole('button', { name: 'Gallery view' }).click();
    await expect(grid).toBeVisible();

    // Picasa thumbnail zoom slider threshold checks
    const slider = page.getByLabel('Thumbnail zoom size');
    const zoomBadge = page.getByTestId('zoom-bucket-badge');
    await slider.fill('340');
    await expect(zoomBadge).toHaveText('340px · LG');
    await slider.fill('160');
    await expect(zoomBadge).toHaveText('160px · SM');
    await slider.fill('220');
    await expect(zoomBadge).toHaveText('220px · MD');

    // Folder navigation & breadcrumb return
    await grid.locator('button[title="albums/"]').click();
    await expect(grid.locator('button[title="albums/trip/"]')).toBeVisible();
    await page
      .getByRole('navigation', { name: 'Breadcrumb' })
      .getByRole('button', { name: 'media-gallery' })
      .click();
    await expect(page.getByTestId('media-card-portrait.jpg')).toBeVisible();

    // Picasa pagination Page 2 <-> Page 1 + URL state sync
    await pagination.getByRole('button', { name: '2', exact: true }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByTestId('media-card-shot-52.png')).toBeVisible();
    await pagination.getByRole('button', { name: '1', exact: true }).click();
    await expect(page.getByTestId('media-card-portrait.jpg')).toBeVisible();

    // Lightbox modal, filmstrip & EXIF Inspector
    await page
      .getByTestId('media-card-portrait.jpg')
      .getByTitle('Preview portrait.jpg')
      .click();
    const lightbox = page.getByTestId('lightbox-modal');
    await expect(lightbox).toBeVisible();
    await expect(page.getByTestId('lightbox-filmstrip')).toBeVisible();
    const inspector = page.getByTestId('lightbox-inspector');
    await expect(inspector).toContainText('Sony');
    await expect(inspector).toContainText('A7IV');
    await page.keyboard.press('Escape');
    await expect(lightbox).toBeHidden();

    // Object lifecycle: Upload -> Move/Rename -> Edit Tags -> Delete
    await page.getByTestId('file-upload-input').setInputFiles({
      name: 'e2e-upload.png',
      mimeType: 'image/png',
      buffer: pngBytes,
    });
    await expect(page.getByTestId('media-card-e2e-upload.png')).toBeVisible();

    await page.getByRole('button', { name: 'Actions for e2e-upload.png' }).click();
    await page.getByRole('menuitem', { name: 'Rename / Move' }).click();
    await page.locator('#dest-key-input').fill('e2e-renamed.png');
    await page.getByRole('button', { name: 'Move Object' }).click();
    await expect(page.getByTestId('media-card-e2e-renamed.png')).toBeVisible();
    await expect(page.getByTestId('media-card-e2e-upload.png')).toBeHidden();

    await page.getByRole('button', { name: 'Actions for e2e-renamed.png' }).click();
    await page.getByRole('menuitem', { name: 'Tags' }).click();
    await page.getByRole('button', { name: 'Add Tag' }).click();
    await page.getByLabel('Tag key 1').fill('env');
    await page.getByLabel('Tag value 1').fill('e2e');
    await page.getByRole('button', { name: 'Save Tags' }).click();
    await expect
      .poll(() => mockS3.buckets.get('media-gallery')?.get('e2e-renamed.png')?.tags)
      .toEqual([{ key: 'env', value: 'e2e' }]);

    await page.getByRole('button', { name: 'Actions for e2e-renamed.png' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Confirm Delete' }).click();
    await expect(page.getByTestId('media-card-e2e-renamed.png')).toBeHidden();
  });
});
