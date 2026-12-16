'use client';

import { useEffect } from 'react';
import { finishSignIn } from '@tensorpass/aiconnect/callback';

// The OpenRouter or TensorPass sign in popup lands here, hands its answer to the preview, then closes.
export default function SignInCallback() {
  useEffect(() => {
    void finishSignIn();
  }, []);
  return <p style={{ fontFamily: 'system-ui', padding: 24 }}>Signing you in…</p>;
}
