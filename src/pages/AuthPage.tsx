import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Container, Divider, Paper, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { SetupBanner } from '../components/SetupBanner';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { authSchema } from '../lib/validation';

export function AuthPage() {
  const { user, signInWithEmail, signUpWithEmail, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectPath = searchParams.get('redirect') || '/';

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(redirectPath, { replace: true });
    }
  }, [user, navigate, redirectPath]);

  if (!isSupabaseConfigured) {
    return (
      <Container maxWidth="lg" sx={{ py: { xs: 3, sm: 4 } }}>
        <SetupBanner />
      </Container>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = authSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid email or password');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await signInWithEmail(parsed.data.email, parsed.data.password);
        if (res.error) {
          setErrorMsg(res.error);
        } else {
          navigate(redirectPath, { replace: true });
        }
      } else {
        const res = await signUpWithEmail(parsed.data.email, parsed.data.password);
        if (res.error) {
          setErrorMsg(res.error);
        } else if (res.needsConfirmation) {
          setInfoMsg('Account created. Check your email to confirm before signing in.');
        } else {
          navigate(redirectPath, { replace: true });
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    const target = `${window.location.origin}${redirectPath}`;
    const res = await signInWithGoogle(target);
    if (res.error) {
      setErrorMsg(res.error);
      setSubmitting(false);
    }
  };

  return (
    <Container component="main" maxWidth="sm" sx={{ py: { xs: 4, sm: 7 } }}>
      <Paper variant="outlined" sx={{ maxWidth: 480, mx: 'auto', p: { xs: 3, sm: 4 }, borderRadius: 3 }}>
        <Box sx={{ pb: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Typography component="h1" variant="h4">
            {mode === 'signin' ? 'Sign In' : 'Create Account'}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            Save, edit, and share your T20 fantasy squads
          </Typography>
        </Box>

        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={mode}
          aria-label="Account action"
          sx={{ mt: 2.5 }}
          onChange={(_, value: 'signin' | 'signup' | null) => {
            if (value) {
              setMode(value);
              setErrorMsg(null);
              setInfoMsg(null);
            }
          }}
        >
          <ToggleButton value="signin">Sign in</ToggleButton>
          <ToggleButton value="signup">Sign up</ToggleButton>
        </ToggleButtonGroup>

        <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2.5 }}>
          <TextField
            id="auth-email"
            label="Email address"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            fullWidth
            autoComplete="email"
          />

          <TextField
            id="auth-password"
            label="Password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Minimum 6 characters"
            required
            fullWidth
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          />

          {errorMsg && <Alert severity="error">{errorMsg}</Alert>}
          {infoMsg && <Alert severity="success">{infoMsg}</Alert>}

          <Button type="submit" variant="contained" fullWidth disabled={submitting}>
            {submitting
              ? 'Processing'
              : mode === 'signin'
                ? 'Sign in with email'
                : 'Create account'}
          </Button>
        </Box>

        <Divider sx={{ my: 2.5 }}>or</Divider>

        <Button
          type="button"
          variant="outlined"
          fullWidth
          onClick={() => void handleGoogle()}
          disabled={submitting}
        >
          Continue with Google
        </Button>
      </Paper>
    </Container>
  );
}
