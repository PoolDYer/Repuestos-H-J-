import { internalApi } from '../../core/infrastructure/internalApi.js';
import { initPwa } from '../../core/infrastructure/pwa.js';
import type { InternalRole } from '../../core/domain/models.js';
import { combinePhoneFromInputs } from './phoneCodeControl.js';

initPwa();

document.addEventListener('DOMContentLoaded', async () => {
  const authWrap = document.getElementById('reg-authcode-wrap');
  const badge = document.getElementById('reg-mode-badge');
  const feedback = document.getElementById('reg-feedback');
  const form = document.getElementById('register-form') as HTMLFormElement | null;
  const roleSelect = document.getElementById('reg-role') as HTMLSelectElement | null;
  let isAdminSession = false;

  try {
    const { authenticated, user } = await internalApi.session();
    if (authenticated && user && user.role === 'ADMIN') {
      isAdminSession = true;
      authWrap?.classList.add('hidden');
      if (badge) {
        badge.innerHTML = `<span class="material-symbols-outlined text-[15px]">admin_panel_settings</span> Sesión Administrador Activa (${user.fullName})`;
      }
    }
  } catch {
    isAdminSession = false;
  }

  if (!isAdminSession && roleSelect) {
    const adminOpt = roleSelect.querySelector('option[value="ADMIN"]') as HTMLOptionElement | null;
    if (adminOpt) adminOpt.remove();
    roleSelect.value = 'VENDEDOR';
  }

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!feedback) return;
    feedback.classList.add('hidden');

    const fullName = (document.getElementById('reg-name') as HTMLInputElement).value.trim();
    const username = (document.getElementById('reg-username') as HTMLInputElement).value.trim();
    const email = (document.getElementById('reg-email') as HTMLInputElement).value.trim();
    const phone = combinePhoneFromInputs('reg-phone');
    const role = (document.getElementById('reg-role') as HTMLSelectElement).value as InternalRole;
    const password = (document.getElementById('reg-password') as HTMLInputElement).value;
    const authCode = (document.getElementById('reg-authcode') as HTMLInputElement)?.value.trim();

    try {
      const { user } = await internalApi.registerStaff({
        fullName,
        username,
        email,
        phone: phone || undefined,
        role,
        password,
        ...(isAdminSession ? {} : { authCode }),
      });

      feedback.className = 'p-3 rounded-lg text-sm font-semibold bg-tertiary-fixed text-on-tertiary-fixed flex items-center justify-between gap-2';
      feedback.innerHTML = `<span>✓ Usuario <strong>${user.username}</strong> (${user.role}) creado correctamente.</span> <a href="${isAdminSession ? 'admin.html' : 'login.html'}" class="underline font-bold">${isAdminSession ? 'Volver a Admin' : 'Iniciar Sesión'}</a>`;
      feedback.classList.remove('hidden');
      form.reset();
    } catch (err) {
      feedback.className = 'p-3 rounded-lg text-sm font-semibold bg-error-container text-on-error-container';
      feedback.textContent = err instanceof Error ? err.message : 'Error registrando usuario.';
      feedback.classList.remove('hidden');
    }
  });
});
