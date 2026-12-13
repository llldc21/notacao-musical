import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LoginForm } from '../features/account/LoginForm';
import { SyncStatusCard } from '../features/account/SyncStatusCard';
import type { SyncState } from '../features/account/CloudSyncContext';

const idle: SyncState = {
  phase: 'local-only',
  lastSyncedAt: null,
  error: null,
  conflicts: 0,
};

describe('LoginForm', () => {
  it('envia o email e pede para conferir a caixa de entrada', async () => {
    const onSubmit = vi.fn(async () => ({ error: null }));
    render(<LoginForm onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'musico@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link de acesso' }));

    expect(await screen.findByText('Verifique seu email')).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledWith('musico@example.com');
  });

  it('mostra o erro devolvido e continua no formulário', async () => {
    const onSubmit = vi.fn(async () => ({ error: 'Limite de emails atingido.' }));
    render(<LoginForm onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'musico@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link de acesso' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Limite de emails atingido.');
    expect(screen.queryByText('Verifique seu email')).toBeNull();
  });
});

describe('SyncStatusCard', () => {
  function renderCard(overrides: Partial<SyncState>, online = true) {
    const onSyncNow = vi.fn();
    render(
      <SyncStatusCard
        state={{ ...idle, ...overrides }}
        online={online}
        signedIn
        onSyncNow={onSyncNow}
      />,
    );
    return onSyncNow;
  }

  it('mostra offline e desabilita o botão sem rede', () => {
    renderCard({ phase: 'offline' }, false);
    expect(screen.getByRole('status').textContent).toContain('Offline');
    expect((screen.getByRole('button', { name: 'Sincronizar agora' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('mostra sincronizando', () => {
    renderCard({ phase: 'syncing' });
    expect(screen.getByRole('status').textContent).toContain('Sincronizando…');
    expect((screen.getByRole('button', { name: 'Sincronizando…' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('mostra sincronizado com a hora', () => {
    const at = new Date(2026, 0, 2, 14, 35).getTime();
    renderCard({ phase: 'synced', lastSyncedAt: at });
    expect(screen.getByRole('status').textContent).toContain('Sincronizado');
    expect(screen.getByText('Última sincronização: 14:35')).toBeTruthy();
  });

  it('mostra erro e permite tentar de novo', () => {
    const onSyncNow = renderCard({
      phase: 'error',
      error: 'Sem conexão com a nuvem.',
    });
    expect(screen.getByRole('status').textContent).toContain('Erro ao sincronizar');
    expect(screen.getByText('Sem conexão com a nuvem.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sincronizar agora' }));
    expect(onSyncNow).toHaveBeenCalled();
  });

  it('mostra conflitos guardados', () => {
    renderCard({ phase: 'synced', lastSyncedAt: Date.now(), conflicts: 2 });
    expect(screen.getByText(/2 cópia\(s\) de conflito/)).toBeTruthy();
  });

  it('sem login, explica que é só local', () => {
    render(
      <SyncStatusCard
        state={idle}
        online
        signedIn={false}
        onSyncNow={() => undefined}
      />,
    );
    expect(screen.getByRole('status').textContent).toContain('Só neste aparelho');
    expect((screen.getByRole('button', { name: 'Sincronizar agora' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
