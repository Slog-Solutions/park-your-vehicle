import React, { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";

type Role = "buyer" | "seller" | "none" | "operator" | "customer" | "customer_care" | "customercare";
interface RoleContextType {
  role: Role;
  setRole: (role: Role) => void;
  toggleRole?: () => void; // kept optional for intermediate compilation compatibility
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [role, setRoleState] = useState<Role>("buyer");

  useEffect(() => {
    if (user) {
      const uRole = (user as any).role;
      if (
        uRole === "buyer" ||
        uRole === "seller" ||
        uRole === "none" ||
        uRole === "operator" ||
        uRole === "customer" ||
        uRole === "customer_care" ||
        uRole === "customercare"
      ) {
        setRoleState(uRole);
      } else {
        setRoleState("none");
      }
    } else {
      setRoleState("buyer");
    }
  }, [user]);

  const setRole = (newRole: Role) => {
    setRoleState(newRole);
  };

  const toggleRole = () => {
    console.warn("toggleRole is deprecated and disabled because roles are now permanent.");
  };

  return (
    <RoleContext.Provider value={{ role, setRole, toggleRole }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole must be used within RoleProvider");
  return ctx;
}
