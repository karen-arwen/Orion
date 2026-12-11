import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useUser } from "@clerk/clerk-react";
import type { UserProfile } from "@orion/types";
import { useUserStore } from "../../stores/user.store.js";
import { Particles } from "../visual/Particles.js";
import { ChevronLeft } from "lucide-react";

interface ModuleShellProps {
  icon: string;
  label: string;
  sub: string;
  color: string;
  children: ReactNode;
}

export function ModuleShell({ icon, label, sub, color, children }: ModuleShellProps): JSX.Element {
  const { user } = useUser();
  const { profile, hydrate } = useUserStore();

  useEffect(() => {
    if (user && !profile) {
      const fallback: UserProfile = {
        id: user.id,
        name: user.firstName ?? "Operador",
        email: user.primaryEmailAddress?.emailAddress ?? "",
        avatar: (user.firstName?.[0] ?? "O") + (user.lastName?.[0] ?? "P"),
        avatarColor: color,
        bio: "",
        mode: "NORMAL",
        plan: "FREE",
        timezone: "America/Sao_Paulo",
        language: "pt-BR",
        theme: { primary: "#D4AF6A", secondary: "#A8636E", accent: "#E0A458" },
        onboardedAt: null,
        createdAt: new Date().toISOString(),
      };
      hydrate(fallback);
    }
  }, [user, profile, hydrate, color]);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "linear-gradient(135deg, #1B1310 0%, #1F1612 50%, #1B1310 100%)",
        color: "#F3E9DC",
        fontFamily: "'Manrope', sans-serif",
        position: "relative",
      }}
    >
      <Particles color={color} />

      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        style={{
          position: "relative",
          zIndex: 5,
          padding: "calc(22px + var(--nx-safe-top)) clamp(16px, 4vw, 32px) 16px",
          borderBottom: `1px solid ${color}18`,
          background: "rgba(27,19,16,0.6)",
          backdropFilter: "blur(20px)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            aria-hidden
            style={{
              width: 46, height: 46, borderRadius: 999, flexShrink: 0,
              display: "grid", placeItems: "center", fontSize: 20, color,
              background: `radial-gradient(circle at 35% 30%, ${color}33, ${color}0d 70%)`,
              border: `1px solid ${color}45`,
              boxShadow: `0 0 24px ${color}22, inset 0 1px 0 rgba(243,233,220,0.08)`,
            }}
          >
            {icon}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="nx-eyebrow" style={{ marginBottom: 2 }}>NEXUS · módulo</div>
            <h1
              style={{
                margin: 0, fontFamily: "var(--nx-serif)", fontWeight: 600, fontSize: 30, lineHeight: 1.05,
                letterSpacing: "0.06em", color: "#F3E9DC", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              }}
            >
              {label}
            </h1>
            <div style={{ fontSize: 12.5, color: "rgba(243,233,220,0.5)", marginTop: 4, fontFamily: "var(--nx-sans)" }}>
              {sub}
            </div>
          </div>
          <Link
            to="/"
            style={{
              display: "inline-flex", alignItems: "center", gap: 6,
              padding: "9px 14px", fontSize: 12.5, fontWeight: 600, fontFamily: "var(--nx-sans)",
              border: `1px solid ${color}38`, color: "#F0D6A0", borderRadius: 999, textDecoration: "none",
              background: "rgba(243,233,220,0.03)", flexShrink: 0,
            }}
          >
            <ChevronLeft size={15} strokeWidth={2} /> Início
          </Link>
        </div>
      </motion.div>

      <motion.div
        className="module-shell-content"
        style={{ position: "relative", zIndex: 5, paddingBottom: 60 }}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.1, ease: [0.25, 0.46, 0.45, 0.94] }}
      >
        {children}
      </motion.div>
    </div>
  );
}
