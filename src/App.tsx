/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import {
  Sliders,
  Radar,
  Speaker,
  AudioLines,
  Settings2,
  Power,
  CheckCircle2,
} from 'lucide-react';
import { TabRoute } from './types/surround';
import { useSurroundStore } from './store/useSurroundStore';
import { KVLogoMark } from './components/KVLogoMark';
import { DashboardView } from './components/DashboardView';
import { RoomSetupView } from './components/RoomSetupView';
import { DevicesView } from './components/DevicesView';
import { TestView } from './components/TestView';
import { SettingsView } from './components/SettingsView';
import { CalibrationWizardModal } from './components/CalibrationWizardModal';
import { BtChannelSetupModal } from './components/BtChannelSetupModal';
import {
  AssistantAction,
  AssistantFab,
  AssistantPanel,
  normalizeSurroundMode,
  normalizeTabRoute,
} from './components/AssistantPanel';

const NAV_TABS: Array<{
  id: TabRoute;
  label: string;
  icon: typeof Sliders;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: Sliders },
  { id: 'room', label: 'Room', icon: Radar },
  { id: 'devices', label: 'Devices', icon: Speaker },
  { id: 'test', label: 'Test', icon: AudioLines },
  { id: 'settings', label: 'Settings', icon: Settings2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabRoute>('dashboard');
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);

  const {
    state,
    topology,
    setState,
    isPlaying,
    trackIndex,
    trackElapsedSec,
    setTrackElapsedSec,
    toastMessage,
    showToast,
    detectedFormat,
    setDetectedFormat,
    codecCapabilities,
    diagnosticLogs,
    clearDiagnosticLogs,
    externalInputActive,
    toggleExternalAudioInput,
    togglePlay,
    skipTrack,
    setMasterVolumeDb,
    stepMasterVolume,
    toggleMute,
    toggleDim,
    toggleStandby,
    setSurroundMode,
    setStereoUpmixMode,
    setMusicStemModeEnabled,
    updateStemRouting,
    applyConcertStageStemPreset,
    resetStemRouting,
    measureAndSyncSpeakers,
    setActiveSource,
    setBusArchitecture,
    updateEqBand,
    resetEqFlat,
    applyPreset,
    saveRoomSnapshotPreset,
    updateSpeaker,
    setSpeakerBtChannelMode,
    setSpeakerAssignedChannels,
    toggleSoloSpeaker,
    disconnectSpeaker,
    reconnectSpeaker,
    removeSpeaker,
    pairNearbyReceiver,
    addCustomBluetoothSpeaker,
    addDiscoveredReceiver,
    updateChannelPosition,
    resetItuLayout,
    applyCalibrationResults,
    clearAllStoredData,
    pendingChannelSetupId,
    openChannelSetup,
    dismissChannelSetup,
  } = useSurroundStore();

  const pendingSetupSpeaker = pendingChannelSetupId
    ? state.speakers.find((s) => s.id === pendingChannelSetupId) ?? null
    : null;

  const handleSelectSpeakerAndGoRoom = (speakerId: string) => {
    setState((prev) => ({ ...prev, selectedSpeakerId: speakerId }));
    setActiveTab('room');
  };

  const handleExecuteAssistantActions = (actions: AssistantAction[]): string[] => {
    const applied: string[] = [];
    for (const act of actions) {
      switch (act.type) {
        case 'set_volume_db':
          if (typeof act.numericValue === 'number' && Number.isFinite(act.numericValue)) {
            const clamped = Math.max(-60, Math.min(0, Math.round(act.numericValue)));
            setMasterVolumeDb(clamped);
            applied.push(`Volume ${clamped} dB`);
          }
          break;
        case 'step_volume_db':
          if (typeof act.numericValue === 'number' && Number.isFinite(act.numericValue)) {
            stepMasterVolume(act.numericValue);
            applied.push(`Volume ${act.numericValue >= 0 ? '+' : ''}${act.numericValue} dB`);
          }
          break;
        case 'toggle_mute':
          toggleMute();
          applied.push(state.isMuted ? 'Unmuted' : 'Muted');
          break;
        case 'set_surround_mode': {
          const mode = normalizeSurroundMode(act.value);
          if (mode) {
            setSurroundMode(mode);
            applied.push(`Mode ${mode.toUpperCase()}`);
          }
          break;
        }
        case 'apply_preset':
          if (act.value) {
            applyPreset(act.value);
            applied.push(`Preset: ${act.value}`);
          }
          break;
        case 'set_crossover_hz':
          if (typeof act.numericValue === 'number' && Number.isFinite(act.numericValue)) {
            const hz = Math.max(40, Math.min(160, Math.round(act.numericValue)));
            setState((prev) => ({ ...prev, crossoverHz: hz }));
            applied.push(`Crossover ${hz} Hz`);
          }
          break;
        case 'set_eq_band':
          if (
            typeof act.bandIndex === 'number' &&
            act.bandIndex >= 0 &&
            act.bandIndex <= 4 &&
            typeof act.numericValue === 'number'
          ) {
            const gain = Math.max(-12, Math.min(12, Math.round(act.numericValue * 2) / 2));
            updateEqBand(act.bandIndex, gain);
            const bandNames = ['60Hz', '250Hz', '1kHz', '4kHz', '12kHz'];
            applied.push(`EQ ${bandNames[act.bandIndex]} ${gain >= 0 ? '+' : ''}${gain} dB`);
          }
          break;
        case 'reset_eq':
          resetEqFlat();
          applied.push('EQ Flat');
          break;
        case 'toggle_play':
          togglePlay();
          if (topology.connectedSpeakerCount === 0) {
            applied.push('Bluetooth Required');
          } else {
            applied.push(isPlaying ? 'Paused' : 'Playing');
          }
          break;
        case 'navigate_tab': {
          const tab = normalizeTabRoute(act.value);
          if (tab) {
            setActiveTab(tab);
            applied.push(`Opened ${tab}`);
          }
          break;
        }
      }
    }
    if (applied.length > 0) {
      showToast(`AI Applied: ${applied.join(' · ')}`);
    }
    return applied;
  };

  return (
    <div className="min-h-screen bg-[#0f131b] text-[#dfe2ee] flex flex-col">
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-40 bg-[#0f131b]/90 backdrop-blur-xl border-b border-[#1c2028] pt-safe">
        <div className="max-w-7xl mx-auto h-14 md:h-16 px-4 md:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00e3fd] rounded-lg"
          >
            <KVLogoMark className="w-8 h-8 shrink-0" />
            <span className="font-display text-base md:text-lg font-bold tracking-wider text-[#dfe2ee] uppercase">
              KV Surround
            </span>
          </button>

          {/* Zone 2: Desktop Primary Nav Links */}
          <nav aria-label="Primary sections" className="hidden md:flex items-center gap-7">
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'text-[#ff7a00]' : 'text-[#a8b2c3] hover:text-[#dfe2ee]'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[#ff7a00] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Power / Standby Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={toggleStandby}
              aria-pressed={state.isStandby}
              className={`min-h-[40px] px-4 py-2 rounded-lg font-mono text-xs font-bold flex items-center gap-2 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${
                state.isStandby
                  ? 'bg-[#262a33] text-[#a8b2c3] hover:text-[#dfe2ee]'
                  : 'bg-[#ff7a00] hover:bg-[#ff8a1f] text-[#0a0e16]'
              }`}
            >
              <Power className="w-3.5 h-3.5 shrink-0" />
              <span>{state.isStandby ? 'Wake Core' : 'Standby'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-5 pb-24 md:pb-12">
        {state.isStandby && (
          <div className="mb-5 bg-[#181c24] border border-[#ff7a00]/40 rounded-2xl p-4 flex items-center justify-between gap-4">
            <p className="text-sm text-[#dfe2ee]">
              Receiver Core is in <strong>Standby</strong>. Audio output and DSP synthesis are
              paused.
            </p>
            <button
              type="button"
              onClick={toggleStandby}
              className="px-4 py-2 rounded-lg bg-[#ff7a00] text-[#0a0e16] font-mono text-xs font-bold shrink-0 cursor-pointer"
            >
              Power On
            </button>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            state={state}
            topology={topology}
            detectedFormat={detectedFormat}
            isPlaying={isPlaying}
            trackIndex={trackIndex}
            trackElapsedSec={trackElapsedSec}
            onSetTrackElapsedSec={setTrackElapsedSec}
            onTogglePlay={togglePlay}
            onSkipTrack={skipTrack}
            onSetVolumeDb={setMasterVolumeDb}
            onStepVolume={stepMasterVolume}
            onToggleMute={toggleMute}
            onToggleDim={toggleDim}
            onSetSurroundMode={setSurroundMode}
            onSetStereoUpmixMode={setStereoUpmixMode}
            onSetSource={setActiveSource}
            onSetBtChannelMode={setSpeakerBtChannelMode}
            onOpenChannelSetup={openChannelSetup}
            onUpdateChannelPosition={updateChannelPosition}
            onNavigate={setActiveTab}
            onSelectSpeakerAndGoRoom={handleSelectSpeakerAndGoRoom}
            onOpenCalibration={() => setCalibrationOpen(true)}
            onSaveSnapshot={() => saveRoomSnapshotPreset()}
          />
        )}

        {activeTab === 'room' && (
          <RoomSetupView
            state={state}
            topology={topology}
            onSelectSpeaker={(id) =>
              setState((prev) => ({ ...prev, selectedSpeakerId: id }))
            }
            onUpdateSpeaker={updateSpeaker}
            onSetBtChannelMode={setSpeakerBtChannelMode}
            onSetAssignedChannels={setSpeakerAssignedChannels}
            onUpdateListenerPos={(pos) =>
              setState((prev) => ({ ...prev, listenerPos: pos }))
            }
            onUpdateChannelPosition={updateChannelPosition}
            onToggleSolo={toggleSoloSpeaker}
            onResetItu={resetItuLayout}
            onSaveSnapshot={() => saveRoomSnapshotPreset()}
            onApplyPreset={applyPreset}
            onShowToast={showToast}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'devices' && (
          <DevicesView
            state={state}
            topology={topology}
            onSetBusArchitecture={setBusArchitecture}
            onUpdateSpeaker={updateSpeaker}
            onMeasureAndSync={measureAndSyncSpeakers}
            onSetBtChannelMode={setSpeakerBtChannelMode}
            onSetAssignedChannels={setSpeakerAssignedChannels}
            onDisconnectSpeaker={disconnectSpeaker}
            onReconnectSpeaker={reconnectSpeaker}
            onRemoveSpeaker={removeSpeaker}
            onPairNearby={pairNearbyReceiver}
            onAddCustomSpeaker={addCustomBluetoothSpeaker}
            onAddDiscovered={addDiscoveredReceiver}
            onConfigureSpeaker={handleSelectSpeakerAndGoRoom}
            onOpenChannelSetup={openChannelSetup}
          />
        )}

        {activeTab === 'test' && (
          <TestView
            state={state}
            topology={topology}
            detectedFormat={detectedFormat}
            codecCapabilities={codecCapabilities}
            diagnosticLogs={diagnosticLogs}
            externalInputActive={externalInputActive}
            onDetectedFormat={setDetectedFormat}
            onSelectUpmixMode={setStereoUpmixMode}
            onToggleExternalInput={toggleExternalAudioInput}
            onClearLogs={clearDiagnosticLogs}
            onShowToast={showToast}
            onUpdateSpeaker={updateSpeaker}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            state={state}
            topology={topology}
            hasBluetoothConnected={topology.connectedSpeakerCount > 0}
            detectedFormat={detectedFormat}
            codecCapabilities={codecCapabilities}
            externalInputActive={externalInputActive}
            onDetectedFormat={setDetectedFormat}
            onSelectUpmixMode={setStereoUpmixMode}
            onToggleExternalInput={toggleExternalAudioInput}
            onToggleMusicStemMode={setMusicStemModeEnabled}
            onUpdateStemRouting={updateStemRouting}
            onApplyConcertStemPreset={applyConcertStageStemPreset}
            onResetStemRouting={resetStemRouting}
            onShowToast={showToast}
            onApplyPreset={applyPreset}
            onSetMasterVolumeDb={setMasterVolumeDb}
            onSetBalanceFader={(balanceX, faderY) =>
              setState((prev) => ({ ...prev, balanceX, faderY }))
            }
            onUpdateEqBand={updateEqBand}
            onResetEqFlat={resetEqFlat}
            onToggleVirtualSurround={() =>
              setState((prev) => ({
                ...prev,
                virtualSurround: !prev.virtualSurround,
              }))
            }
            onSetWidening={(wideningPercent) =>
              setState((prev) => ({ ...prev, wideningPercent }))
            }
            onSetCrossover={(crossoverHz) =>
              setState((prev) => ({ ...prev, crossoverHz }))
            }
            onSetLipSync={(lipSyncDelayMs) =>
              setState((prev) => ({ ...prev, lipSyncDelayMs }))
            }
            onToggleDspEnabled={() =>
              setState((prev) => ({ ...prev, dspEnabled: !prev.dspEnabled }))
            }
            onOpenCalibration={() => setCalibrationOpen(true)}
            onNavigate={setActiveTab}
            onClearStoredData={clearAllStoredData}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 pb-safe bg-[#0a0e16]/95 backdrop-blur-xl border-t border-[#1c2028]"
      >
        <div className="grid grid-cols-5 h-16 max-w-md mx-auto">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors cursor-pointer ${
                  active ? 'text-[#ff7a00]' : 'text-[#a8b2c3] hover:text-[#dfe2ee]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="font-mono text-[10px] font-bold tracking-tight uppercase">
                  {tab.label}
                </span>
                {active && (
                  <span className="absolute bottom-1 w-8 h-0.5 bg-[#ff7a00] rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* 7-Step Calibration Wizard Modal */}
      <CalibrationWizardModal
        isOpen={calibrationOpen}
        hasBluetoothConnected={topology.connectedSpeakerCount > 0}
        onClose={() => setCalibrationOpen(false)}
        onSaveCalibration={applyCalibrationResults}
      />

      {/* Post-Connection Bluetooth Speaker Channel Routing Modal */}
      <BtChannelSetupModal
        speaker={pendingSetupSpeaker}
        crossoverHz={state.crossoverHz}
        onClose={dismissChannelSetup}
        onSelectMode={setSpeakerBtChannelMode}
        onSelectChannels={setSpeakerAssignedChannels}
        onUpdateSpeaker={updateSpeaker}
      />

      {/* Floating AI Bot Chat & Voice Assistant Trigger */}
      {!assistantOpen && <AssistantFab onClick={() => setAssistantOpen(true)} />}

      {/* AI Bot Chat & Voice Assistant Drawer */}
      <AssistantPanel
        isOpen={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        state={state}
        topology={topology}
        isPlaying={isPlaying}
        onExecuteActions={handleExecuteAssistantActions}
      />

      {/* Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 bg-[#262a33] border border-[#00e3fd]/50 text-[#dfe2ee] px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 max-w-sm"
        >
          <CheckCircle2 className="w-4 h-4 text-[#00e3fd] shrink-0" />
          <span className="text-xs font-medium">{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
