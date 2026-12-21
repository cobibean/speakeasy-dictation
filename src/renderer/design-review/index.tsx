import { workflowPresetSettings } from '../../shared/workflow-presets';
import { useLayoutEffect, useMemo, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import Overlay, { createEmptyRuntimeState } from '../overlay/App';
import { PixelSprite } from '../ui/PixelSprite';
import { FLIGHT_FINISH_MS } from '../overlay/flight';
import { FLIGHT_OUT_MS, FLIGHT_BACK_MS, SLIPSTREAM_LAYOUT } from '../../shared/quiet-widget-layout';
import { useReducedMotion } from '../ui/use-reduced-motion';
import { applyAppTheme } from '../ui/app-theme';
import { getPlatformSetupSteps } from '../onboarding/platform-steps';
import type { OverlayStatus, SettingsCategory, SpeakeasyAPI, SpeakeasySettings, WidgetEdge } from '../../shared/types';
import { normalizeWidgetThemeId, WIDGET_THEME_OPTIONS } from '../../shared/widget-themes';
import { isWidgetSizeId } from '../../shared/widget-sizes';
import { resolveWidgetPreferences } from '../../shared/types';
import {
  DEFAULT_WIDGET_ANIMATION, DEFAULT_WIDGET_SCALE, MAX_WIDGET_SCALE, MIN_WIDGET_SCALE,
  WIDGET_ANIMATIONS, WIDGET_SCALE_STEP
} from '../../shared/widget-animations';
import { measureRenderedContrast } from './contrast';

// This entry is bundled only for mac-staging and runs without Electron preload.
// Every effect is in memory; the native review session rejects network/media.
const query = new URLSearchParams(location.search);
const reactRoot = createRoot(document.getElementById('root')!);
let disposeInspection = () => {};
if (import.meta.hot) import.meta.hot.dispose(() => { disposeInspection(); reactRoot.unmount(); });
const setup = getPlatformSetupSteps('macos');
const surface = query.get('surface') ?? 'settings';
const onboarding = surface === 'onboarding' || surface === 'practice';
const root = document.getElementById('root')!;
const tools = document.getElementById('review-tools')!;
document.documentElement.dataset.reviewSurface = surface;
const edge = (query.get('edge') ?? 'right') as WidgetEdge;
type ReviewStatus = OverlayStatus | 'done';
const requested = onboarding ? query.get('previewStatus') : query.get('status') === 'processing' ? 'transcribing' : query.get('status');
let status = (requested ?? 'idle') as ReviewStatus;
const statusListeners = new Set<(status: OverlayStatus) => void>();
const embedded = query.get('embed') === '1';
if (embedded) document.documentElement.dataset.reviewEmbed = surface;
document.documentElement.dataset.reviewEdge = edge;
document.documentElement.dataset.reviewBackdrop = query.get('backdrop') === 'dark' ? 'dark' : 'light';
const state = createEmptyRuntimeState();
Object.assign(state, { edition: 'product', releaseChannel: 'preview',
  capabilities: { byoApiKey: false, productAuth: true, hostedUsage: true, autoUpdate: true } });
Object.assign(state.platform, { operatingSystem: 'macos', architecture: 'arm64', distribution: 'mac-direct', packaged: true });
Object.assign(state.auth, { status: query.get('auth') === 'out' ? 'signed-out' : 'signed-in', email: 'alex@example.com', message: '' });
Object.assign(state.usage, { status: 'ready', plan: 'free', remainingSuccessfulDictations: 4, hardLimitSuccessfulDictations: 5, resetAt: '2026-09-07T00:00:00Z' });
Object.assign(state.billing, { status: 'active', plan: 'free', message: 'Your current allowance is shown above.' });
Object.assign(state.updater, { status: query.get('update') === 'available' ? 'available' : 'idle', availableVersion: '0.1.35', message: 'Sample update state. No download occurs in this review.' });
if (query.get('edition') === 'oss') {
  state.edition = 'oss';
  Object.assign(state.capabilities, { byoApiKey: true, productAuth: false, hostedUsage: false, autoUpdate: false });
}
const statsParam = query.get('stats');
if (statsParam) {
  const [dictations, words] = statsParam.split(':').map(Number);
  if (Number.isFinite(dictations) && dictations > 0 && Number.isFinite(words)) {
    Object.assign(state.dictationStats, {
      totalDictations: dictations, totalWords: words,
      firstDictationAt: '2026-09-11T00:00:00Z', lastDictationAt: '2026-09-14T00:00:00Z'
    });
  }
}
Object.assign(state.diagnostics, { appName: 'speakeasy (staging)', appVersion: '0.1.34',
  edition: 'product', releaseChannel: 'preview', hotkeyMode: 'push-to-hold', microphonePermission: 'granted',
  accessibilityPermission: 'granted', signedIn: state.auth.status === 'signed-in',
  lastErrorCode: query.get('error') ?? 'none' });
if (query.get('fallback') === '1') state.diagnostics.lastCleanupOutcome = 'timeout';
const size = query.get('size');
const opacity = Number(query.get('opacity') ?? 90);
let settings: SpeakeasySettings = {
  dictationSounds: true, groqApiKey: '', productAuthEmail: 'alex@example.com', polishBeforePaste: true,
  cleanupStrength: 'minimal', hotkey: 'right-option', widgetForm: 'pill',
  ...resolveWidgetPreferences(query.get('animation'), Number(query.get('scale')), size),
  widgetSize: isWidgetSizeId(size) ? size : 'small', widgetTheme: normalizeWidgetThemeId(query.get('theme')),
  showWidgetOverFullScreenApps: true,
  widgetOpacity: Number.isFinite(opacity) ? Math.min(100, Math.max(35, opacity)) : 90, widgetPosition: { x: 0, y: 0 }
};
const listeners = new Set<(settings: SpeakeasySettings) => void>();
const noop = () => () => {};
const notice = (message: string) => { document.getElementById('review-notice')!.textContent = message; };
const sampleOnly = async () => notice('Sample action only. Nothing was sent.');
const onboardingState = () => ({
  auth: { secureStorageAvailable: true, secureStorageStatus: 'ready', signedInEmail: '',
    pendingEmail: query.get('previewAuth') === 'pending' ? 'alex@example.com' : '', pendingStatus: query.get('previewAuth') === 'pending' ? 'email_sent' : 'none',
    transactionId: '', expiresAt: '', message: 'Offline sample. No email is sent.' },
  setup: { destination: 'onboarding', earliestIncompleteStep: 2, reason: 'account-required' },
  server: null, mode: 'first-run',
  device: { microphoneStatus: 'unknown', accessibilityStatus: 'missing', operatingSystem: 'macos', hotkeyId: settings.hotkey, hotkeyVerified: false },
  canClose: false, requestedStep: null
});
window.speakeasy = new Proxy({
  designReview: true,
  getSettings: async () => ({ ...settings }),
  getRuntimeState: async () => state,
  getHostedOnboardingState: async () => onboardingState(),
  resumeHostedOnboardingAuth: async () => onboardingState(),
  completeOnboardingWelcome: async () => onboardingState(),
  advanceHostedOnboarding: async () => onboardingState(),
  acceptHostedProcessingConsent: async () => onboardingState(),
  setOnboardingHotkeyMode: async () => {},
  reportMicrophoneStatus: async () => {},
  requestMicrophoneAccess: async () => {
    notice('The microphone is off. Use the Microphone menu to preview permission states.');
    throw new Error('Offline preview');
  },
  setSettings: async (key: keyof SpeakeasySettings, value: never) => {
    if ((document.getElementById('fail-save') as HTMLInputElement)?.checked) throw Error('Simulated save failure');
    settings = { ...settings, [key]: value };
    if (key === 'widgetAnimation' || key === 'widgetScale') {
      const params = new URLSearchParams(location.search);
      params.set(key === 'widgetAnimation' ? 'animation' : 'scale', String(value));
      history.replaceState({}, '', '?' + params);
    }
    listeners.forEach(fn => fn({ ...settings }));
  },
  applyWorkflowPreset: async (id: string) => {
    if ((document.getElementById('fail-save') as HTMLInputElement)?.checked) throw Error('Simulated save failure');
    settings = { ...settings, ...workflowPresetSettings(id) };
    listeners.forEach(fn => fn({ ...settings }));
  },
  onSettingsChanged: (callback: (settings: SpeakeasySettings) => void) => {
    listeners.add(callback); return () => listeners.delete(callback);
  },
  onOverlayAttachmentChanged: (callback: (value: { edge: WidgetEdge; offset: number }) => void) => {
    queueMicrotask(() => callback({ edge, offset: .42 })); return () => {};
  },
  onStatusUpdate: (callback: (value: OverlayStatus) => void) => {
    statusListeners.add(callback);
    queueMicrotask(() => callback(status === 'done' ? 'idle' : status)); return () => { statusListeners.delete(callback); };
  },
  onOpenPanel: (callback: (category?: SettingsCategory) => void) => {
    const category = query.get('category');
    if (surface === 'settings') queueMicrotask(() => callback(
      category === 'help' || category === 'appearance' || category === 'account' ? category : undefined
    ));
    const openHelp = () => callback('help');
    window.addEventListener('review-open-help', openHelp);
    return () => window.removeEventListener('review-open-help', openHelp);
  },
  setOverlayLayout: async (layout: { width: number; height: number }) => {
    sizeRoot(layout);
  },
  quitApp: sampleOnly,
  debugLog: () => {},
}, {
  get(target, key) {
    if (key in target) return Reflect.get(target, key);
    return String(key).startsWith('on') ? noop : sampleOnly;
  }
}) as unknown as SpeakeasyAPI;

function sizeRoot({ width, height }: { width: number; height: number }) {
  root.style.width = width + 'px';
  root.style.height = height + 'px';
}

function SampleFlight({ status }: { status: 'listening' | 'transcribing' | 'polishing' | 'done' }) {
  // Supply a synthetic syllable envelope only when the production painter
  // requests a frame. No audio graph, capture events or extra animation loop.
  const signal = useMemo(() => {
    const began = performance.now();
    return {
      get current() {
        const t = (performance.now() - began) / 1000;
        const beat = t % 3.8;
        const pause = (beat > 1.1 && beat < 1.5) || beat > 3.1;
        return {
          level: pause ? 0 : (0.53 + 0.24 * Math.cos(t * 5)) * (0.61 + 0.39 * Math.sin(t * 16)),
          pitch: 0.46 + 0.26 * Math.sin(t * 4.4)
        };
      }
    };
  }, []);
  const contrast = settings.widgetTheme === 'high-contrast';
  const reducedMotion = useReducedMotion() || contrast;
  const artStyle = {
    '--dock-x': '0px', '--dock-y': '0px',
    '--out-duration': FLIGHT_OUT_MS + 'ms', '--back-duration': FLIGHT_BACK_MS + 'ms',
    opacity: contrast ? 1 : settings.widgetOpacity / 100
  } as CSSProperties;
  const phase = status === 'listening' ? 'hold' : status === 'done' ? 'done' : 'processing';
  useLayoutEffect(() => {
    sizeRoot(SLIPSTREAM_LAYOUT);
    applyAppTheme(settings.widgetTheme);
    if (phase === 'done') {
      const timer = window.setTimeout(() => showStatus('idle'), FLIGHT_FINISH_MS);
      return () => clearTimeout(timer);
    }
  }, [phase]);
  return (
    <div className="hud-root" data-widget-size={settings.widgetSize}>
      <div className="hud-stage">
        <div className="slipstream-flight" data-phase={phase} data-returning={phase !== 'hold'} data-reduced={reducedMotion}>
          <div className="pixel-flight-art" style={artStyle}>
            <PixelSprite pose={phase} animation={settings.widgetAnimation ?? DEFAULT_WIDGET_ANIMATION}
              scale={1.5 * (settings.widgetScale ?? DEFAULT_WIDGET_SCALE) / 100} signal={signal} reducedMotion={reducedMotion} />
          </div>
          {phase === 'processing' && <span className="slipstream-progress">{status === 'polishing' ? 'Polishing' : 'Transcribing'}</span>}
        </div>
      </div>
    </div>
  );
}

let replay: number | undefined;
let flightId = 0;
function showStatus(next: ReviewStatus) {
  clearTimeout(replay);
  status = next;
  if (surface === 'widget' && !embedded) {
    const params = new URLSearchParams(location.search);
    params.set('status', next);
    history.replaceState({}, '', '?' + params);
  }
  const picker = tools.querySelector<HTMLSelectElement>('select[aria-label="Status"]');
  if (picker) picker.value = next;
  if (surface === 'widget' && (next === 'listening' || next === 'transcribing' || next === 'polishing' || next === 'done')) {
    if (next === 'listening') flightId++;
    reactRoot.render(<SampleFlight key={flightId} status={next} />);
    return;
  }
  reactRoot.render(<Overlay />);
  statusListeners.forEach(listener => listener(next === 'done' ? 'idle' : next));
}

function picker(label: string, key: string, options: string[][], selected: string) {
  const item = document.createElement('label'); item.textContent = label + ' ';
  const select = document.createElement('select'); select.setAttribute('aria-label', label);
  for (const [value, text] of options) select.add(new Option(text, value, false, selected === value));
  select.onchange = () => {
    const params = new URLSearchParams(location.search);
    params.set(key, select.value);
    params.set('previewPlatform', 'macos');
    if (key === 'surface') {
      if (select.value === 'practice') params.set('previewStep', String(setup.nativePasteProof));
      if (select.value === 'onboarding') params.set('previewStep', '1');
    }
    if (key === 'previewStep') params.set('surface', 'onboarding');
    if (key === 'previewStatus' && select.value !== 'idle') params.delete('previewPractice');
    if (key === 'previewPractice') {
      params.set('previewStep', String(setup.nativePasteProof));
      params.delete('previewStatus');
    }
    if (key === 'status') {
      history.replaceState({}, '', '?' + params);
      showStatus(select.value as ReviewStatus);
    } else {
      location.search = params.toString();
    }
  };
  item.append(select); tools.append(item);
}

tools.innerHTML = '<header><strong>Offline design review</strong><span id="review-notice" role="status">Sample data only. Microphone and network are off.</span></header>';
const inspect = document.createElement('button');
inspect.textContent = 'Inspect layout';
inspect.onclick = async () => {
  await document.fonts.ready;
  const visible = (element: HTMLElement) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
  const details = [...document.querySelectorAll<HTMLElement>('#root .spine-settings-trigger, #root .spine-status-label, #root .hud-control-title, #root .hud-control-caption, #root .hud-save-button, #root .chapter-rail li, #root .primary-button, #root .slipstream-flight canvas, #root .slipstream-progress')]
    .filter(visible).map(el => ({ text: el.textContent?.trim() || el.getAttribute('aria-label'),
      width: Math.round(el.getBoundingClientRect().width), height: Math.round(el.getBoundingClientRect().height),
      font: getComputedStyle(el).fontFamily, px: getComputedStyle(el).fontSize, color: getComputedStyle(el).color,
      background: getComputedStyle(el).backgroundColor }));
  let output = document.getElementById('layout-report');
  if (!output) { output = document.createElement('pre'); output.id = 'layout-report'; document.getElementById('review-tools')!.append(output); }
  output.textContent = JSON.stringify({ viewport: [innerWidth, innerHeight], dpr: devicePixelRatio, details }, null, 2);
  inspect.textContent = 'Refresh layout inspection';
};
tools.querySelector('header')!.append(inspect);
picker('Surface', 'surface', [['settings', 'Settings'], ['widget', 'Widget'], ['onboarding', 'Onboarding'], ['practice', 'Practice']], surface);
if (surface !== 'settings') {
  picker('Animation', 'animation', WIDGET_ANIMATIONS.map(x => [x.id, x.name]), settings.widgetAnimation ?? DEFAULT_WIDGET_ANIMATION);
  const scales = Array.from({ length: 1 + (MAX_WIDGET_SCALE - MIN_WIDGET_SCALE) / WIDGET_SCALE_STEP }, (_, index) => {
    const scale = MIN_WIDGET_SCALE + WIDGET_SCALE_STEP * index;
    return [String(scale), scale + '%'];
  });
  picker('Size', 'scale', scales, String(settings.widgetScale));
}
if (onboarding) {
  const steps = ['Welcome', 'Account', 'Privacy', 'Microphone', 'Accessibility', 'Shortcut',
    'Test shortcut', 'Practice guide', 'Practice', 'Plan', 'Ready'];
  const step = surface === 'practice' ? setup.nativePasteProof : Number(query.get('previewStep'));
  query.set('previewStep', Number.isInteger(step) && step > 0 && step <= setup.ready ? String(step) : '1');
  query.set('previewPlatform', 'macos');
  history.replaceState({}, '', '?' + query);
  picker('Setup step', 'previewStep', steps.map((title, i) => [String(i+1), String(i+1) + ' · ' + title]), query.get('previewStep')!);
  picker('Practice', 'previewPractice', [['', 'Empty'], ['confirmed', 'Complete'], ['pending', 'Pending']], query.get('previewPractice') ?? '');
  if (step === setup.nativePasteProof) {
    picker('Voice', 'previewStatus', [['idle', 'Idle'], ['listening', 'Listening'], ['transcribing', 'Transcribing'], ['polishing', 'Polishing']], query.get('previewStatus') ?? 'idle');
  }
  picker('Microphone', 'previewMic', [['unknown', 'Not requested'], ['granted', 'Granted'], ['denied', 'Denied'], ['unavailable', 'Unavailable']], query.get('previewMic') ?? 'unknown');
  if (step !== setup.nativePasteProof) picker('Auth', 'previewAuth', [['', 'Signed out'], ['pending', 'Link sent'], ['failed', 'Failed'], ['storage-error', 'Storage unavailable']], query.get('previewAuth') ?? '');
  await import('../onboarding/styles.css');
  const { default: App } = await import('../onboarding/App');
  reactRoot.render(<App />);
} else {
  picker('Edge', 'edge', [['right', 'Right'], ['left', 'Left'], ['top', 'Top']], edge);
  const statuses = ['idle', 'listening', 'transcribing', 'polishing', ...(surface === 'widget' ? ['done'] : []), 'microphone-denied', 'microphone-unavailable', 'error'];
  picker('Status', 'status', statuses.map(x => [x, x]), status);
  if (surface === 'widget') {
    const play = document.createElement('button');
    play.className = 'review-play';
    play.textContent = 'Play dictation';
    play.onclick = () => {
      showStatus('listening');
      replay = window.setTimeout(() => {
        showStatus('transcribing');
        replay = window.setTimeout(() => showStatus('done'), 1100);
      }, 3200);
    };
    tools.append(play);
  } else {
    const label = document.createElement('label'); label.innerHTML = '<input id="fail-save" type="checkbox"> Simulate save failure';
    tools.querySelector('header')!.append(label);
  }
  picker('Account', 'auth', [['in', 'Signed in'], ['out', 'Signed out']], query.get('auth') ?? 'in');
  picker('Theme', 'theme', WIDGET_THEME_OPTIONS.map(x => [x.id, x.label]), settings.widgetTheme);
  await import('../overlay/styles.css');
  showStatus(status);
}
await import('./review.css');

// Inspect the actual mounted renderer. No duplicated runtime palette lives here.
// The lab receives resolved colors after React applies settings and CSS settles.
if (embedded && parent !== window && document.documentElement) {
  let lastReport = '';
  const report = () => {
    const root = document.querySelector<HTMLElement>('.hud-root');
    if (!root) return;
    const css = getComputedStyle(root);
    const color = (selector: string, property: 'color' | 'backgroundColor') => {
      const element = document.querySelector(selector);
      return element ? getComputedStyle(element)[property] : null;
    };
    const data = {
      type: 'speakeasy-theme-report', theme: document.documentElement.dataset.widgetTheme,
      background: css.getPropertyValue('--theme-surface').trim(), foreground: css.getPropertyValue('--theme-text').trim(),
      accent: css.getPropertyValue('--spine-widget-accent').trim(),
      bookmark: color('.spine-bookmark', 'backgroundColor'),
      settingsBackground: color('.spine-settings-sheet', 'backgroundColor'),
      settingsText: color('.quiet-settings', 'color'),
      captionBackground: color('.spine-status-label', 'backgroundColor'),
      captionText: color('.spine-status-label', 'color'),
      statusText: document.querySelector('.spine-status-label')?.textContent || status,
      pip: color('.spine-state-pip', 'backgroundColor'),
      status: document.querySelector('.cursor-spine-widget')?.getAttribute('data-status'),
      contrast: measureRenderedContrast()
    };
    const serialized = JSON.stringify(data);
    if (serialized !== lastReport) { lastReport = serialized; parent.postMessage(data, location.origin); }
  };
  let scheduled = false;
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; report(); });
  });
  observer.observe(document.documentElement, { attributes: true, childList: true, subtree: true });
  // A theme switch can transition control colors after the DOM mutation report.
  // Refresh once those colors settle instead of leaving intermediate ratios visible.
  document.addEventListener('transitionend', report);
  document.addEventListener('transitioncancel', report);
  disposeInspection = () => {
    observer.disconnect();
    document.removeEventListener('transitionend', report);
    document.removeEventListener('transitioncancel', report);
  };
  await document.fonts.ready;
  requestAnimationFrame(report);
}
