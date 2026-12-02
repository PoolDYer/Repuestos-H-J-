import { internalApi } from '../../core/infrastructure/internalApi.js';

export function wireOwnPasswordChange(): void {
  document.querySelectorAll('[data-change-own-password]').forEach(button => {
    button.addEventListener('click', () => openPasswordDialog());
  });
}

export function openSellerPasswordReset(seller: { id: string; username: string }, onSuccess: () => void): void {
  openPasswordDialog(seller, onSuccess);
}

function openPasswordDialog(seller?: { id: string; username: string }, onSuccess?: () => void): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'm-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-outline-variant bg-surface-container text-on-surface p-5 shadow-xl backdrop:bg-black/65';
  dialog.setAttribute('aria-labelledby', 'password-dialog-title');
  dialog.innerHTML = `
    <form class="space-y-4" aria-describedby="password-dialog-help">
      <h2 id="password-dialog-title" class="font-headline text-2xl font-bold"></h2>
      <p id="password-dialog-help" class="text-sm text-on-surface-variant"></p>
      ${seller ? '' : `<label class="block text-sm font-semibold">Contraseña actual
        <input name="current" type="password" autocomplete="current-password" required autofocus class="mt-1 block w-full h-10 px-3 rounded bg-surface border border-outline-variant" />
      </label>`}
      <label class="block text-sm font-semibold">Nueva contraseña
        <input name="new" type="password" autocomplete="new-password" required minlength="12" maxlength="72" ${seller ? 'autofocus' : ''} class="mt-1 block w-full h-10 px-3 rounded bg-surface border border-outline-variant" />
      </label>
      <label class="block text-sm font-semibold">Confirmar nueva contraseña
        <input name="confirmation" type="password" autocomplete="new-password" required minlength="12" maxlength="72" class="mt-1 block w-full h-10 px-3 rounded bg-surface border border-outline-variant" />
      </label>
      <p class="text-sm text-on-error-container" role="alert" hidden></p>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <button type="button" class="rounded-lg px-3 py-2 bg-surface-container-high font-semibold">Cancelar</button>
        <button type="submit" class="rounded-lg px-3 py-2 bg-primary text-on-primary font-bold disabled:opacity-50">${seller ? 'Restablecer contraseña' : 'Guardar contraseña'}</button>
      </div>
    </form>`;

  dialog.querySelector('h2')!.textContent = seller ? `Restablecer contraseña de ${seller.username}` : 'Cambiar contraseña';
  dialog.querySelector('#password-dialog-help')!.textContent = seller
    ? 'La nueva contraseña debe tener al menos 12 caracteres. El vendedor tendrá que iniciar sesión otra vez.'
    : 'Usa al menos 12 caracteres. Al guardar, tendrás que iniciar sesión con tu nueva contraseña.';
  const form = dialog.querySelector('form')!;
  const current = form.querySelector<HTMLInputElement>('[name="current"]');
  const next = form.querySelector<HTMLInputElement>('[name="new"]')!;
  const confirmation = form.querySelector<HTMLInputElement>('[name="confirmation"]')!;
  const error = form.querySelector<HTMLParagraphElement>('[role="alert"]')!;
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const cancel = form.querySelector<HTMLButtonElement>('button[type="button"]')!;

  const showError = (message: string) => { error.textContent = message; error.hidden = false; };
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => { if (submit.disabled) event.preventDefault(); });
  dialog.addEventListener('close', () => dialog.remove(), { once: true });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    error.hidden = true;
    if (next.value !== confirmation.value) {
      showError('Las nuevas contraseñas no coinciden.');
      confirmation.focus();
      return;
    }
    if ([...next.value].length < 12 || new TextEncoder().encode(next.value).length > 72) {
      showError('Usa al menos 12 caracteres y un máximo de 72 bytes para la contraseña.');
      next.focus();
      return;
    }
    submit.disabled = true;
    cancel.disabled = true;
    try {
      if (seller) {
        await internalApi.resetSellerPassword(seller.id, next.value);
        dialog.close();
        onSuccess?.();
      } else if (current) {
        await internalApi.changeOwnPassword(current.value, next.value);
        dialog.close();
        window.location.replace('login.html?clave=actualizada');
      }
    } catch (cause) {
      showError(cause instanceof Error ? cause.message : 'No pudimos actualizar la contraseña.');
    } finally {
      submit.disabled = false;
      cancel.disabled = false;
    }
  });

  document.body.append(dialog);
  dialog.showModal();
}
