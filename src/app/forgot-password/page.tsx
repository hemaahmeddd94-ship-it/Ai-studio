import { Suspense } from "react";
import { PasswordRecoveryForm } from "@/components/PasswordRecoveryForm";

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="auth-shell" aria-busy="true">
          <p>Loading account recovery…</p>
        </main>
      }
    >
      <PasswordRecoveryForm />
    </Suspense>
  );
}
