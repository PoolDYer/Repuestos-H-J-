import { internalApi } from '../../core/infrastructure/internalApi.js';
import { initPwa } from '../../core/infrastructure/pwa.js';

initPwa();

async function redirectIfLoggedIn() {
  try {
    const { authenticated, user } = await internalApi.session();
    if (!authenticated || !user) return;
    if (user.role === 'ADMIN') window.location.href = 'admin.html';
    else window.location.href = 'vendedor.html';
  } catch {
    // No hay sesión activa, permanecer en login
  }
}

document.addEventListener('DOMContentLoaded', () => {
  void redirectIfLoggedIn();
  if (new URLSearchParams(window.location.search).get('clave') === 'actualizada') {
    document.getElementById('login-password-updated')?.classList.remove('hidden');
  }

  const form = document.getElementById('login-form') as HTMLFormElement | null;
  const identifierInput = document.getElementById('identifier') as HTMLInputElement | null;
  const passwordInput = document.getElementById('password') as HTMLInputElement | null;
  const errorBox = document.getElementById('login-error');
  const errorText = document.getElementById('login-error-text');
  const submitBtn = document.getElementById('login-submit-btn') as HTMLButtonElement | null;

  document.getElementById('toggle-pwd-btn')?.addEventListener('click', () => {
    if (!passwordInput) return;
    passwordInput.type = passwordInput.type === 'password' ? 'text' : 'password';
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!identifierInput || !passwordInput) return;
    errorBox?.classList.add('hidden');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const { user } = await internalApi.login(identifierInput.value.trim(), passwordInput.value);
      window.location.href = user.role === 'ADMIN' ? 'admin.html' : 'vendedor.html';
    } catch (err) {
      if (errorText) errorText.textContent = err instanceof Error ? err.message : 'No se pudo iniciar sesión.';
      errorBox?.classList.remove('hidden');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
});
