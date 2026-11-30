/**
 * Engine-free contracts for non-invasive engineering diagnostics, telemetry, and plugins.
 */

import type {
  AppPluginContextContract,
  AppPluginContract,
  AppPluginHostView,
  Breadcrumb,
  DiagLogLevel,
  DiagnosticBundle,
  DiagnosticEnvelope,
  DiagnosticKind,
  DiagnosticsHubLike,
  InspectorEntry,
  LogEntry,
  TelemetrySink,
} from '../../contracts/runtime.js';
import type { GameServices } from '../game/game.js';

export type {
  AppPluginHostView,
  Breadcrumb,
  DiagLogLevel,
  DiagnosticBundle,
  DiagnosticEnvelope,
  DiagnosticKind,
  DiagnosticsHubLike,
  InspectorEntry,
  LogEntry,
  TelemetrySink,
};

export type AppPluginContext = AppPluginContextContract<GameServices>;

export type AppPlugin = AppPluginContract<GameServices>;
