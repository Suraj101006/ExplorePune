/**
 * render-ad-video.ts
 * Renders the 26s 1080x1920 (9:16) Explore Pune vertical ad video at 30fps
 * by stepping deterministic timeline frames in Playwright Chromium and piping
 * PNG frames + synthesized audio directly to FFmpeg.
 */
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

const FPS = 30;
const DURATION_SEC = 26.0;
const TOTAL_FRAMES = Math.round(FPS * DURATION_SEC);

async function main() {
  const rootDir = path.resolve(__dirname, '..', '..');
  const htmlPath = path.resolve(__dirname, '..', 'ad-studio', 'ad-vertical.html');
  const audioPath = path.resolve(__dirname, '..', 'audio', 'ad-soundtrack.wav');
  const outDir = path.resolve(__dirname, '..', 'output');
  const publicVideosDir = path.join(rootDir, 'public', 'videos');

  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  if (!fs.existsSync(publicVideosDir)) fs.mkdirSync(publicVideosDir, { recursive: true });

  const outMp4 = path.join(outDir, 'explore-pune-ad-vertical.mp4');
  const publicMp4 = path.join(publicVideosDir, 'explore-pune-ad-vertical.mp4');

  console.log('🎬 Launching Chromium for deterministic 1080x1920 ad rendering...');
  const browser = await chromium.launch({
    headless: true,
    channel: 'chrome',
  });
  const page = await browser.newPage({
    viewport: { width: 1080, height: 1920 },
    deviceScaleFactor: 1,
  });

  await page.goto(`file:///${htmlPath.replace(/\\/g, '/')}`, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await Promise.all(
      Array.from(document.images).map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((res) => {
              img.onload = res;
              img.onerror = res;
            })
      )
    );
  });

  console.log(`🎞️ Piping ${TOTAL_FRAMES} frames (${DURATION_SEC}s @ ${FPS}fps) to FFmpeg...`);
  const ffmpeg = spawn('ffmpeg', [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'png',
    '-r', String(FPS),
    '-i', '-',
    '-i', audioPath,
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '18',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-shortest',
    '-movflags', '+faststart',
    outMp4,
  ]);

  let stderrBuf = '';
  ffmpeg.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString();
  });

  const startMs = Date.now();
  for (let f = 0; f < TOTAL_FRAMES; f++) {
    const t = f / FPS;
    await page.evaluate((timeSec) => {
      (window as any).setTimelineTime(timeSec);
    }, t);
    const pngBuffer = await page.screenshot({ type: 'png' });
    const canWrite = ffmpeg.stdin.write(pngBuffer);
    if (!canWrite) {
      await new Promise((resolve) => ffmpeg.stdin.once('drain', resolve));
    }
    if ((f + 1) % 150 === 0 || f === TOTAL_FRAMES - 1) {
      const pct = Math.round(((f + 1) / TOTAL_FRAMES) * 100);
      console.log(`   Progress: ${f + 1}/${TOTAL_FRAMES} frames (${pct}%)`);
    }
  }

  ffmpeg.stdin.end();
  const exitCode: number = await new Promise((resolve) => ffmpeg.on('close', resolve));
  await browser.close();

  if (exitCode !== 0) {
    console.error('FFmpeg stderr:', stderrBuf.slice(-1500));
    throw new Error(`FFmpeg exited with code ${exitCode}`);
  }

  fs.copyFileSync(outMp4, publicMp4);
  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  const sizeMb = (fs.statSync(outMp4).size / (1024 * 1024)).toFixed(2);
  console.log(`✅ Rendered ${outMp4} (${sizeMb} MB) in ${elapsed}s`);
  console.log(`✅ Copied web-ready ad to ${publicMp4}`);
}

main().catch((err) => {
  console.error('❌ Render failed:', err);
  process.exit(1);
});
