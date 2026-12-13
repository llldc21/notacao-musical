import { useState } from 'react';
import { Button } from '../../ui/components/Button';
import styles from './AccountPage.module.css';

export interface LoginFormProps {
  onSubmit: (email: string) => Promise<{ error: string | null }>;
}

/** Formulário de magic link. Só conversa com o callback recebido por prop. */
export function LoginForm({ onSubmit }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!email.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await onSubmit(email);
      if (result.error) setError(result.error);
      else setSent(true);
    } catch (value) {
      setError(value instanceof Error ? value.message : String(value));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div className={styles.card}>
        <p className={styles.cardTitle}>Verifique seu email</p>
        <p className={styles.cardText} role="status">
          Enviamos um link de acesso para <strong>{email.trim()}</strong>. Abra
          o link no mesmo aparelho e navegador para entrar.
        </p>
        <Button
          variant="secondary"
          onClick={() => {
            setSent(false);
            setEmail('');
          }}
        >
          Usar outro email
        </Button>
      </div>
    );
  }

  return (
    <form
      className={styles.card}
      onSubmit={(event) => {
        event.preventDefault();
        void handleSubmit();
      }}
    >
      <label className={styles.field}>
        <span className={styles.fieldLabel}>Email</span>
        <input
          className={styles.input}
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="voce@exemplo.com"
        />
      </label>
      <Button type="submit" disabled={!email.trim() || busy}>
        {busy ? 'Enviando…' : 'Enviar link de acesso'}
      </Button>
      <p className={styles.hint}>
        Sem senha: você recebe um link por email. Seus dados continuam no
        aparelho enquanto estiver offline.
      </p>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
