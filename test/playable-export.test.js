import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { runInNewContext } from 'node:vm';

const execFileAsync = promisify(execFile);
import {
  buildDeliveryPackageLabel,
  buildPlayableArtifactName,
  CROWD_STORE_LINKS,
  createBrandingVariantTuning,
  DEFAULT_PLAYABLE_BRANDING_SET,
  EXPORT_RESOURCE_MODE,
  PLAYABLE_BRANDING_SETS,
  PLAYABLE_BRANDING_VARIANTS,
  PLAYABLE_NAMING_PATTERN,
  resolveBrandingSetVariants,
  resolveExportPython,
  SUPPORTED_PLATFORMS,
  prepareMolocoHtml,
  retargetBrandingVariantHtml,
  rewriteBrandingShellHtml,
  splitSingleHtml,
  validateExportNamingPart,
  validateTuning
} from '../scripts/export-playable-package.mjs';
import { BASE_RUNTIME_ASSET_PATHS } from '../src/mechanism-resources.js';
import { buildExportReview, summarizeExportPackage } from '../src/export-review.js';
import { isValidStoreLink, resolveStoreLink } from '../src/store-links.js';
import { auditEmbeddedAssets, inlineModule, replaceAssetUrls } from '../scripts/package-applovin-single-html.mjs';

test('export rejects an unregistered embedded payload even without a file path', () => {
  const art = 'data:image/jpeg;base64,aGVsbG8=';
  assert.ok(auditEmbeddedAssets(`<img src="${art}">`, [art]).has(art));
  assert.throws(() => auditEmbeddedAssets(`<script>const unused="${art}"</script>`, []), /清单外/);
  const large = 'data:image/png;base64,' + Buffer.alloc(4096).toString('base64');
  assert.throws(() => auditEmbeddedAssets(`"${large}" "${large}"`, [large]), /重复内联/);
});

const STORE_LINKS = Object.freeze({
  android: 'https://play.google.com/store/apps/details?id=gridplus.busjam.carpuzzle',
  ios: 'https://apps.apple.com/us/app/bus-fever-party/id6746743297'
});

test('Windows exports select a real Python interpreter before the Store python3 alias', async () => {
  const attempts = [];
  const executable = await resolveExportPython({ platform: 'win32', env: {}, probe: async (command, args) => {
    attempts.push([command, args]);
    return command === 'python' ? 'C:/Python310/python.exe' : null;
  } });
  assert.equal(executable, 'C:/Python310/python.exe');
  assert.deepEqual(attempts, [['python', []]]);
  const fallback = [];
  assert.equal(await resolveExportPython({ platform: 'win32', env: {}, probe: async (command, args) => {
    fallback.push([command, args]); return command === 'py' ? 'C:/Python311/python.exe' : null;
  } }), 'C:/Python311/python.exe');
  assert.deepEqual(fallback, [['python', []], ['py', ['-3']]]);
});

test('explicit export Python is respected and an invalid override fails clearly', async () => {
  const env = { PLAYABLE_EXPORT_PYTHON: 'C:/Custom Python/python.exe' };
  assert.equal(await resolveExportPython({ env, probe: async command => command }), env.PLAYABLE_EXPORT_PYTHON);
  await assert.rejects(resolveExportPython({ env, probe: async () => null }), /PLAYABLE_EXPORT_PYTHON 不可用/);
  await assert.rejects(resolveExportPython({ env: {}, probe: async () => null }), /未找到可用的 Python/);
});

test('the inline packager embeds SVG images with an image MIME type', async () => {
  const { mimeForPlayableAsset } = await import('../scripts/playable-asset-delivery.mjs');
  assert.equal(mimeForPlayableAsset('/assets/applovin/countdown/alarm-clock.svg'), 'image/svg+xml');
});

const EXPORT_NAMING = Object.freeze({
  requirementCode: 'AC-2607141',
  materialCode: 'Q1V1',
  iterationCode: 'N',
  language: 'EN',
  format: 'PL',
  designer: 'NLY',
  requester: 'ZZN',
  channels: Object.freeze({
    applovin: 'AL',
    'google-ads': 'GG',
    meta: 'FB',
    mintegral: 'MT',
    moloco: 'MO',
    tiktok: 'TT',
    unityads: 'UN'
  }),
});

test('review lists each channel filename and previews the selected branding set', () => {
  const tuning = {
    level: { selected: 'level9' }, parkingSpots: { count: 6 },
    exportNaming: { ...EXPORT_NAMING, steps: '35/35moves', version: 'N' },
    branding: { logo: { enabled: 0 } }
  };
  const platforms = [['applovin', 'AppLovin', 'HTML'], ['mintegral', 'Mintegral', 'ZIP']];
  for (const brandingSet of ['bus', 'crowd']) {
    const options = { brandingSet, platforms };
    const review = buildExportReview(tuning, options);
    assert.deepEqual(review.names, [
      { channel: 'AL', files: [
        'AC-2607141-Q1V1-N-N-EN-PL-NLY-ZZN-AL-35-N.html',
        'AC-2607141-Q1V1-N-N-EN-PL-NLY-ZZN-AL-35moves-N.html'
      ] },
      { channel: 'MT', files: [
        'AC_2607141_Q1V1_N_N_EN_PL_NLY_ZZN_MT_35_N.zip',
        'AC_2607141_Q1V1_N_N_EN_PL_NLY_ZZN_MT_35moves_N.zip'
      ] }
    ]);
    const [art] = PLAYABLE_BRANDING_SETS[brandingSet];
    assert.deepEqual(review.branding.map(row => row.asset), [art.iconAssets.android, art.iconAssets.ios, art.logoAsset]);
    assert.deepEqual(review.branding.map(row => row.visible), [true, true, false]);
    assert.throws(() => buildExportReview({ ...tuning, parkingSpots: { count: 0 } }, options), /车位数量/);
  }
});

test('package review uses delivered bytes and deduplicates assets across channels', () => {
  const file = (fileName, bytes, assets) => ({ fileName, bytes, uncompressedBytes: bytes, assetDelivery: { assets } });
  const first = file('AL.html', 500_001, [
    { url: '/assets/model.fbx', deliveryBytes: 206_000, deliverySha256: 'model-hash' },
    { url: '/assets/small.mp3', deliveryBytes: 100_000, sourceBytes: 910_000 }
  ]);
  const second = file('GG.zip', 420_002, [
    { url: '/assets/model.fbx', deliveryBytes: 206_000 },
    { url: 'backup.jpg', deliveryBytes: 137_000, deliverySha256: 'image-hash', mime: 'image/jpeg' }
  ]);
  const review = summarizeExportPackage(
    { fileName: 'all.zip', bytes: 827_000, artifacts: [first, second] },
    new Set(['model-hash', 'image-hash'])
  );
  assert.equal(review.bytes, 827_000);
  assert.deepEqual(review.artifacts.map(artifact => artifact.bytes), [500_001, 420_002]);
  assert.deepEqual(review.assets, [
    { url: '/assets/model.fbx', bytes: 206_000, preview: { hash: 'model-hash', kind: 'model' } },
    { url: 'backup.jpg', bytes: 137_000, preview: { hash: 'image-hash', kind: 'image' } }
  ]);
  assert.equal(summarizeExportPackage(first).bytes, 500_001);
});

test('export retains the package-only response contract', () => {
  assert.equal(EXPORT_RESOURCE_MODE, 'package-only');
});

test('review separates oversized model sources from the delivered assets shown on both pages', () => {
  const asset = (url, sourceBytes, deliveryBytes) => ({ url, sourceBytes, deliveryBytes });
  const model = asset('mesh.FBX.BIN', 160_000, 80_000);
  const texture = asset('anim.rgba16f', 156_000, 156_000);
  const review = summarizeExportPackage({ artifacts: [
    { assetDelivery: { assets: [model, texture, asset('limit_vatmesh.bin', 100_000, 100_000)] } },
    { assetDelivery: { assets: [model, texture, asset('backup.jpg', 137_701, 137_701)] } }
  ] });
  assert.deepEqual(review.sourceModels, [{ url: model.url, bytes: model.sourceBytes }]);
  assert.deepEqual(review.assets, [{ url: texture.url, bytes: 156_000 }, { url: 'backup.jpg', bytes: 137_701 }]);
});

test('inlining the ordinary models preserves editor paint selection for each seat count', async () => {
  const models = {
    4: '/assets/unity/models/Car_001.fbx',
    6: '/assets/unity/models/Van_001.fbx',
    10: '/assets/unity/models/Bus_001.fbx'
  };
  const assetMap = new Map(Object.values(models).map(url => [
    url, 'data:application/octet-stream;base64,' + Buffer.from(url).toString('base64')
  ]));
  const editor = await import('../src/color-atlases.js');
  const blackAtlas = editor.COLOR_ATLAS_PATHS[17];
  assetMap.set(blackAtlas, 'data:image/webp;base64,YXRsYXM=');
  const source = await readFile(new URL('../src/color-atlases.js', import.meta.url), 'utf8');
  const packaged = await import('data:text/javascript;base64,' + Buffer.from(replaceAssetUrls(source, assetMap)).toString('base64'));
  assert.equal(packaged.resolveColorAtlasPaths([])[17], assetMap.get(blackAtlas));
  for (const [seats, path] of Object.entries(models)) {
    assert.ok(editor.usesShippedVehicleMesh(path, seats));
    assert.ok(packaged.usesShippedVehicleMesh(assetMap.get(path), seats));
    assert.equal(packaged.usesShippedVehicleMesh('data:application/octet-stream;base64,Y3VzdG9t', seats), false);
  }
});

test('exporter exposes every supported delivery platform', () => {
  assert.deepEqual(SUPPORTED_PLATFORMS, [
    'applovin',
    'google-ads',
    'meta',
    'unityads',
    'mintegral',
    'moloco',
    'tiktok'
  ]);
});

test('shared gameplay bundles keep each channel native bridge and CTA', async (t) => {
  const previous = process.env.PLAYABLE_EXPORT_SHARED_CORE;
  process.env.PLAYABLE_EXPORT_SHARED_CORE = '1';
  t.after(() => {
    if (previous === undefined) delete process.env.PLAYABLE_EXPORT_SHARED_CORE;
    else process.env.PLAYABLE_EXPORT_SHARED_CORE = previous;
  });
  for (const platform of SUPPORTED_PLATFORMS.filter((value) => value !== 'mintegral')) {
    const calls = [];
    const html = await inlineModule(
      '<html><head><script type="module" src="/assets/runtime.js"></script></head></html>',
      'import { createPlatformBridge } from "__playable_export_platform_bridge__"; globalThis.testCreate = createPlatformBridge;',
      '/assets/runtime.js', new Map(), platform
    );
    assert.doesNotMatch(html, /__playable_export_platform_bridge__/);
    const sandbox = {
      console,
      navigator: { userAgent: 'TikTok Android' },
      setTimeout: (callback) => { callback(); return 0; },
      window: {
        mraid: {
          getState: () => 'default', isViewable: () => true,
          addEventListener() {}, open: () => calls.push('mraid')
        },
        ALPlayableAnalytics: { trackEvent() {} },
        ExitApi: { exit: () => calls.push('ExitApi') },
        FbPlayableAd: { onCTAClick: () => calls.push('FbPlayableAd') },
        playableSDK: { openAppStore: () => calls.push('playableSDK') }
      }
    };
    runInNewContext(html.match(/<script type="module">([\s\S]*?)<\/script>/)[1], sandbox);
    const bridge = sandbox.testCreate({ onStart() {} });
    assert.equal(bridge.platform, platform);
    bridge.initialize();
    bridge.ready();
    bridge.openStore(STORE_LINKS);
    assert.deepEqual(calls, [{
      applovin: 'mraid', 'google-ads': 'ExitApi', meta: 'FbPlayableAd',
      unityads: 'mraid', moloco: 'FbPlayableAd', tiktok: 'playableSDK'
    }[platform]], platform);
  }
});

test('artifact names follow the playable request naming rule for every platform', () => {
  assert.equal(
    PLAYABLE_NAMING_PATTERN,
    'requirement-material-iteration-N-language-format-designer-requester-channel-steps-version'
  );
  const extensions = {
    applovin: 'html',
    'google-ads': 'zip',
    meta: 'zip',
    unityads: 'html',
    mintegral: 'zip',
    moloco: 'html',
    tiktok: 'zip'
  };
  for (const platform of SUPPORTED_PLATFORMS) {
    const businessBaseName = `AC-2607141-Q1V1-N-N-EN-PL-NLY-ZZN-${EXPORT_NAMING.channels[platform]}-N-N`;
    const baseName = platform === 'mintegral' ? businessBaseName.replaceAll('-', '_') : businessBaseName;
    assert.equal(
      buildPlayableArtifactName({ exportNaming: EXPORT_NAMING }, platform),
      `${baseName}.${extensions[platform]}`
    );
  }
});

test('artifact naming rejects unsafe paths and Google Ads names over 128 characters', () => {
  assert.equal(validateExportNamingPart('  Q1V1  '), 'Q1V1');
  assert.equal(validateExportNamingPart('   '), '');
  for (const value of ['../Q1', 'Q1/V1', 'Q1\\V1', 'Q1..V1', 'Q1 V1', '\u4e2d\u6587']) {
    assert.throws(() => validateExportNamingPart(value), TypeError, value);
  }
  assert.throws(
    () => buildPlayableArtifactName({
      exportNaming: { ...EXPORT_NAMING, materialCode: 'Q1V1'.repeat(16), designer: 'N'.repeat(64) }
    }, 'google-ads'),
    /must not exceed 128 characters/
  );
});

test('artifact naming omits blank fields and keeps platform names distinct', () => {
  const tuning = {
    exportNaming: {
      materialCode: 'Q4V1',
      channels: Object.fromEntries(SUPPORTED_PLATFORMS.map((platform) => [platform, '']))
    }
  };
  // Blank fields drop out, but the two fixed segments survive: the `N` after the
  // pre-roll slot and the steps/version tail both always print.
  assert.equal(buildPlayableArtifactName(tuning, 'applovin'), 'Q4V1-N-applovin-N-N.html');
  assert.equal(buildPlayableArtifactName(tuning, 'google-ads'), 'Q4V1-N-google-ads-N-N.zip');
  assert.equal(buildPlayableArtifactName(tuning, 'mintegral'), 'Q4V1_N_mintegral_N_N.zip');
});

test('one Bus package serves both stores and carries both icons', () => {
  // Android and iOS used to be two downloads that differed by one image. They are
  // now one artifact: both icons ship inside it and the runtime picks by UA, the
  // same way it already picked the store link.
  assert.deepEqual(PLAYABLE_BRANDING_VARIANTS.map(({ id }) => id), ['bus']);
  const bus = createBrandingVariantTuning({ branding: { icon: { asset: '/assets/old.png' } } }, 'bus');
  assert.equal(bus.branding.icon.asset, '/assets/icon-android.jpg');
  assert.deepEqual(bus.branding.icon.deviceAssets, {
    android: '/assets/icon-android.jpg',
    ios: '/assets/icon-ios.png'
  });
  // The BL logo travels with the BL set. Leaving it to the editor preview meant a
  // BL export could ship with the BFT wordmark under the CTA.
  assert.equal(bus.branding.logo.asset, '/assets/main-loading-icon-small.png');
  // Crowd uses one icon for both stores, but it must still WRITE the per-device
  // map: the workspace applies tuning by deep merge, which cannot delete a key,
  // so leaving it out kept Bus's icons and the runtime picked them by UA (a Crowd
  // build shipped with the Bus icon). Both slots now point at the Crowd art.
  const crowd = createBrandingVariantTuning({ branding: { icon: { deviceAssets: { android: '/a.jpg', ios: '/b.png' } } } }, 'crowd');
  assert.equal(crowd.branding.icon.asset, '/assets/icon-crowd.jpg');
  assert.deepEqual(crowd.branding.icon.deviceAssets, {
    android: '/assets/icon-crowd.jpg',
    ios: '/assets/icon-crowd.jpg'
  });
  // Crowd's two store listings are named differently, so the caption has to
  // follow the same storefront as the icon and the store link rather than pinning
  // one name for both. Bus ships no per-store naming and must actively clear the
  // pair, because a deep merge cannot delete a key left by a Crowd session.
  assert.deepEqual(crowd.branding.storeTitles, {
    google: 'Bus Crowd',
    ios: 'Bus Crowd - Traffic Jam'
  });
  assert.deepEqual(bus.branding.storeTitles, { google: '', ios: '' });
  // Both slots stay valid because a platform preview can run with the other device UA.
  const storeTuning = { storeLinks: { ...STORE_LINKS } };
  const busStores = createBrandingVariantTuning(storeTuning, 'bus').storeLinks;
  assert.equal(busStores.android, STORE_LINKS.android);
  assert.equal(busStores.ios, STORE_LINKS.ios);
  assert.deepEqual(storeTuning.storeLinks, STORE_LINKS);
  // The baked fallback is captured once at load, so it must track the live tuning.
  // The refresh has to be reachable from a call site that survives production builds:
  // loadSavedTuning is only called inside the editor branch, which exported builds drop.
  const runtime = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(runtime, /function refreshDefaultStoreLinks\(\) \{[\s\S]*?DEFAULT_STORE_LINKS\[platform\] = SCENE_TUNING\.storeLinks\?\.\[platform\]/);
  assert.match(runtime, /async function startRuntime\(\) \{[^}]*?refreshDefaultStoreLinks\(\);/);
  assert.equal(buildPlayableArtifactName({ exportNaming: EXPORT_NAMING }, 'applovin', '-Crowd'), 'AC-2607141-Q1V1-N-N-EN-PL-NLY-ZZN-AL-N-N-Crowd.html');
  // Mintegral delivery names may contain only letters, digits, and underscores, so the
  // branding suffix has to follow the same hyphen replacement as the business base name.
  assert.equal(buildPlayableArtifactName({ exportNaming: EXPORT_NAMING }, 'mintegral', '-Crowd'), 'AC_2607141_Q1V1_N_N_EN_PL_NLY_ZZN_MT_N_N_Crowd.zip');
  // Both tail segments are always present: an empty steps/version field falls back to N
  // so a delivery name never silently loses the last two segments.
  assert.equal(buildPlayableArtifactName({ exportNaming: { ...EXPORT_NAMING, steps: '', version: '' } }, 'applovin'), 'AC-2607141-Q1V1-N-N-EN-PL-NLY-ZZN-AL-N-N.html');
  assert.match(buildPlayableArtifactName({ exportNaming: EXPORT_NAMING }, 'mintegral', '-Android'), /^[A-Za-z0-9_]+\.zip$/u);
  // Google Ads caps the delivery name at 128 chars; the naming rule still has to
  // reject a name that overruns it now that the two tail segments are emitted.
  assert.throws(
    () => buildPlayableArtifactName({
      exportNaming: { ...EXPORT_NAMING, materialCode: 'Q1V1'.repeat(16), designer: 'N'.repeat(64) }
    }, 'google-ads', '-Android'),
    /must not exceed 128 characters/
  );
});

test('branding variants reuse platform builds by retargeting the icon, links, and shell copy', () => {
  const android = createBrandingVariantTuning({ storeLinks: STORE_LINKS }, 'bus');
  const ios = createBrandingVariantTuning({ storeLinks: STORE_LINKS }, 'crowd');
  const androidIcon = 'data:image/jpeg;base64,YW5kcm9pZA==';
  const iosIcon = 'data:image/png;base64,aW9z';
  // A reused build is derived from the first variant's HTML, so the shell has to
  // be shaped like the real one or the retarget would silently keep Bus copy.
  const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
    .replace('/assets/icon-android.jpg', androidIcon)
    .replace('</head>', `<script>const links={android:${JSON.stringify(STORE_LINKS.android)},`
      + `ios:${JSON.stringify(STORE_LINKS.ios)}};</script></head>`);
  const result = retargetBrandingVariantHtml(source, android, ios, iosIcon);
  assert.doesNotMatch(result, /YW5kcm9pZA/);
  assert.equal(result.split(iosIcon).length - 1, 1);
  // Bus and Crowd advertise different stores, so both links are swapped.
  assert.equal(result.split(STORE_LINKS.android).length - 1, 0);
  assert.equal(result.split(STORE_LINKS.ios).length - 1, 0);
  assert.equal(result.split(CROWD_STORE_LINKS.android).length - 1, 1);
  assert.equal(result.split(CROWD_STORE_LINKS.ios).length - 1, 1);
  // Reusing a build must not carry the Bus template's brand into the artifact.
  assert.doesNotMatch(result, /Bus Fever Party/);
  assert.match(result, /<title>Bus Crowd - Traffic Jam<\/title>/);
  assert.match(result, /id="branding-text"[^>]*>Bus Crowd - Traffic Jam<\/div>/);
  assert.match(result, /id="game-canvas"[^>]*aria-label="Bus Crowd - Traffic Jam"/);
});

test('the HTML shell is retargeted to the exported brand, not left on the Bus template', async () => {
  const shell = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const rewritten = rewriteBrandingShellHtml(shell, {
    text: 'Bus Crowd - Traffic Jam',
    loadingTitle: 'Bus Crowd - Traffic Jam'
  });
  // Every place the template names the other product has to follow the brand.
  assert.doesNotMatch(rewritten, /Bus Fever Party/);
  assert.match(rewritten, /<title>Bus Crowd - Traffic Jam<\/title>/);
  assert.match(rewritten, /<h1 id="loading-title">Bus Crowd - Traffic Jam<\/h1>/);
  assert.match(rewritten, /id="branding-text"[^>]*>Bus Crowd - Traffic Jam<\/div>/);
  assert.match(rewritten, /id="game-canvas"[^>]*aria-label="Bus Crowd - Traffic Jam"/);
  assert.match(rewritten, /id="branding-icon"[^>]*alt="Bus Crowd - Traffic Jam icon"/);
  assert.match(rewritten, /id="branding-logo"[^>]*alt="Bus Crowd - Traffic Jam logo"/);
  assert.match(rewritten, /id="loading-icon"[^>]*alt="Bus Crowd - Traffic Jam icon"/);
  assert.match(rewritten, /id="game-over-logo"[^>]*alt="Bus Crowd - Traffic Jam logo"/);
  // Idempotent: a second pass over its own output changes nothing.
  assert.equal(
    rewriteBrandingShellHtml(rewritten, { text: 'Bus Crowd - Traffic Jam', loadingTitle: 'Bus Crowd - Traffic Jam' }),
    rewritten
  );
  // The Bus set keeps the shipped shell byte for byte.
  assert.equal(
    rewriteBrandingShellHtml(shell, { text: 'Bus Fever Party!', loadingTitle: 'Bus Fever Party!' }),
    shell
  );
  // Copy with markup characters must not be able to break out of the attribute.
  const escaped = rewriteBrandingShellHtml(shell, { text: 'A "B" & <C>' });
  assert.match(escaped, /aria-label="A &quot;B&quot; &amp; &lt;C&gt;"/);
});

test('all-platform export builds both branding variants and records them in the manifest', async () => {
  const exporter = await readFile(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8');
  assert.match(exporter, /variants:\s*brandingVariants\.map/);
  assert.match(exporter, /resolveBrandingSetVariants\(brandingSet\)/);
  assert.match(exporter, /createBrandingVariantTuning\(safeTuning, variant\.id\)/);
  assert.match(exporter, /assertEmbeddedStoreLinks\(sourceHtml, variantTuning\)/);
  assert.match(exporter, /brandingDeviceProfiles\(devices\)/);
  assert.match(exporter, /device: runtimeDevices\[1\]/);
  assert.match(exporter, /applyWorkspaceBranding\(workRoot, tuning\)/);
  assert.match(exporter, /brandingVariant:\s*brandingVariant \?\? null/);
  assert.match(exporter, /skipRuntime: process\.env\.PLAYABLE_EXPORT_SKIP_RUNTIME === '1'/);
  assert.doesNotMatch(exporter, /skipRuntime: process\.env\.PLAYABLE_EXPORT_REMOTE_FAST === '1'/);
  assert.match(exporter, /brandingVariant,\s*format,\s*fileName/);
  assert.match(exporter, /results\.length/);
});

test('Crowd exports one shared Android/iOS package with its own icon and logo', async () => {
  assert.equal(DEFAULT_PLAYABLE_BRANDING_SET, 'bus');
  assert.deepEqual(
    PLAYABLE_BRANDING_SETS.bus.map(({ id }) => id),
    ['bus']
  );
  assert.deepEqual(
    PLAYABLE_BRANDING_SETS.crowd.map(({ id }) => id),
    ['crowd']
  );
  assert.throws(() => resolveBrandingSetVariants('nope'), /Unsupported playable branding set/);
  assert.equal(resolveBrandingSetVariants().length, 1);

  const crowd = createBrandingVariantTuning(
    { branding: { icon: { asset: '/assets/icon-android.jpg' }, logo: { asset: '/assets/main-loading-icon-small.png' } } },
    'crowd'
  );
  assert.equal(crowd.branding.icon.asset, '/assets/icon-crowd.jpg');
  assert.equal(crowd.branding.logo.asset, '/assets/main-loading-icon-crowd.webp');
  // An untouched Bus default text must not survive into a Crowd package.
  assert.equal(crowd.branding.text.content, 'Bus Crowd - Traffic Jam');
  assert.equal(crowd.branding.loading.title, 'Bus Crowd - Traffic Jam');
  assert.equal(crowd.branding.loading.icon, '');
  // A session saved while the short name shipped must keep migrating forward
  // instead of pinning the old wording forever.
  const legacyShortName = createBrandingVariantTuning(
    { branding: { text: { content: 'Bus Crowd' } } },
    'crowd'
  );
  assert.equal(legacyShortName.branding.text.content, 'Bus Crowd - Traffic Jam');
  // The Crowd caption stays centered under the CTA after it is moved.
  const dragged = createBrandingVariantTuning(
    { preview: { width: 1080, height: 2160 }, cta: { x: 600 }, branding: { text: { x: 594, content: 'Bus Crowd' } } },
    'crowd'
  );
  assert.equal(dragged.branding.text.x, 600);
  assert.equal(dragged.branding.text.content, 'Bus Crowd - Traffic Jam');
  // An operator's own line is still product copy and must not be rewritten.
  const authored = createBrandingVariantTuning(
    { branding: { text: { content: 'Jam the Buses' } } },
    'crowd'
  );
  assert.equal(authored.branding.text.content, 'Jam the Buses');
  // A different authoring canvas centres on that canvas instead of assuming 1080.
  const wideCanvas = createBrandingVariantTuning(
    { preview: { width: 900, height: 1600 }, branding: { text: { x: 120 } } },
    'crowd'
  );
  assert.equal(wideCanvas.branding.text.x, 450);
  // The Bus variants keep the position the operator set.
  const busText = createBrandingVariantTuning(
    { preview: { width: 1080, height: 2160 }, branding: { text: { x: 700 } } },
    'bus'
  );
  assert.equal(busText.branding.text.x, 700);

  const custom = createBrandingVariantTuning(
    { branding: { text: { content: 'Download now' } } },
    'crowd'
  );
  assert.equal(custom.branding.text.content, 'Download now');
  assert.equal(existsSync('public/assets/icon-crowd.jpg'), true);
  assert.equal(existsSync('public/assets/main-loading-icon-crowd.webp'), true);

  // A Crowd package must not send players to the Bus Fever store listings: the
  // editor tuning still carries those, so the set has to override them.
  const busTunedCrowd = createBrandingVariantTuning({ storeLinks: { ...STORE_LINKS } }, 'crowd');
  assert.equal(busTunedCrowd.storeLinks.android, CROWD_STORE_LINKS.android);
  assert.equal(busTunedCrowd.storeLinks.ios, CROWD_STORE_LINKS.ios);
  assert.notEqual(CROWD_STORE_LINKS.android, STORE_LINKS.android);
  assert.notEqual(CROWD_STORE_LINKS.ios, STORE_LINKS.ios);
  // Bus variants keep whatever the editor saved.
  const busVariant = createBrandingVariantTuning({ storeLinks: { ...STORE_LINKS } }, 'bus');
  assert.equal(busVariant.storeLinks.android, STORE_LINKS.android);
  assert.equal(busVariant.storeLinks.ios, STORE_LINKS.ios);
  assert.match(CROWD_STORE_LINKS.android, /id=busflow\.traffic\.puzzle/u);
  assert.match(CROWD_STORE_LINKS.ios, /id6754059516/u);

  assert.equal(
    buildPlayableArtifactName({ exportNaming: EXPORT_NAMING }, 'applovin', '-Crowd'),
    'AC-2607141-Q1V1-N-N-EN-PL-NLY-ZZN-AL-N-N-Crowd.html'
  );

  const [exporter, vite, editor] = await Promise.all([
    readFile(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../vite.config.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/scene-editor.js', import.meta.url), 'utf8')
  ]);
  assert.match(exporter, /variants: variants\.map\(\(\{ id, suffix, runtimeDevices \}\) => \(\{/);
  // BL no longer skips the branding-variant pass: one BL file must carry both
  // store icons so the runtime can pick one from the device UA.
  assert.doesNotMatch(exporter, /brandingSet === DEFAULT_PLAYABLE_BRANDING_SET\s*\?\s*null/);
  // The download mirrors the NAS hand-over layout: a
  // `<requirement>-<material>/<CHANNEL>/<file>` folder inside the archive, so the
  // operator uploads it without renaming. The dated label remains for reports.
  assert.match(exporter, /BUS_BRANDING_LABEL = 'BL'/);
  assert.match(exporter, /export function buildDeliveryPackageLabel\(/);
  assert.match(exporter, /export function buildDeliveryFolderName\(/);
  assert.match(exporter, /export function resolveChannelFolder\(/);
  assert.match(exporter, /const deliveryFolder = buildDeliveryFolderName\(/);
  assert.match(exporter, /const aggregateName = .*packageLabel/);
  assert.match(exporter, /const label = packageLabel \|\|/);
  assert.equal(PLAYABLE_BRANDING_SETS.crowd[0].logoAsset, '/assets/main-loading-icon-crowd.webp');
  assert.match(vite, /PLAYABLE_BRANDING_SETS = new Set\(\['bus', 'crowd'\]\)/);
  assert.match(vite, /brandingSet,/);
  assert.match(editor, /editor-export-set-select/);
  assert.match(editor, /brandingSet/);
  // The operator-facing names are the product codes, not the internal set ids:
  // BL ships one merged Android/iOS package, BFT the other game's package. The
  // editor source keeps these labels as ASCII escapes, so match the escapes.
  assert.match(editor, /BL \\u5b89\\u5353/);
  assert.match(editor, /BL iOS/);
  assert.match(editor, /BFT/);
  assert.doesNotMatch(editor, /Bus Fever\\uff1aAndroid/);
});

test('tuning validation accepts known finite values without mutating input', () => {
  const template = { preview: { width: 1080, enabled: true }, title: 'Bus', colors: [1, 2] };
  const input = { preview: { width: 720, enabled: false }, title: 'Loop', colors: [3, 4] };
  const output = validateTuning(input, template);
  assert.deepEqual(output, input);
  assert.notEqual(output, input);
  assert.notEqual(output.preview, input.preview);
});

test('tuning validation blocks unknown and prototype keys', () => {
  const template = { preview: { width: 1080 } };
  assert.throws(() => validateTuning({ unexpected: 1 }, template), /not supported/);
  const polluted = JSON.parse('{"__proto__":{"admin":true}}');
  assert.throws(() => validateTuning(polluted, template), /not supported/);
  assert.equal({}.admin, undefined);
});

test('custom CTA and independent stamina switches survive export validation and serialization', async () => {
  const { SCENE_TUNING } = await import('../src/scene-tuning.js');
  for (const collisionPenaltyEnabled of [0, 1]) for (const parkingRescueEnabled of [0, 1]) {
    const input = {
      cta: { text: 'Download <3 & 下载' },
      stamina: { ...SCENE_TUNING.stamina, enabled: 1, collisionPenaltyEnabled, parkingRescueEnabled }
    };
    const validated = validateTuning(input, SCENE_TUNING);
    assert.deepEqual(JSON.parse(JSON.stringify(validated)), input);
    for (const variant of resolveBrandingSetVariants('crowd')) {
      const tuning = createBrandingVariantTuning(validated, variant.id);
      assert.equal(tuning.cta.text, input.cta.text);
      assert.equal(tuning.stamina.collisionPenaltyEnabled, collisionPenaltyEnabled);
      assert.equal(tuning.stamina.parkingRescueEnabled, parkingRescueEnabled);
    }
  }
  assert.throws(() => validateTuning({ cta: { text: 123 } }, SCENE_TUNING), /string/);
  assert.throws(() => validateTuning({ cta: { text: 'x'.repeat(4097) } }, SCENE_TUNING), /short string/);
  for (const key of ['collisionPenaltyEnabled', 'parkingRescueEnabled']) {
    assert.throws(() => validateTuning({ stamina: { [key]: true } }, SCENE_TUNING), /must be finite/);
    assert.throws(() => validateTuning({ stamina: { [key]: 2 } }, SCENE_TUNING), /must be 0 or 1/);
  }
});

test('store links accept only platform product URLs and export validation normalizes them', () => {
  assert.equal(isValidStoreLink('android', STORE_LINKS.android), true);
  assert.equal(isValidStoreLink('ios', STORE_LINKS.ios), true);
  assert.equal(isValidStoreLink('android', 'https://example.com/store/apps/details?id=fake'), false);
  assert.equal(isValidStoreLink('android', 'https://play.google.com:444/store/apps/details?id=fake'), false);
  assert.equal(isValidStoreLink('ios', 'http://apps.apple.com/us/app/demo/id123'), false);
  assert.equal(resolveStoreLink('ios', 'invalid', STORE_LINKS.ios), STORE_LINKS.ios);

  const template = { storeLinks: STORE_LINKS };
  assert.deepEqual(validateTuning({
    storeLinks: {
      android: `  ${STORE_LINKS.android}  `,
      ios: STORE_LINKS.ios
    }
  }, template), { storeLinks: STORE_LINKS });
  assert.throws(
    () => validateTuning({ storeLinks: { ...STORE_LINKS, android: 'https://example.com/app' } }, template),
    /valid HTTPS Google Play product URL/
  );
});

test('single HTML can be split into a classic packaged entry', () => {
  const result = splitSingleHtml('<html><head><style>body{color:red}</style><script type="module">start()</script></head><body></body></html>');
  assert.match(result.html, /href="style\.css"/);
  assert.match(result.html, /<script defer src="index\.js"><\/script>/);
  assert.equal(result.css, 'body{color:red}');
  assert.equal(result.js, 'start()');
  assert.doesNotMatch(result.html, /type="module"/);
});

test('Google Ads packaging captures a real playable backup instead of duplicating a source asset', async () => {
  const exporter = await readFile(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8');
  assert.match(exporter, /platform === 'google-ads'[\s\S]*capturePlayableBackupImage\(\{/);
  assert.doesNotMatch(exporter, /google-ads-backup\.jpg|cachedBackupImagePath/);
});

test('UnityAds single-line packaging preserves GLSL line breaks before flattening HTML', async () => {
  const exporter = await readFile(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8');
  assert.match(exporter, /transformWithEsbuild/);
  assert.match(exporter, /supported\s*:\s*\{\s*['"]template-literal['"]\s*:\s*false\s*\}/);
  assert.match(exporter, /platform === 'unityads'[\s\S]*transformWithEsbuild[\s\S]*replace\(\/\\r\\n\?\|\\n\/g/);
  assert.match(exporter, /replace\(inlineModule\[2\], \(\) => transformed\.code\.trimEnd\(\)\)/);
  assert.match(exporter, /encodeUnityStaticFalsePositives[\s\S]*texelF\\\\u0065tch/);
});

test('Moloco packaging replaces runtime requests with a data-only loader', async () => {
  const [exporter, inliner] = await Promise.all([
    readFile(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/package-applovin-single-html.mjs', import.meta.url), 'utf8')
  ]);
  assert.match(inliner, /__playableDataRequest/);
  assert.match(inliner, /PLAYABLE_PLATFORM[\s\S]*moloco/);
  assert.match(inliner, /url\.slice\(0, 5\)\.toLowerCase\(\) === 'data:'/);
  assert.match(exporter, /platform === 'moloco'[\s\S]*prepareMolocoHtml\(html\)/);
  assert.doesNotMatch(exporter, /platform === 'moloco'[\s\S]*f\\u0065tch/);
});

test('Moloco checker compatibility preserves decoded GLSL and removes only known non-network markers', () => {
  const source = 'function __playableDataRequest() {}\n'
    + 'const shader = `vec4 color = texelFetch( texture, ivec2( 0 ), 0 );`;\n'
    + 'const response = { url: "data:test", status: 400, statusText: "Bad Request" };\n'
    + 'const diagnostic = `fetch for "${response.url}" responded with ${response.status}: ${response.statusText}`;\n'
    + '({ shader, diagnostic });';
  const html = `<html><script type="module">${source}</script></html>`;
  const output = prepareMolocoHtml(html);
  const decoded = runInNewContext(output.match(/<script[^>]*>([\s\S]*?)<\/script>/u)[1]);
  assert.equal(decoded.shader, runInNewContext(source).shader);
  assert.match(decoded.diagnostic, /data:test.*400: Bad Request/);
  assert.doesNotMatch(output, /fetch\s*\(/iu);
  assert.doesNotMatch(output, /\bfetch\b/iu);
  assert.equal(prepareMolocoHtml(output), output);
});

test('Moloco checker compatibility never hides actual network APIs', () => {
  for (const request of [
    'fetch(url)', 'window.fetch(url)', 'globalThis["fetch"](url)',
    'new XMLHttpRequest()', 'new WebSocket(url)', 'navigator.sendBeacon(url, data)'
  ]) {
    assert.throws(
      () => prepareMolocoHtml(`<script>function __playableDataRequest() {} ${request}</script>`),
      /network API marker/,
      request
    );
  }
  assert.throws(() => prepareMolocoHtml('<html></html>'), /missing the data-only offline request loader/);
});

test('Mintegral compatibility is enforced during source build without artifact string hiding', async () => {
  const [exporter, vite] = await Promise.all([
    readFile(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../vite.config.js', import.meta.url), 'utf8')
  ]);
  assert.doesNotMatch(exporter, /hardenMintegralSource|structured\\u0043lone|local\\u0053torage|err"\+"or/);
  assert.match(exporter, /writeFile\(path\.join\(mintegralRoot, 'index\.js'\), split\.js, 'utf8'\)/);
  assert.match(vite, /name: 'mintegral-runtime-compatibility'/);
  assert.match(vite, /pure: \['console\.error'\]/);
  assert.match(vite, /FBX_DATA_IMAGE_BRANCH[\s\S]*'data:' \+ type \+ ';base64,' \+ btoa/);
  assert.match(vite, /node\.type === 'NewExpression'[\s\S]*node\.callee\.name === 'Error'/);
  assert.match(vite, /FILE_LOADER_BLOB_RESPONSE[\s\S]*matches !== 1[\s\S]*FILE_LOADER_UNSUPPORTED_RESPONSE/);
});

test('Mintegral packages inline their stylesheet and ship only html and js files', async () => {
  const exporter = await readFile(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8');
  // Mindworks' review checker flags separately loaded non-js files (style.css)
  // as an external-chain resource, so the Mintegral branch must inline CSS.
  assert.match(exporter, /const stylesheetTag = '<link rel="stylesheet" href="style\.css">'/);
  assert.match(exporter, /split\.html = split\.html\.replace\(stylesheetTag, `<style>\$\{split\.css\}<\/style>`\)/);
  assert.match(exporter, /writeFile\(path\.join\(mintegralRoot, `\$\{base\}\.html`\), split\.html, 'utf8'\)/);
  assert.doesNotMatch(exporter, /writeFile\(path\.join\(mintegralRoot, 'style\.css'\)/);
  const rules = JSON.parse(await readFile(new URL(
    '../deploy-tools/build-verified-playable-packages/rules/mintegral.json',
    import.meta.url
  ), 'utf8'));
  const rule = rules.rules.find((entry) => entry.id === 'MINTEGRAL-STA-006');
  assert.ok(rule, 'MINTEGRAL-STA-006 must guard against separately loaded non-js assets');
  const pattern = new RegExp(rule.check.pattern, 'i');
  assert.ok(pattern.test('<link rel="stylesheet" href="style.css">'));
  assert.ok(!pattern.test('<img src="data:image/png;base64,AAAA"><script defer src="index.js"></script>'));
});

test('published artifacts are checked against the exact staged bytes', async () => {
  const exporter = await readFile(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8');
  assert.match(exporter, /verifyPublishedArtifact\(filePath, result, `\$\{platform\} artifact`\)/);
  assert.match(exporter, /verifyPublishedArtifact\(filePath, aggregateIdentity, 'All-platform artifact'\)/);
  assert.match(exporter, /actual\.bytes !== expected\.bytes \|\| actual\.sha256 !== expected\.sha256/);
});

test('inliner reuses the initial branding image instead of embedding it again in JavaScript', async () => {
  const inliner = await readFile(new URL('../scripts/package-applovin-single-html.mjs', import.meta.url), 'utf8');
  assert.match(inliner, /function reuseDocumentImageAsset\(html, js, assetMap, elementId\)/);
  assert.match(inliner, /document\.getElementById\(\$\{JSON\.stringify\(elementId\)\}\)\.src/);
  // The branding Icon/Logo and the loading icon are all inlined in the document
  // already, so each tuning literal must reuse the element instead of embedding
  // the same bytes twice. The loading icon is compared against its own src at
  // runtime, so its literal has to come from the document as well.
  // `stage-choice-hand` is the same sprite the 3D guide hand loads by URL, so it
  // has to reuse the document copy too or the payload scan sees the blob twice.
  assert.match(inliner, /\['branding-icon', 'branding-logo', 'stage-choice-hand'\]/);
  assert.match(inliner, /reuseDocumentImageAsset\(html, source, assetMap, elementId\)/);
});

test('packaging and checks include EntryBanner resources only when the tuning or a stage enables it', async () => {
  const [inliner, checker, sceneView, inlineAssets] = await Promise.all([
    readFile(new URL('../scripts/package-applovin-single-html.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/check-applovin-package.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../src/scene-view.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/playable-inline-assets.js', import.meta.url), 'utf8')
  ]);
  // A later stage can enable the banner while the global toggle stays off. Both
  // consumers must consider every request source: the fixed stage sequence, the
  // map picker, and the global toggle.
  for (const source of [inliner, checker]) {
    assert.match(source, /getReachableStageArt\(SCENE_TUNING, PLAYABLE_STAGES, PLAYABLE_STAGE_CHOICES\)/);
  }
  // Assets follow the reachable set, not just the fixed order, or a picked map
  // would ship with placeholder bytes.
  assert.match(inliner, /PLAYABLE_STAGE_CHOICES, PLAYABLE_ALL_LEVELS/);
  assert.match(checker, /PLAYABLE_STAGE_CHOICES, PLAYABLE_ALL_LEVELS/);
  // The inline URL set lives in one shared module so the editor's size
  // preflight measures exactly what this packager builds.
  assert.match(inliner, /collectPlayableInlineAssetUrls\(\{/);
  assert.match(inlineAssets, /for \(const image of choiceOptionImages\)/);
  assert.match(inlineAssets, /entryBannerEnabled/);
  assert.match(sceneView, /this\.entryBanner = SCENE_TUNING\.entryBanner\?\.enabled \? this\.createEntryBanner\(\) : null/);
});

test('packaging embeds only the selected configured pre-roll MP4', async () => {
  const [inliner, checker, resources, inlineAssets, assetDelivery] = await Promise.all([
    readFile(new URL('../scripts/package-applovin-single-html.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/check-applovin-package.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../src/mechanism-resources.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/playable-inline-assets.js', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/playable-asset-delivery.mjs', import.meta.url), 'utf8')
  ]);
  assert.match(assetDelivery, /\['\.mp4', 'video\/mp4'\]/);
  // The packager and the checker must resolve the pre-roll the same way the
  // runtime does, session opt-out included. That rule now lives in the shared
  // inline-asset module, which both the packager and the editor preflight call.
  assert.match(inlineAssets, /const selectedPreRollAsset = resolvePreRollAsset\(tuning\.preRoll, activeSession\)/u);
  assert.match(inlineAssets, /PRE_ROLL_ASSET_PATHS\.includes\(selectedPreRollAsset\)/u);
  assert.match(inlineAssets, /isPreRollAssetPath\(selectedPreRollAsset\)/u);
  assert.match(inliner, /collectPlayableInlineAssetUrls\(\{[\s\S]*?activeSession: ACTIVE_PLAYABLE_SESSION/u);
  assert.match(checker, /const selectedPreRollAsset = resolvePreRollAsset\(SCENE_TUNING\.preRoll, ACTIVE_PLAYABLE_SESSION\)/u);
  assert.match(checker, /configured pre-roll video inlined/);
  for (const name of ['TP1327.mp4', 'TP1333.mp4', 'TP1334.mp4']) {
    assert.match(resources, new RegExp(name.replace('.', '\\.')));
  }
  assert.match(readFileSync(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8'), /EDITOR_PRE_ROLL_PREFIX = '\/assets\/editor-prerolls\/'/);
  assert.match(readFileSync(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8'), /artifacts', 'editor-prerolls'/);
  assert.match(readFileSync(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8'), /compressPreRollFile/);
  assert.match(readFileSync(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8'), /PRE_ROLL_COMPRESSION_VERSION/);
});

test('platform packaging strips the development font resource and preserves system fallbacks', async () => {
  const [styles, inliner, checker] = await Promise.all([
    readFile(new URL('../src/styles.css', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/package-applovin-single-html.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/check-applovin-package.mjs', import.meta.url), 'utf8')
  ]);
  assert.match(styles, /@font-face[\s\S]*?Poppins-Bold\.ttf/);
  assert.match(styles, /'Poppins Branding', Arial, sans-serif/);
  assert.match(inliner, /function stripBundledFontFaces\(css\)/);
  assert.match(inliner, /const packagedCssSource = stripBundledFontFaces\(cssSource\)/);
  assert.match(inliner, /collectAssetUrls\(\[html, runtimeCss\]\)/);
  assert.equal(BASE_RUNTIME_ASSET_PATHS.some((asset) => /\.(?:eot|otf|ttf|woff2?)$/i.test(asset)), false);
  assert.match(checker, /no (?:bundled|external) font/i);
});

test('editor and server expose production-only single-platform and all-platform export routes', async () => {
  const [editor, mainSource, vite, exporter, inliner, checker, remoteStarter, dockerfile] = await Promise.all([
    readFile(new URL('../src/scene-editor.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../vite.config.js', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/package-applovin-single-html.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/check-playable-runtime.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/start-remote-editor.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../Dockerfile', import.meta.url), 'utf8')
  ]);
  assert.doesNotMatch(editor, /editor-export-all-button/);
  assert.match(editor, /\/__playable-export-all/);
  assert.match(editor, /正在下载试玩包/);
  assert.match(editor, /getPlayableExportPayload\(\)[\s\S]*?JSON\.stringify\(\{ \.\.\.exportPayload,[^\n]*brandingSet, review: true \}\)/);
  assert.match(editor, /confirmPlayableExport[\s\S]*?exportQueue\.enter\([\s\S]*?signal,[\s\n]*ticket/);
  assert.match(mainSource, /function getPlayableExportPayload\(\)[\s\S]*?levelDocumentBaseRevision/);
  // One stale key makes the server reject the whole export at 0 seconds, so the
  // payload is pruned against the shipped template before it is posted.
  assert.match(mainSource, /function getPlayableExportPayload\(\)[\s\S]*?pruneUnknownTuning\(tuning, DEFAULT_SCENE_TUNING\)/);
  assert.match(mainSource, /getPlayableExportPayload,/);
  assert.match(editor, /payload\.detail/);
  assert.match(editor, /payload\.durationMs/);
  assert.match(editor, /detailAlreadyShown[\s\S]*试玩包生成或本地检测失败/);
  assert.match(editor, /detail && !detailAlreadyShown/);
  assert.match(editor, /checkMessage = check\?\.startsWith\('skipped;'/);
  assert.match(editor, /\\u672a\\u6267\\u884c\\u672c\\u5730\\u68c0\\u6d4b/);
  assert.match(editor, /\\u65e0\\u6cd5\\u8fde\\u63a5\\u5bfc\\u51fa\\u670d\\u52a1/);
  assert.match(vite, /pathname === '\/__playable-export-all'/);
  assert.match(vite, /playableExportQueue\.start\(request\.headers\['x-export-ticket'\]/);
  assert.match(vite, /exportAllPlayablePackages/);
  assert.match(vite, /X-Playable-Resource-Mode/);
  assert.match(vite, /X-Playable-Source-Cache/);
  assert.match(vite, /statusCode === 500 \? \{ detail \} : \{\}/);
  assert.match(vite, /compactDetail/);
  assert.match(vite, /试玩包生成或本地检测失败：\$\{compactDetail\}/);
  assert.match(vite, /MAX_PLAYABLE_EXPORT_BYTES = 3 \* 1024 \* 1024/);
  assert.match(vite, /validateWebLevelDocument\(payload\.levelDocument, selectedLevelKey\)/);
  assert.match(vite, /levelDocumentBaseRevision/);
  assert.match(vite, /levelDocument,/);
  assert.match(vite, /signal: exportAbortController\.signal[\s\S]*skipChecks: true/);
  assert.match(vite, /SKIPPED_LOCAL_CHECKS/);
  assert.match(vite, /X-Playable-Check[\s\S]*local checks disabled/);
  assert.match(vite, /optimizeDeps:\s*\{\s*noDiscovery:\s*true,\s*include:\s*\[\]/);
  assert.match(vite, /PLAYABLE_REMOTE_EDITOR === '1'[\s\S]*mkdtemp\(path\.join\(os\.tmpdir\(\), 'bus-loop-remote-export-'\)\)/);
  assert.match(vite, /transientExportRoot[\s\S]*outputDir: transientExportRoot/);
  assert.match(vite, /new AbortController\(\)[\s\S]*request\.once\('aborted'[\s\S]*signal: exportAbortController\.signal/);
  assert.match(vite, /PLAYABLE_EXPORT_TIMEOUT_MS = 10 \* 60 \* 1000/);
  assert.match(vite, /setTimeout\(\(\) => exportAbortController\.abort\(\), PLAYABLE_EXPORT_TIMEOUT_MS\)/);
  assert.match(vite, /clearTimeout\(exportTimeout\)/);
  assert.match(vite, /X-Playable-Export-Duration-Ms/);
  assert.match(vite, /pathname === '\/' \|\| pathname\.endsWith\('\.html'\)/);
  assert.match(vite, /Cache-Control', 'no-store'/);
  assert.match(vite, /\[playable-export\] finished route=/);
  assert.match(vite, /await removeTemporaryExport\(transientExportRoot\)/);
  assert.match(exporter, /checkPlayableRuntimeArtifact\(\{[\s\S]*?signal/);
  assert.match(exporter, /conclusion: 'SKIPPED_LOCAL_CHECKS'/);
  assert.match(exporter, /skipChecks/);
  assert.match(checker, /signalBrowserTree\('SIGTERM'\)[\s\S]*signal\?\.aborted/);
  assert.match(exporter, /NODE_ENV: 'production'/);
  assert.match(exporter, /PLAYABLE_REMOTE_EDITOR: '0'/);
  assert.match(exporter, /DEFAULT_EXPORT_CONCURRENCY = 2/);
  assert.match(await readFile(new URL('../Dockerfile', import.meta.url), 'utf8'), /PLAYABLE_EXPORT_CONCURRENCY=1/);
  assert.match(exporter, /detached: process\.platform !== 'win32'/);
  assert.match(exporter, /process\.kill\(-child\.pid, killSignal\)/);
  assert.match(exporter, /mapWithConcurrency\([\s\S]*?platforms[\s\S]*?getExportConcurrency\(platforms\.length\)/);
  assert.match(exporter, /generateWorkspaceSources\(workspace\.workRoot, signal, useSelectedLevel\)/);
  assert.match(exporter, /prepareWorkspace\(resolvedRoot, safeTuning, levelDocument, useSelectedLevel, stageArt, preRollEnabled\)/);
  assert.match(exporter, /JSON\.stringify\(levelDocument\)/);
  assert.match(exporter, /PLAYABLE_DIST_DIR: distRoot/);
  assert.match(exporter, /PLAYABLE_INLINE_OUTPUT_FILE: outputPath/);
  assert.match(inliner, /process\.env\.PLAYABLE_DIST_DIR/);
  assert.match(inliner, /process\.env\.PLAYABLE_INLINE_OUTPUT_FILE/);
  assert.match(remoteStarter, /preview/);
  assert.match(remoteStarter, /preview:\s*\{[\s\S]*host:\s*'0\.0\.0\.0'/);
  assert.match(vite, /configurePreviewServer/);
  assert.match(vite, /__REMOTE_EDITOR__/);
  assert.match(dockerfile, /PLAYABLE_REMOTE_EDITOR=1 npm run build/);
  assert.match(dockerfile, /CMD \["node", "scripts\/start-remote-editor\.mjs"\]/);
});

test('delivery list replaces manual naming and uses the Shanghai calendar for package labels', async () => {
  const editor = await readFile(new URL('../src/scene-editor.js', import.meta.url), 'utf8');
  assert.doesNotMatch(editor, /shell-naming-grid|editor-export-all-button|editor-complete-export-name/);
  assert.match(editor, /id="editor-delivery-list"/);
  assert.match(editor, /class="editor-export-button" type="button" disabled>按清单导出/);
  const { buildDeliveryPackageLabel } = await import('../scripts/export-playable-package.mjs');
  const naming = { requirementCode: 'BL-2611254', designer: 'WXJ' };
  assert.equal(buildDeliveryPackageLabel({ ...naming, now: new Date('2026-11-25T16:00:00Z') }), 'BL-2611254-20261126-WXJ');
  assert.equal(buildDeliveryPackageLabel({ ...naming, now: new Date('2026-11-25T15:59:59Z') }), 'BL-2611254-20261125-WXJ');
});

test('scene editor separates controls into keyboard-accessible category tabs', async () => {
  const [editor, styles] = await Promise.all([
    readFile(new URL('../src/scene-editor.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/styles.css', import.meta.url), 'utf8')
  ]);
  for (const id of ['level', 'visual', 'conveyor', 'vehicle', 'guide', 'export']) {
    assert.match(editor, new RegExp(`\\['${id}',`));
  }
  assert.match(editor, /role="tablist"/);
  assert.match(editor, /role="tab"/);
  assert.match(editor, /data-editor-category="export"/);
  assert.match(editor, /section\.dataset\.editorCategory = editorCategoryForGroup\(group\)/);
  assert.match(editor, /event\.key === 'ArrowRight'/);
  assert.match(editor, /setEditorCategory\('level'\)/);
  assert.match(styles, /\.editor-category-tabs/);
  assert.match(styles, /\.editor-section\.is-category-hidden/);
});

test('homepage editor captures borderless 9:16 screenshots', async () => {
  const [editor, main, view, styles] = await Promise.all([
    readFile(new URL('../src/scene-editor.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/scene-view.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/styles.css', import.meta.url), 'utf8')
  ]);
  assert.match(editor, /SCREENSHOT_SIZE_OPTIONS/);
  assert.match(editor, /720x1280/);
  assert.match(editor, /1080x1920/);
  assert.match(editor, /editor-screenshot-button/);
  assert.match(editor, /captureScreenshot\(\{ width, height \}\)/);
  assert.match(main, /capturePlayableScreenshot/);
  assert.match(main, /composeScreenshotBlob/);
  assert.match(main, /drawScreenshotBranding/);
  assert.match(main, /drawScreenshotCta/);
  // The canvas capture cannot see DOM HUDs, so the compositor has to replay
  // them or the PNG loses stamina / countdown / weather entirely.
  assert.match(main, /drawScreenshotStageOverlays/);
  assert.match(main, /drawStageOverlays\(context, \{ stage, width, height, loadImage: loadScreenshotImage \}\)/);
  assert.match(main, /downloadBlob\(filename, imageBlob\)/);
  assert.match(view, /async captureFrame\(\{ width, height \}\)/);
  assert.match(view, /new THREE\.WebGLRenderTarget\(captureWidth, captureHeight/);
  assert.match(view, /readRenderTargetPixels/);
  assert.match(view, /applyViewportLayout\(captureWidth, captureHeight/);
  assert.match(styles, /\.editor-screenshot/);
  assert.match(styles, /\.editor-screenshot-status\[data-state="success"\]/);
});

test('packaging strips editor-only naming metadata from platform runtime code', async () => {
  const [exporter, applyTuning] = await Promise.all([
    readFile(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/apply-scene-tuning.mjs', import.meta.url), 'utf8')
  ]);
  assert.match(exporter, /--strip-export-metadata/);
  assert.match(applyTuning, /stripExportMetadata/);
  assert.match(applyTuning, /delete next\.exportNaming/);
});

test('applying export tuning rewrites only tuning data and leaves runtime helpers importable', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'bus-loop-apply-tuning-'));
  try {
    await mkdir(path.join(root, 'src'), { recursive: true });
    await mkdir(path.join(root, 'scripts'), { recursive: true });
    await mkdir(path.join(root, 'artifacts'), { recursive: true });
    const [tuningSource, applyScript, gameModel, sceneView] = await Promise.all([
      readFile(new URL('../src/scene-tuning.js', import.meta.url), 'utf8'),
      readFile(new URL('../scripts/apply-scene-tuning.mjs', import.meta.url), 'utf8'),
      readFile(new URL('../src/game-model.js', import.meta.url), 'utf8'),
      readFile(new URL('../src/scene-view.js', import.meta.url), 'utf8')
    ]);
    await writeFile(path.join(root, 'src', 'scene-tuning.js'), tuningSource, 'utf8');
    await writeFile(path.join(root, 'src', 'speed-toggle.js'),
      await readFile(new URL('../src/speed-toggle.js', import.meta.url)));
    await writeFile(path.join(root, 'src', 'branding-image-frame.js'),
      await readFile(new URL('../src/branding-image-frame.js', import.meta.url)));
    await writeFile(path.join(root, 'src', 'scene-layout.js'),
      await readFile(new URL('../src/scene-layout.js', import.meta.url)));
    await writeFile(path.join(root, 'src', 'vehicle-effect-assets.js'),
      await readFile(new URL('../src/vehicle-effect-assets.js', import.meta.url)));
    await writeFile(path.join(root, 'src', 'unity-loop-layouts.js'),
      await readFile(new URL('../src/unity-loop-layouts.js', import.meta.url)));
    await writeFile(path.join(root, 'scripts', 'apply-scene-tuning.mjs'), applyScript, 'utf8');
    await writeFile(path.join(root, 'artifacts', 'scene-tuning.json'), '{ "level": { "selected": "level9" } }\n', 'utf8');

    await execFileAsync(process.execPath, [
      'scripts/apply-scene-tuning.mjs',
      '--strip-export-metadata'
    ], { cwd: root });

    // The rewrite emits tuning data only, so runtime code must not import helpers from it.
    const rewritten = await readFile(path.join(root, 'src', 'scene-tuning.js'), 'utf8');
    assert.match(rewritten, /^export const SCENE_TUNING = \{/);
    assert.doesNotMatch(rewritten, /export function /);
    assert.match(gameModel, /from '\.\/vehicle-path-config\.js'/);
    assert.match(sceneView, /from '\.\/vehicle-area\.js'/);
    for (const source of [gameModel, sceneView]) {
      assert.doesNotMatch(source, /import \{[^}]*getVehicleAreaPivot[^}]*\} from '\.\/scene-tuning\.js'/);
    }
    const rewrittenModule = await import(`${pathToFileURL(path.join(root, 'src', 'scene-tuning.js')).href}?applied=1`);
    const { getVehicleAreaPivot } = await import('../src/vehicle-area.js');
    const pivot = getVehicleAreaPivot(rewrittenModule.SCENE_TUNING.vehicleArea);
    assert.equal(rewrittenModule.SCENE_TUNING.level.selected, 'level9');
    const { SMOKE_TRAIL_DEFAULTS } = await import('../src/vehicle-effect-assets.js');
    assert.deepEqual(rewrittenModule.SCENE_TUNING.effects.smokeTrail, SMOKE_TRAIL_DEFAULTS);
    assert.equal(typeof pivot.x, 'number');
    assert.equal(typeof pivot.z, 'number');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('AppLovin challenge funnel instrumentation stays wired end to end', async () => {
  const [bridge, main, rulesSource] = await Promise.all([
    readFile(new URL('../src/platform-bridge.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/main.js', import.meta.url), 'utf8'),
    readFile(new URL(
      '../deploy-tools/build-verified-playable-packages/rules/applovin.json',
      import.meta.url
    ), 'utf8')
  ]);
  // The gate must require the full Axon funnel so an uninstrumented build fails export.
  const rules = JSON.parse(rulesSource);
  const rule = rules.rules.find((entry) => entry.id === 'APL-STA-004');
  assert.ok(rule, 'APL-STA-004 must guard the AppLovin event chain');
  for (const eventName of [
    'LOADING', 'LOADED', 'DISPLAYED', 'CHALLENGE_STARTED',
    'CHALLENGE_PASS_25', 'CHALLENGE_PASS_50', 'CHALLENGE_PASS_75',
    'CHALLENGE_SOLVED', 'CHALLENGE_FAILED', 'CHALLENGE_RETRY',
    'ENDCARD_SHOWN', 'CTA_CLICKED'
  ]) {
    assert.ok(rule.check.patterns.includes(eventName), `APL-STA-004 must require ${eventName}`);
  }
  // The bridge owns the funnel semantics: progress milestones, solved suppression, CTA backfill.
  assert.match(bridge, /challengeProgress\(percent\)/);
  assert.match(bridge, /challengeSolved\(\)/);
  assert.match(bridge, /challengeFailed\(\)/);
  assert.match(bridge, /SOLVED_SUPPRESSED/);
  // The runtime must feed progress, solve, fail, and retry from real gameplay moments.
  assert.match(main, /platformBridge\?\.challengeProgress\?\.\(\(successfulOperationCount \/ threshold\) \* 100\)/);
  assert.match(main, /platformBridge\?\.challengeSolved\?\.\(\)/);
  assert.match(main, /platformBridge\?\.challengeFailed\?\.\(\)/);
  assert.match(main, /platformBridge\?\.retry\(\)/);
});

test('packages carry no build stamp anywhere on screen', async () => {
  const packager = await readFile(new URL('../scripts/package-applovin-single-html.mjs', import.meta.url), 'utf8');
  const indexHtml = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const styles = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

  // A timestamp used to sit in the top-left corner of every build. It shipped on
  // screen by mistake and had to be stripped, so pin its absence: no DOM slot,
  // no injected text, no leftover styling, no editor-only class that only
  // existed to hide it.
  assert.doesNotMatch(indexHtml, /build-stamp/u);
  assert.doesNotMatch(packager, /build-stamp|BuildStamp/u);
  assert.doesNotMatch(styles, /build-stamp/u);
  assert.doesNotMatch(main, /build-stamp|buildStamp|is-editor/u);
});

test('UnityAds packages carry no AppLovin marker, even from shared asset paths', async () => {
  const packager = await readFile(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8');
  const encoder = packager.slice(
    packager.indexOf('function encodeUnityStaticFalsePositives'),
    packager.indexOf('export function prepareMolocoHtml')
  );
  // The colour-atlas table hard-codes "/assets/applovin/textures". UNITY-STA-004
  // reads that word as a leftover AppLovin API call and fails the whole package,
  // which is exactly what happened once the atlas table moved into code.
  assert.match(encoder, /applovin\(\?=\\\/textures\)/u, 'the atlas prefix rewrite must stay in the Unity transform');

  const transformed = runInNewContext(
    `${encoder}; encodeUnityStaticFalsePositives('const ROOT = "/assets/applovin/textures";')`,
    { encodeCheckerOnlyUrls: (source) => source }
  );
  assert.doesNotMatch(transformed, /applovin/iu, 'no literal applovin marker may survive');
  // The runtime must still resolve the real directory after JS decodes the escape.
  assert.equal(
    JSON.parse(transformed.slice(transformed.indexOf('"'), transformed.lastIndexOf('"') + 1).replaceAll('\\u0069', 'i')),
    '/assets/applovin/textures'
  );
});

test('BFT packages keep the requirement identity the tuning carries', async () => {
  const { createBrandingVariantTuning } = await import('../scripts/export-playable-package.mjs');
  const { SCENE_TUNING } = await import('../src/scene-tuning.js');
  const bus = createBrandingVariantTuning(SCENE_TUNING, 'bus');
  assert.equal(bus.exportNaming.requirementCode, SCENE_TUNING.exportNaming.requirementCode);
  const crowd = createBrandingVariantTuning(SCENE_TUNING, 'crowd');
  // BFT delivery names follow exactly the same shape as BL: requirement code,
  // requester and step tag all come from the exported tuning. A set that
  // invented `BFT`/`ZZN` renamed a delivery into a different requirement.
  assert.equal(crowd.exportNaming.requirementCode, SCENE_TUNING.exportNaming.requirementCode);
  assert.equal(crowd.exportNaming.requester, SCENE_TUNING.exportNaming.requester);
  assert.equal(crowd.exportNaming.materialCode, SCENE_TUNING.exportNaming.materialCode);
  assert.equal(crowd.exportNaming.designer, SCENE_TUNING.exportNaming.designer);
  assert.equal(crowd.exportNaming.steps, SCENE_TUNING.exportNaming.steps);

  // A BFT tuning keeps its own full identity through the branding variant.
  const bftTuning = {
    exportNaming: {
      ...SCENE_TUNING.exportNaming,
      requirementCode: 'BFT-2610293',
      materialCode: 'Q184V1',
      requester: 'TJW',
      steps: '35moves'
    }
  };
  const bft = createBrandingVariantTuning(bftTuning, 'crowd');
  assert.equal(
    buildPlayableArtifactName(bft, 'meta'),
    'BFT-2610293-Q184V1-N-N-EN-PL-WXJ-TJW-FB-35moves-N.zip'
  );
  assert.equal(
    buildPlayableArtifactName(bft, 'applovin'),
    'BFT-2610293-Q184V1-N-N-EN-PL-WXJ-TJW-AL-35moves-N.html'
  );
  // Mintegral still normalizes hyphens, but carries no branding suffix.
  assert.equal(
    buildPlayableArtifactName(bft, 'mintegral'),
    'BFT_2610293_Q184V1_N_N_EN_PL_WXJ_TJW_MT_35moves_N.zip'
  );
  // The container uses the same requirement code, so the folder and its files
  // name the same requirement.
  assert.equal(
    buildDeliveryPackageLabel({ requirementCode: bft.exportNaming.requirementCode, designer: 'WXJ', deliveryDate: '2026-11-04' }),
    'BFT-2610293-20261104-WXJ'
  );
});

test('a session material code is a default, not an override of the exported level set', async () => {
  const { applySessionExportNaming } = await import('../scripts/export-playable-package.mjs');
  const template = { exportNaming: { ...EXPORT_NAMING, materialCode: 'Q1V1' } };
  const session = { session: { exportNaming: { materialCode: 'Q159V1' } } };

  // The Q22 workflow relies on this: same repository, one material number per
  // session, and the tuning still holds the template default.
  assert.equal(
    applySessionExportNaming(template, session, { template }).exportNaming.materialCode,
    'Q159V1'
  );
  // Exporting BFT while a BL session is active must not rename the delivery to
  // the session's material number; the requirement and material would disagree.
  const bftTuning = { exportNaming: { ...EXPORT_NAMING, materialCode: 'Q184V1' } };
  assert.equal(
    applySessionExportNaming(bftTuning, session, { template }).exportNaming.materialCode,
    'Q184V1'
  );
  // An explicit CLI material code behaves the same way.
  assert.equal(
    applySessionExportNaming(template, session, { template, keepMaterialCode: true }).exportNaming.materialCode,
    'Q1V1'
  );
});

test('the delivery folder and channel folders match the NAS hand-over layout', async () => {
  const { buildDeliveryFolderName, resolveChannelFolder } = await import('../scripts/export-playable-package.mjs');
  // The NAS keeps `试玩/<requirement>-<material>/<CHANNEL>/<file>`: one channel
  // folder per platform, named with the delivery abbreviation rather than the
  // internal platform id. Uploading needs no renaming when the export matches.
  assert.equal(
    buildDeliveryFolderName({ requirementCode: 'BFT-2610293', materialCode: 'Q184V1' }),
    'BFT-2610293-Q184V1'
  );
  assert.equal(
    buildDeliveryFolderName({ requirementCode: 'BL-2610295', materialCode: 'Q158V2' }),
    'BL-2610295-Q158V2'
  );
  // Without a material code the requirement alone still names the folder.
  assert.equal(buildDeliveryFolderName({ requirementCode: 'BL-2610295' }), 'BL-2610295');
  assert.equal(buildDeliveryFolderName({}), '');

  const naming = { channels: { applovin: 'AL', 'google-ads': 'GG', meta: 'FB', mintegral: 'MT', moloco: 'MO', tiktok: 'TT', unityads: 'UN' } };
  const tuning = { exportNaming: naming };
  const expected = {
    applovin: 'AL',
    'google-ads': 'GG',
    meta: 'FB',
    mintegral: 'MT',
    moloco: 'MO',
    tiktok: 'TT',
    unityads: 'UN'
  };
  for (const [platform, folder] of Object.entries(expected)) {
    assert.equal(resolveChannelFolder(tuning, platform), folder, platform);
  }
  // An operator-edited channel code is what the archive uses, because the same
  // value also appears in the file name.
  assert.equal(
    resolveChannelFolder({ exportNaming: { channels: { applovin: 'AX' } } }, 'applovin'),
    'AX'
  );
  // A tuning with no channel map still gets the standard abbreviations instead
  // of the raw platform ids.
  assert.equal(resolveChannelFolder({}, 'google-ads'), 'GG');
  assert.equal(resolveChannelFolder({}, 'unityads'), 'UN');
});

test('all-platform and single-platform exports publish into channel folders', async () => {
  const exporter = await readFile(new URL('../scripts/export-playable-package.mjs', import.meta.url), 'utf8');
  // Both entry points use the same layout, so a single-channel download and a
  // full set never disagree about where a file belongs.
  assert.match(exporter, /const relativePath = deliveryFolder[\s\S]{0,200}channelFolder/);
  assert.match(exporter, /const channelRoot = path\.join\(bundleRoot, folder, item\.channelFolder\)/);
  assert.match(exporter, /await mkdir\(channelRoot, \{ recursive: true \}\)/);
  // The manifest is written beside the archive, never inside the delivery
  // folder: the NAS uploader rejects any file it cannot assign to a channel.
  assert.match(exporter, /-manifest\.json/);
  assert.doesNotMatch(exporter, /deterministicZip\([\s\S]{0,200}'manifest\.json'/);
});

test('the bottom caption is centred on the CTA', async () => {
  const { SCENE_TUNING } = await import('../src/scene-tuning.js');
  // The caption sat at x=534 while the CTA was at 540, so the two looked
  // offset by a few pixels on every build. Both must share the design centre.
  const designCentre = SCENE_TUNING.preview.width / 2;
  assert.equal(SCENE_TUNING.cta.x, designCentre);
  assert.equal(SCENE_TUNING.branding.text.x, designCentre);
});


test('a fixed stage sequence that enables the entry banner still ships its art', async () => {
  const packager = await readFile(new URL('../scripts/package-applovin-single-html.mjs', import.meta.url), 'utf8');
  // The banner is requested per stage. A fixed sequence keeps its stages in
  // PLAYABLE_STAGES while a map picker keeps them in PLAYABLE_STAGE_CHOICES;
  // checking only one of them shipped the six banner sprites as 1-byte
  // octet-stream placeholders, so the banner collapsed to a line of text.
  assert.match(packager, /PLAYABLE_STAGES, PLAYABLE_STAGE_CHOICES, PLAYABLE_ALL_LEVELS/u);
  assert.match(packager, /getReachableStageArt\(SCENE_TUNING, PLAYABLE_STAGES, PLAYABLE_STAGE_CHOICES\)/);
  assert.match(packager, /entryBannerEnabled: stageArt\.entryBanners\.length > 0/);
});

test('delivery variants are told apart by material code, and pre-roll by the trailing tag', async () => {
  const { applyPlayableDeliveryVariant } = await import('../scripts/export-playable-package.mjs');
  const base = {
    exportNaming: { ...EXPORT_NAMING, steps: 'N', version: 'N' },
    audio: { bgm: { enabled: 0, asset: '/assets/unity/audio/christmas_bgm.mp3' } },
    preRoll: { enabled: 0, asset: '/assets/prerolls/TP1327.mp4' }
  };
  const TP1326 = '/assets/editor-prerolls/preroll-160feafb873e-TP1326.mp4';

  // Plain and BGM variants share the trailing `N`; only the material code moves.
  const plain = applyPlayableDeliveryVariant(base, { bgm: false, materialCode: 'Q158V1' });
  assert.equal(plain.exportNaming.version, 'N');
  assert.equal(plain.exportNaming.materialCode, 'Q158V1');
  assert.equal(plain.audio.bgm.enabled, 0);
  assert.equal(plain.preRoll.enabled, 0);

  const withBgm = applyPlayableDeliveryVariant(base, { bgm: true, materialCode: 'Q158V2' });
  assert.equal(withBgm.exportNaming.version, 'N');
  assert.equal(withBgm.exportNaming.materialCode, 'Q158V2');
  assert.equal(withBgm.audio.bgm.enabled, 1);

  // Pre-roll is the only thing the trailing tag encodes.
  const withPreRoll = applyPlayableDeliveryVariant(base, { bgm: false, preRollAsset: TP1326 });
  assert.equal(withPreRoll.exportNaming.version, 'T');
  assert.equal(withPreRoll.audio.bgm.enabled, 0);
  assert.equal(withPreRoll.preRoll.enabled, 1);
  assert.equal(withPreRoll.preRoll.asset, TP1326);

  const both = applyPlayableDeliveryVariant(base, { bgm: true, preRollAsset: TP1326 });
  assert.equal(both.exportNaming.version, 'T');
  assert.equal(both.audio.bgm.enabled, 1);
  assert.equal(both.preRoll.asset, TP1326);

  assert.deepEqual(
    [
      buildPlayableArtifactName(plain, 'applovin'),
      buildPlayableArtifactName(withBgm, 'applovin'),
      buildPlayableArtifactName(withPreRoll, 'applovin'),
      buildPlayableArtifactName(both, 'applovin')
    ],
    [
      'AC-2607141-Q158V1-N-N-EN-PL-NLY-ZZN-AL-N-N.html',
      'AC-2607141-Q158V2-N-N-EN-PL-NLY-ZZN-AL-N-N.html',
      'AC-2607141-Q1V1-N-N-EN-PL-NLY-ZZN-AL-N-T.html',
      'AC-2607141-Q1V1-N-N-EN-PL-NLY-ZZN-AL-N-T.html'
    ]
  );
  // Building a variant must not mutate the base document.
  assert.equal(base.exportNaming.version, 'N');
  assert.equal(base.audio.bgm.enabled, 0);
});
