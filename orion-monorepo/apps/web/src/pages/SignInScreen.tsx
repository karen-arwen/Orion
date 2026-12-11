import { SignIn } from "@clerk/clerk-react";
import { Lumi } from "../components/nexus/Lumi.js";

/**
 * Tela de entrada do NEXUS — login via Clerk, no visual espresso + dourado.
 */
export function SignInScreen(): JSX.Element {
  return (
    <div
      className="nx-root"
      style={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "calc(32px + var(--nx-safe-top)) 20px calc(32px + var(--nx-safe-bottom))",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 22, width: "100%", maxWidth: 420 }}>
        <Lumi rank="B" size={120} />
        <div style={{ textAlign: "center" }}>
          <div className="nx-eyebrow">Bem-vindo(a) de volta</div>
          <h1 className="nx-display nx-gold-text" style={{ fontSize: 52, margin: "6px 0 4px", lineHeight: 1 }}>
            NEXUS
          </h1>
          <p style={{ color: "rgb(var(--nx-muted))", fontSize: 14, margin: 0 }}>
            Sua vida, um rank de cada vez.
          </p>
        </div>
        <SignIn
          routing="path"
          path="/sign-in"
          signUpUrl="/sign-in"
          appearance={{
            variables: {
              colorPrimary: "#D4AF6A",
              colorBackground: "#241A15",
              colorText: "#F3E9DC",
              colorTextSecondary: "#B5A493",
              colorInputBackground: "#1B1310",
              colorInputText: "#F3E9DC",
              colorNeutral: "#F3E9DC",
              fontFamily: "Manrope, system-ui, sans-serif",
              borderRadius: "14px",
            },
            elements: {
              rootBox: { width: "100%" },
              cardBox: { width: "100%", boxShadow: "0 24px 60px rgba(0,0,0,0.45)", border: "1px solid rgba(212,175,106,0.22)" },
              card: { background: "#241A15" },
              headerTitle: { fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: "26px", fontWeight: 600 },
              formButtonPrimary: { background: "linear-gradient(180deg,#E3C27F,#B8924F)", color: "#1B1310", fontWeight: 700 },
            },
          }}
        />
      </div>
    </div>
  );
}
