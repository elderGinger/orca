import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'

const DictationController = lazy(() =>
  import('../../components/dictation/DictationController').then((module) => ({
    default: module.DictationController
  }))
)
const SshPassphraseDialog = lazy(() =>
  import('../../components/ssh-authentication/SshPassphraseDialog').then((module) => ({
    default: module.SshPassphraseDialog
  }))
)
const RemoteServerUpdateDialog = lazy(
  () => import('../../components/settings/runtime-environments/updates/RemoteServerUpdateDialog')
)
const ContextualTourOverlay = lazy(() =>
  import('../../components/contextual-tours/ContextualTourOverlay').then((module) => ({
    default: module.ContextualTourOverlay
  }))
)
const SetupGuideTelemetryObserver = lazy(() =>
  import('../../components/setup-guide/SetupGuideTelemetryObserver').then((module) => ({
    default: module.SetupGuideTelemetryObserver
  }))
)
const FloatingTerminalPanel = lazy(() =>
  import('../../components/floating-terminal/FloatingTerminalPanel').then((module) => ({
    default: module.FloatingTerminalPanel
  }))
)
// Load the pet asset/overlay only when enabled.
const PetOverlay = lazy(() => import('../../components/pet/PetOverlay'))
// Avoid fetching onboarding assets for users past first launch.
const OnboardingFlow = lazy(() => import('../../components/onboarding/OnboardingFlow'))

export {
  ContextualTourOverlay,
  DictationController,
  FloatingTerminalPanel,
  OnboardingFlow,
  PetOverlay,
  RemoteServerUpdateDialog,
  SetupGuideTelemetryObserver,
  SshPassphraseDialog
}
