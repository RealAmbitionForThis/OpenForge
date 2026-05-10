import { getConfig, writeConfig } from '../../../lib/config/loader.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const isTestMode = () => process.env.OPENFORGE_TEST_MODE === 'true';

export async function GET() {
  if (isTestMode()) {
    const config = getConfig();
    const active = config?.models?.active || 'gemma-opus';
    const profile = config?.models?.profiles?.[active];
    return Response.json({
      ok: true,
      model: `mock-${active}`,
      activeProfile: active,
      profileDisplayName: `${profile?.display_name || active} (mock)`,
      testMode: true,
    });
  }
  const config = getConfig();
  const profiles = config?.models?.profiles || {};
  const active = config?.models?.active;
  const activeProfile = active && profiles[active] ? profiles[active] : null;

  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(`${config.llm.endpoint}/models`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) {
      return Response.json({
        ok: false,
        model: null,
        error: `HTTP ${res.status}`,
        activeProfile: active || null,
        profileDisplayName: activeProfile?.display_name || null,
        testMode: false,
      });
    }
    const data = await res.json();
    const loadedModelId = data.data?.[0]?.id || null;

    // Auto-detect: if the loaded model matches a profile's gguf or local_path
    // basename, switch active. Case-insensitive substring match in either
    // direction so short profile slugs ("qwen3.5-9b") match long file names
    // ("Qwen3.5-9B-Q4_K_M.gguf") and HF refs match their downloaded basenames.
    const norm = (s) => String(s || '').toLowerCase().replace(/\.gguf$/, '').replace(/.*[\\/]/, '');
    let detected = null;
    if (loadedModelId) {
      const loadedKey = norm(loadedModelId);
      for (const [name, profile] of Object.entries(profiles)) {
        const candidates = [profile.gguf, profile.local_path].filter(Boolean).map(norm);
        if (candidates.some((c) => c === loadedKey || loadedKey.includes(c) || c.includes(loadedKey))) {
          detected = name;
          break;
        }
      }
      if (detected && detected !== active) {
        try {
          writeConfig({ models: { active: detected } });
        } catch {
          // Non-fatal — auto-detect is best-effort.
        }
      }
    }

    const finalActive = detected || active;
    const finalProfile = finalActive && profiles[finalActive] ? profiles[finalActive] : activeProfile;

    return Response.json({
      ok: true,
      model: loadedModelId || finalProfile?.gguf || null,
      activeProfile: finalActive || null,
      profileDisplayName: finalProfile?.display_name || null,
      autoDetected: detected && detected !== active ? detected : null,
      profileMismatch: loadedModelId && !detected,
      testMode: false,
    });
  } catch (err) {
    return Response.json({
      ok: false,
      model: null,
      error: err.message,
      activeProfile: active || null,
      profileDisplayName: activeProfile?.display_name || null,
      testMode: false,
    });
  }
}
