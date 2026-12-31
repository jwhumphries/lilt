/** What the server sends, as in SPEC.md section 9.3. Times are RFC 3339. */
export interface User {
  id: number;
  email: string;
  emailVerified: boolean;
  displayName: string;
  admin: boolean;
}

export interface Features {
  google: boolean;
  github: boolean;
  /** Whether the server can send mail. */
  email: boolean;
  /** Whether new accounts are allowed. */
  signups: boolean;
}

export interface Identity {
  id: number;
  createdAt: string;
  provider: string;
  email: string;
}

export interface Passkey {
  id: number;
  createdAt: string;
  name: string;
  lastUsedAt: string | null;
}

/** Every way the user can sign in. */
export interface Logins {
  hasPassword: boolean;
  identities: Identity[];
  passkeys: Passkey[];
}

export interface Tag {
  id: number;
  name: string;
  /** 1 to 6, a rhyme colour. */
  color: number | null;
}

export interface DocumentSummary {
  id: number;
  title: string;
  description: string;
  tags: Tag[];
  wordCount: number;
  lineCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Document extends DocumentSummary {
  content: string;
  scratchpad: string;
  rhymeScheme: string;
  revision: number;
}
