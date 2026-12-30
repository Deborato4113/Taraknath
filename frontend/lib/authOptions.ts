import { backendFetch } from "./backendFetch";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

// Server-side calls prefer INTERNAL_API_URL (e.g. http://backend:4000 inside
// Docker/Kubernetes, where "localhost" is the container itself); the browser
// keeps using NEXT_PUBLIC_API_URL. Unset → behaves exactly as before.
const API_URL = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export const authOptions: NextAuthOptions = {
  // JWT sessions — deliberately no database adapter here. The backend
  // (Express + Prisma) owns the User table; Auth.js just needs to know
  // "is this login valid" via the Credentials provider below, then it
  // encodes the result into a signed cookie. No Prisma in the frontend.
  session: { strategy: "jwt" },

  pages: {
    signIn: "/login",
  },

  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const res = await backendFetch(`${API_URL}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: credentials.email,
            password: credentials.password,
          }),
        });

        // Backend rate limit hit (10 failed attempts / 15 min for this
        // email). Throwing makes Auth.js hand this message back to the
        // login page as res.error, instead of the generic bad-password text.
        // A sleeping backend is reported as 503, not as failed attempts.
        if (res.status === 503) throw new Error("BACKEND_WAKING");
        if (res.status === 429) throw new Error("TOO_MANY_ATTEMPTS");

        if (!res.ok) return null; // wrong password / no such user

        const user = await res.json();
        // Whatever is returned here gets passed to the jwt() callback below
        return { id: user.id, name: user.name, email: user.email, role: user.role };
      },
    }),

    // "Continue with Google" — GoogleSignInButton does the actual Firebase
    // popup sign-in in the browser and hands us the resulting ID token
    // here. We don't trust it ourselves; the backend verifies it with
    // Firebase Admin and creates the user if this is their first sign-in.
    CredentialsProvider({
      id: "firebase",
      name: "Google",
      credentials: {
        idToken: { label: "ID Token", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.idToken) return null;

        const res = await backendFetch(`${API_URL}/api/auth/firebase-login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken: credentials.idToken }),
        });

        if (res.status === 503) throw new Error("BACKEND_WAKING");

        if (!res.ok) return null;

        const user = await res.json();
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          role: user.role,
        };
      },
    }),
  ],

  callbacks: {
    // Runs whenever a JWT is created/updated — stash id + role on the token
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    // Runs whenever a session is checked client-side — copy from token onto
    // the session object so components can read session.user.role, etc.
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
      }
      return session;
    },
  },

  secret: process.env.NEXTAUTH_SECRET,
};
