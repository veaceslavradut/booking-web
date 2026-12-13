export type AuthResponse = {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
};

export type UserResponse = {
  id: number;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'STAFF' | 'CUSTOMER';
  createdAt: string;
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
