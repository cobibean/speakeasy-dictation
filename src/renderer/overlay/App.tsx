import { createStreamingPcm, type StreamingPcmCapture } from './streaming-pcm';
import { createRecordingFeedback, prepareRecordingSounds, playRecordingCue } from '../recording-feedback';
import type { SettingsCategory } from '../../shared/types';
import { applyAppTheme } from '../ui/app-theme';
import { cleanupFallbackMessage } from '../../shared/cleanup-outcome';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type JSX } from 'react';
import HudSettingsForm from '../ui/HudSettingsForm';
import { reconcileSettingDraft } from '../ui/settings-draft';
import CursorSpine from '../ui/CursorSpine';
import type {
  CleanupStrength,
  OverlayStatus,
  OverlayAttachment,
  SpeakeasyRuntimeState,
  SpeakeasySettings,
  WidgetForm
} from '../../shared/types';
import { createCaptureId, createLatencyMark } from '../../shared/latency';
import type { LatencyMark } from '../../shared/latency';
import { DEFAULT_HOTKEY_ID } from '../../shared/hotkeys';
import { DEFAULT_WIDGET_SIZE_ID, type WidgetSize } from '../../shared/widget-sizes';
import { getQuietWidgetLayout, SLIPSTREAM_LAYOUT, FLIGHT_BACK_MS, FLIGHT_OUT_MS } from '../../shared/quiet-widget-layout';
import { DEFAULT_WIDGET_THEME_ID, type WidgetTheme } from '../../shared/widget-themes';
import { getErrorStatusText, needsUserSignIn } from '../../shared/error-status';
import { MAX_CAPTURE_DURATION_MS, STREAMING_PCM_MIME_TYPE } from '../../shared/capture-policy';
import { startInkMeter } from './ink-meter';
import { PixelSprite } from '../ui/PixelSprite';
import { useWidgetAppearance } from '../ui/use-widget-appearance';
import { useReducedMotion } from '../ui/use-reduced-motion';
import { flightPhase, FLIGHT_FINISH_MS, type CaptureFlight } from './flight';
import { createCaptureGate } from './capture-gate';
import { createCaptureDeadline, type CaptureDeadline } from './capture-deadline';
import {
  getMicrophoneRecoveryAction,
  getMicrophoneStatusForErrorName
} from './capture-recovery';
import {
  getPreferredMimeType,
  RECORDER_TIMESLICE_MS,
  stopRecorderWithFinalData
} from './audio-capture.js';


export const createEmptyRuntimeState = (): SpeakeasyRuntimeState => ({
  dictationStats: {
    totalDictations: 0,
    totalWords: 0,
    totalDurationMs: 0,
    firstDictationAt: null,
    lastDictationAt: null
  },
  edition: 'oss',
  releaseChannel: 'stable',
  supportUrl: '',
  privacyUrl: '',
  capabilities: {
    byoApiKey: false,
    productAuth: false,
    hostedUsage: false,
    autoUpdate: false
  },
  platform: {
    operatingSystem: 'unsupported',
    architecture: '',
    osRelease: '',
    distribution: 'development',
    packaged: false,
    launchAtLogin: false,
    capabilities: {
      pushToHold: false,
      automaticPaste: false,
      clipboardRecovery: false,
      microphoneRecovery: false,
      storeManagedUpdates: false
    }
  },
  auth: {
    status: 'disabled',
    email: '',
    pendingEmail: '',
    message: ''
  },
  usage: {
    status: 'disabled',
    usedSeconds: 0,
    remainingSeconds: null,
    hardLimitSeconds: null,
    usedSuccessfulDictations: 0,
    reservedSuccessfulDictations: 0,
    remainingSuccessfulDictations: null,
    hardLimitSuccessfulDictations: null,
    resetAt: '',
    message: ''
  },
  billing: {
    status: 'disabled',
    plan: 'free',
    paymentStatus: '',
    cancelAtPeriodEnd: false,
    currentPeriodEnd: '',
    message: ''
  },
  updater: {
    status: 'disabled',
    message: '',
    availableVersion: ''
  },
  nativeReadiness: null,
  diagnostics: {
    appName: 'speakeasy.',
    appVersion: '0.0.0',
    edition: 'oss',
    releaseChannel: 'stable',
    hotkeyLabel: 'Right Option',
    hotkeyMode: 'unavailable',
    microphonePermission: 'unknown',
    accessibilityPermission: 'missing',
    signedIn: false,
    lastErrorCode: 'none'
  },
  accountLifecycle: { status: 'active', message: '' }
});



const App = (): JSX.Element => {
  const [status, setStatus] = useState<OverlayStatus>('idle');
  const [flight, setFlight] = useState<CaptureFlight | null>(null);
  const signalRef = useRef({ level: 0, pitch: 0.5 });
  const stopMeterRef = useRef<(() => void) | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [categoryRequest, setCategoryRequest] = useState<{ category: SettingsCategory }>();
  const [widgetForm, setWidgetForm] = useState<WidgetForm>('pill');
  const [apiKey, setApiKey] = useState('');
  const [productAuthEmail, setProductAuthEmail] = useState('');
  const [dictationSounds, setDictationSounds] = useState(true);
  const [polishBeforePaste, setPolishBeforePaste] = useState(true);
  const [cleanupStrength, setCleanupStrength] = useState<CleanupStrength>('minimal');
  const [hotkey, setHotkey] = useState(DEFAULT_HOTKEY_ID);
  const { widgetAnimation, widgetScale, persistWidgetAnimation, persistWidgetScale, syncAppearance } = useWidgetAppearance();
  const [widgetSize, setWidgetSize] = useState<WidgetSize>(DEFAULT_WIDGET_SIZE_ID);
  const [widgetTheme, setWidgetTheme] = useState<WidgetTheme>(DEFAULT_WIDGET_THEME_ID);
  const [showWidgetOverFullScreenApps, setShowWidgetOverFullScreenApps] = useState(true);
  const [widgetOpacity, setWidgetOpacity] = useState(90);
  const [attachment, setAttachment] = useState<OverlayAttachment>({ edge: 'right', offset: 0.42 });
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [authBusy, setAuthBusy] = useState(false);
  const [runtimeState, setRuntimeState] = useState<SpeakeasyRuntimeState>(createEmptyRuntimeState);
  const [cleanupNoticeVisible, setCleanupNoticeVisible] = useState(false);
  const [pasteNoticeDismissed, setPasteNoticeDismissed] = useState(false);
  const [initialApiKey, setInitialApiKey] = useState('');
  const [initialProductAuthEmail, setInitialProductAuthEmail] = useState('');
  const [initialPolishBeforePaste, setInitialPolishBeforePaste] = useState(true);
  const [initialCleanupStrength, setInitialCleanupStrength] = useState<CleanupStrength>('minimal');
  const [initialWidgetOpacity, setInitialWidgetOpacity] = useState(90);
  const streamingPcmRef = useRef<StreamingPcmCapture | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const captureStartedAtRef = useRef<number | null>(null);
  const captureRequestedAtRef = useRef<number | null>(null);
  const captureIdRef = useRef<string | null>(null);
  const captureReleasedAtRef = useRef<number | null>(null);
  const latencyMarksRef = useRef<LatencyMark[]>([]);
  const captureGateRef = useRef(createCaptureGate());
  const captureDeadlineCallbackRef = useRef<() => void>(() => undefined);
  const captureDeadlineRef = useRef<CaptureDeadline | null>(null);
  if (captureDeadlineRef.current === null) {
    captureDeadlineRef.current = createCaptureDeadline({
      schedule: (callback, durationMs) => window.setTimeout(callback, durationMs),
      cancel: (timerId) => window.clearTimeout(timerId),
      onElapsed: () => captureDeadlineCallbackRef.current()
    });
  }
  const captureInterruptedRef = useRef<'microphone-unavailable' | 'idle' | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const panelToggleRef = useRef<HTMLButtonElement | null>(null);
  const lastSettingsRef = useRef<SpeakeasySettings | null>(null);

  const hasApiKey = initialApiKey.trim().length > 0;
  const isDirty =
    apiKey.trim() !== initialApiKey ||
    productAuthEmail.trim() !== initialProductAuthEmail ||
    polishBeforePaste !== initialPolishBeforePaste ||
    cleanupStrength !== initialCleanupStrength;
  const settingsDirty = isDirty || widgetOpacity !== initialWidgetOpacity;
  const lastCleanupOutcome = runtimeState.diagnostics.lastCleanupOutcome;
  // Account recovery can disable the hotkey without sending an overlay status.
  // Keep the blocking state visible until authentication actually completes.
  const needsSignIn = needsUserSignIn(
    runtimeState.capabilities.productAuth,
    runtimeState.auth.status,
    runtimeState.diagnostics.lastErrorCode
  );
  const pasteRecovery = status === 'error' && runtimeState.diagnostics.lastErrorCode === 'paste-clipboard-only';
  const pasteRecoveryNotice = !needsSignIn && pasteRecovery && !pasteNoticeDismissed;
  const visibleStatus = needsSignIn ? 'error' : pasteRecovery && pasteNoticeDismissed ? 'idle' : status;
  const [launchedSession, setLaunchedSession] = useState<string>();
  const requestedPhase = flightPhase(flight, visibleStatus, panelOpen);
  // React may coalesce a very short hold into a single processing render.
  // Only switch to the return layout if this recorder actually flew out.
  const phase = requestedPhase === 'hold' || launchedSession === flight?.captureId ? requestedPhase : null;
  const pointerSession = phase ? flight?.captureId : undefined;
  const pointerReturning = phase === 'processing' || phase === 'done';
  const reducedMotion = useReducedMotion() || widgetTheme === 'high-contrast';
  useEffect(() => {
    if (!flight?.delivered) return;
    const timer = window.setTimeout(() => {
      setFlight(current => current === flight ? null : current);
    }, FLIGHT_FINISH_MS);
    return () => window.clearTimeout(timer);
  }, [flight]);

  const cleanupFallback = !needsSignIn && status === 'idle' && cleanupNoticeVisible && !!cleanupFallbackMessage(lastCleanupOutcome);
  // Diagnostics retain the result; the visible notice has an independent lifetime.
  // The pipeline clears the outcome before each request, including repeated fallbacks.
  useEffect(() => {
    setCleanupNoticeVisible(!!cleanupFallbackMessage(lastCleanupOutcome));
  }, [lastCleanupOutcome]);
  useEffect(() => {
    if (status === 'listening') { setCleanupNoticeVisible(false); setPasteNoticeDismissed(false); }
  }, [status]);
  useEffect(() => {
    if (!cleanupFallback) return;
    const timer = window.setTimeout(() => setCleanupNoticeVisible(false), 30_000);
    return () => window.clearTimeout(timer);
  }, [cleanupFallback, lastCleanupOutcome]);
  useEffect(() => {
    setPasteNoticeDismissed(false);
  }, [runtimeState.diagnostics.lastErrorCode]);
  useEffect(() => {
    if (!pasteRecoveryNotice) return;
    const timer = window.setTimeout(() => setPasteNoticeDismissed(true), 30_000);
    return () => window.clearTimeout(timer);
  }, [pasteRecoveryNotice]);
  const layout = useMemo(() => getQuietWidgetLayout(attachment.edge, widgetSize, panelOpen, widgetScale), [attachment.edge, widgetSize, panelOpen, widgetScale]);

  const stopTracks = (mediaStream: MediaStream | null) => {
    mediaStream?.getTracks().forEach((track) => track.stop());
  };

  const clearCaptureDeadline = () => {
    captureDeadlineRef.current?.clear();
  };

  const stopMeter = () => {
    const stop = stopMeterRef.current;
    stopMeterRef.current = null;
    // The animation is optional and must never block recorder cleanup.
    try { stop?.(); } catch { /* A closed audio context needs no further work. */ }
    signalRef.current = { level: 0, pitch: 0.5 };
  };

  const resetCapture = (mediaStream: MediaStream | null) => {
    clearCaptureDeadline();
    stopMeter();
    streamingPcmRef.current?.cancel(); streamingPcmRef.current = null;
    stopTracks(mediaStream);
    streamRef.current = null;
    recorderRef.current = null;
    chunksRef.current = [];
  };

  const syncSettings = (settings: SpeakeasySettings) => {
    const previous = lastSettingsRef.current;
    lastSettingsRef.current = settings;
    setApiKey(value => reconcileSettingDraft(value, previous?.groqApiKey, settings.groqApiKey));
    setInitialApiKey(settings.groqApiKey);
    setProductAuthEmail(value => reconcileSettingDraft(value, previous?.productAuthEmail, settings.productAuthEmail));
    setInitialProductAuthEmail(settings.productAuthEmail);
    setPolishBeforePaste(value => reconcileSettingDraft(value, previous?.polishBeforePaste, settings.polishBeforePaste));
    setInitialPolishBeforePaste(settings.polishBeforePaste);
    setCleanupStrength(value => reconcileSettingDraft(value, previous?.cleanupStrength, settings.cleanupStrength));
    setInitialCleanupStrength(settings.cleanupStrength);
    setShowWidgetOverFullScreenApps(settings.showWidgetOverFullScreenApps ?? true);
    setDictationSounds(settings.dictationSounds ?? true);
    setHotkey(settings.hotkey);
    setWidgetForm(settings.widgetForm);
    setWidgetSize(settings.widgetSize ?? DEFAULT_WIDGET_SIZE_ID);
    syncAppearance(settings);
    setWidgetTheme(settings.widgetTheme ?? DEFAULT_WIDGET_THEME_ID);
    setWidgetOpacity(value => reconcileSettingDraft(value, previous?.widgetOpacity, settings.widgetOpacity ?? 90));
    setInitialWidgetOpacity(settings.widgetOpacity ?? 90);
  };

  const persistWidgetForm = async (nextForm: WidgetForm) => {
    setWidgetForm(nextForm);
    if (window.speakeasy) {
      await window.speakeasy.setSettings('widgetForm', nextForm);
    }
  };

  // The push-to-talk key re-binds in the main process the moment it changes, so
  // persist immediately rather than waiting for the Save button.
  const persistHotkey = async (nextHotkey: string) => {
    const previousHotkey = hotkey;
    setHotkey(nextHotkey);
    if (window.speakeasy) {
      try {
        await window.speakeasy.setSettings('hotkey', nextHotkey);
      } catch (error) {
        setHotkey(previousHotkey);
        throw error;
      }
    }
  };

  const persistFullScreenVisibility = async (enabled: boolean) => {
    // Wait for the main process to apply and broadcast the saved value.
    await window.speakeasy?.setSettings('showWidgetOverFullScreenApps', enabled);
  };

  const persistWidgetTheme = async (nextTheme: WidgetTheme) => {
    const previousTheme = widgetTheme;
    setWidgetTheme(nextTheme);
    if (window.speakeasy) {
      try { await window.speakeasy.setSettings('widgetTheme', nextTheme); }
      catch (error) { setWidgetTheme(previousTheme); throw error; }
    }
  };

  const ensurePill = async () => {
    if (widgetForm === 'circle') {
      await persistWidgetForm('pill');
    }
  };

  const startCapture = async (mainCaptureId?: string) => {
    const captureToken = captureGateRef.current.requestStart();
    if (captureToken === null) {
      // Release the unused native paste target for this rejected hold.
      if (mainCaptureId) window.speakeasy?.logCaptureEvent('canceled', mainCaptureId);
      window.speakeasy?.debugLog(
        `Capture start ignored while state=${captureGateRef.current.getState()}`
      );
      return;
    }
    if (lastSettingsRef.current?.dictationSounds !== false) prepareRecordingSounds();
    captureRequestedAtRef.current = performance.now();
    const currentCaptureId = mainCaptureId ?? createCaptureId();
    captureIdRef.current = currentCaptureId;
    window.speakeasy?.logCaptureEvent('requested', captureIdRef.current);
    latencyMarksRef.current = [];

    let pendingStream: MediaStream | null = null;
    try {
      // Leave the saved widget form untouched, but still let a queued
      // release cancel this generation before asking for the microphone.
      await Promise.resolve();
      if (!captureGateRef.current.isStarting(captureToken)) return;
      if (panelRef.current?.contains(document.activeElement)) {
        panelToggleRef.current?.focus();
      }
      setPanelOpen(false);
      void window.speakeasy?.warmProductSession?.().catch(() => undefined);

      const nextStream = await navigator.mediaDevices.getUserMedia({
        audio: true
      });
      pendingStream = nextStream;
      void window.speakeasy?.reportMicrophoneStatus('granted');

      if (!captureGateRef.current.isStarting(captureToken)) { stopTracks(nextStream); return; }
      streamRef.current = nextStream;
      const streamingPcm = await createStreamingPcm(nextStream, currentCaptureId, () => {
        if (captureIdRef.current === currentCaptureId && captureGateRef.current.getState() === 'recording') stopCapture();
      });
      if (!captureGateRef.current.isStarting(captureToken)) { streamingPcm?.cancel(); stopTracks(nextStream); return; }
      streamingPcmRef.current = streamingPcm;
      const preferredMimeType = getPreferredMimeType();
      const recorder = preferredMimeType
        ? new MediaRecorder(nextStream, { mimeType: preferredMimeType })
        : new MediaRecorder(nextStream);

      if (!captureGateRef.current.markRecording(captureToken)) {
        window.speakeasy?.debugLog('Capture start canceled before media became ready');
        streamingPcm?.cancel(); streamingPcmRef.current = null;
        stopTracks(nextStream);
        return;
      }

      captureReleasedAtRef.current = null;
      captureInterruptedRef.current = null;
      streamRef.current = nextStream;
      captureStartedAtRef.current = Date.now();
      window.speakeasy?.debugLog(
        `Capture media ready: tracks=${nextStream.getAudioTracks().length}`
      );

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        // Hosted streaming already forwards PCM. Keep MediaRecorder lifecycle
        // and recovery events, but never retain a second copy of that audio.
        if (!streamingPcm && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      const feedback = createRecordingFeedback(playRecordingCue, () => lastSettingsRef.current?.dictationSounds !== false);
      recorder.onstart = () => { if (recorder.state === 'recording') feedback.started(); };
      recorder.onstop = async () => {
        clearCaptureDeadline();
        stopMeter();
        let streamError: unknown;
        if (captureInterruptedRef.current) streamingPcm?.cancel();
        else { try { await streamingPcm?.finish(); } catch (error) { streamError = error; streamingPcm?.cancel(); } }
        streamingPcmRef.current = null;
        const onStopAtMs = performance.now();
        if (captureReleasedAtRef.current !== null) {
          latencyMarksRef.current.push(
            createLatencyMark('renderer.release_to_onstop', captureReleasedAtRef.current, onStopAtMs)
          );
        }

        const mimeType = streamingPcm ? STREAMING_PCM_MIME_TYPE : recorder.mimeType || preferredMimeType || 'audio/webm';
        const chunks = chunksRef.current;
        const blobStartedAtMs = performance.now();
        const audioBlob = streamingPcm ? null : new Blob(chunks, { type: mimeType });
        if (audioBlob) {
          latencyMarksRef.current.push(
            createLatencyMark('renderer.blob_construction', blobStartedAtMs, performance.now(), {
              audioBytes: audioBlob.size,
              chunkCount: chunks.length
            })
          );
        }
        const durationMs = captureStartedAtRef.current ? Date.now() - captureStartedAtRef.current : 0;
        window.speakeasy?.debugLog(
          `Capture stopped: durationMs=${durationMs} streaming=${!!streamingPcm} audioBytes=${audioBlob?.size ?? 0} chunks=${chunks.length}`
        );
        window.speakeasy?.logCaptureEvent('stopped', captureIdRef.current);
        chunksRef.current = [];
        resetCapture(nextStream);
        if (captureInterruptedRef.current) feedback.cancel();
        else feedback.stopped();

        if (captureInterruptedRef.current) {
          const recoveryStatus = captureInterruptedRef.current;
          captureInterruptedRef.current = null;
          captureStartedAtRef.current = null;
          captureRequestedAtRef.current = null;
          captureIdRef.current = null;
          captureReleasedAtRef.current = null;
          latencyMarksRef.current = [];
          captureGateRef.current.endProcessing();
          setStatus(recoveryStatus);
          void window.speakeasy?.reportMicrophoneStatus(
            recoveryStatus === 'microphone-unavailable' ? 'unavailable' : 'unknown'
          );
          setFlight(null);
          return;
        }

        if (audioBlob?.size === 0 || !window.speakeasy) {
          window.speakeasy?.logCaptureEvent('canceled', captureIdRef.current);
          window.speakeasy?.debugLog('Capture produced no audio bytes');
          setStatus('idle');
          captureStartedAtRef.current = null;
          captureRequestedAtRef.current = null;
          captureIdRef.current = null;
          captureReleasedAtRef.current = null;
          latencyMarksRef.current = [];
          captureGateRef.current.endProcessing();
          setFlight(null);
          return;
        }

        setStatus('transcribing');

        try {
          if (streamError) throw streamError;
          const arrayBufferStartedAtMs = performance.now();
          const audioBuffer = audioBlob ? await audioBlob.arrayBuffer() : new ArrayBuffer(0);
          if (audioBlob) {
            latencyMarksRef.current.push(
              createLatencyMark('renderer.array_buffer', arrayBufferStartedAtMs, performance.now(), {
                audioBytes: audioBuffer.byteLength
              })
            );
          }

          const captureId = captureIdRef.current ?? createCaptureId();
          const delivered = await window.speakeasy.processAudioCapture({
            streaming: !!streamingPcm,
            audioBuffer,
            mimeType,
            durationMs,
            captureId,
            clientLatencyMarks: latencyMarksRef.current
          });
          setFlight(current => delivered && current?.captureId === captureId
            ? { ...current, delivered: true } : null);
          setStatus('idle');
        } catch (error) {
          window.speakeasy?.logCaptureEvent('failed', captureIdRef.current);
          setFlight(null);
          console.error('Failed to process captured audio:', error);
          setStatus('error');
        } finally {
          captureGateRef.current.endProcessing();
          captureStartedAtRef.current = null;
          captureRequestedAtRef.current = null;
          captureIdRef.current = null;
          captureReleasedAtRef.current = null;
          latencyMarksRef.current = [];
        }
      };

      const interruptCapture = (interruption: 'track-ended' | 'recorder-error') => {
        const action = getMicrophoneRecoveryAction(
          captureGateRef.current.getState(),
          interruption
        );
        if (action !== 'interrupt-recording') {
          return;
        }
        window.speakeasy?.logCaptureEvent('failed', captureIdRef.current, 'microphone-unavailable');
        stopMeter();
        setFlight(null);
        captureInterruptedRef.current = 'microphone-unavailable';
        captureReleasedAtRef.current = performance.now();
        clearCaptureDeadline();
        captureGateRef.current.requestStop();
        setStatus('microphone-unavailable');
        window.speakeasy?.debugLog(`Capture interrupted: ${interruption}`);
        if (recorder.state !== 'inactive') {
          stopRecorderWithFinalData(recorder);
        }
      };
      nextStream.getAudioTracks().forEach((track) => {
        track.addEventListener('ended', () => interruptCapture('track-ended'), { once: true });
      });
      recorder.onerror = () => interruptCapture('recorder-error');
      recorder.start(RECORDER_TIMESLICE_MS);
      recorderRef.current = recorder;
      setFlight({ captureId: currentCaptureId, delivered: false });
      setStatus('listening');
      if (lastSettingsRef.current?.widgetTheme !== 'high-contrast') {
        try {
          stopMeterRef.current = startInkMeter(nextStream, sample => {
            if (recorderRef.current === recorder && captureGateRef.current.getState() === 'recording') {
              signalRef.current = sample;
            }
          }, streamingPcm?.meterSource);
        } catch {
          // Visual feedback can fall back to a steady plane without losing dictation.
        }
      }
      window.speakeasy?.logCaptureEvent('listening', captureIdRef.current);
      if (captureRequestedAtRef.current !== null) {
        latencyMarksRef.current.push(
          createLatencyMark(
            'renderer.recording_request_to_listening',
            captureRequestedAtRef.current,
            performance.now()
          )
        );
      }
      captureDeadlineCallbackRef.current = () => {
        if (recorder.state === 'inactive') {
          return;
        }
        window.speakeasy?.debugLog('Capture duration cap reached; processing capped audio');
        stopCapture();
      };
      captureDeadlineRef.current?.arm(MAX_CAPTURE_DURATION_MS);
      window.speakeasy?.debugLog(
        `Capture recording: mimeType=${recorder.mimeType || preferredMimeType || 'browser-default'}`
      );
    } catch (error) {
      if (!captureGateRef.current.fail(captureToken)) {
        stopTracks(pendingStream);
        window.speakeasy?.debugLog('Ignored stale capture-start failure');
        return;
      }
      resetCapture(pendingStream);
      setFlight(null);
      window.speakeasy?.logCaptureEvent('failed', captureIdRef.current, error instanceof DOMException && error.name === 'NotAllowedError' ? 'microphone-denied' : 'microphone-unavailable');
      console.error('Failed to start audio capture:', error);
      window.speakeasy?.debugLog(
        `Capture start failed: type=${error instanceof DOMException ? error.name : 'unknown'}`
      );
      captureStartedAtRef.current = null;
      captureRequestedAtRef.current = null;
      captureIdRef.current = null;
      captureReleasedAtRef.current = null;
      latencyMarksRef.current = [];
      const microphoneStatus = getMicrophoneStatusForErrorName(
        error instanceof DOMException ? error.name : ''
      );
      if (microphoneStatus === 'denied') {
        void window.speakeasy?.reportMicrophoneStatus(microphoneStatus);
        setStatus('microphone-denied');
      } else if (microphoneStatus === 'unavailable') {
        void window.speakeasy?.reportMicrophoneStatus(microphoneStatus);
        setStatus('microphone-unavailable');
      } else {
        void window.speakeasy?.reportMicrophoneStatus('unknown');
        setStatus('error');
      }
    }
  };

  const stopCapture = () => {
    clearCaptureDeadline();
    const stopAction = captureGateRef.current.requestStop();
    const recorder = recorderRef.current;
    if (stopAction === 'cancel-start') {
      setFlight(null);
      window.speakeasy?.debugLog('Capture release canceled pending microphone start');
      window.speakeasy?.logCaptureEvent('canceled', captureIdRef.current);
      resetCapture(streamRef.current);
      setStatus('idle');
      captureRequestedAtRef.current = null;
      captureIdRef.current = null;
      latencyMarksRef.current = [];
      return;
    }

    if (
      stopAction === 'stop-recording' &&
      recorder &&
      recorder.state !== 'inactive'
    ) {
      stopMeter();
      const releasedAtMs = performance.now();
      captureReleasedAtRef.current = releasedAtMs;
      setStatus('transcribing');
      latencyMarksRef.current.push(
        createLatencyMark('renderer.release_to_processing', releasedAtMs, performance.now())
      );
      window.speakeasy?.debugLog('Capture release received');
      const recorderStopStartedAtMs = performance.now();
      stopRecorderWithFinalData(recorder);
      latencyMarksRef.current.push(
        createLatencyMark('renderer.recorder_stop', recorderStopStartedAtMs, performance.now())
      );
      return;
    }

    window.speakeasy?.debugLog(
      `Capture release ignored while state=${captureGateRef.current.getState()}`
    );
  };

  useEffect(() => {
    if (saveStatus !== 'saved') return;
    const timer = window.setTimeout(() => setSaveStatus('idle'), 1200);
    return () => window.clearTimeout(timer);
  }, [saveStatus]);

  const saveSettings = async () => {
    if (!window.speakeasy) {
      return;
    }

    setSaveStatus('saving');
    try {
      const trimmedApiKey = apiKey.trim();
      const trimmedProductAuthEmail = productAuthEmail.trim().toLowerCase();
      if (runtimeState.capabilities.byoApiKey) {
        await window.speakeasy.setSettings('groqApiKey', trimmedApiKey);
      }
      await window.speakeasy.setSettings('productAuthEmail', trimmedProductAuthEmail);
      await window.speakeasy.setSettings('polishBeforePaste', polishBeforePaste);
      await window.speakeasy.setSettings('cleanupStrength', cleanupStrength);
      await window.speakeasy.setSettings('widgetOpacity', widgetOpacity);
      setInitialApiKey(trimmedApiKey);
      setInitialProductAuthEmail(trimmedProductAuthEmail);
      setInitialPolishBeforePaste(polishBeforePaste);
      setInitialCleanupStrength(cleanupStrength);
      setInitialWidgetOpacity(widgetOpacity);
      setSaveStatus('saved');
    } catch (error) {
      setSaveStatus('error');
      throw error;
    }
  };

  const requestMagicLink = async () => {
    if (!window.speakeasy) {
      return;
    }

    setAuthBusy(true);
    try {
      const normalizedEmail = (runtimeState.auth.status === 'signed-in' ? runtimeState.auth.email || productAuthEmail : productAuthEmail).trim().toLowerCase();
      await window.speakeasy.setSettings('productAuthEmail', normalizedEmail);
      await window.speakeasy.requestMagicLinkSignIn({
        email: normalizedEmail
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const signOut = async () => {
    await window.speakeasy?.signOutProduct();
  };

  const triggerUpdateCheck = async () => {
    await window.speakeasy?.checkForUpdates();
  };

  // Wait for the requested panel to be mounted. The OSS capability can
  // arrive after an early open request, when the input first becomes available.
  useLayoutEffect(() => {
    if (!panelOpen) return;
    const category = categoryRequest?.category;
    const frame = window.requestAnimationFrame(() => {
      const panelContent = panelRef.current?.querySelector<HTMLElement>('.hud-panel-content');
      const keyField = category === 'account'
        ? panelContent?.querySelector<HTMLInputElement>('#speakeasy-groq-api-key:enabled')
        : null;
      const first = keyField?.getClientRects().length ? keyField : panelContent?.querySelector<HTMLElement>(
        category ? `[data-settings-category="${category}"]` : 'input, select, button, summary, a[href]'
      );
      first?.focus({ preventScroll: true });
      panelContent?.scrollTo({ top: 0 });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [panelOpen, categoryRequest, runtimeState.capabilities.byoApiKey]);

  const togglePanel = async () => {
    await ensurePill();
    setCategoryRequest(undefined);
    if (panelOpen) panelToggleRef.current?.focus({ preventScroll: true });
    setPanelOpen(value => !value);
  };

  const openSignIn = async () => {
    await ensurePill();
    setCategoryRequest({ category: 'account' });
    setPanelOpen(true);
  };

  useEffect(() => {
    if (!window.speakeasy) {
      return;
    }

    void Promise.all([
      window.speakeasy.getSettings().then(syncSettings),
      window.speakeasy.getRuntimeState().then((state) => {
        setRuntimeState(state);
      })
    ]);

    const unsubStart = window.speakeasy.onRecordingStart((captureId) => {
      void startCapture(captureId);
    });

    const unsubStop = window.speakeasy.onRecordingStop(() => {
      stopCapture();
    });

    const unsubRecovery = window.speakeasy.onRecordingRecovery((reason) => {
      clearCaptureDeadline();
      const recorder = recorderRef.current;
      const stopAction = captureGateRef.current.requestStop();
      if (stopAction === 'ignore') {
        return;
      }
      stopMeter();
      setFlight(null);
      window.speakeasy?.debugLog(`Capture lifecycle recovery: ${reason}`);
      window.speakeasy?.logCaptureEvent('canceled', captureIdRef.current);
      void window.speakeasy?.reportMicrophoneStatus('unknown');
      if (
        stopAction === 'stop-recording' &&
        recorder &&
        recorder.state !== 'inactive'
      ) {
        captureInterruptedRef.current = 'idle';
        setStatus('idle');
        captureReleasedAtRef.current = performance.now();
        stopRecorderWithFinalData(recorder);
        return;
      }
      if (stopAction === 'cancel-start') {
        resetCapture(streamRef.current);
      }
      setStatus('idle');
    });

    const unsubStatus = window.speakeasy.onStatusUpdate((newStatus) => {
      setStatus(newStatus as OverlayStatus);
    });

    const unsubSettings = window.speakeasy.onSettingsChanged((settings) => {
      syncSettings(settings as SpeakeasySettings);
    });

    const unsubRuntime = window.speakeasy.onRuntimeStateChanged((state) => {
      setRuntimeState(state as SpeakeasyRuntimeState);
    });

    const unsubPanel = window.speakeasy.onOpenPanel((category) => {
      setFlight(null);
      setCategoryRequest(category ? { category } : undefined);
      void ensurePill().then(() => {
        setPanelOpen(true);
      });
    });

    const unsubAttachment = window.speakeasy.onOverlayAttachmentChanged((nextAttachment) => {
      setAttachment(nextAttachment);
    });

    return () => {
      unsubStart();
      unsubStop();
      unsubRecovery();
      unsubStatus();
      unsubSettings();
      unsubRuntime();
      unsubPanel();
      unsubAttachment();
    };
  }, [widgetForm]);

  useLayoutEffect(() => {
    applyAppTheme(widgetTheme);
  }, [widgetTheme]);

  useLayoutEffect(() => {
    if (!window.speakeasy) return;
    if (pointerSession) {
      if (!pointerReturning) setLaunchedSession(pointerSession);
      void window.speakeasy.setOverlayLayout({
        ...SLIPSTREAM_LAYOUT, pointerSession, pointerReturning, reducedMotion, interactiveRegions: []
      });
      return;
    }

    setLaunchedSession(undefined);
    const reportLayout = () => {
      const interactiveRegions = [...document.querySelectorAll<HTMLElement>(
        '.spine-settings-sheet, .spine-bookmark, .spine-extension, button.spine-status-label'
      )].filter(element => getComputedStyle(element).pointerEvents !== 'none')
        .map(element => {
          // Hit-test the final layout box, so animation never leaves a stale
          // shrunken drag target. The idle rail is excluded above.
          return { x: element.offsetLeft, y: element.offsetTop, width: element.offsetWidth, height: element.offsetHeight };
        });
      void window.speakeasy?.setOverlayLayout({ ...layout, interactiveRegions });
    };
    reportLayout();
    window.addEventListener('resize', reportLayout);
    window.addEventListener('animationend', reportLayout);
    return () => {
      window.removeEventListener('resize', reportLayout);
      window.removeEventListener('animationend', reportLayout);
    };
  }, [pointerSession, pointerReturning, reducedMotion, layout, visibleStatus, cleanupFallback, pasteRecoveryNotice, attachment.bookmarkOffset?.x, attachment.bookmarkOffset?.y, attachment.railReversed]);

  useEffect(() => {
    const handleDeviceChange = () => {
      const action = getMicrophoneRecoveryAction(
        captureGateRef.current.getState(),
        'devicechange'
      );
      if (action === 'invalidate-device-cache') {
        void window.speakeasy?.reportMicrophoneStatus('unknown');
      }
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      stopMeter();
      clearCaptureDeadline();
      if (recorderRef.current?.state && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      } else {
        resetCapture(streamRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !panelOpen) {
        return;
      }
      event.preventDefault();
      setPanelOpen(false);
      panelToggleRef.current?.focus();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [panelOpen]);

  const getStatusText = (): string => {
    if (needsSignIn) return getErrorStatusText('auth-required', navigator.platform);
    switch (visibleStatus) {
      case 'listening':
        return 'Listening';
      case 'transcribing':
        return 'Transcribing';
      case 'polishing':
        return 'Polishing';
      case 'microphone-denied':
        return 'Mic Access Required';
      case 'microphone-unavailable':
        return 'Microphone Unavailable';
      case 'error':
        return getErrorStatusText(runtimeState.diagnostics.lastErrorCode, navigator.platform);
      default:
        return cleanupFallback ? cleanupFallbackMessage(lastCleanupOutcome) : 'Ready';
    }
  };

  const statusLabel = getStatusText();

  const renderSurface = (): JSX.Element => {
    if (phase && pointerSession) {
      const offset = attachment.flightOffset;
      const flightStyle = {
        '--dock-x': (offset?.x ?? 0) + 'px',
        '--dock-y': (offset?.y ?? 0) + 'px',
        '--out-duration': FLIGHT_OUT_MS + 'ms',
        '--back-duration': FLIGHT_BACK_MS + 'ms',
        opacity: widgetTheme === 'high-contrast' ? 1 : widgetOpacity / 100
      } as CSSProperties;
      return (
        <div className="slipstream-flight" data-phase={phase} key={pointerSession}
          data-returning={pointerReturning} data-reduced={reducedMotion} data-edge={attachment.edge}>
          <div className="pixel-flight-art" style={flightStyle}>
            <PixelSprite animation={widgetAnimation} pose={phase} scale={1.5 * widgetScale / 100}
              signal={signalRef} reducedMotion={reducedMotion} />
          </div>
          {phase === 'processing' && (
            <span className="slipstream-progress" aria-hidden="true">{statusLabel}</span>
          )}
        </div>
      );
    }

    return (
        <CursorSpine
          edge={attachment.edge}
          bookmarkOffset={attachment.bookmarkOffset}
          railReversed={attachment.railReversed}
          status={visibleStatus}
          statusLabel={statusLabel}
          onSignIn={needsSignIn ? () => void openSignIn() : undefined}
          cleanupFallback={cleanupFallback}
          onDismissCleanup={() => setCleanupNoticeVisible(false)}
          pasteRecovery={pasteRecoveryNotice}
          onDismissPasteRecovery={() => setPasteNoticeDismissed(true)}
          widgetAnimation={widgetAnimation}
          widgetScale={widgetScale}
          opacity={widgetOpacity}
          reduceMotion={widgetTheme === 'high-contrast'}
          settingsOpen={panelOpen}
          toggleRef={panelToggleRef}
          onToggleSettings={() => void togglePanel()}
        >
          <div ref={panelRef} className="spine-settings-content">
            <HudSettingsForm
              categoryRequest={categoryRequest}
              apiKey={apiKey}
              productAuthEmail={productAuthEmail}
              hasApiKey={hasApiKey}
              dictationSounds={dictationSounds}
              onDictationSoundsChange={async enabled => { await window.speakeasy?.setSettings('dictationSounds', enabled); }}
              polishBeforePaste={polishBeforePaste}
              cleanupStrength={cleanupStrength}
              hotkey={hotkey}
              widgetAnimation={widgetAnimation}
              widgetScale={widgetScale}
              widgetTheme={widgetTheme}
              widgetOpacity={widgetOpacity}
              showWidgetOverFullScreenApps={showWidgetOverFullScreenApps}
              status={saveStatus}
              isDirty={settingsDirty}
              runtimeState={runtimeState}
              authBusy={authBusy}
              onApiKeyChange={setApiKey}
              onProductAuthEmailChange={setProductAuthEmail}
              onPolishBeforePasteChange={setPolishBeforePaste}
              onCleanupStrengthChange={setCleanupStrength}
              onHotkeyChange={persistHotkey}
              onWidgetAnimationChange={persistWidgetAnimation}
              onWidgetScaleChange={persistWidgetScale}
              onWidgetThemeChange={persistWidgetTheme}
              onWidgetOpacityChange={setWidgetOpacity}
              onFullScreenVisibilityChange={persistFullScreenVisibility}
              onSave={saveSettings}
              onRequestMagicLink={requestMagicLink}
              onSignOut={signOut}
              canRestartForUpdate={() => captureGateRef.current.getState() === 'idle'}
              onCheckForUpdates={triggerUpdateCheck}
              onQuit={() => window.speakeasy?.quitApp()}
            />
          </div>
        </CursorSpine>
    );
  };

  return (
    <div className="hud-root" data-widget-size={widgetSize}>
      <div className="hud-sr-only" role="status" aria-live="polite" aria-atomic="true">
        speakeasy. status: {statusLabel}
      </div>
      <div className="hud-stage">{renderSurface()}</div>
    </div>
  );
};

export default App;
