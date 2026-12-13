export type Role = 'ADMIN' | 'STAFF' | 'CUSTOMER';

export type User = {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  createdAt: string;
};

export type AuthPayload = {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
};

export type RegisterInput = {
  email: string;
  password: string;
  fullName: string;
};

export type LoginInput = {
  email: string;
  password: string;
};
