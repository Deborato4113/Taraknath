import type { DefaultSession } from "next-auth";
import type { UserRole } from "../lib/types";

// Adds the two fields our callbacks (lib/authOptions.ts) put on the login
// session, so session.user.id and session.user.role are typed everywhere.
declare module "next-auth" {
  interface User {
    id: string;
    role: UserRole;
  }

  interface Session {
    user?: DefaultSession["user"] & {
      id: string;
      role: UserRole;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: UserRole;
  }
}
