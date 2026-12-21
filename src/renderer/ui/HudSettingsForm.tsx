import { prepareSupportSubmission } from './settings-draft';
import { PixelSprite } from './PixelSprite';
import ThemePreview from './ThemePreview';
import { useReducedMotion } from './use-reduced-motion';
import { useAuthResendCooldown } from '../use-auth-resend-cooldown';
import { ArrowDownIcon, CheckIcon, ReloadIcon } from '@radix-ui/react-icons';
import { useLayoutEffect, useRef, useState, type JSX } from 'react';
import type {
  CleanupStrength,
  ProductSupportCategory,
  SpeakeasyRuntimeState,
  UsageState
} from '../../shared/types';
import { getHotkeyOptionsForPlatform } from '../../shared/hotkeys';
import {
  MAX_WIDGET_SCALE,
  MIN_WIDGET_SCALE,
  WIDGET_ANIMATIONS,
  WIDGET_SCALE_STEP,
  type WidgetAnimation
} from '../../shared/widget-animations';
import { WIDGET_THEME_OPTIONS, type WidgetTheme } from '../../shared/widget-themes';
import {
  BILLING_CATALOG,
  formatBillingDate,
  formatUsageRemaining,
  formatUsageReset
} from '../../shared/billing-presentation';
import {
  estimateTypingMinutes,
  formatShareText
} from '../../shared/dictation-stats';

import { WORKFLOW_PRESETS } from '../../shared/workflow-presets';
import type { SettingsCategory } from '../../shared/types';
import './slipstream-settings.css';

const categoryIcons: Record<SettingsCategory, JSX.Element> = {
  dictation: <><rect x="9" y="2.5" width="6" height="12" rx="3" /><path d="M5 10.5a7 7 0 0 0 14 0M12 18v3.5M9 21.5h6" /></>,
  appearance: <><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2.3m0 15.4V22M2 12h2.3m15.4 0H22M5 5l1.7 1.7m10.6 10.6L19 19M5 19l1.7-1.7M17.3 6.7 19 5" /></>,
  account: <><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M2 10h20M6 15h4" /></>,
  help: <><circle cx="12" cy="12" r="9.4" /><circle cx="12" cy="12" r="4" /><path d="m5.4 5.4 3.8 3.8m5.6 5.6 3.8 3.8m0-13.2-3.8 3.8m-5.6 5.6-3.8 3.8" /></>
};

function PaperHills() {
  return (
    <svg className="settings-hills" viewBox="0 0 184 116" aria-hidden="true">
      <circle cx="125" cy="39" r="21" fill="var(--flight-gold)" />
      <g fill="var(--flight-paper)">
        <path d="M12 27a7 7 0 0 1 7-5 12 12 0 0 1 23 1 6 6 0 0 1 6 4Z" />
        <path d="M136 48a6 6 0 0 1 6-4 8 8 0 0 1 15-1 5 5 0 0 1 7 5Z" />
      </g>
      <path fill="var(--flight-sky)" fillOpacity=".27" d="M0 76 35 55l12 11 39-29 20 21 12-5 26 19 40-28v72H0Z" />
      <path fill="var(--flight-paper)" d="m63 54 23-17 20 21-17-8-5 4-4-5Z" />
      <path fill="var(--flight-sky)" fillOpacity=".63" d="M0 82 50 42l56 41 22-9 56 19v23H0Z" />
      <path fill="var(--flight-sky)" d="m0 82 50-40-21 47L0 99Z" />
      <path fill="var(--flight-paper)" d="m31 57 19-15 23 17-17-6-4 5-6-4-6 6-1-5Z" />
      <path fill="var(--flight-ink)" fillOpacity=".7" d="m184 53-29 21-11-4-45 24-33 22h118Z" />
      <path fill="var(--flight-sky)" d="M0 69q48 10 116 47H0Z" />
      <path fill="var(--flight-ink)" d="M0 85 35 95l5-19 6 22 7 2 4-13 4 15 21 6 19-5 5-14 4 12 7-2 7-24 6 20 21-7 4-14 5 11 24-7v38H0Z" />
      <path fill="var(--flight-paper)" d="m80 104 18-6 6-9 11 7-16 5 23-2-33 8 22 9H63l22-8Z" />
    </svg>
  );
}

interface HudSettingsFormProps {
  categoryRequest?: { category: SettingsCategory };
  apiKey: string;
  productAuthEmail: string;
  hasApiKey: boolean;
  dictationSounds: boolean;
  onDictationSoundsChange: (enabled: boolean) => Promise<void>;
  polishBeforePaste: boolean;
  cleanupStrength: CleanupStrength;
  hotkey: string;
  widgetAnimation: WidgetAnimation;
  widgetScale: number;
  widgetTheme: WidgetTheme;
  widgetOpacity: number;
  showWidgetOverFullScreenApps: boolean;
  status: 'idle' | 'saving' | 'saved' | 'error';
  isDirty: boolean;
  runtimeState: SpeakeasyRuntimeState;
  authBusy: boolean;
  onApiKeyChange: (value: string) => void;
  onProductAuthEmailChange: (value: string) => void;
  onPolishBeforePasteChange: (value: boolean) => void;
  onCleanupStrengthChange: (value: CleanupStrength) => void;
  onHotkeyChange: (value: string) => void;
  onWidgetAnimationChange: (value: WidgetAnimation) => Promise<void>;
  onWidgetScaleChange: (value: number) => Promise<void>;
  onWidgetThemeChange: (value: WidgetTheme) => void;
  onFullScreenVisibilityChange: (value: boolean) => Promise<void>;
  onWidgetOpacityChange: (value: number) => void;
  onSave: () => Promise<void> | void;
  onRequestMagicLink: () => Promise<void> | void;
  onSignOut: () => Promise<void> | void;
  canRestartForUpdate?: () => boolean;
  onCheckForUpdates: () => Promise<void> | void;
  onQuit: () => void;
}

function WidgetPicker({
  widgetAnimation, widgetScale, widgetTheme, onWidgetAnimationChange, onWidgetScaleChange
}: Pick<HudSettingsFormProps, 'widgetAnimation' | 'widgetScale' | 'widgetTheme' |
  'onWidgetAnimationChange' | 'onWidgetScaleChange'>) {
  const reducedMotion = useReducedMotion();
  const still = reducedMotion || widgetTheme === 'high-contrast';
  const [replay, setReplay] = useState(0);
  const selected = WIDGET_ANIMATIONS.find(option => option.id === widgetAnimation)!;

  // Dragging and held keys resize only this preview. Save once at the end
  // of the gesture, or directly for an assistive range change.
  const [draftScale, setDraftScale] = useState<number | null>(null);
  const adjusting = useRef(false);
  const scale = draftScale ?? widgetScale;
  const finishResize = (value: number | null) => {
    adjusting.current = false;
    setDraftScale(null);
    if (value !== null && value !== widgetScale) void onWidgetScaleChange(value);
  };

  return (
    <div className="settings-picker no-drag">
      <p className="hud-control-caption" id="widget-animation-description">
        {still ? 'Motion is off. Choose a still image for your widget.' : 'Choose how your widget reacts to your voice.'} Saved immediately.
      </p>
      <div className="settings-picker-preview">
        <button type="button" className="settings-picker-replay" disabled={still}
          aria-label={still ? `${selected.name} preview` : `Replay ${selected.name} animation`}
          onClick={() => setReplay(count => count + 1)}>
          <span className="settings-picker-sprite" aria-hidden="true">
            <PixelSprite key={`${widgetAnimation}-${replay}`} animation={widgetAnimation}
              scale={1.5 * scale / 100} pose={still ? 'listening' : 'preview'} reducedMotion={still} />
          </span>
          <span>
            <strong>{selected.name}</strong>
            {still ? 'Still preview' : <><ReloadIcon aria-hidden="true" /> Replay</>}
          </span>
        </button>
        <div className="settings-picker-scale">
          <div className="hud-opacity-heading">
            <label htmlFor="speakeasy-widget-scale" className="hud-control-title">Widget size</label>
            <output htmlFor="speakeasy-widget-scale">{scale}%</output>
          </div>
          <input type="range" className="hud-opacity-control" id="speakeasy-widget-scale" aria-label="Widget size"
            min={MIN_WIDGET_SCALE} max={MAX_WIDGET_SCALE} step={WIDGET_SCALE_STEP} value={scale}
            aria-valuetext={`${scale}%`}
            onPointerDown={() => { adjusting.current = true; }}
            onKeyDown={() => { adjusting.current = true; }}
            onChange={event => {
              const next = event.currentTarget.valueAsNumber;
              if (adjusting.current) setDraftScale(next);
              else finishResize(next);
            }}
            onPointerUp={() => finishResize(draftScale)}
            onPointerCancel={() => finishResize(null)}
            onKeyUp={() => finishResize(draftScale)}
            onBlur={() => finishResize(draftScale)}
          />
        </div>
      </div>
      <div className="settings-picker-grid" role="radiogroup" aria-label="Widget animation"
        aria-describedby="widget-animation-description"
        onKeyDown={event => {
          if (event.altKey || event.ctrlKey || event.metaKey) return;
          const radios = Array.from(event.currentTarget.querySelectorAll('input'));
          const index = radios.indexOf(event.target as HTMLInputElement);
          const columns = Number(getComputedStyle(event.currentTarget).getPropertyValue('--columns'));
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? radios.length - 1
            : event.key === 'ArrowUp' ? index - columns
            : event.key === 'ArrowDown' ? index + columns : null;
          if (next === null) return;
          event.preventDefault();
          const radio = radios[(next + radios.length) % radios.length];
          radio.focus();
          radio.click();
        }}>
        {WIDGET_ANIMATIONS.map(option => (
          <label key={option.id} className="settings-picker-option" title={option.description}>
            <input type="radio" name="widget-animation" checked={widgetAnimation === option.id}
              value={option.id} onChange={() => void onWidgetAnimationChange(option.id)} />
            <PixelSprite animation={option.id} pose="listening" />
            <span>{option.name}</span>
            {widgetAnimation === option.id && <CheckIcon className="settings-picker-check" aria-hidden="true" />}
          </label>
        ))}
      </div>
    </div>
  );
}

const getUsageLabel = (usageState: UsageState): string => {
  if (usageState.status === 'disabled') {
    return 'Unavailable';
  }

  const label = formatUsageRemaining(usageState);
  return label === 'Usage pending' ? usageState.message || 'Pending' : label;
};

const HudSettingsForm = ({
  categoryRequest,
  apiKey,
  productAuthEmail,
  hasApiKey,
  dictationSounds,
  onDictationSoundsChange,
  polishBeforePaste,
  cleanupStrength,
  hotkey,
  widgetAnimation,
  widgetScale,
  widgetTheme,
  widgetOpacity,
  showWidgetOverFullScreenApps,
  status,
  isDirty,
  runtimeState,
  authBusy,
  onApiKeyChange,
  onProductAuthEmailChange,
  onPolishBeforePasteChange,
  onCleanupStrengthChange,
  onHotkeyChange,
  onWidgetAnimationChange,
  onWidgetScaleChange,
  onWidgetThemeChange,
  onWidgetOpacityChange,
  onFullScreenVisibilityChange,
  onSave,
  onRequestMagicLink,
  onSignOut,
  canRestartForUpdate = () => true,
  onCheckForUpdates,
  onQuit
}: HudSettingsFormProps): JSX.Element => {
  const { capabilities, auth, usage, billing, updater, diagnostics, accountLifecycle } = runtimeState;
  const resendSeconds = useAuthResendCooldown(auth.resendAvailableAt);
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingError, setBillingError] = useState('');
  const openCheckout = async (plan: 'standard' | 'pro') => {
    if (billingBusy) return;
    setBillingBusy(true);
    setBillingError('');
    try { await window.speakeasy?.openCheckout(plan); }
    catch { setBillingError('Checkout could not open. Please try again.'); }
    finally { setBillingBusy(false); }
  };
  const [category, setCategory] = useState<SettingsCategory>(categoryRequest?.category ?? 'dictation');
  const keyPreview = window.speakeasy?.designReview === true;
  const [showApiKey, setShowApiKey] = useState(false);
  const paneRef = useRef<HTMLDivElement>(null);
  const displayRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (categoryRequest) setCategory(categoryRequest.category);
  }, [categoryRequest]);
  useLayoutEffect(() => {
    setShowApiKey(false);
    paneRef.current?.scrollTo({ top: 0 });
  }, [category]);
  const [soundsBusy, setSoundsBusy] = useState(false);
  const [fullScreenBusy, setFullScreenBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const runImmediateChange = async (action: () => void | Promise<void>) => {
    setSaveError('');
    try { await action(); } catch { setSaveError('Could not save that setting. Try again.'); }
  };
  const [supportCategory, setSupportCategory] = useState<ProductSupportCategory>('access');
  const supportRef = useRef<HTMLDetailsElement>(null);
  const [supportMessage, setSupportMessage] = useState('');
  const [dictatedContent, setDictatedContent] = useState('');
  const [attachDictatedContent, setAttachDictatedContent] = useState(false);
  const [attachmentWarningAccepted, setAttachmentWarningAccepted] = useState(false);
  const [supportReceipt, setSupportReceipt] = useState<{ ticketId: string; submittedAt: string; status: string } | null>(null);
  const [supportStatuses, setSupportStatuses] = useState<Array<{ ticketId: string; submittedAt: string; status: string }>>([]);
  const [supportBusy, setSupportBusy] = useState(false);
  const [supportError, setSupportError] = useState('');
  const [exportBusy, setExportBusy] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const exportBundle = async (): Promise<void> => {
    setExportBusy(true);
    setExportStatus('');
    try {
      if (!window.speakeasy) throw new Error('Desktop bridge unavailable');
      const saved = await window.speakeasy.exportSupportEvidence();
      setExportStatus(saved ? 'Support bundle saved. Share the JSON file with your support agent.' : 'Export canceled.');
    } catch { setExportStatus('Could not save the support bundle. Try another location.'); }
    finally { setExportBusy(false); }
  };
  const [actionMessage, setActionMessage] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [deletionReceipt, setDeletionReceipt] = useState('');
  const [deletionBusy, setDeletionBusy] = useState(false);
  const hotkeyOptions = getHotkeyOptionsForPlatform(
    runtimeState.platform.operatingSystem
  );
  const binding = hotkeyOptions.find(option => option.id === hotkey);
  const preset = WORKFLOW_PRESETS.find(option => polishBeforePaste && option.strength === cleanupStrength);
  const categories: [SettingsCategory, string][] = [
    ['dictation', 'Dictation'], ['appearance', 'Appearance'],
    ['account', runtimeState.edition === 'oss' ? 'Groq API key' : 'Account & billing'],
    ['help', updater.status === 'downloaded' ? 'Help & updates • Ready' : 'Help & updates']
  ];
  const save = async () => {
    if (!isDirty || status === 'saving') return;
    setSaveError('');
    try { await onSave(); } catch { setSaveError('Could not save. Your edits are still here.'); }
  };
  const recoveryStep = diagnostics.lastErrorCode === 'auth-required'
    ? 2
    : diagnostics.lastErrorCode === 'consent-required'
      ? 3
      : diagnostics.lastErrorCode === 'microphone-denied' ||
          diagnostics.lastErrorCode === 'microphone-unavailable'
        ? 4
        : diagnostics.lastErrorCode === 'hotkey-unavailable' ||
            diagnostics.lastErrorCode === 'accessibility-required'
          ? 5
          : diagnostics.lastErrorCode === 'paste-failed' ||
              diagnostics.lastErrorCode === 'paste-clipboard-only'
            ? 8
          : null;

  const clearAttachment = () => {
    setDictatedContent('');
    setAttachDictatedContent(false);
    setAttachmentWarningAccepted(false);
  };

  const changeSupportCategory = (next: ProductSupportCategory) => {
    clearAttachment();
    setSupportCategory(next);
  };

  const submission = prepareSupportSubmission({
    category: supportCategory,
    message: supportMessage,
    dictatedContent,
    attachDictatedContent,
    attachmentWarningAccepted
  });

  const submitSupport = async (): Promise<void> => {
    if (!submission) return;
    setSupportBusy(true);
    setSupportError('');
    try {
      const receipt = await window.speakeasy?.submitSupportRequest(submission);
      if (receipt) {
        setSupportReceipt(receipt);
        setSupportMessage('');
        clearAttachment();
      }
    } catch (error) {
      setSupportError(error instanceof Error ? error.message : 'Support request failed.');
    } finally {
      setSupportBusy(false);
    }
  };

  const loadSupportStatuses = async (): Promise<void> => {
    setSupportBusy(true);
    setSupportError('');
    try {
      setSupportStatuses(await window.speakeasy?.getSupportTicketStatuses() ?? []);
    } catch (error) {
      setSupportError(error instanceof Error ? error.message : 'Support status could not be loaded.');
    } finally {
      setSupportBusy(false);
    }
  };

  const deleteAccount = async (): Promise<void> => {
    if (confirmation !== 'DELETE') return;
    setDeletionBusy(true);
    setActionMessage('');
    try {
      const result = await window.speakeasy?.deleteProductAccount(confirmation);
      if (result) setDeletionReceipt(result.receipt);
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : 'Account deletion could not be completed.');
    } finally {
      setDeletionBusy(false);
    }
  };

  const retryDeletion = async (): Promise<void> => {
    setDeletionBusy(true);
    setActionMessage('');
    try {
      const result = await window.speakeasy?.retryProductAccountDeletion();
      if (result) setDeletionReceipt(result.receipt);
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : 'Deletion cleanup is still pending.');
    } finally {
      setDeletionBusy(false);
    }
  };

  return (
    <div className="hud-panel-content quiet-settings no-drag slipstream-settings">
      <div className="settings-index">
        <nav className="quiet-settings-nav" aria-label="Settings categories">
          {categories.map(([id, label], index) => (
            <button type="button" key={id} data-settings-category={id}
              aria-current={category === id ? 'page' : undefined} aria-controls="settings-fields"
              onClick={() => setCategory(id)}
              onKeyDown={event => {
                const count = categories.length;
                const target = event.key === 'ArrowDown' ? (index + 1) % count
                  : event.key === 'ArrowUp' ? (index + count - 1) % count
                  : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : null;
                if (target === null || event.altKey || event.ctrlKey || event.metaKey) return;
                event.preventDefault();
                setCategory(categories[target][0]);
                event.currentTarget.parentElement?.querySelectorAll('button')[target]?.focus();
              }}>
              <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                {id === 'account' && runtimeState.edition === 'oss'
                  ? <><path d="M10 10a6 6 0 1 1 4 4l-3 3H8v3H4v-4Z" /><circle cx="16" cy="8" r="1" /></>
                  : categoryIcons[id]}
              </svg>
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="settings-landscape">
          {binding && diagnostics.hotkeyMode !== 'unavailable' && (
            <div className="settings-reminder">
              <kbd key={hotkey}>{binding.label}</kbd>
              <span>{diagnostics.hotkeyMode === 'toggle' ? 'Press to start or stop' : 'Hold to dictate'}</span>
            </div>
          )}
          <PaperHills />
        </div>
      </div>
      <div ref={paneRef} id="settings-fields" className="quiet-settings-pane" inert={status === 'saving'}>
      {capabilities.byoApiKey ? (
        <section className="hud-section settings-key" hidden={category !== 'account'}>
          <div className="hud-section-header">
            <div>
              <h2 className="hud-section-title">Groq API key</h2>
            </div>
            <div
              className={`hud-badge hud-technical-label ${hasApiKey ? 'hud-badge-ready' : 'hud-badge-missing'}`}
            >
              {hasApiKey ? 'Loaded' : 'Missing'}
            </div>
          </div>

          <p className="hud-control-caption" id="settings-key-guide">
            {keyPreview ? 'Key entry is disabled in this preview.' : <>Paste your key, then choose <strong>Save changes</strong>.</>} Groq uses this key to transcribe your speech.
          </p>
          <form className="hud-input-row" onSubmit={event => { event.preventDefault(); void save(); }}>
            <input
              id="speakeasy-groq-api-key"
              aria-label="Groq API key"
              aria-describedby="settings-key-guide"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              type={showApiKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(event) => onApiKeyChange(event.target.value)}
              className="hud-input no-drag"
              disabled={keyPreview}
              placeholder={keyPreview ? 'Unavailable in preview' : 'gsk_...'}
            />
            <button type="button" aria-controls="speakeasy-groq-api-key" disabled={keyPreview} onClick={() => setShowApiKey(value => !value)} className="hud-inline-button no-drag">
              {showApiKey ? 'Hide' : 'Show'}
            </button>
          </form>

          {runtimeState.edition === 'oss' ? (
            <div className="hud-static-card">
              <div className="hud-control-title">Prefer not to manage a key?</div>
              <div className="hud-control-caption hud-body-copy">
                The hosted speakeasy. signs in with email — 5 free dictations a week, or $5/month for 12 hours. Same transcription and Polish.
              </div>
              <button
                type="button"
                className="hud-inline-button no-drag"
                onClick={() => void window.speakeasy?.openExternal('https://speakeasywords.com/pricing?utm_source=oss-app&utm_medium=settings')}
              >
                Get the hosted app
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {capabilities.productAuth ? (
        <section className="hud-section settings-account" hidden={category !== 'account'}>
          <div className="hud-section-header">
            <div>
              <h2 className="hud-section-title">Your account</h2>
            </div>
            <div
              className={`hud-badge hud-technical-label ${
                auth.status === 'signed-in' ? 'hud-badge-ready' : auth.status === 'error' ? 'hud-badge-missing' : 'hud-badge-pending'
              }`}
            >
              {auth.status === 'signed-in' ? 'Signed in' : auth.status === 'link-sent' ? 'Link sent' : 'Sign In Required'}
            </div>
          </div>

          {auth.status === 'signed-in' ? (
            <div className="quiet-account-identity">
              <strong>{auth.email || productAuthEmail || 'Account email unavailable'}</strong>
              <p className="hud-control-caption">{auth.message}</p>
            </div>
          ) : <form className="hud-field no-drag" onSubmit={(event) => {
            event.preventDefault();
            if (authBusy || resendSeconds > 0) return;
            void runImmediateChange(onRequestMagicLink);
          }}>
            <div className="hud-control-title">Email</div>
            <div className="hud-control-caption hud-body-copy">{auth.message}</div>
            <div className="hud-input-row">
              <input
                id="speakeasy-account-email"
                aria-label="Account email"
                type="email"
                value={productAuthEmail}
                onChange={(event) => onProductAuthEmailChange(event.target.value)}
                className="hud-input no-drag"
                placeholder="name@example.com"
              />
              <button
                type="submit"
                className="hud-inline-button no-drag"
                disabled={authBusy || resendSeconds > 0 || !productAuthEmail.trim()}
              >
                {authBusy ? 'Sending…' : 'Send sign-in link'}
              </button>
            </div>
            {resendSeconds > 0 ? (
              <div className="hud-control-caption hud-body-copy" role="timer" aria-label="Sign-in resend countdown">
                Send another link in {resendSeconds}s
              </div>
            ) : null}
          </form>}

          <div className="settings-ledger" hidden={auth.status !== 'signed-in'}>
          <div className="hud-static-card">
            <div className="hud-control-title">Usage</div>
            <div className="hud-control-caption hud-body-copy">{getUsageLabel(usage)}</div>
            <div className="hud-control-caption hud-body-copy">{formatUsageReset(usage.resetAt)}</div>
          </div>

          <div className="hud-static-card" role="status" aria-live="polite">
            <div className="hud-control-title">
              {billing.plan === 'free' ? 'Free plan' : `${billing.plan === 'pro' ? 'Pro' : 'Standard'} plan`}
              {billing.cancelAtPeriodEnd && billing.currentPeriodEnd
                ? ` · Cancels ${formatBillingDate(billing.currentPeriodEnd)}`
                : ''}
            </div>
            <div className="hud-control-caption hud-body-copy">
              {billing.status === 'confirming'
                ? 'Confirming your plan…'
                : billing.status === 'payment_issue'
                  ? 'Payment issue. Your confirmed paid access remains available during Stripe recovery.'
                  : billing.message}
            </div>
            {(billing.status === 'confirming' || billing.status === 'payment_issue') ? (
              <button
                type="button"
                onClick={() => void window.speakeasy?.refreshBilling()}
                className="hud-inline-button hud-inline-button-accent no-drag"
              >
                Check again
              </button>
            ) : null}
          </div>
          </div>

          <div className="hud-inline-actions" hidden={auth.status !== 'signed-in'}>
            <button
              type="button"
              onClick={() => void window.speakeasy?.openBillingPortal()}
              className="hud-inline-button no-drag"
              disabled={auth.status !== 'signed-in'}
            >
              {billing.status === 'payment_issue' ? 'Update payment method' : 'Manage billing'}
            </button>
            {billing.plan !== 'free' ? (
              <button
                type="button"
                onClick={() => {
                  changeSupportCategory('refund');
                  setCategory('help');
                  if (supportRef.current) supportRef.current.open = true;
                  requestAnimationFrame(() => supportRef.current?.querySelector('select')?.focus());
                }}
                className="hud-inline-button no-drag"
              >
                Request refund
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void runImmediateChange(onSignOut)}
              className="hud-inline-button no-drag"
              disabled={auth.status !== 'signed-in'}
            >
              Sign out
            </button>
          </div>

          {auth.status === 'signed-in' ? (
            <div className="hud-field no-drag">
              <section aria-label="Available plans"><h3 className="hud-control-title">Choose your plan</h3>
              {BILLING_CATALOG.map((plan) => (
                <div className="hud-static-card settings-plan" key={plan.id}>
                  <div className="hud-control-title">{plan.name} · {plan.price}</div>
                  <div className="hud-control-caption hud-body-copy">{plan.allowance}</div>
                  {plan.id !== 'free' && billing.plan === 'free' ? (
                    <button
                      type="button"
                      onClick={() => void openCheckout(plan.id)}
                      disabled={billingBusy}
                      className="hud-inline-button hud-inline-button-accent no-drag"
                    >
                      {billingBusy ? 'Opening Stripe…' : `Choose ${plan.name}`}
                    </button>
                  ) : null}
                </div>
              ))}
              {billingError ? <p role="alert">{billingError}</p> : null}
              <div className="hud-control-caption hud-body-copy">
                Prices are in USD plus applicable taxes. Stripe shows the final currency, tax, and total before payment. No processing, service, platform, or card surcharge.
              </div>
              <div className="hud-control-caption hud-body-copy">
                Refund Promise: one full refund per account when requested within 14 calendar days of a subscription charge, returned to the original payment method. An approved full refund cancels your subscription immediately and returns your account to Free. Billing corrections and legal rights are separate.
              </div>
              {billing.plan !== 'free' ? (
                <div className="hud-control-caption hud-body-copy">
                  Billing Portal shows the exact immediate charge, recurring price, and effective date before confirmation. Standard to Pro is immediate with disclosed proration; Pro to Standard and cancellation take effect at renewal.
                </div>
              ) : null}
              </section>
            </div>
          ) : null}

          {auth.status === 'signed-in' ? (
            <details className="hud-static-card no-drag">
              <summary className="hud-control-title">Hosted processing consent</summary>
              <div className="hud-control-caption hud-body-copy">
                Turning off hosted processing stops future dictation on every signed-in device. It does not sign you out, cancel billing, or delete your account.
              </div>
              <button
                type="button"
                className="hud-inline-button no-drag"
                onClick={() => void window.speakeasy?.withdrawHostedProcessingConsent()
                  .then(() => setActionMessage('Hosted processing is off on every device. Use Open recovery to consent again.'))
                  .catch((error: unknown) => setActionMessage(error instanceof Error ? error.message : 'Consent could not be changed.'))}
              >
                Turn off hosted processing
              </button>
            </details>
          ) : null}

          <details className="hud-static-card no-drag" hidden={auth.status !== 'signed-in' && accountLifecycle.status !== 'deletion-pending'}>
            <summary className="hud-control-title">Delete account</summary>
            <div className="hud-control-caption hud-body-copy">
              Delete your account permanently? This ends your subscription. Limited payment and tax records must be kept.
            </div>
            <button type="button" className="hud-inline-button" onClick={() => void window.speakeasy?.openOnboardingPrivacy()}>
              Learn more
            </button>
            <div className="hud-control-caption hud-body-copy">
              Deletion requires a sign-in from the last 10 minutes. Send and open a fresh sign-in link if needed.
            </div>
            <button type="button" className="hud-inline-button" onClick={() => void runImmediateChange(onRequestMagicLink)} disabled={authBusy}>
              Send fresh sign-in link
            </button>
            <label className="hud-field">
              <span className="hud-control-title">Type DELETE to confirm</span>
              <input className="hud-input" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
            </label>
            <button
              type="button"
              className="hud-inline-button"
              disabled={deletionBusy || auth.status !== 'signed-in' || confirmation !== 'DELETE'}
              onClick={() => void deleteAccount()}
            >
              {deletionBusy ? 'Deleting' : 'Delete permanently'}
            </button>
            {accountLifecycle.status === 'deletion-pending' ? (
              <button type="button" className="hud-inline-button hud-inline-button-accent" disabled={deletionBusy} onClick={() => void retryDeletion()}>
                Retry deletion cleanup
              </button>
            ) : null}
          </details>

          {actionMessage ? <div className="hud-control-caption hud-body-copy" role="status">{actionMessage}</div> : null}
          {deletionReceipt ? (
            <div className="hud-static-card" role="status">
              <div className="hud-control-title">Account deleted. Limited payment and tax records remain.</div>
              <div className="hud-control-caption hud-body-copy">speakeasy. did not change system microphone permission or clipboard history.</div>
              <button type="button" className="hud-inline-button" onClick={() => void window.speakeasy?.copyAccountDeletionReceipt(deletionReceipt)}>
                Copy receipt
              </button>
              <button type="button" className="hud-inline-button" onClick={() => setDeletionReceipt('')}>Close</button>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="hud-section quiet-dictation" hidden={category !== 'dictation'}>
        <h2 className="hud-section-title">Dictation</h2>
        <div className="hud-field no-drag">
          <div className="hud-control-title">Workflow preset</div>
          <div className="hud-control-caption hud-body-copy" id="preset-description" aria-live="polite">
            {preset?.tip ?? 'Choose a preset to turn Polish back on.'}
          </div>
          <select
            aria-label="Workflow preset"
            aria-describedby="preset-description"
            title={preset?.label}
            value={preset?.id ?? 'custom'}
            onChange={(event) => {
              const preset = WORKFLOW_PRESETS.find((option) => option.id === event.target.value);
              if (!preset) return;
              onPolishBeforePasteChange(true);
              onCleanupStrengthChange(preset.strength);
            }}
            className="hud-select"
          >
            {WORKFLOW_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id} title={preset.label}>{preset.label.split(' (')[0]}</option>
            ))}
            <option value="custom" disabled>Polish off</option>
          </select>
        </div>

        <label className="hud-field no-drag">
          <div className="hud-control-title">Hotkey</div>
          <div className="hud-control-caption hud-body-copy">
            {diagnostics.hotkeyMode === 'toggle' ? 'Press once to start and again to stop.' : 'Hold to speak, release to transcribe.'} Changes apply immediately.
          </div>
          <select
            value={hotkey}
            onChange={(event) => void runImmediateChange(() => onHotkeyChange(event.target.value))}
            className="hud-select"
          >
            {hotkeyOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="hud-toggle-row no-drag">
          <div>
            <div className="hud-control-title">Polish before paste</div>
            <div className="hud-control-caption hud-body-copy">Lightly clean up your words before pasting.</div>
          </div>
          <span className={`hud-switch ${polishBeforePaste ? 'is-on' : ''}`}>
            <input
              type="checkbox"
              checked={polishBeforePaste}
              onChange={(event) => onPolishBeforePasteChange(event.target.checked)}
            />
            <span className="hud-switch-thumb" />
          </span>
        </label>

        <label className="hud-toggle-row no-drag">
          <div>
            <div className="hud-control-title">Dictation sounds</div>
            <div className="hud-control-caption hud-body-copy" id="dictation-sounds-description">Hear when listening starts and stops. Saved immediately.</div>
          </div>
          <span className={`hud-switch ${dictationSounds ? 'is-on' : ''}`}>
            <input type="checkbox" aria-label="Dictation sounds" aria-describedby="dictation-sounds-description"
              checked={dictationSounds} disabled={soundsBusy}
              onChange={event => {
                const enabled = event.target.checked;
                setSoundsBusy(true);
                void runImmediateChange(() => onDictationSoundsChange(enabled)).finally(() => setSoundsBusy(false));
              }} />
            <span className="hud-switch-thumb" />
          </span>
        </label>

        <label className="hud-field no-drag">
          <div className="hud-control-title">Cleanup strength</div>
          <div className="hud-control-caption hud-body-copy">
            {polishBeforePaste ? 'Choose how much Polish edits your words.' : 'This applies when Polish is on.'}
          </div>
          <select
            value={cleanupStrength}
            onChange={(event) => onCleanupStrengthChange(event.target.value as CleanupStrength)}
            className="hud-select"
          >
            <option value="minimal">Minimal</option>
            <option value="balanced">Balanced</option>
            <option value="strong">Strong</option>
          </select>
        </label>
      </section>

      <section className="hud-section settings-appearance" hidden={category !== 'appearance'}>
        <div className="hud-section-header">
          <h2 className="hud-section-title">Appearance</h2>
          <button type="button" className="settings-theme-link" aria-controls="widget-display"
            onClick={() => {
              const display = displayRef.current;
              display?.querySelector<HTMLElement>('input:enabled, button:enabled')?.focus({ preventScroll: true });
              display?.scrollIntoView({ block: 'start' });
            }}>
            Display &amp; themes <ArrowDownIcon aria-hidden="true" />
          </button>
        </div>
        {category === 'appearance' && (
          <WidgetPicker widgetAnimation={widgetAnimation} widgetScale={widgetScale} widgetTheme={widgetTheme}
            onWidgetAnimationChange={id => runImmediateChange(() => onWidgetAnimationChange(id))}
            onWidgetScaleChange={scale => runImmediateChange(() => onWidgetScaleChange(scale))}
          />
        )}

        <div ref={displayRef} id="widget-display">
          {runtimeState.platform.operatingSystem === 'macos' && (
            <label className="hud-toggle-row no-drag">
              <div>
                <div className="hud-control-title">Show widget over full-screen apps</div>
                <div className="hud-control-caption hud-body-copy" id="fullscreen-widget-description">Saved immediately.</div>
              </div>
              <span className={`hud-switch ${showWidgetOverFullScreenApps ? 'is-on' : ''}`}>
                <input
                  type="checkbox"
                  aria-label="Show widget over full-screen apps"
                  aria-describedby="fullscreen-widget-description"
                  checked={showWidgetOverFullScreenApps}
                  disabled={fullScreenBusy}
                  onChange={(event) => {
                    const enabled = event.target.checked;
                    setFullScreenBusy(true);
                    void runImmediateChange(() => onFullScreenVisibilityChange(enabled))
                      .finally(() => setFullScreenBusy(false));
                  }}
                />
                <span className="hud-switch-thumb" />
              </span>
            </label>
          )}

          <label className="hud-field hud-opacity-field no-drag">
            <div className="hud-opacity-heading">
              <div>
                <div className="hud-control-title">Widget opacity</div>
                <div className="hud-control-caption hud-body-copy">{widgetTheme === 'high-contrast' ? 'High contrast keeps the widget fully opaque. Your opacity setting applies to other themes.' : 'Preview the widget, then save to keep this opacity.'}</div>
              </div>
              <output htmlFor="speakeasy-widget-opacity">{widgetTheme === 'high-contrast' ? 100 : widgetOpacity}%</output>
            </div>
            <input
              id="speakeasy-widget-opacity"
              className="hud-opacity-control"
              type="range"
              disabled={widgetTheme === 'high-contrast'}
              min="30"
              max="90"
              step="5"
              value={widgetOpacity}
              aria-valuetext={`${widgetTheme === 'high-contrast' ? 100 : widgetOpacity}% opacity`}
              onInput={(event) => onWidgetOpacityChange(Number(event.currentTarget.value))}
            />
          </label>

          <div className="hud-field no-drag">
            <div className="hud-control-title">Theme</div>
            <p className="hud-control-caption">Applies to the widget and all settings. Saved immediately.</p>
            <div className="hud-theme-grid" role="group" aria-label="Theme">
              {WIDGET_THEME_OPTIONS.map((option) => {
                const selected = option.id === widgetTheme;
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`hud-theme-button ${selected ? 'is-selected' : ''}`}
                    aria-pressed={selected}
                    onClick={() => void runImmediateChange(() => onWidgetThemeChange(option.id))}
                    aria-label={option.label}
                    title={option.description}
                  >
                    {category === 'appearance' && <ThemePreview theme={option} animation={widgetAnimation} />}
                    {selected && <CheckIcon className="theme-selected-mark" aria-hidden="true" />}
                    <span className="hud-theme-label">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="hud-section settings-help" hidden={category !== 'help'}>
        <h2 className="hud-section-title">Help & updates</h2>

        <div className="hud-static-card settings-stats">
          <div className="hud-control-title">Your dictation</div>
          {runtimeState.dictationStats.totalDictations === 0 ? (
            <div className="hud-control-caption hud-body-copy">Your first dictation will show up here.</div>
          ) : (
            <>
              <dl>
                <div><dt>Dictations</dt><dd>{runtimeState.dictationStats.totalDictations.toLocaleString('en-US')}</dd></div>
                <div><dt>Words</dt><dd>{runtimeState.dictationStats.totalWords.toLocaleString('en-US')}</dd></div>
                <div><dt>Typing at 40 wpm</dt><dd>≈ {estimateTypingMinutes(runtimeState.dictationStats.totalWords).toLocaleString('en-US')} min</dd></div>
              </dl>
              <div className="hud-inline-actions">
                <button
                  type="button"
                  className="hud-inline-button no-drag"
                  onClick={() => void window.speakeasy?.openExternal(
                    `https://x.com/intent/post?text=${encodeURIComponent(formatShareText(runtimeState.dictationStats))}`
                  )}
                >
                  Share on X
                </button>
              </div>
            </>
          )}
        </div>

        <div className="hud-inline-actions">
          <button type="button" className="hud-inline-button" onClick={() => void window.speakeasy?.openOnboardingSupport()}>Contact support</button>
          <button type="button" className="hud-inline-button" onClick={() => void window.speakeasy?.openOnboardingPrivacy()}>Privacy & terms</button>
            {capabilities.productAuth && !recoveryStep ? (
              <button
                type="button"
                onClick={() => void window.speakeasy?.runSetupReview()}
                className="hud-inline-button no-drag"
                disabled={auth.status !== 'signed-in'}
              >
                Run setup again
              </button>
            ) : null}
        </div>
          {capabilities.productAuth && recoveryStep ? (
            <div className="hud-static-card" role="status">
              <div className="hud-control-title">
                {recoveryStep === 8 ? 'Paste needs attention' : 'Run setup again'}
              </div>
              <div className="hud-control-caption hud-body-copy">
                {recoveryStep === 8
                  ? `If your text is on the clipboard, press ${runtimeState.platform.operatingSystem === 'macos' ? 'Command+V' : 'Ctrl+V'} once, then recheck automatic paste before dictating again.`
                  : 'Continue from the setup step you need. Your saved preferences stay in place.'}
              </div>
              <button
                type="button"
                onClick={() => void window.speakeasy?.runSetupRecovery(recoveryStep)}
                className="hud-inline-button hud-inline-button-accent no-drag"
              >
                {recoveryStep === 8 ? 'Open recovery' : 'Continue setup'}
              </button>
            </div>
          ) : null}

          <details ref={supportRef} className="hud-static-card no-drag">
            <summary className="hud-control-title">Support</summary>
            <div className="hud-control-caption hud-body-copy">
              Diagnostics are privacy-safe by default. No response-time promise is made.
            </div>
            <label className="hud-field">
              <span className="hud-control-title">Category</span>
              <select
                className="hud-select"
                value={supportCategory}
                onChange={(event) => changeSupportCategory(event.target.value as ProductSupportCategory)}
              >
                <option value="access">Access or sign-in</option>
                <option value="billing">Billing</option>
                <option value="refund">Refund</option>
                <option value="deletion">Account deletion</option>
                <option value="security">Security or privacy</option>
                <option value="ai_output">AI output</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="hud-field">
              <span className="hud-control-title">What happened?</span>
              <textarea
                className="hud-input hud-textarea"
                value={supportMessage}
                maxLength={4000}
                onChange={(event) => setSupportMessage(event.target.value)}
              />
            </label>
            {supportCategory === 'ai_output' ? (
              <div className="hud-field">
                <label className="hud-toggle-row">
                  <span>
                    <span className="hud-control-title">Attach dictated content</span>
                    <span className="hud-control-caption hud-body-copy">Dictated content is excluded unless you attach it here.</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={attachDictatedContent}
                    onChange={(event) => event.target.checked ? setAttachDictatedContent(true) : clearAttachment()}
                  />
                </label>
                {attachDictatedContent ? (
                  <>
                    <textarea
                      aria-label="Dictated content attachment"
                      className="hud-input hud-textarea"
                      value={dictatedContent}
                      maxLength={10000}
                      onChange={(event) => setDictatedContent(event.target.value)}
                    />
                    <label className="hud-control-caption hud-body-copy">
                      <input
                        type="checkbox"
                        checked={attachmentWarningAccepted}
                        onChange={(event) => setAttachmentWarningAccepted(event.target.checked)}
                      />{' '}
                      I understand this sends the attached dictated content to support.
                    </label>
                  </>
                ) : null}
              </div>
            ) : null}
            <div className="hud-inline-actions">
              <button
                type="button"
                className="hud-inline-button hud-inline-button-accent"
                disabled={supportBusy || auth.status !== 'signed-in' || !supportMessage.trim() || !submission}
                onClick={() => void submitSupport()}
              >
                {supportBusy ? 'Sending' : 'Send support request'}
              </button>
              <button type="button" className="hud-inline-button" onClick={() => void loadSupportStatuses()} disabled={supportBusy || auth.status !== 'signed-in'}>
                Check status
              </button>
            </div>
            {supportReceipt ? (
              <div className="hud-static-card" role="status">
                <div className="hud-control-title">Received</div>
                <div className="hud-control-caption hud-body-copy hud-technical-label">Ticket ID: {supportReceipt.ticketId}</div>
                <div className="hud-control-caption hud-body-copy">Submitted: {new Date(supportReceipt.submittedAt).toLocaleString()}</div>
                <div className="hud-control-caption hud-body-copy">Status: {supportReceipt.status}</div>
              </div>
            ) : null}
            {supportStatuses.map((ticket) => (
              <div className="hud-control-caption hud-body-copy hud-technical-label" key={ticket.ticketId}>
                {ticket.ticketId} · {ticket.status} · {new Date(ticket.submittedAt).toLocaleDateString()}
              </div>
            ))}
            {supportError ? <div className="hud-control-caption hud-body-copy" role="alert">{supportError}</div> : null}
          </details>


        <details className="hud-static-card"><summary className="hud-control-title">Diagnostics & permissions</summary>

        <div className="hud-section-header">
          <div>
            <div className="hud-section-kicker">Diagnostics</div>
            <h2 className="hud-section-title hud-wordmark">
              {diagnostics.appName} {diagnostics.appVersion}
            </h2>
          </div>
        </div>

        <div className="hud-diagnostics-grid">
          <div className="hud-static-card">
            <div className="hud-control-title">Edition</div>
            <div className="hud-control-caption hud-body-copy hud-technical-label">
              {diagnostics.edition} / {diagnostics.releaseChannel}
              <br />
              {runtimeState.platform.operatingSystem} / {runtimeState.platform.architecture}
              <br />
              {runtimeState.platform.distribution}
            </div>
          </div>
          <div className="hud-static-card">
            <div className="hud-control-title">Permissions</div>
            <div className="hud-control-caption hud-body-copy hud-technical-label">
              Mic: {diagnostics.microphonePermission}
              <br />
              Accessibility: {diagnostics.accessibilityPermission}
            </div>
          </div>
          <div className="hud-static-card">
            <div className="hud-control-title">Hotkey mode</div>
            <div className="hud-control-caption hud-body-copy hud-technical-label">{diagnostics.hotkeyMode}</div>
          </div>
          <div className="hud-static-card">
            <div className="hud-control-title">Last error</div>
            <div className="hud-control-caption hud-body-copy hud-technical-label">{diagnostics.lastErrorCode}</div>
          </div>
        </div>
        <div className="hud-control-caption hud-body-copy">
          This report excludes email, account/session tokens, device identifiers, dictated text, generated text, clipboard content, window titles, and API keys.
        </div>
        <div className="hud-inline-actions">
          <button type="button" className="hud-inline-button no-drag" onClick={() => void window.speakeasy?.copySupportEvidence()}>
            Copy diagnostics
          </button>
          <button type="button" className="hud-inline-button no-drag" disabled={exportBusy} onClick={() => void exportBundle()}>
            {exportBusy ? 'Exporting…' : 'Export support bundle'}
          </button>
        </div>
        <div className="hud-control-caption hud-body-copy" role="status">{exportStatus}</div>
        <div className="hud-control-caption hud-body-copy">The support bundle includes recent errors and event history across restarts. Logs stay on this Mac until you share them.</div>
        </details>
      </section>

      {capabilities.autoUpdate ? (
        <details className="hud-section hud-section-collapsible no-drag" hidden={category !== 'help'} open={['available', 'downloading', 'downloaded', 'error'].includes(updater.status)}>
          <summary className="hud-section-summary">
            <div>
              <h2 className="hud-section-title">App updates</h2>
            </div>
            <div className="hud-section-summary-meta">
              <span
                className={`hud-badge hud-technical-label ${
                  updater.status === 'available'
                    ? 'hud-badge-ready'
                    : updater.status === 'error'
                      ? 'hud-badge-pending'
                      : 'hud-badge-missing'
                }`}
              >
                {updater.status === 'downloaded' ? 'Ready to restart' : updater.status === 'downloading' ? `${updater.progress ?? 0}%` : updater.status === 'available' ? `v${updater.availableVersion}` : updater.status}
              </span>
              <span className="hud-section-chevron" aria-hidden="true" />
            </div>
          </summary>

          <div className="hud-static-card">
            <div className="hud-control-title hud-technical-label">Installed version {runtimeState.diagnostics.appVersion}</div>
            <div className="hud-control-caption hud-control-caption-log hud-body-copy">{updater.message}</div>
          </div>

          {updater.status === 'downloaded' && isDirty ? <p className="hud-control-caption">Save your settings before restarting.</p> : null}
          <div className="hud-inline-actions">
            {updater.downloadUrl && updater.status !== 'downloading' ? (
              <button
                type="button"
                onClick={() => void window.speakeasy?.openDownload()}
                className="hud-inline-button hud-inline-button-accent no-drag"
              >
                Download installer
              </button>
            ) : null}
            {updater.status === 'downloaded' ? (
              <button type="button" disabled={isDirty || status === 'saving'}
                onClick={() => {
                  if (!canRestartForUpdate()) { setActionMessage('Finish your recording or dictation before restarting.'); return; }
                  void window.speakeasy?.installUpdate();
                }} className="hud-inline-button hud-inline-button-accent no-drag">
                Update and restart
              </button>
            ) : null}
            <button type="button" disabled={['checking', 'downloading', 'downloaded'].includes(updater.status)} onClick={() => void onCheckForUpdates()} className="hud-inline-button no-drag">
              Check now
            </button>
          </div>
        </details>
      ) : null}

      <button type="button" hidden={category !== 'help'} onClick={onQuit} className="hud-inline-button hud-quit-button">Quit speakeasy.</button>
      </div>
      <div className="hud-footer no-drag">
        <div
          className="hud-footer-status hud-technical-label"
          data-state={saveError || status === 'error' ? 'error' : status === 'saving' ? 'saving' : isDirty ? 'dirty' : status}
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {status !== 'saving' && !isDirty && !saveError && status !== 'error' && <CheckIcon aria-hidden="true" />}
          {saveError || (status === 'error' ? 'Could not save. Try again.' : status === 'saving' ? 'Saving changes…' : isDirty ? 'Unsaved changes' : status === 'saved' ? 'Changes saved' : 'All changes saved')}
        </div>
        <div className="hud-footer-actions">
          <button type="button" onClick={save} disabled={!isDirty || status === 'saving'} className="hud-save-button">
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
};

export default HudSettingsForm;
