import { saveCheckpoint, loadCheckpoint, saveArtifact, loadArtifact } from './checkpoint.js';
import { createLogger } from './log.js';

const log = createLogger('orchestrator');

function noop() {}

export class Orchestrator {
  constructor({ phases, config, sessionId, projectRoot, emit, abortSignal, autoMode = false }) {
    if (!Array.isArray(phases) || phases.length === 0) {
      throw new Error('Orchestrator requires a non-empty phases array');
    }
    if (!sessionId) throw new Error('Orchestrator requires a sessionId');
    if (!projectRoot) throw new Error('Orchestrator requires a projectRoot');

    this.phases = phases;
    this.config = config;
    this.sessionId = sessionId;
    this.projectRoot = projectRoot;
    this.emit = typeof emit === 'function' ? emit : noop;
    this.abortSignal = abortSignal;
    this.autoMode = autoMode;
    this.state = {
      sessionId,
      autoMode,
      startedAt: new Date().toISOString(),
      currentPhase: 0,
      phases: phases.map((p) => ({ name: p.name, status: 'pending' })),
      filesChanged: [],
      filesCreated: [],
    };
    this.completed = {};
  }

  hasCheckpoint() {
    return !!loadCheckpoint(this.projectRoot, this.sessionId);
  }

  async run({ resume = false } = {}) {
    if (resume) this._restoreFromCheckpoint();

    for (let i = this.state.currentPhase; i < this.phases.length; i++) {
      this._checkAborted();
      const phaseState = this.state.phases[i];
      if (phaseState.status === 'complete') continue;
      await this._runPhase(i);
    }

    return { phases: this.state.phases, artifacts: this.completed, state: this.state };
  }

  _restoreFromCheckpoint() {
    const saved = loadCheckpoint(this.projectRoot, this.sessionId);
    if (!saved) return;
    this.state = saved;
    for (const p of this.state.phases) {
      if (p.status !== 'complete') continue;
      const artifact = loadArtifact(this.projectRoot, this.sessionId, p.name);
      if (artifact !== null) this.completed[p.name] = artifact;
    }
  }

  async _runPhase(i) {
    const phase = this.phases[i];
    const phaseState = this.state.phases[i];

    this.emit({ type: 'phase', name: phase.name, status: 'in_progress' });
    phaseState.status = 'in_progress';
    phaseState.startedAt = Date.now();
    this.state.currentPhase = i;
    saveCheckpoint(this.projectRoot, this.sessionId, this.state);

    try {
      const ctx = {
        config: this.config,
        sessionId: this.sessionId,
        projectRoot: this.projectRoot,
        prior: { ...this.completed },
        abortSignal: this.abortSignal,
        autoMode: this.autoMode,
      };
      const artifact = await phase.run(ctx, this.emit);
      this.completed[phase.name] = artifact;
      saveArtifact(this.projectRoot, this.sessionId, phase.name, artifact ?? null);

      phaseState.status = 'complete';
      phaseState.completedAt = Date.now();
      phaseState.duration = phaseState.completedAt - phaseState.startedAt;
      saveCheckpoint(this.projectRoot, this.sessionId, this.state);
      this.emit({ type: 'phase', name: phase.name, status: 'complete' });
    } catch (err) {
      phaseState.status = 'failed';
      phaseState.error = err.message;
      phaseState.stopReason = err.code === 'ABORTED' ? 'user_cancelled'
        : err.message?.includes('timeout') ? 'timeout'
        : 'error';
      phaseState.completedAt = Date.now();
      saveCheckpoint(this.projectRoot, this.sessionId, this.state);
      log.error('phase failed', { phase: phase.name, error: err.message });
      this.emit({ type: 'phase', name: phase.name, status: 'failed' });
      this.emit({ type: 'error', message: `Phase "${phase.name}" failed: ${err.message}` });
      throw err;
    }
  }

  _checkAborted() {
    if (this.abortSignal?.aborted) {
      const e = new Error('Orchestrator aborted');
      e.code = 'ABORTED';
      throw e;
    }
  }
}
