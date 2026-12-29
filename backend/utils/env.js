// Settings the server can't run safely without, checked once at startup (server.js),
// so a missing one stops the server with a clear message instead of failing every sign-in later.

const EXAMPLE_JWT_SECRET = 'change-me';

export const checkEnv = (env) => {
  const errors = [];
  const warnings = [];
  const secret = String(env.JWT_SECRET || '').trim();

  if (!secret) {
    errors.push('JWT_SECRET is not set. Add it to backend/.env (any long random string) and start the server again.');
  } else if (secret === EXAMPLE_JWT_SECRET) {
    warnings.push('JWT_SECRET is still the example value from .env.example. Use a long random string before anyone else uses this server.');
  }
  return { errors, warnings };
};
