import { existsSync } from 'node:fs';
import { join, isAbsolute } from 'node:path';
import { validateProfile } from '../config/schema.js';

export function validateVisualTestingConfig(config, projectRoot) {
  const profileName = config?.visual_testing?.vision_model;
  const rawProfile = config?.models?.profiles?.[profileName];

  if (!rawProfile) {
    throw new Error(
      `Visual testing references model profile "${profileName}" which doesn't exist in models.profiles`,
    );
  }
  // Catches typos like mm_proj_path, type:'visoin', etc. before we spawn.
  const profile = validateProfile(rawProfile, profileName);
  if (!profile.local_path) {
    throw new Error(
      `Model profile "${profileName}" must have local_path set to a GGUF file on disk`,
    );
  }
  const absModelPath = isAbsolute(profile.local_path)
    ? profile.local_path
    : join(projectRoot, profile.local_path);
  if (!existsSync(absModelPath)) {
    throw new Error(
      `Model file not found at ${profile.local_path}\n` +
        `Download the model first, then update models.profiles.${profileName}.local_path in forge.config.yaml`,
    );
  }
  // Vision profiles also need the projector. Resolve relative paths against
  // projectRoot so the same config works whether mmproj_path is absolute or
  // relative. Validate the file exists so the user gets a clear error before
  // we spawn llama-server (which would otherwise fail with an opaque message).
  let absMmprojPath = null;
  if (profile.type === 'vision' && profile.mmproj_path) {
    absMmprojPath = isAbsolute(profile.mmproj_path)
      ? profile.mmproj_path
      : join(projectRoot, profile.mmproj_path);
    if (!existsSync(absMmprojPath)) {
      throw new Error(
        `Vision projector not found at ${profile.mmproj_path}\n` +
          `Download the mmproj file alongside the GGUF and update models.profiles.${profileName}.mmproj_path`,
      );
    }
  }
  if (!Array.isArray(config.visual_testing.pages) || config.visual_testing.pages.length === 0) {
    throw new Error('visual_testing.pages is empty — add at least one page to test');
  }

  const auth = config.visual_testing.auth;
  if (auth) {
    if (auth.type === 'basic') {
      const userEnv = auth.username_env || auth.basic?.username_env;
      const passEnv = auth.password_env || auth.basic?.password_env;
      if (userEnv && !process.env[userEnv]) {
        throw new Error(`Auth requires env var ${userEnv} but it's not set`);
      }
      if (passEnv && !process.env[passEnv]) {
        throw new Error(`Auth requires env var ${passEnv} but it's not set`);
      }
    } else if (auth.type === 'cookie') {
      const userEnv = auth.username_env || auth.cookie?.username_env;
      const passEnv = auth.password_env || auth.cookie?.password_env;
      if (userEnv && !process.env[userEnv]) {
        throw new Error(`Auth requires env var ${userEnv} but it's not set`);
      }
      if (passEnv && !process.env[passEnv]) {
        throw new Error(`Auth requires env var ${passEnv} but it's not set`);
      }
    } else if (auth.type === 'bearer') {
      const tokenEnv = auth.token_env || auth.bearer?.token_env;
      if (tokenEnv && !process.env[tokenEnv]) {
        throw new Error(`Auth requires env var ${tokenEnv} but it's not set`);
      }
    } else if (auth.type === 'custom') {
      const scriptRel = auth.script || auth.custom?.script;
      if (!scriptRel) throw new Error('Custom auth requires auth.script path');
      const scriptPath = isAbsolute(scriptRel) ? scriptRel : join(projectRoot, scriptRel);
      if (!existsSync(scriptPath)) {
        throw new Error(`Custom auth script not found at ${scriptPath}`);
      }
    }
  }

  // Pass the resolved mmproj path through alongside the model path so
  // startVisionServer doesn't have to re-resolve.
  return {
    ...profile,
    _resolvedPath: absModelPath,
    ...(absMmprojPath ? { mmproj_path: absMmprojPath } : {}),
  };
}
